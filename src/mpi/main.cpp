#include <algorithm>
#include <exception>
#include <iostream>
#include <random>

#include "montyhall/cli.hpp"
#include "montyhall/reporting.hpp"
#include "montyhall/simulation.hpp"

#ifdef MONTYHALL_HAS_MPI
#include <mpi.h>

namespace {

// ---------------------------------------------------------------------------
// Static partitioning
//   - Every rank receives an equal slice of trials up front.
//   - Aggregation uses MPI_Reduce (collective communication).
//   - Timing separates compute phase from the Reduce calls.
// ---------------------------------------------------------------------------
montyhall::SimulationResult run_static(const montyhall::SimulationOptions& options,
                                       int rank,
                                       int world_size) {
    montyhall::SimulationResult result;
    result.implementation     = "mpi";
    result.workload_mode      = "static";
    result.label              = options.label.empty() ? "mpi-static" : options.label;
    result.trials             = options.trials;
    result.seed               = options.seed;
    result.workers            = static_cast<std::uint64_t>(std::max(world_size, 1));
    result.used_parallel_runtime = (world_size > 1);

    const auto ws = static_cast<std::uint64_t>(world_size);
    const auto r  = static_cast<std::uint64_t>(rank);
    const std::uint64_t local_trials =
        options.trials / ws + (r < options.trials % ws ? 1ULL : 0ULL);

    double total_start = MPI_Wtime();

    // --- Compute phase ---
    std::uint64_t local_stay = 0, local_switch = 0;
    double compute_start = MPI_Wtime();
    std::mt19937_64 rng(montyhall::mix_seed(options.seed, r));
    for (std::uint64_t i = 0; i < local_trials; ++i) {
        const montyhall::TrialOutcome out = montyhall::simulate_trial(rng);
        local_stay   += static_cast<std::uint64_t>(out.stay_win);
        local_switch += static_cast<std::uint64_t>(out.switch_win);
    }
    double local_compute = MPI_Wtime() - compute_start;

    // --- Communication phase (MPI_Reduce collectives) ---
    std::uint64_t global_stay   = 0;
    std::uint64_t global_switch = 0;
    double        max_compute   = 0.0;

    double comm_start = MPI_Wtime();
    MPI_Reduce(&local_stay,    &global_stay,   1, MPI_UINT64_T, MPI_SUM, 0, MPI_COMM_WORLD);
    MPI_Reduce(&local_switch,  &global_switch, 1, MPI_UINT64_T, MPI_SUM, 0, MPI_COMM_WORLD);
    MPI_Reduce(&local_compute, &max_compute,   1, MPI_DOUBLE,   MPI_MAX, 0, MPI_COMM_WORLD);
    double local_comm  = MPI_Wtime() - comm_start;
    double total_elapsed = MPI_Wtime() - total_start;

    if (rank == 0) {
        result.stay_wins        = global_stay;
        result.switch_wins      = global_switch;
        result.elapsed_seconds  = total_elapsed;
        result.compute_seconds  = max_compute;
        result.comm_seconds     = local_comm;
        result.trials_per_second =
            total_elapsed > 0.0 ? static_cast<double>(options.trials) / total_elapsed : 0.0;
    }

    return result;
}

// ---------------------------------------------------------------------------
// Dynamic load balancing (master-worker)
//   - Rank 0 is the dispatcher; it never runs simulation trials.
//   - Workers (ranks >= 1) request and receive work chunks until terminated.
//   - Communication is point-to-point (Send/Recv), not collective.
//   - chunk_size is exposed via --mpi-chunk-size; 0 means auto-select.
//
// Protocol:
//   TAG_WORK      master -> worker : WorkChunk {start, count}
//   TAG_RESULT    worker -> master : WorkResult {stay, switch_wins, compute_s}
//   TAG_TERMINATE master -> worker : empty message
// ---------------------------------------------------------------------------
enum MpiTag : int { TAG_WORK = 1, TAG_RESULT = 2, TAG_TERMINATE = 3 };

struct WorkChunk  { std::uint64_t start; std::uint64_t count; };
struct WorkResult { std::uint64_t stay;  std::uint64_t sw;    double compute_s; };

montyhall::SimulationResult run_dynamic(const montyhall::SimulationOptions& options,
                                        int rank,
                                        int world_size) {
    montyhall::SimulationResult result;
    result.implementation    = "mpi";
    result.workload_mode     = "dynamic";
    result.label             = options.label.empty() ? "mpi-dynamic" : options.label;
    result.trials            = options.trials;
    result.seed              = options.seed;
    result.used_parallel_runtime = (world_size > 1);

    // Auto chunk size: roughly trials / (workers * 8), minimum 1000
    const int       n_workers  = std::max(world_size - 1, 1);
    const std::uint64_t chunk_size = options.mpi_chunk_size > 0
        ? options.mpi_chunk_size
        : std::max(std::uint64_t{1000},
                   options.trials / (static_cast<std::uint64_t>(n_workers) * 8ULL));

    // --- Single-process fallback (no workers) ---
    if (world_size == 1) {
        result.workers = 1;
        double t0 = MPI_Wtime();
        std::mt19937_64 rng(options.seed);
        std::uint64_t stay = 0, sw = 0;
        for (std::uint64_t i = 0; i < options.trials; ++i) {
            const montyhall::TrialOutcome out = montyhall::simulate_trial(rng);
            stay += static_cast<std::uint64_t>(out.stay_win);
            sw   += static_cast<std::uint64_t>(out.switch_win);
        }
        double elapsed = MPI_Wtime() - t0;
        result.stay_wins        = stay;
        result.switch_wins      = sw;
        result.elapsed_seconds  = elapsed;
        result.compute_seconds  = elapsed;
        result.comm_seconds     = 0.0;
        result.trials_per_second =
            elapsed > 0.0 ? static_cast<double>(options.trials) / elapsed : 0.0;
        return result;
    }

    result.workers = static_cast<std::uint64_t>(n_workers);

    if (rank == 0) {
        // ---------------------------------------------------------------
        // Master: dispatch chunks, collect results, then terminate workers.
        // ---------------------------------------------------------------
        double master_start = MPI_Wtime();

        std::uint64_t next_start  = 0;
        std::uint64_t agg_stay    = 0;
        std::uint64_t agg_sw      = 0;
        double        max_compute = 0.0;
        int           active      = 0;

        // Initial dispatch: give each worker its first chunk.
        for (int w = 1; w < world_size; ++w) {
            if (next_start >= options.trials) break;
            const std::uint64_t count =
                std::min(chunk_size, options.trials - next_start);
            WorkChunk wc{next_start, count};
            MPI_Send(&wc, static_cast<int>(sizeof(WorkChunk)), MPI_BYTE,
                     w, TAG_WORK, MPI_COMM_WORLD);
            next_start += count;
            ++active;
        }

        // Terminate any workers that didn't receive an initial chunk.
        for (int w = active + 1; w < world_size; ++w) {
            MPI_Send(nullptr, 0, MPI_BYTE, w, TAG_TERMINATE, MPI_COMM_WORLD);
        }

        // Event loop: collect results, redispatch or terminate.
        while (active > 0) {
            WorkResult wr;
            MPI_Status status;
            MPI_Recv(&wr, static_cast<int>(sizeof(WorkResult)), MPI_BYTE,
                     MPI_ANY_SOURCE, TAG_RESULT, MPI_COMM_WORLD, &status);
            agg_stay += wr.stay;
            agg_sw   += wr.sw;
            if (wr.compute_s > max_compute) max_compute = wr.compute_s;

            if (next_start < options.trials) {
                const std::uint64_t count =
                    std::min(chunk_size, options.trials - next_start);
                WorkChunk wc{next_start, count};
                MPI_Send(&wc, static_cast<int>(sizeof(WorkChunk)), MPI_BYTE,
                         status.MPI_SOURCE, TAG_WORK, MPI_COMM_WORLD);
                next_start += count;
            } else {
                MPI_Send(nullptr, 0, MPI_BYTE,
                         status.MPI_SOURCE, TAG_TERMINATE, MPI_COMM_WORLD);
                --active;
            }
        }

        double master_elapsed = MPI_Wtime() - master_start;
        result.stay_wins       = agg_stay;
        result.switch_wins     = agg_sw;
        result.elapsed_seconds = master_elapsed;
        result.compute_seconds = max_compute;
        // Master time minus the slowest worker's pure compute time ≈ comm overhead.
        result.comm_seconds    = std::max(0.0, master_elapsed - max_compute);
        result.trials_per_second =
            master_elapsed > 0.0
                ? static_cast<double>(options.trials) / master_elapsed
                : 0.0;

    } else {
        // ---------------------------------------------------------------
        // Worker: receive chunks, compute, return results until terminated.
        // ---------------------------------------------------------------
        while (true) {
            WorkChunk  wc;
            MPI_Status status;
            MPI_Recv(&wc, static_cast<int>(sizeof(WorkChunk)), MPI_BYTE,
                     0, MPI_ANY_TAG, MPI_COMM_WORLD, &status);

            if (status.MPI_TAG == TAG_TERMINATE) break;

            // Seed each chunk uniquely using its starting trial index.
            double compute_start = MPI_Wtime();
            std::mt19937_64 rng(montyhall::mix_seed(options.seed, wc.start));
            std::uint64_t stay = 0, sw = 0;
            for (std::uint64_t i = 0; i < wc.count; ++i) {
                const montyhall::TrialOutcome out = montyhall::simulate_trial(rng);
                stay += static_cast<std::uint64_t>(out.stay_win);
                sw   += static_cast<std::uint64_t>(out.switch_win);
            }
            double compute_time = MPI_Wtime() - compute_start;

            WorkResult wr{stay, sw, compute_time};
            MPI_Send(&wr, static_cast<int>(sizeof(WorkResult)), MPI_BYTE,
                     0, TAG_RESULT, MPI_COMM_WORLD);
        }
    }

    return result;
}

}  // namespace

#endif  // MONTYHALL_HAS_MPI

int main(int argc, char** argv) {
    try {
#ifdef MONTYHALL_HAS_MPI
        MPI_Init(&argc, &argv);

        int rank       = 0;
        int world_size = 1;
        MPI_Comm_rank(MPI_COMM_WORLD, &rank);
        MPI_Comm_size(MPI_COMM_WORLD, &world_size);

        const montyhall::SimulationOptions options =
            montyhall::parse_args(argc, argv, "mpi");

        montyhall::SimulationResult result =
            (options.mpi_mode == "dynamic")
                ? run_dynamic(options, rank, world_size)
                : run_static(options, rank, world_size);

        if (rank == 0) {
            montyhall::print_result(result, options.csv);
        }

        MPI_Finalize();
        return 0;
#else
        (void)argc;
        (void)argv;
        std::cerr << "error: MPI support was not enabled at build time.\n";
        return 1;
#endif
    } catch (const std::exception& ex) {
#ifdef MONTYHALL_HAS_MPI
        MPI_Abort(MPI_COMM_WORLD, 1);
#endif
        std::cerr << "error: " << ex.what() << '\n';
        return 1;
    }
}
