#!/usr/bin/env bash
# validate_executables.sh <build-dir>
#
# Runs correctness checks against every implementation executable available in
# the build directory. Sequential is treated as the baseline only.

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <build-dir>" >&2
  exit 1
fi

BUILD_DIR="$1"
TRIALS="${VALIDATION_TRIALS:-200000}"
SEED="${VALIDATION_SEED:-12345}"

check_csv_row() {
  local name="$1"
  local row="$2"

  python3 - "$name" "$row" <<'PY'
import csv
import math
import sys

name = sys.argv[1]
row_text = sys.argv[2]
header = [
    "implementation", "label", "trials", "stay_wins", "switch_wins",
    "stay_rate", "switch_rate", "elapsed_seconds", "seed", "workers",
    "parallel_runtime", "compute_seconds", "comm_seconds",
    "trials_per_second", "workload_mode", "schedule_mode",
]
rows = list(csv.DictReader([",".join(header), row_text]))
if len(rows) != 1:
    raise SystemExit(f"{name}: expected one CSV row")
row = rows[0]
trials = int(row["trials"])
stay = int(row["stay_wins"])
switch = int(row["switch_wins"])
stay_rate = float(row["stay_rate"])
switch_rate = float(row["switch_rate"])

if stay + switch != trials:
    raise SystemExit(f"{name}: wins do not add to trials")
if abs(stay_rate - (1.0 / 3.0)) > 0.02:
    raise SystemExit(f"{name}: stay rate outside tolerance: {stay_rate}")
if abs(switch_rate - (2.0 / 3.0)) > 0.02:
    raise SystemExit(f"{name}: switch rate outside tolerance: {switch_rate}")
if float(row["elapsed_seconds"]) <= 0.0:
    raise SystemExit(f"{name}: elapsed_seconds must be positive")
PY
}

run_and_check() {
  local name="$1"
  shift
  echo "validating ${name}" >&2
  local row
  row="$("$@" --trials "${TRIALS}" --seed "${SEED}" --csv)"
  check_csv_row "${name}" "${row}"
}

run_and_check "sequential baseline" "${BUILD_DIR}/monty_hall_sequential"

if [[ -x "${BUILD_DIR}/monty_hall_openmp" ]]; then
  run_and_check "openmp static" "${BUILD_DIR}/monty_hall_openmp" --threads 2 --omp-schedule static
  run_and_check "openmp dynamic" "${BUILD_DIR}/monty_hall_openmp" --threads 2 --omp-schedule dynamic --omp-chunk-size 1000
fi

if [[ -x "${BUILD_DIR}/monty_hall_mpi" ]] && command -v mpirun >/dev/null 2>&1; then
  run_and_check "mpi static" mpirun -np 2 "${BUILD_DIR}/monty_hall_mpi" --mpi-mode static
  run_and_check "mpi dynamic" mpirun -np 2 "${BUILD_DIR}/monty_hall_mpi" --mpi-mode dynamic --mpi-chunk-size 5000
fi

if [[ -x "${BUILD_DIR}/monty_hall_cuda" ]]; then
  run_and_check "cuda" "${BUILD_DIR}/monty_hall_cuda" --block-size 128 --trials-per-worker 512
fi

if "${BUILD_DIR}/monty_hall_sequential" --trials 0 >/tmp/montyhall_invalid.out 2>&1; then
  echo "invalid --trials 0 should fail" >&2
  exit 1
fi

echo "Executable validation passed."
