# Distributed Monty Hall Simulation

Monte Carlo simulation of the Monty Hall problem in four parallel computing variants:

| Implementation | Parallelism model |
|---|---|
| `sequential` | Single-threaded C++17 baseline |
| `openmp` | Shared-memory CPU (OpenMP) |
| `mpi` | Distributed-memory (MPI) |
| `cuda` | GPU (NVIDIA CUDA + cuRAND) |

All variants share the same CLI shape, output schema, and simulation logic so results can be compared fairly.

## Build Requirements

- CMake 3.20+
- C++17 compiler
- Optional: OpenMP-capable compiler, MPI toolchain, NVIDIA CUDA toolkit

### macOS Notes

Apple Clang does not include OpenMP by default; `sequential` is the primary local validation target.  OpenMP requires a separate runtime (e.g., via Homebrew's `libomp`).  CUDA requires an NVIDIA GPU environment.

## Configure and Build

```bash
cmake -S . -B build
cmake --build build

# Enable optional implementations:
cmake -S . -B build -DENABLE_OPENMP=ON -DENABLE_MPI=ON -DENABLE_CUDA=ON
cmake --build build
```

Unavailable dependencies are detected automatically and those targets are skipped.

## Run Tests

```bash
ctest --test-dir build --output-on-failure
./tests/validate_executables.sh build
```

The smoke test validates trial invariants, probability convergence, seed mixing correctness, and chunk decomposition coverage.
The executable validation script runs every available implementation and checks CSV shape, probability convergence, total-win invariants, timing output, and invalid argument handling.

## Command Line Interface

All executables support the same core options.  Implementation-specific options are accepted but silently ignored by implementations that do not use them.

### Core Options

| Flag | Default | Description |
|---|---|---|
| `--trials N` | 1000000 | Total simulation trials |
| `--seed N` | 12345 | Base RNG seed |
| `--label TEXT` | implementation name | Tag for CSV output |
| `--csv` | off | Print one CSV row instead of text |
| `--help` | — | Show usage |

### OpenMP Options

| Flag | Default | Description |
|---|---|---|
| `--threads N` | auto | Number of OpenMP threads (0 = let OMP choose) |
| `--omp-schedule TYPE` | `static` | Loop schedule: `static`, `dynamic`, or `guided` |
| `--omp-chunk-size N` | auto | Trials per scheduling unit; 0 = auto-select |
| `--omp-safe-accum` | off | Use cache-line-padded per-thread accumulators |

### CUDA Options

| Flag | Default | Description |
|---|---|---|
| `--block-size N` | 256 | GPU threads per block (rounded to power of two) |
| `--trials-per-worker N` | 1024 | Trials per GPU thread |
| `--auto-block-size` | off | Auto-tune block size via `cudaOccupancyMaxPotentialBlockSize` |

### MPI Options

| Flag | Default | Description |
|---|---|---|
| `--mpi-mode MODE` | `static` | Workload mode: `static` or `dynamic` |
| `--mpi-chunk-size N` | auto | Trials per dynamic work chunk; 0 = auto-select |

## Example Commands

### Sequential (baseline)

```bash
./build/monty_hall_sequential --trials 1000000 --seed 12345
```

### OpenMP — comparing schedule policies

```bash
# Default static schedule, 8 threads
./build/monty_hall_openmp --trials 1000000 --seed 12345 --threads 8

# Dynamic scheduling, 1000-trial chunks
./build/monty_hall_openmp --trials 1000000 --seed 12345 \
    --threads 8 --omp-schedule dynamic --omp-chunk-size 1000

# Guided scheduling
./build/monty_hall_openmp --trials 1000000 --seed 12345 \
    --threads 8 --omp-schedule guided

# Padded accumulators (false-sharing-safe path)
./build/monty_hall_openmp --trials 1000000 --seed 12345 \
    --threads 8 --omp-schedule dynamic --omp-safe-accum
```

### MPI — static vs dynamic partitioning

```bash
# Static: trials split evenly among 4 ranks upfront
mpirun -np 4 ./build/monty_hall_mpi --trials 1000000 --seed 12345 --mpi-mode static

# Dynamic: master dispatches chunks on demand (auto chunk size)
mpirun -np 4 ./build/monty_hall_mpi --trials 1000000 --seed 12345 --mpi-mode dynamic

# Dynamic with explicit chunk size
mpirun -np 4 ./build/monty_hall_mpi --trials 1000000 --seed 12345 \
    --mpi-mode dynamic --mpi-chunk-size 10000
```

### CUDA — manual vs occupancy-tuned block size

```bash
# Manual block size
./build/monty_hall_cuda --trials 10000000 --seed 12345 --block-size 256

# Occupancy-tuned block size
./build/monty_hall_cuda --trials 10000000 --seed 12345 --auto-block-size
```

## Output Format

### Human-readable

```
implementation:   openmp
label:            openmp
trials:           1000000
stay_wins:        333412
switch_wins:      666588
stay_rate:        0.333412
switch_rate:      0.666588
elapsed_seconds:  0.041230
seed:             12345
workers:          8
parallel_runtime: true
compute_seconds:  0.041230
trials_per_sec:   24254813
schedule_mode:    static
```

### CSV

```
implementation,label,trials,stay_wins,switch_wins,stay_rate,switch_rate,
elapsed_seconds,seed,workers,parallel_runtime,
compute_seconds,comm_seconds,trials_per_second,workload_mode,schedule_mode
```

Fields `compute_seconds`, `comm_seconds`, `trials_per_second`, `workload_mode`, and `schedule_mode` are new and appended after `parallel_runtime`.  Empty strings are written for fields not applicable to a given implementation.

## Benchmarking

```bash
./scripts/run_benchmarks.sh build > benchmark_results.csv

# Recommended report workflow: repeat runs, enrich metrics, and publish dashboard data
BENCHMARK_REPEATS=3 ./scripts/run_all.sh build results
```

The script exercises:
- Sequential at three trial counts (1e5, 1e6, 1e7)
- OpenMP across schedule types (`static`, `dynamic`, `guided`) × thread counts (1, 2, 4, 8), plus a false-sharing comparison
- MPI across process counts (1, 2, 4, 8) for both static and dynamic modes, plus chunk-size sweeps
- CUDA across manual block sizes (64, 128, 256, 512, 1024) and occupancy-tuned

`BENCHMARK_REPEATS` repeats every benchmark command.  Use repeats for report measurements so the analysis can report mean elapsed time and standard deviation instead of relying on a single timing sample.

`scripts/analyze_benchmarks.py` reads raw CSV and writes:

- `results/benchmark_summary.csv`
- `results/benchmark_dashboard.html`
- `dashboard/public/benchmark_summary.csv`

The summary adds accuracy error, throughput mean, elapsed-time standard deviation, speedup versus the sequential baseline, and parallel efficiency.  The generated summary is also copied into the Next.js dashboard app.

### Next.js Dashboard

```bash
cd dashboard
npm install
npm run dev
# open http://localhost:3000
```

Run `BENCHMARK_REPEATS=3 ./scripts/run_all.sh build results` before starting the dashboard so `dashboard/public/benchmark_summary.csv` exists.  If port `3000` is already in use, Next.js will offer another local port.

## Metrics for Report Analysis

| Metric | Where to find it | Use for |
|---|---|---|
| `elapsed_seconds` | All implementations | Wall-clock total; strong-scaling efficiency |
| `compute_seconds` | OpenMP, MPI, CUDA | Pure simulation work; isolates compute from overhead |
| `comm_seconds` | MPI, CUDA | MPI: collective/P2P cost; CUDA: PCIe transfer cost |
| `trials_per_second` | All implementations | Throughput comparison across implementations |
| `workload_mode` | MPI | Static vs dynamic load balance |
| `schedule_mode` | OpenMP | Scheduling policy effect |
| `workers` | All implementations | Actual parallelism degree |

### Comparing Static vs Dynamic (MPI)

Filter CSV rows by `workload_mode` and plot `elapsed_seconds` vs `workers` for strong scaling, and `comm_seconds` vs `workers` to quantify collective communication overhead.

### Comparing OpenMP Schedule Modes

Filter by `schedule_mode` and vary `workers` (from `--threads`).  Dynamic and guided schedules can outperform static when the workload is irregular; with this simulation it should be nearly uniform, so overhead differences are visible rather than load-balance benefits.

### False-Sharing Effect (OpenMP)

Compare runs with and without `--omp-safe-accum` at 4+ threads.  Lower `elapsed_seconds` with padded accumulators indicates false sharing was a bottleneck; equal times indicate the reduction clause already avoids it.

## React Demo

A small presentation demo is included in [demo/index.html](demo/index.html).

```bash
cd demo
python3 -m http.server 8000
# open http://localhost:8000
```

The page uses React from a CDN; internet access is required.

## Team Implementation Ownership

Sequential is a benchmarking baseline only.  With three team members, the assessed implementation ownership should be:

| Team member focus | Implementation | Main evidence to present |
|---|---|---|
| Shared-memory parallelism | OpenMP | Loop parallelism, thread scaling, static/dynamic/guided schedules, chunk size, false-sharing-safe accumulator path |
| Distributed-memory parallelism | MPI | SPMD static partitioning, dynamic master-worker mode, process scaling, communication overhead |
| Heterogeneous parallelism | CUDA | GPU workers, cuRAND streams, block-size tuning, shared-memory reduction, kernel time vs transfer time |

Each member should be able to explain their source file, parallel model, optimization choices, benchmark result, limitation, and one future improvement.

## Report Checklist

For the highest rubric bands, include:

- title and abstract that state the Monty Hall Monte Carlo problem, implementation models, hardware context, and measurement method
- research questions covering probability convergence, speedup, scaling, and overhead
- hardware/software environment: CPU, cores, RAM, GPU, CUDA version, MPI version, compiler, operating system
- correctness evidence: stay rate near `1/3`, switch rate near `2/3`, and `stay_wins + switch_wins == trials`
- performance metrics: elapsed time, compute time, communication or transfer time, throughput, speedup, efficiency, and standard deviation across repeats
- charts from the Next.js dashboard or `results/benchmark_dashboard.html`
- discussion comparing OpenMP schedules, MPI static vs dynamic modes, and CUDA block sizes
- limitations such as Monte Carlo variance, hardware availability, MPI dispatcher overhead, and CPU/GPU RNG differences
- future improvements such as larger cluster tests, confidence intervals, OpenCL, and deeper CUDA profiling
