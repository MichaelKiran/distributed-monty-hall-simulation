#pragma once

#include <string>

#include "montyhall/config.hpp"

namespace montyhall {

SimulationOptions parse_args(int argc, char** argv, const std::string& implementation_name);
void print_usage(const std::string& executable_name, const std::string& implementation_name);

}  // namespace montyhall
