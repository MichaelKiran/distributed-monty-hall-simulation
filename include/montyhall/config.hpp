#pragma once

#include <cstdint>
#include <string>

namespace montyhall {

struct SimulationOptions {
    // --- core ---
    std::uint64_t trials = 1000000;
    std::uint64_t seed = 12345;
    bool csv = false;
    std::string label;

    // --- OpenMP ---
    int threads = 0;                      // 0 = let OMP choose
    std::string omp_schedule = "static";  // "static" | "dynamic" | "guided"
    int omp_chunk_size = 0;               // trials per scheduling unit; 0 = auto
    bool omp_safe_accum = false;          // use cache-line-padded per-thread accumulators

    // --- CUDA ---
    int block_size = 256;          // threads per block; used unless auto_block_size
    int trials_per_worker = 1024;  // trials per GPU thread
    bool auto_block_size = false;  // derive block size via cudaOccupancyMaxPotentialBlockSize

    // --- MPI ---
    std::string mpi_mode = "static";   // "static" | "dynamic"
    std::uint64_t mpi_chunk_size = 0;  // trials per dynamic work chunk; 0 = auto
};

struct SimulationResult {
    // --- core ---
    std::string implementation;
    std::string label;
    std::uint64_t trials = 0;
    std::uint64_t stay_wins = 0;
    std::uint64_t switch_wins = 0;
    double elapsed_seconds = 0.0;
    std::uint64_t seed = 0;
    std::uint64_t workers = 1;
    bool used_parallel_runtime = false;

    // --- extended performance metrics ---
    double compute_seconds = 0.0;    // time spent in simulation loops only
    double comm_seconds = 0.0;       // time in MPI collectives or device transfers
    double trials_per_second = 0.0;  // total throughput

    // --- mode labels for CSV comparison ---
    std::string workload_mode;  // "static" | "dynamic" | ""
    std::string schedule_mode;  // "static" | "dynamic" | "guided" | ""
};

}  // namespace montyhall
