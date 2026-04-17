cmake_minimum_required(VERSION 3.20)

project(distributed_monty_hall VERSION 1.0.0 LANGUAGES CXX)

include(CheckLanguage)
include(CTest)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

option(ENABLE_OPENMP "Build the OpenMP implementation when available" ON)
option(ENABLE_MPI "Build the MPI implementation when available" ON)
option(ENABLE_CUDA "Build the CUDA implementation when available" ON)

add_library(montyhall_common
    src/common/cli.cpp
    src/common/reporting.cpp
    src/common/simulation.cpp
)

target_include_directories(montyhall_common
    PUBLIC
        ${CMAKE_CURRENT_SOURCE_DIR}/include
)

target_compile_features(montyhall_common PUBLIC cxx_std_17)

add_executable(monty_hall_sequential src/sequential/main.cpp)
target_link_libraries(monty_hall_sequential PRIVATE montyhall_common)

add_executable(monty_hall_smoke_test tests/smoke_test.cpp)
target_link_libraries(monty_hall_smoke_test PRIVATE montyhall_common)

if(BUILD_TESTING)
    add_test(NAME monty_hall_smoke_test COMMAND monty_hall_smoke_test)
endif()

if(ENABLE_OPENMP)
    find_package(OpenMP QUIET COMPONENTS CXX)
    if(OpenMP_CXX_FOUND)
        add_executable(monty_hall_openmp src/openmp/main.cpp)
        target_link_libraries(monty_hall_openmp PRIVATE montyhall_common OpenMP::OpenMP_CXX)
        if(MSVC)
            target_compile_options(monty_hall_openmp PRIVATE /openmp:llvm)
        endif()
        target_compile_definitions(monty_hall_openmp PRIVATE MONTYHALL_HAS_OPENMP=1)
    else()
        message(STATUS "OpenMP not found: monty_hall_openmp target will not be built.")
    endif()
endif()

if(ENABLE_MPI)
    find_package(MPI QUIET COMPONENTS CXX)
    if(MPI_CXX_FOUND)
        add_executable(monty_hall_mpi src/mpi/main.cpp)
        target_link_libraries(monty_hall_mpi PRIVATE montyhall_common MPI::MPI_CXX)
        target_compile_definitions(monty_hall_mpi PRIVATE MONTYHALL_HAS_MPI=1)
    else()
        message(STATUS "MPI not found: monty_hall_mpi target will not be built.")
    endif()
endif()

if(ENABLE_CUDA)
    check_language(CUDA)
    if(CMAKE_CUDA_COMPILER)
        enable_language(CUDA)
        add_executable(monty_hall_cuda
            src/cuda/main.cu
        )
        target_include_directories(monty_hall_cuda PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/include)
        target_link_libraries(monty_hall_cuda PRIVATE montyhall_common)
        target_compile_features(monty_hall_cuda PRIVATE cxx_std_17)
        set_target_properties(monty_hall_cuda PROPERTIES
            CUDA_STANDARD 17
            CUDA_STANDARD_REQUIRED ON
            CUDA_SEPARABLE_COMPILATION ON
        )
    else()
        message(STATUS "CUDA compiler not found: monty_hall_cuda target will not be built.")
    endif()
endif()
