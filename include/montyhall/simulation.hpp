#pragma once

#include <cstdint>
#include <random>

#include "montyhall/config.hpp"

namespace montyhall {

struct TrialOutcome {
    std::uint8_t prize_door = 0;
    std::uint8_t chosen_door = 0;
    std::uint8_t host_door = 0;
    bool stay_win = false;
    bool switch_win = false;
};

std::uint64_t mix_seed(std::uint64_t base_seed, std::uint64_t stream_id);
TrialOutcome simulate_trial(std::mt19937_64& rng);
SimulationResult run_sequential(const SimulationOptions& options);
SimulationResult run_openmp(const SimulationOptions& options);
SimulationResult run_mpi(const SimulationOptions& options, int rank, int world_size);
SimulationResult run_cuda_stub(const SimulationOptions& options);

}  // namespace montyhall
