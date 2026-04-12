#include "montyhall/simulation.hpp"

#include <algorithm>
#include <array>
#include <stdexcept>
#include <vector>

#include "montyhall/timer.hpp"

namespace montyhall {
namespace {

SimulationResult make_result(const SimulationOptions& options, const std::string& implementation_name) {
    SimulationResult result;
    result.implementation = implementation_name;
    result.label = options.label.empty() ? implementation_name : options.label;
    result.trials = options.trials;
    result.seed = options.seed;
    return result;
}

std::uint64_t run_local_trials(std::uint64_t trials, std::uint64_t seed, std::uint64_t& stay_wins, std::uint64_t& switch_wins) {
    std::mt19937_64 rng(seed);
    for (std::uint64_t i = 0; i < trials; ++i) {
        const TrialOutcome outcome = simulate_trial(rng);
        stay_wins += static_cast<std::uint64_t>(outcome.stay_win);
        switch_wins += static_cast<std::uint64_t>(outcome.switch_win);
    }
    return trials;
}

}  // namespace

std::uint64_t mix_seed(std::uint64_t base_seed, std::uint64_t stream_id) {
    std::uint64_t z = base_seed + 0x9e3779b97f4a7c15ULL + (stream_id << 6U) + (stream_id >> 2U);
    z ^= z >> 30U;
    z *= 0xbf58476d1ce4e5b9ULL;
    z ^= z >> 27U;
    z *= 0x94d049bb133111ebULL;
    z ^= z >> 31U;
    return z;
}

TrialOutcome simulate_trial(std::mt19937_64& rng) {
    std::uniform_int_distribution<int> door_dist(0, 2);

    TrialOutcome outcome;
    outcome.prize_door = static_cast<std::uint8_t>(door_dist(rng));
    outcome.chosen_door = static_cast<std::uint8_t>(door_dist(rng));

    std::array<std::uint8_t, 2> candidates{};
    int candidate_count = 0;
    for (std::uint8_t door = 0; door < 3; ++door) {
        if (door != outcome.prize_door && door != outcome.chosen_door) {
            candidates[candidate_count++] = door;
        }
    }

    if (candidate_count == 0) {
        throw std::runtime_error("Host reveal candidates unexpectedly empty");
    }

    if (candidate_count == 1) {
        outcome.host_door = candidates[0];
    } else {
        std::uniform_int_distribution<int> host_dist(0, candidate_count - 1);
        outcome.host_door = candidates[host_dist(rng)];
    }

    outcome.stay_win = outcome.chosen_door == outcome.prize_door;
    outcome.switch_win = !outcome.stay_win;
    return outcome;
}

SimulationResult run_sequential(const SimulationOptions& options) {
    SimulationResult result = make_result(options, "sequential");
    result.workers = 1;

    ScopedTimer timer;
    run_local_trials(options.trials, options.seed, result.stay_wins, result.switch_wins);
    result.elapsed_seconds = timer.elapsed_seconds();
    result.compute_seconds = result.elapsed_seconds;
    result.trials_per_second =
        result.elapsed_seconds > 0.0
            ? static_cast<double>(options.trials) / result.elapsed_seconds
            : 0.0;
    return result;
}

SimulationResult run_openmp(const SimulationOptions& options) {
    return run_sequential(options);
}

SimulationResult run_mpi(const SimulationOptions& options, int rank, int world_size) {
    SimulationResult result = make_result(options, "mpi");
    result.workers = static_cast<std::uint64_t>(std::max(world_size, 1));
    result.used_parallel_runtime = world_size > 1;

    const std::uint64_t base_trials = options.trials / static_cast<std::uint64_t>(world_size);
    const std::uint64_t remainder = options.trials % static_cast<std::uint64_t>(world_size);
    const std::uint64_t local_trials = base_trials + (static_cast<std::uint64_t>(rank) < remainder ? 1ULL : 0ULL);

    ScopedTimer timer;
    run_local_trials(local_trials, mix_seed(options.seed, static_cast<std::uint64_t>(rank)), result.stay_wins, result.switch_wins);
    result.elapsed_seconds = timer.elapsed_seconds();
    return result;
}

SimulationResult run_cuda_stub(const SimulationOptions& options) {
    SimulationResult result = make_result(options, "cuda");
    result.workers = static_cast<std::uint64_t>(
        (options.trials + static_cast<std::uint64_t>(options.trials_per_worker) - 1ULL) /
        static_cast<std::uint64_t>(options.trials_per_worker));
    result.used_parallel_runtime = true;
    return result;
}

}  // namespace montyhall
