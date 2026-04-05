#include <cmath>
#include <iostream>
#include <random>
#include <stdexcept>

#include "montyhall/simulation.hpp"

namespace {

void assert_true(bool condition, const char* message) {
    if (!condition) {
        throw std::runtime_error(message);
    }
}

// ---------------------------------------------------------------------------
// Existing tests (unchanged)
// ---------------------------------------------------------------------------

void test_trial_invariants() {
    std::mt19937_64 rng(20260328);
    for (int i = 0; i < 10000; ++i) {
        const montyhall::TrialOutcome outcome = montyhall::simulate_trial(rng);
        assert_true(outcome.prize_door  < 3, "Prize door out of range");
        assert_true(outcome.chosen_door < 3, "Chosen door out of range");
        assert_true(outcome.host_door   < 3, "Host door out of range");
        assert_true(outcome.host_door != outcome.prize_door,
                    "Host revealed prize door");
        assert_true(outcome.host_door != outcome.chosen_door,
                    "Host revealed chosen door");
        assert_true(outcome.stay_win != outcome.switch_win,
                    "Stay and switch wins should be complementary");
    }
}

void test_probability_convergence() {
    montyhall::SimulationOptions options;
    options.trials = 500000;
    options.seed   = 12345;

    const montyhall::SimulationResult result = montyhall::run_sequential(options);
    const double stay_rate   =
        static_cast<double>(result.stay_wins)   / static_cast<double>(result.trials);
    const double switch_rate =
        static_cast<double>(result.switch_wins) / static_cast<double>(result.trials);

    assert_true(std::abs(stay_rate   - (1.0 / 3.0)) < 0.01,
                "Stay rate outside tolerance");
    assert_true(std::abs(switch_rate - (2.0 / 3.0)) < 0.01,
                "Switch rate outside tolerance");
    assert_true(result.stay_wins + result.switch_wins == result.trials,
                "Wins should total trials");
}

// ---------------------------------------------------------------------------
// New test: mix_seed produces distinct values for distinct stream IDs.
//   Both OpenMP (chunk index) and MPI dynamic (chunk start) use mix_seed to
//   derive per-chunk RNG seeds.  Collisions would cause correlated samples.
// ---------------------------------------------------------------------------
void test_seed_mixing() {
    constexpr int N = 32;
    std::uint64_t seeds[N];
    for (int i = 0; i < N; ++i) {
        seeds[i] = montyhall::mix_seed(12345ULL, static_cast<std::uint64_t>(i));
    }
    for (int i = 0; i < N; ++i) {
        for (int j = i + 1; j < N; ++j) {
            assert_true(seeds[i] != seeds[j],
                        "mix_seed should produce distinct seeds for distinct stream IDs");
        }
    }
    // Also verify sensitivity to the base seed.
    assert_true(montyhall::mix_seed(12345ULL, 0ULL) != montyhall::mix_seed(99999ULL, 0ULL),
                "mix_seed should differ across base seeds");
}

// ---------------------------------------------------------------------------
// New test: chunk decomposition covers all trials exactly.
//   Validates the arithmetic used by both OpenMP and MPI dynamic to split
//   trials into chunks, with and without a remainder.
// ---------------------------------------------------------------------------
void test_chunk_coverage() {
    struct Case { std::uint64_t trials; std::uint64_t chunk_size; };
    const Case cases[] = {
        {1000000, 1000},   // evenly divisible
        {1000001, 1000},   // remainder of 1
        {     17,     5},  // small with remainder
        {      1,  1000},  // fewer trials than chunk size
        {   1000,  1000},  // exactly one chunk
    };

    for (const Case& c : cases) {
        const std::uint64_t num_chunks =
            (c.trials + c.chunk_size - 1) / c.chunk_size;
        std::uint64_t total_covered = 0;
        for (std::uint64_t chunk = 0; chunk < num_chunks; ++chunk) {
            const std::uint64_t start = chunk * c.chunk_size;
            const std::uint64_t count =
                (start + c.chunk_size <= c.trials)
                    ? c.chunk_size
                    : (c.trials - start);
            total_covered += count;
        }
        assert_true(total_covered == c.trials,
                    "Chunk decomposition must cover exactly all trials");
    }
}

}  // namespace

int main() {
    try {
        test_trial_invariants();
        test_probability_convergence();
        test_seed_mixing();
        test_chunk_coverage();
        std::cout << "Smoke tests passed.\n";
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "Smoke tests failed: " << ex.what() << '\n';
        return 1;
    }
}
