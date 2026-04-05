#pragma once

#include "montyhall/config.hpp"

namespace montyhall {

double win_rate(std::uint64_t wins, std::uint64_t trials);
void print_result(const SimulationResult& result, bool csv);

}  // namespace montyhall
