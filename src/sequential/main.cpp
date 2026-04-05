#include <exception>
#include <iostream>

#include "montyhall/cli.hpp"
#include "montyhall/reporting.hpp"
#include "montyhall/simulation.hpp"

int main(int argc, char** argv) {
    try {
        const montyhall::SimulationOptions options = montyhall::parse_args(argc, argv, "sequential");
        const montyhall::SimulationResult result = montyhall::run_sequential(options);
        montyhall::print_result(result, options.csv);
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "error: " << ex.what() << '\n';
        return 1;
    }
}
