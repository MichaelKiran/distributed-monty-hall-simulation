#include <algorithm>
#include <exception>
#include <iostream>
#include <random>
#include <vector>

#include "montyhall/cli.hpp"
#include "montyhall/reporting.hpp"
#include "montyhall/simulation.hpp"
#include "montyhall/timer.hpp"

#ifdef _OPENMP
#include <omp.h>
#endif

namespace {

// ---------------------------------------------------------------------------
// Cache-line-padded per-thread accumulator.
// Ensures each thread's counters occupy their own 64-byte cache line,
// eliminating false sharing when threads write simultaneously.
// ---------------------------------------------------------------------------
struct alignas(64) PaddedCounter {
    std::uint64_t stay   = 0;
    std::uint64_t sw     = 0;
    // Explicit padding so the struct is exactly one cache line (64 bytes).
    // sizeof(stay) + sizeof(sw) = 16 bytes; pad the remaining 48.
    char _pad[64 - 2 * sizeof(std::uint64_t)];
};

static_assert(sizeof(PaddedCounter) == 64,
              "PaddedCounter must be exactly one 64-byte cache line");

// ---------------------------------------------------------------------------
// run_openmp_impl
//
// Work is divided into chunks, each processed by a single mt19937_64 seeded
// from mix_seed(seed, chunk_index).  The outer loop over chunks is scheduled
// by OpenMP using the policy selected at runtime (static / dynamic / guided).
//
// Why chunks instead of per-trial iterations?
//   Individual trial iterations are too fine-grained to vectorise and would
//   create enormous scheduling overhead.  Chunk-level dispatch gives OpenMP
//   meaningful work units while keeping per-thread RNG state valid.
//
// SIMD note:
//   The simulate_trial inner loop is not SIMD-friendly: it contains a
//   data-dependent branch (candidate_count == 1 vs 2) and serial RNG state
//   updates.  Vectorisation would require batched RNG generation and
//   branchless trial logic — out of scope for this assignment.
// ---------------------------------------------------------------------------
montyhall::SimulationResult run_openmp_impl(const montyhall::SimulationOptions& options) {
    montyhall::SimulationResult result;
    result.implementation = "openmp";
    result.label          = options.label.empty() ? "openmp" : options.label;
    result.trials         = options.trials;
    result.seed           = options.seed;
    result.schedule_mode  = options.omp_schedule;

#ifdef _OPENMP
    if (options.threads > 0) {
        omp_set_num_threads(options.threads);
    }

    // --- Configure OpenMP runtime schedule ---
    omp_sched_t sched_kind = omp_sched_static;
    if (options.omp_schedule == "dynamic") {
        sched_kind = omp_sched_dynamic;
    } else if (options.omp_schedule == "guided") {
        sched_kind = omp_sched_guided;
    }
    // chunk_modifier == 0 tells the runtime to use its default chunk size.
    omp_set_schedule(sched_kind, options.omp_chunk_size);

    // --- Determine chunk size for work decomposition ---
    // omp_chunk_size controls both the trials-per-chunk *and* the OpenMP
    // schedule chunk (so each scheduling unit = one trials chunk).
    // Default: ~64 chunks total, at least 1000 trials each.
    const int n_threads = omp_get_max_threads();
    const std::uint64_t trials_per_chunk =
        options.omp_chunk_size > 0
            ? static_cast<std::uint64_t>(options.omp_chunk_size)
            : std::max(std::uint64_t{1000},
                       options.trials / (static_cast<std::uint64_t>(n_threads) * 16ULL));

    const auto num_chunks =
        static_cast<std::int64_t>((options.trials + trials_per_chunk - 1) / trials_per_chunk);

    std::uint64_t stay_total   = 0;
    std::uint64_t switch_total = 0;

    montyhall::ScopedTimer timer;

    if (options.omp_safe_accum) {
        // ------------------------------------------------------------------
        // Padded-accumulator path
        //   Each thread accumulates into its own cache-line-aligned slot,
        //   avoiding false sharing.  The host reduction happens serially
        //   after the parallel region.
        // ------------------------------------------------------------------
        std::vector<PaddedCounter> counters(static_cast<std::size_t>(n_threads));

        #pragma omp parallel for schedule(runtime)
        for (std::int64_t c = 0; c < num_chunks; ++c) {
            const int tid = omp_get_thread_num();
            const std::uint64_t start =
                static_cast<std::uint64_t>(c) * trials_per_chunk;
            const std::uint64_t count =
                std::min(trials_per_chunk, options.trials - start);

            std::mt19937_64 rng(
                montyhall::mix_seed(options.seed, static_cast<std::uint64_t>(c)));
            for (std::uint64_t i = 0; i < count; ++i) {
                const montyhall::TrialOutcome out = montyhall::simulate_trial(rng);
                counters[static_cast<std::size_t>(tid)].stay +=
                    static_cast<std::uint64_t>(out.stay_win);
                counters[static_cast<std::size_t>(tid)].sw +=
                    static_cast<std::uint64_t>(out.switch_win);
            }
        }

        for (const PaddedCounter& pc : counters) {
            stay_total   += pc.stay;
            switch_total += pc.sw;
        }

    } else {
        // ------------------------------------------------------------------
        // Reduction path
        //   OpenMP manages private copies via the reduction clause.
        //   Simpler code; correctness relies on the runtime's reduction.
        // ------------------------------------------------------------------
        #pragma omp parallel for schedule(runtime) \
                reduction(+:stay_total) reduction(+:switch_total)
        for (std::int64_t c = 0; c < num_chunks; ++c) {
            const std::uint64_t start =
                static_cast<std::uint64_t>(c) * trials_per_chunk;
            const std::uint64_t count =
                std::min(trials_per_chunk, options.trials - start);

            std::mt19937_64 rng(
                montyhall::mix_seed(options.seed, static_cast<std::uint64_t>(c)));
            for (std::uint64_t i = 0; i < count; ++i) {
                const montyhall::TrialOutcome out = montyhall::simulate_trial(rng);
                stay_total   += static_cast<std::uint64_t>(out.stay_win);
                switch_total += static_cast<std::uint64_t>(out.switch_win);
            }
        }
    }

    result.elapsed_seconds = timer.elapsed_seconds();
    result.stay_wins       = stay_total;
    result.switch_wins     = switch_total;
    result.workers         = static_cast<std::uint64_t>(omp_get_max_threads());
    result.used_parallel_runtime = (result.workers > 1);
    result.compute_seconds = result.elapsed_seconds;
    result.trials_per_second =
        result.elapsed_seconds > 0.0
            ? static_cast<double>(options.trials) / result.elapsed_seconds
            : 0.0;

#else
    // No OpenMP: fall back to sequential (identical result, different label).
    result = montyhall::run_sequential(options);
    result.implementation    = "openmp";
    result.label             = options.label.empty() ? "openmp" : options.label;
    result.schedule_mode     = options.omp_schedule;
    result.used_parallel_runtime = false;
    result.compute_seconds   = result.elapsed_seconds;
    result.trials_per_second =
        result.elapsed_seconds > 0.0
            ? static_cast<double>(options.trials) / result.elapsed_seconds
            : 0.0;
#endif

    return result;
}

}  // namespace

int main(int argc, char** argv) {
    try {
        const montyhall::SimulationOptions options =
            montyhall::parse_args(argc, argv, "openmp");
        const montyhall::SimulationResult result = run_openmp_impl(options);
        montyhall::print_result(result, options.csv);
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "error: " << ex.what() << '\n';
        return 1;
    }
}
