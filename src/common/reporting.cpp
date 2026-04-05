#include "montyhall/reporting.hpp"

#include <iomanip>
#include <iostream>

namespace montyhall {

double win_rate(std::uint64_t wins, std::uint64_t trials) {
    return trials == 0 ? 0.0 : static_cast<double>(wins) / static_cast<double>(trials);
}

void print_result(const SimulationResult& result, bool csv) {
    const double stay_rate   = win_rate(result.stay_wins,   result.trials);
    const double switch_rate = win_rate(result.switch_wins, result.trials);

    if (csv) {
        // Extended CSV: original 11 columns + 5 new columns.
        // Header (printed by the benchmark script, not here) should be:
        //   implementation,label,trials,stay_wins,switch_wins,stay_rate,switch_rate,
        //   elapsed_seconds,seed,workers,parallel_runtime,
        //   compute_seconds,comm_seconds,trials_per_second,workload_mode,schedule_mode
        std::cout
            << result.implementation << ','
            << result.label << ','
            << result.trials << ','
            << result.stay_wins << ','
            << result.switch_wins << ','
            << std::fixed << std::setprecision(8)
            << stay_rate << ','
            << switch_rate << ','
            << result.elapsed_seconds << ','
            << result.seed << ','
            << result.workers << ','
            << (result.used_parallel_runtime ? "true" : "false") << ','
            << result.compute_seconds << ','
            << result.comm_seconds << ','
            << result.trials_per_second << ','
            << result.workload_mode << ','
            << result.schedule_mode << '\n';
        return;
    }

    std::cout << std::fixed << std::setprecision(6);
    std::cout << "implementation:   " << result.implementation << '\n';
    std::cout << "label:            " << result.label << '\n';
    std::cout << "trials:           " << result.trials << '\n';
    std::cout << "stay_wins:        " << result.stay_wins << '\n';
    std::cout << "switch_wins:      " << result.switch_wins << '\n';
    std::cout << "stay_rate:        " << stay_rate << '\n';
    std::cout << "switch_rate:      " << switch_rate << '\n';
    std::cout << "elapsed_seconds:  " << result.elapsed_seconds << '\n';
    std::cout << "seed:             " << result.seed << '\n';
    std::cout << "workers:          " << result.workers << '\n';
    std::cout << "parallel_runtime: " << (result.used_parallel_runtime ? "true" : "false") << '\n';
    if (result.compute_seconds > 0.0) {
        std::cout << "compute_seconds:  " << result.compute_seconds << '\n';
    }
    if (result.comm_seconds > 0.0) {
        std::cout << "comm_seconds:     " << result.comm_seconds << '\n';
    }
    if (result.trials_per_second > 0.0) {
        std::cout << "trials_per_sec:   " << std::fixed << std::setprecision(0)
                  << result.trials_per_second << '\n';
    }
    if (!result.workload_mode.empty()) {
        std::cout << "workload_mode:    " << result.workload_mode << '\n';
    }
    if (!result.schedule_mode.empty()) {
        std::cout << "schedule_mode:    " << result.schedule_mode << '\n';
    }
}

}  // namespace montyhall
