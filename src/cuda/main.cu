#include <algorithm>
#include <cstdint>
#include <exception>
#include <iostream>
#include <stdexcept>

#include <cuda_runtime.h>
#include <curand_kernel.h>

#include "montyhall/cli.hpp"
#include "montyhall/reporting.hpp"
#include "montyhall/simulation.hpp"
#include "montyhall/timer.hpp"

namespace {

void check_cuda(cudaError_t status, const char* operation) {
    if (status != cudaSuccess) {
        throw std::runtime_error(
            std::string(operation) + " failed: " + cudaGetErrorString(status));
    }
}

// Round n down to the nearest power of two (minimum 1).
// Required so the tree-reduction in the kernel is always well-formed.
int round_down_pow2(int n) {
    if (n <= 1) return 1;
    int p = 1;
    while (p * 2 <= n) p *= 2;
    return p;
}

// ---------------------------------------------------------------------------
// monty_hall_kernel
//
// Each thread simulates [trials_per_worker] Monty Hall trials.
// Per-thread counts are accumulated into shared memory, then reduced across
// the block in a tree pattern, and finally written to global memory with a
// single atomicAdd per block — reducing global-memory traffic significantly
// compared to the previous per-thread global-array approach.
//
// Shared memory layout (dynamic): [ stay_0..N-1 | switch_0..N-1 ]
// where N = blockDim.x (always a power of two).
//
// Precondition: blockDim.x must be a power of two.
// ---------------------------------------------------------------------------
__global__ void monty_hall_kernel(std::uint64_t total_trials,
                                   std::uint64_t seed,
                                   int           trials_per_worker,
                                   unsigned long long* __restrict__ d_stay,
                                   unsigned long long* __restrict__ d_switch) {
    extern __shared__ unsigned long long smem[];
    unsigned long long* s_stay   = smem;
    unsigned long long* s_switch = smem + blockDim.x;

    const std::uint64_t worker_id =
        static_cast<std::uint64_t>(blockIdx.x) * blockDim.x + threadIdx.x;
    const std::uint64_t start_trial =
        worker_id * static_cast<std::uint64_t>(trials_per_worker);

    unsigned long long local_stay   = 0;
    unsigned long long local_switch = 0;

    if (start_trial < total_trials) {
        const std::uint64_t end_trial = min(
            start_trial + static_cast<std::uint64_t>(trials_per_worker),
            total_trials);

        curandStatePhilox4_32_10_t state;
        curand_init(seed, worker_id, 0, &state);

        for (std::uint64_t trial = start_trial; trial < end_trial; ++trial) {
            const unsigned int prize_door  = curand(&state) % 3U;
            const unsigned int chosen_door = curand(&state) % 3U;

            // Host reveals a door that is neither the prize nor the chosen door.
            unsigned int candidates[2];
            int count = 0;
            for (unsigned int door = 0U; door < 3U; ++door) {
                if (door != prize_door && door != chosen_door) {
                    candidates[count++] = door;
                }
            }
            // When two candidates exist, pick randomly (fair host).
            if (count == 2) {
                (void)candidates[curand(&state) % 2U];
            }

            if (chosen_door == prize_door) {
                ++local_stay;
            } else {
                ++local_switch;
            }
        }
    }

    // Store thread results in shared memory.
    s_stay  [threadIdx.x] = local_stay;
    s_switch[threadIdx.x] = local_switch;
    __syncthreads();

    // Tree reduction within the block (requires power-of-two blockDim.x).
    for (unsigned int stride = blockDim.x >> 1U; stride > 0U; stride >>= 1U) {
        if (threadIdx.x < stride) {
            s_stay  [threadIdx.x] += s_stay  [threadIdx.x + stride];
            s_switch[threadIdx.x] += s_switch[threadIdx.x + stride];
        }
        __syncthreads();
    }

    // One atomic add per block to accumulate the block result globally.
    if (threadIdx.x == 0) {
        atomicAdd(d_stay,   s_stay  [0]);
        atomicAdd(d_switch, s_switch[0]);
    }
}

montyhall::SimulationResult run_cuda_impl(const montyhall::SimulationOptions& options) {
    montyhall::SimulationResult result;
    result.implementation    = "cuda";
    result.label             = options.label.empty() ? "cuda" : options.label;
    result.trials            = options.trials;
    result.seed              = options.seed;
    result.used_parallel_runtime = true;

    // -----------------------------------------------------------------------
    // Block size selection
    //   If --auto-block-size is set, query the occupancy API for the optimal
    //   block size.  The smem argument is 0 because cudaOccupancyMax… cannot
    //   know the dynamic size ahead of time; the suggestion is still useful
    //   as a starting point and is rounded to a power of two afterward.
    //   If a manual --block-size is given, it is also rounded to a power of
    //   two (required by the tree reduction).
    // -----------------------------------------------------------------------
    int block_size = options.block_size;

    if (options.auto_block_size) {
        int min_grid_size = 0;
        int suggested     = 0;
        check_cuda(
            cudaOccupancyMaxPotentialBlockSize(
                &min_grid_size, &suggested,
                monty_hall_kernel,
                /*dynamicSMemSize=*/0,
                /*blockSizeLimit=*/0),
            "cudaOccupancyMaxPotentialBlockSize");
        block_size = suggested;
    }

    block_size = round_down_pow2(block_size);
    if (block_size < 1) block_size = 1;

    // Number of GPU threads required to cover all trials.
    const std::uint64_t workers =
        (options.trials +
         static_cast<std::uint64_t>(options.trials_per_worker) - 1ULL) /
        static_cast<std::uint64_t>(options.trials_per_worker);

    result.workers = workers;

    const int grid_size = static_cast<int>(
        (workers + static_cast<std::uint64_t>(block_size) - 1ULL) /
        static_cast<std::uint64_t>(block_size));

    // Shared memory: two arrays of blockDim.x unsigned long long values.
    const std::size_t smem_bytes =
        2ULL * static_cast<std::size_t>(block_size) * sizeof(unsigned long long);

    // Global accumulators (two scalars, zeroed before launch).
    unsigned long long* d_stay   = nullptr;
    unsigned long long* d_switch = nullptr;
    check_cuda(cudaMalloc(&d_stay,   sizeof(unsigned long long)), "cudaMalloc(d_stay)");
    check_cuda(cudaMalloc(&d_switch, sizeof(unsigned long long)), "cudaMalloc(d_switch)");
    check_cuda(cudaMemset(d_stay,   0, sizeof(unsigned long long)), "cudaMemset(d_stay)");
    check_cuda(cudaMemset(d_switch, 0, sizeof(unsigned long long)), "cudaMemset(d_switch)");

    // --- Kernel execution timing ---
    montyhall::ScopedTimer kernel_timer;
    monty_hall_kernel<<<grid_size, block_size, smem_bytes>>>(
        options.trials, options.seed, options.trials_per_worker,
        d_stay, d_switch);
    check_cuda(cudaGetLastError(),      "kernel launch");
    check_cuda(cudaDeviceSynchronize(), "cudaDeviceSynchronize");
    result.compute_seconds = kernel_timer.elapsed_seconds();

    // --- Device-to-host transfer timing ---
    montyhall::ScopedTimer transfer_timer;
    unsigned long long h_stay   = 0;
    unsigned long long h_switch = 0;
    check_cuda(cudaMemcpy(&h_stay,   d_stay,   sizeof(unsigned long long),
                          cudaMemcpyDeviceToHost), "cudaMemcpy(d_stay)");
    check_cuda(cudaMemcpy(&h_switch, d_switch, sizeof(unsigned long long),
                          cudaMemcpyDeviceToHost), "cudaMemcpy(d_switch)");
    result.comm_seconds = transfer_timer.elapsed_seconds();

    result.elapsed_seconds = result.compute_seconds + result.comm_seconds;
    result.stay_wins   = static_cast<std::uint64_t>(h_stay);
    result.switch_wins = static_cast<std::uint64_t>(h_switch);
    result.trials_per_second =
        result.elapsed_seconds > 0.0
            ? static_cast<double>(options.trials) / result.elapsed_seconds
            : 0.0;

    check_cuda(cudaFree(d_stay),   "cudaFree(d_stay)");
    check_cuda(cudaFree(d_switch), "cudaFree(d_switch)");
    return result;
}

}  // namespace

int main(int argc, char** argv) {
    try {
        const montyhall::SimulationOptions options =
            montyhall::parse_args(argc, argv, "cuda");
        const montyhall::SimulationResult result = run_cuda_impl(options);
        montyhall::print_result(result, options.csv);
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "error: " << ex.what() << '\n';
        return 1;
    }
}
