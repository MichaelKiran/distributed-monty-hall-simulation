#!/usr/bin/env bash
# run_benchmarks.sh <build-dir>
#
# Produces a CSV of benchmark results across all available implementations.
# Pipe to a file for analysis:
#   ./scripts/run_benchmarks.sh build > benchmark_results.csv
#
# Repeat every benchmark command:
#   BENCHMARK_REPEATS=3 ./scripts/run_benchmarks.sh build > benchmark_results.csv
#
# Extended CSV columns:
#   implementation, label, trials, stay_wins, switch_wins, stay_rate,
#   switch_rate, elapsed_seconds, seed, workers, parallel_runtime,
#   compute_seconds, comm_seconds, trials_per_second, workload_mode,
#   schedule_mode

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <build-dir>" >&2
  exit 1
fi

BUILD_DIR="$1"
SEED=12345
TRIALS=(100000 1000000 10000000)
BENCHMARK_REPEATS="${BENCHMARK_REPEATS:-1}"

run_repeated() {
  local repeat
  for ((repeat = 1; repeat <= BENCHMARK_REPEATS; repeat += 1)); do
    "$@"
  done
}

echo "implementation,label,trials,stay_wins,switch_wins,stay_rate,switch_rate,elapsed_seconds,seed,workers,parallel_runtime,compute_seconds,comm_seconds,trials_per_second,workload_mode,schedule_mode"

# ---------------------------------------------------------------------------
# Sequential baseline
# ---------------------------------------------------------------------------
for N in "${TRIALS[@]}"; do
  run_repeated "${BUILD_DIR}/monty_hall_sequential" --trials "${N}" --seed "${SEED}" --csv
done

# ---------------------------------------------------------------------------
# OpenMP: schedule policies × thread counts
# ---------------------------------------------------------------------------
if [[ -x "${BUILD_DIR}/monty_hall_openmp" ]]; then
  for N in "${TRIALS[@]}"; do
    for SCHED in static dynamic guided; do
      for T in 1 2 4 8; do
        run_repeated "${BUILD_DIR}/monty_hall_openmp" \
          --trials "${N}" --seed "${SEED}" \
          --threads "${T}" --omp-schedule "${SCHED}" \
          --csv
      done
    done
  done

  # False-sharing comparison: standard vs padded accumulators (8 threads).
  for N in "${TRIALS[@]}"; do
    for SCHED in static dynamic; do
      run_repeated "${BUILD_DIR}/monty_hall_openmp" \
        --trials "${N}" --seed "${SEED}" \
        --threads 8 --omp-schedule "${SCHED}" \
        --omp-safe-accum --label "openmp-safe-${SCHED}" \
        --csv
    done
  done
fi

# ---------------------------------------------------------------------------
# MPI: static vs dynamic, varying process counts and chunk sizes
# (requires mpirun in PATH)
# ---------------------------------------------------------------------------
if [[ -x "${BUILD_DIR}/monty_hall_mpi" ]] && command -v mpirun &>/dev/null; then
  for N in "${TRIALS[@]}"; do
    for NP in 1 2 4 8; do
      # Static partitioning
      run_repeated mpirun -np "${NP}" "${BUILD_DIR}/monty_hall_mpi" \
        --trials "${N}" --seed "${SEED}" \
        --mpi-mode static \
        --label "mpi-static-np${NP}" \
        --csv

      # Dynamic load balancing (auto chunk size)
      run_repeated mpirun -np "${NP}" "${BUILD_DIR}/monty_hall_mpi" \
        --trials "${N}" --seed "${SEED}" \
        --mpi-mode dynamic \
        --label "mpi-dynamic-np${NP}" \
        --csv
    done

    # Dynamic with explicit chunk sizes (fixed process count = 4)
    for CHUNK in 1000 10000 100000; do
      run_repeated mpirun -np 4 "${BUILD_DIR}/monty_hall_mpi" \
        --trials "${N}" --seed "${SEED}" \
        --mpi-mode dynamic --mpi-chunk-size "${CHUNK}" \
        --label "mpi-dynamic-chunk${CHUNK}" \
        --csv
    done
  done
fi

# ---------------------------------------------------------------------------
# CUDA: manual block sizes vs occupancy-tuned
# ---------------------------------------------------------------------------
if [[ -x "${BUILD_DIR}/monty_hall_cuda" ]]; then
  for N in "${TRIALS[@]}"; do
    # Manual block sizes
    for BS in 64 128 256 512 1024; do
      run_repeated "${BUILD_DIR}/monty_hall_cuda" \
        --trials "${N}" --seed "${SEED}" \
        --block-size "${BS}" \
        --label "cuda-bs${BS}" \
        --csv
    done

    # Occupancy-tuned block size
    run_repeated "${BUILD_DIR}/monty_hall_cuda" \
      --trials "${N}" --seed "${SEED}" \
      --auto-block-size \
      --label "cuda-auto-bs" \
      --csv
  done
fi
