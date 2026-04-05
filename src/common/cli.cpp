#include "montyhall/cli.hpp"

#include <cstdlib>
#include <iostream>
#include <stdexcept>

namespace montyhall {
namespace {

std::uint64_t parse_u64(const char* value, const std::string& flag_name) {
    try {
        return static_cast<std::uint64_t>(std::stoull(value));
    } catch (const std::exception&) {
        throw std::runtime_error("Invalid numeric value for " + flag_name + ": " + value);
    }
}

int parse_int(const char* value, const std::string& flag_name) {
    try {
        return std::stoi(value);
    } catch (const std::exception&) {
        throw std::runtime_error("Invalid integer value for " + flag_name + ": " + value);
    }
}

}  // namespace

SimulationOptions parse_args(int argc, char** argv, const std::string& implementation_name) {
    SimulationOptions options;
    options.label = implementation_name;

    for (int i = 1; i < argc; ++i) {
        const std::string arg = argv[i];

        if (arg == "--help" || arg == "-h") {
            print_usage(argv[0], implementation_name);
            std::exit(0);
        }
        if (arg == "--csv") {
            options.csv = true;
            continue;
        }
        if (arg == "--trials" && i + 1 < argc) {
            options.trials = parse_u64(argv[++i], "--trials");
            continue;
        }
        if (arg == "--seed" && i + 1 < argc) {
            options.seed = parse_u64(argv[++i], "--seed");
            continue;
        }
        if (arg == "--label" && i + 1 < argc) {
            options.label = argv[++i];
            continue;
        }

        // --- OpenMP flags ---
        if (arg == "--threads" && i + 1 < argc) {
            options.threads = parse_int(argv[++i], "--threads");
            continue;
        }
        if (arg == "--omp-schedule" && i + 1 < argc) {
            options.omp_schedule = argv[++i];
            if (options.omp_schedule != "static" &&
                options.omp_schedule != "dynamic" &&
                options.omp_schedule != "guided") {
                throw std::runtime_error("--omp-schedule must be static, dynamic, or guided");
            }
            continue;
        }
        if (arg == "--omp-chunk-size" && i + 1 < argc) {
            options.omp_chunk_size = parse_int(argv[++i], "--omp-chunk-size");
            continue;
        }
        if (arg == "--omp-safe-accum") {
            options.omp_safe_accum = true;
            continue;
        }

        // --- CUDA flags ---
        if (arg == "--block-size" && i + 1 < argc) {
            options.block_size = parse_int(argv[++i], "--block-size");
            continue;
        }
        if (arg == "--trials-per-worker" && i + 1 < argc) {
            options.trials_per_worker = parse_int(argv[++i], "--trials-per-worker");
            continue;
        }
        if (arg == "--auto-block-size") {
            options.auto_block_size = true;
            continue;
        }

        // --- MPI flags ---
        if (arg == "--mpi-mode" && i + 1 < argc) {
            options.mpi_mode = argv[++i];
            if (options.mpi_mode != "static" && options.mpi_mode != "dynamic") {
                throw std::runtime_error("--mpi-mode must be static or dynamic");
            }
            continue;
        }
        if (arg == "--mpi-chunk-size" && i + 1 < argc) {
            options.mpi_chunk_size = parse_u64(argv[++i], "--mpi-chunk-size");
            continue;
        }

        throw std::runtime_error("Unknown or incomplete argument: " + arg);
    }

    if (options.trials == 0) {
        throw std::runtime_error("--trials must be greater than zero");
    }
    if (options.threads < 0) {
        throw std::runtime_error("--threads must be zero or greater");
    }
    if (options.block_size <= 0) {
        throw std::runtime_error("--block-size must be greater than zero");
    }
    if (options.trials_per_worker <= 0) {
        throw std::runtime_error("--trials-per-worker must be greater than zero");
    }
    if (options.omp_chunk_size < 0) {
        throw std::runtime_error("--omp-chunk-size must be zero or greater");
    }

    return options;
}

void print_usage(const std::string& executable_name, const std::string& implementation_name) {
    std::cout
        << "Usage: " << executable_name << " [options]\n"
        << "Implementation: " << implementation_name << "\n\n"
        << "Core options:\n"
        << "  --trials N              Total number of trials (default: 1000000)\n"
        << "  --seed N                Base RNG seed (default: 12345)\n"
        << "  --label TEXT            Optional run label in output\n"
        << "  --csv                   Print one CSV row instead of text\n"
        << "  --help, -h              Show this help message\n\n"
        << "OpenMP options:\n"
        << "  --threads N             Requested CPU threads (default: auto)\n"
        << "  --omp-schedule TYPE     Loop schedule: static|dynamic|guided (default: static)\n"
        << "  --omp-chunk-size N      Trials per schedule unit; 0=auto (default: 0)\n"
        << "  --omp-safe-accum        Use padded per-thread accumulators (reduces false sharing)\n\n"
        << "CUDA options:\n"
        << "  --block-size N          Threads per block (default: 256)\n"
        << "  --trials-per-worker N   Trials per GPU thread (default: 1024)\n"
        << "  --auto-block-size       Auto-tune block size via occupancy API\n\n"
        << "MPI options:\n"
        << "  --mpi-mode MODE         Workload mode: static|dynamic (default: static)\n"
        << "  --mpi-chunk-size N      Trials per dynamic chunk; 0=auto (default: 0)\n";
}

}  // namespace montyhall
