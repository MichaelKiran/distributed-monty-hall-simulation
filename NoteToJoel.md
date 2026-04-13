Do this before final submission/presentation:

BENCHMARK_REPEATS=5 ./scripts/run_benchmarks.sh build > results/benchmark_results.csv
python3 scripts/analyze_benchmarks.py results/benchmark_results.csv results

Then each member should explain:
Member	Must Explain
OpenMP	schedule types, chunking, reductions, false-sharing-safe accumulator
MPI	    static vs dynamic partitioning, master-worker design, communication overhead
CUDA	block size, occupancy tuning, cuRAND streams, shared-memory reduction

Windows benchmark command for Joel:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run_release_modes.ps1
```

What this does:

1. Starts Windows PowerShell.
2. Uses `-ExecutionPolicy Bypass` so this local `.ps1` file can run even if Windows normally blocks PowerShell scripts.
3. Runs `scripts\run_release_modes.ps1`.
4. Executes the compiled Release executables for sequential, OpenMP, MPI, and CUDA.
5. Collects raw CSV benchmark output into `results\benchmark_results.csv`.
6. Runs `python scripts\analyze_benchmarks.py`.
7. Generates `results\benchmark_summary.csv`.
8. Updates `dashboard\public\benchmark_summary.csv`, which is the file used by the Next.js dashboard.

For better report-quality results, run the repeat benchmark:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run_release_modes.ps1 -Repeats 5
```

This runs each benchmark mode 5 times. The analyzer will group matching runs and calculate:

- `repeat_count`
- `elapsed_mean`
- `elapsed_stdev`
- `trials_per_second_mean`
- `speedup_vs_sequential`
- `efficiency`

If there is enough time, use 10 repeats:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\run_release_modes.ps1 -Repeats 10
```

Use 5 repeats as the practical minimum for the report. Use 10 repeats only if the full benchmark finishes in a reasonable amount of time.

After running the benchmark, start the dashboard:

```powershell
cd dashboard
npm install
npm run dev
```

Open the local URL shown by Next.js, usually:

```text
http://localhost:3000
```

If port 3000 is already used, Next.js will show another port such as `http://localhost:3001`.

---

# Appendix 3 Aligned Report Draft

Use this section as the main reference for writing the final report. It follows the Appendix 3 report schema:

1. Title and Abstract
2. Results / Performance Measurement
3. Discussion and Conclusion
4. Organization
5. Spelling, Grammar, and Writing Mechanics

The report can still include implementation details, but those details should support the Results and Discussion sections instead of becoming unrelated code explanation.

## Suggested Report Structure

Use this structure:

1. Title and Abstract
2. Introduction and Project Background
3. System and Implementation Overview
   - 3.1 Sequential Baseline
   - 3.2 OpenMP Implementation
   - 3.3 MPI Implementation
   - 3.4 CUDA Implementation
   - 3.5 Benchmark and Dashboard Pipeline
4. Results and Performance Measurement
   - 4.1 Accuracy Results
   - 4.2 Throughput Comparison
   - 4.3 Speedup Comparison
   - 4.4 Efficiency Comparison
   - 4.5 Implementation-Specific Observations
5. Discussion and Conclusion
   - 5.1 Interpretation of Results
   - 5.2 Limitations
   - 5.3 Future Improvements
   - 5.4 Conclusion
6. References
7. Appendix

## 1. Title and Abstract

### Title

Use this title:

**Distributed Monty Hall Simulation Using OpenMP, MPI, and CUDA**

### Abstract

Use or adapt this paragraph:

This project evaluates three parallel programming models using a Monte Carlo simulation of the Monty Hall problem. A sequential C++ implementation is used as the baseline, while OpenMP, MPI, and CUDA are implemented as shared-memory, distributed-memory, and heterogeneous GPU solutions respectively. The program measures correctness and performance using stay win rate, switch win rate, elapsed time, throughput, speedup, efficiency, and communication or transfer overhead. The results show that all implementations converge toward the theoretical Monty Hall probabilities of approximately 1/3 for staying and 2/3 for switching. The benchmark results also show how each parallel model behaves differently depending on scheduling policy, process distribution, communication overhead, GPU block size, and memory transfer cost.

### What to include as screenshots

Add one screenshot of the dashboard Overview tab after the abstract or after the introduction. This gives the reader an immediate view of the benchmark output and visualization.

## 2. Introduction and Project Background

Use or adapt these paragraphs:

The Monty Hall problem is a probability puzzle based on a game show scenario with three doors. One door hides a prize, while the other two doors do not. The player first chooses one door. The host, who knows where the prize is located, then opens one of the remaining doors that does not contain the prize. The player can either stay with the original choice or switch to the other unopened door. The theoretical probability of winning by staying is 1/3, while the probability of winning by switching is 2/3.

Monte Carlo simulation is suitable for this problem because each trial is independent. A large number of trials can be executed and the final win rates can be compared against the theoretical probabilities. This independence also makes the problem suitable for parallel programming because the total work can be divided across CPU threads, MPI processes, or GPU workers with minimal dependency between trials.

The objective of this project is to implement and compare multiple parallel versions of the same simulation. The sequential implementation is used only as a baseline for correctness and speedup calculation. The assessed implementations are OpenMP, MPI, and CUDA. Each implementation is evaluated using accuracy, throughput, elapsed time, speedup, efficiency, and implementation-specific metrics such as MPI communication time and CUDA transfer time.

### Formulas to include

Use these formulas in the report:

```text
stay_rate = stay_wins / total_trials

switch_rate = switch_wins / total_trials

speedup = sequential_elapsed_time / parallel_elapsed_time

efficiency = speedup / number_of_workers

stay_error = abs(stay_rate - 1/3)

switch_error = abs(switch_rate - 2/3)
```

## 3. System and Implementation Overview

Use or adapt this introduction:

The system is organized as a benchmark pipeline. First, each implementation executable runs the Monty Hall simulation and outputs raw CSV results. Next, the analysis script aggregates the raw benchmark results and calculates additional metrics such as mean elapsed time, standard deviation, throughput, speedup, efficiency, and probability error. Finally, the generated summary CSV is loaded by the Next.js dashboard to visualize the results.

The overall data flow is:

```text
Simulation executables
    -> raw benchmark_results.csv
    -> scripts/analyze_benchmarks.py
    -> dashboard/public/benchmark_summary.csv
    -> Next.js benchmark dashboard
```

### Screenshot instructions

Include screenshots of:

1. The terminal after running the benchmark command.
2. The generated `dashboard/public/benchmark_summary.csv`.
3. The dashboard Overview tab.
4. The dashboard Table tab.

## 3.1 Sequential Baseline

Use or adapt this paragraph:

The sequential implementation is used as the baseline for the project. It executes all trials in a single thread and records the elapsed time, number of trials, stay wins, switch wins, and throughput. The sequential runtime is important because speedup for OpenMP, MPI, and CUDA is calculated relative to the sequential elapsed time for the same trial count. No team member is assigned to sequential as an assessed implementation because it is only used as the reference point.

Code segment to include:

```cpp
int main(int argc, char** argv) {
    try {
        const montyhall::SimulationOptions options =
            montyhall::parse_args(argc, argv, "sequential");
        const montyhall::SimulationResult result =
            montyhall::run_sequential(options);
        montyhall::print_result(result, options.csv);
        return 0;
    } catch (const std::exception& ex) {
        std::cerr << "error: " << ex.what() << '\n';
        return 1;
    }
}
```

Source file to cite: `src/sequential/main.cpp`

## 3.2 Shared Simulation Logic

Use or adapt this paragraph:

All implementations are based on the same Monty Hall logic. Each trial randomly selects the prize door and the player's initial chosen door. The host then reveals a door that is neither the prize door nor the chosen door. After the reveal, the stay strategy wins only when the original chosen door is the prize door. The switch strategy wins in the complementary case. Therefore, for every valid trial, exactly one of the two strategies wins.

Code segment to include:

```cpp
outcome.prize_door = static_cast<std::uint8_t>(door_dist(rng));
outcome.chosen_door = static_cast<std::uint8_t>(door_dist(rng));

for (std::uint8_t door = 0; door < 3; ++door) {
    if (door != outcome.prize_door && door != outcome.chosen_door) {
        candidates[candidate_count++] = door;
    }
}

outcome.stay_win = outcome.chosen_door == outcome.prize_door;
outcome.switch_win = !outcome.stay_win;
```

Source file to cite: `src/common/simulation.cpp`

Explain this after the code:

This logic ensures that the host does not reveal the prize door or the player's selected door. It also ensures that stay and switch wins are complementary, which means the total number of stay wins and switch wins should equal the total number of trials. This property is used as a correctness check in the validation tests.

## 3.3 OpenMP Implementation

Use or adapt these paragraphs:

The OpenMP implementation represents shared-memory parallelism. It divides the total number of simulation trials into chunks and distributes those chunks across CPU threads. Each thread processes its assigned chunks independently using a local random number generator stream. The results from all threads are then combined to produce the total number of stay wins and switch wins.

The implementation supports different OpenMP scheduling policies, including static, dynamic, and guided scheduling. Static scheduling assigns work predictably, while dynamic and guided scheduling can help balance work when execution time varies between chunks. The benchmark compares these scheduling modes to show how scheduling affects throughput and speedup.

The OpenMP version uses a reduction clause for safe accumulation of win counts. This prevents data races when multiple threads update the total stay and switch counters. The implementation also includes a false-sharing-safe accumulator path, where each thread writes to a cache-line-aligned counter. This is included to show an optimization technique that reduces cache contention between threads.

Code segment to include for the reduction path:

```cpp
#pragma omp parallel for schedule(runtime) \
        reduction(+:stay_total) reduction(+:switch_total)
for (std::int64_t c = 0; c < num_chunks; ++c) {
    const std::uint64_t start =
        static_cast<std::uint64_t>(c) * trials_per_chunk;
    const std::uint64_t count =
        std::min(trials_per_chunk, options.trials - start);

    std::mt19937_64 rng(
        montyhall::mix_seed(options.seed, static_cast<std::uint64_t>(c)));
    for (std::uint64_t i = 0; i < count; ++i) {
        const montyhall::TrialOutcome out = montyhall::simulate_trial(rng);
        stay_total += static_cast<std::uint64_t>(out.stay_win);
        switch_total += static_cast<std::uint64_t>(out.switch_win);
    }
}
```

Code segment to include for false-sharing reduction:

```cpp
struct alignas(64) PaddedCounter {
    std::uint64_t stay = 0;
    std::uint64_t sw = 0;
    char _pad[64 - 2 * sizeof(std::uint64_t)];
};
```

Source file to cite: `src/openmp/main.cpp`

### OpenMP screenshots

Include screenshots of:

1. The OpenMP dashboard tab.
2. The OpenMP throughput chart.
3. The OpenMP speedup chart.
4. The OpenMP speedup by mode scatter chart.

### OpenMP discussion points

The OpenMP member should discuss:

- Which schedule mode achieved the highest throughput.
- Whether increasing thread count improved speedup.
- Whether dynamic or guided scheduling added overhead.
- Why reduction is needed for correctness.
- Why false sharing can reduce performance.

## 3.4 MPI Implementation

Use or adapt these paragraphs:

The MPI implementation represents distributed-memory parallelism. Unlike OpenMP, MPI processes do not automatically share memory. Each process has its own address space, so results must be combined using MPI communication. The project implements both static and dynamic MPI workload distribution to compare their behavior.

In static mode, the total number of trials is divided among MPI ranks before computation begins. Each rank simulates its assigned number of trials independently. After computation, `MPI_Reduce` is used to sum the local stay and switch win counts into global totals on rank 0. This approach has low scheduling overhead, but it assumes that work is evenly balanced.

In dynamic mode, rank 0 acts as the master dispatcher and ranks 1 onward act as workers. The master sends chunks of work to workers, receives partial results, and sends more work until all trials are completed. This design demonstrates dynamic load balancing, but it also introduces communication and dispatch overhead. Therefore, dynamic MPI can be more flexible but may not always be faster for a uniform workload like Monty Hall simulation.

Code segment to include for static MPI reduction:

```cpp
MPI_Reduce(&local_stay, &global_stay, 1,
           MPI_UINT64_T, MPI_SUM, 0, MPI_COMM_WORLD);

MPI_Reduce(&local_switch, &global_switch, 1,
           MPI_UINT64_T, MPI_SUM, 0, MPI_COMM_WORLD);

MPI_Reduce(&local_compute, &max_compute, 1,
           MPI_DOUBLE, MPI_MAX, 0, MPI_COMM_WORLD);
```

Code segment to include for dynamic master-worker dispatch:

```cpp
MPI_Send(&wc, static_cast<int>(sizeof(WorkChunk)), MPI_BYTE,
         status.MPI_SOURCE, TAG_WORK, MPI_COMM_WORLD);

MPI_Recv(&wr, static_cast<int>(sizeof(WorkResult)), MPI_BYTE,
         MPI_ANY_SOURCE, TAG_RESULT, MPI_COMM_WORLD, &status);
```

Source file to cite: `src/mpi/main.cpp`

### MPI screenshots

Include screenshots of:

1. The MPI dashboard tab.
2. The MPI static and dynamic modes throughput chart.
3. The MPI speedup chart.
4. The MPI communication time chart.
5. The MPI speedup by process count scatter chart.

### MPI discussion points

The MPI member should discuss:

- Difference between static partitioning and dynamic master-worker scheduling.
- Why `MPI_Reduce` is used in static mode.
- Why `MPI_Send` and `MPI_Recv` are used in dynamic mode.
- Why communication overhead can reduce speedup.
- Why dynamic scheduling may not outperform static scheduling for a balanced workload.
- Whether the benchmark was run on a single machine or a real cluster.

## 3.5 CUDA Implementation

Use or adapt these paragraphs:

The CUDA implementation represents heterogeneous GPU parallelism. The simulation is mapped to many GPU workers, where each CUDA thread processes multiple Monty Hall trials. This is suitable because trials are independent and can be executed concurrently. The CUDA version uses cuRAND Philox random number generator states to generate random doors independently for each worker.

To reduce global memory contention, each thread first accumulates local stay and switch win counts. These local counts are then stored in shared memory and reduced within each CUDA block. After the block-level reduction is complete, only one thread per block updates the global counters using atomic operations. This reduces the number of global atomic operations compared with updating global memory for every trial or every thread.

The CUDA implementation also compares manual block sizes with an occupancy-tuned block size. This helps evaluate how block configuration affects GPU performance. The benchmark records kernel compute time and device-to-host transfer time separately, allowing the report to distinguish between pure computation and transfer overhead.

Code segment to include for cuRAND setup:

```cpp
curandStatePhilox4_32_10_t state;
curand_init(seed, worker_id, 0, &state);
```

Code segment to include for shared memory:

```cpp
extern __shared__ unsigned long long smem[];
unsigned long long* s_stay = smem;
unsigned long long* s_switch = smem + blockDim.x;
```

Code segment to include for block reduction and atomic update:

```cpp
for (unsigned int stride = blockDim.x >> 1U; stride > 0U; stride >>= 1U) {
    if (threadIdx.x < stride) {
        s_stay[threadIdx.x] += s_stay[threadIdx.x + stride];
        s_switch[threadIdx.x] += s_switch[threadIdx.x + stride];
    }
    __syncthreads();
}

if (threadIdx.x == 0) {
    atomicAdd(d_stay, s_stay[0]);
    atomicAdd(d_switch, s_switch[0]);
}
```

Source file to cite: `src/cuda/main.cu`

### CUDA screenshots

Include screenshots of:

1. The CUDA dashboard tab.
2. CUDA block size throughput chart.
3. CUDA speedup by block mode chart.
4. CUDA normalized-to-best chart.
5. CUDA speedup by block mode scatter chart.

### CUDA discussion points

The CUDA member should discuss:

- Why this problem is suitable for GPU acceleration.
- How each GPU thread handles multiple trials.
- Why cuRAND is used.
- Why shared-memory reduction reduces global memory overhead.
- Which block size performed best.
- Why very small CUDA elapsed times can make speedup sensitive to overhead.

## 3.6 Benchmark and Dashboard Pipeline

Use or adapt these paragraphs:

The benchmark script runs each available implementation and writes raw CSV rows containing implementation name, label, trial count, win counts, elapsed time, seed, number of workers, compute time, communication time, throughput, workload mode, and schedule mode. The analysis script then groups repeated runs and calculates summary statistics. These include mean elapsed time, elapsed-time standard deviation, mean throughput, speedup versus sequential, parallel efficiency, and probability error.

The generated `benchmark_summary.csv` is copied into the dashboard public directory so that the Next.js dashboard can load and display the results directly. This allows users to view the benchmark results without rerunning the simulations.

Code segment to include for speedup and efficiency calculation:

```python
if implementation == "sequential":
    speedup = 1.0
else:
    speedup = baseline_by_trials.get(trials, 0.0) / elapsed_mean if elapsed_mean > 0.0 else 0.0

efficiency = speedup / workers if workers > 0 else 0.0
```

Source file to cite: `scripts/analyze_benchmarks.py`

Code segment to include for benchmark repeats:

```bash
BENCHMARK_REPEATS=5 ./scripts/run_benchmarks.sh build > results/benchmark_results.csv
python3 scripts/analyze_benchmarks.py results/benchmark_results.csv results
```

### Dashboard screenshots

Include screenshots of:

1. Overview tab.
2. OpenMP tab.
3. MPI tab.
4. CUDA tab.
5. Table tab.

## 4. Results and Performance Measurement

Use or adapt this opening paragraph:

The performance results were evaluated using accuracy, throughput, speedup, efficiency, and overhead metrics. Accuracy was measured by comparing the observed stay and switch win rates against the theoretical Monty Hall probabilities. Throughput was measured as trials per second. Speedup was calculated relative to the sequential baseline for the same trial count. Efficiency was calculated by dividing speedup by the number of workers. For MPI, communication time was recorded to show the cost of inter-process coordination. For CUDA, compute time and transfer time were recorded to separate kernel execution from device-to-host transfer overhead.

### Accuracy Results paragraph

Use or adapt this:

The simulation results are accurate because all implementations converge toward the expected Monty Hall probabilities. The expected stay win rate is approximately 0.3333 and the expected switch win rate is approximately 0.6667. The current benchmark summary uses 10,000,000 trials per row, which provides a strong sample size for Monte Carlo estimation. The observed errors are small and remain within the expected statistical variation for this number of trials. This supports the correctness of the shared simulation logic and the parallel aggregation methods.

### Throughput paragraph

Use or adapt this:

Throughput measures how many simulation trials are completed per second. Higher throughput indicates better performance. The dashboard compares throughput across OpenMP, MPI, and CUDA. OpenMP improves performance by using multiple CPU threads, MPI distributes work across processes, and CUDA uses a large number of GPU workers. CUDA is expected to achieve the highest throughput for large trial counts because the simulation consists of many independent operations that can be mapped efficiently to GPU threads.

### Speedup paragraph

Use or adapt this:

Speedup is calculated by dividing the sequential elapsed time by the parallel elapsed time. A speedup greater than 1 indicates that the parallel implementation is faster than the sequential baseline. The OpenMP and MPI speedups show the effect of CPU-based parallelism and scheduling overhead. The CUDA speedup shows the benefit of GPU parallelism, but it must be interpreted carefully because CUDA elapsed times can be very small and therefore sensitive to kernel launch and transfer overhead.

### Efficiency paragraph

Use or adapt this:

Efficiency measures how effectively the implementation uses its workers. It is calculated by dividing speedup by the number of workers. A high efficiency value means that additional workers contribute useful performance improvement. Efficiency usually decreases as the number of workers increases because of synchronization, scheduling, communication, memory contention, and other overheads. This is especially important when comparing MPI process counts and CUDA worker counts, since the meaning of a worker differs between CPU processes and GPU threads.

### MPI overhead paragraph

Use or adapt this:

MPI performance is affected by communication overhead. In static mode, communication mainly occurs during reduction at the end of computation. In dynamic mode, rank 0 repeatedly sends work chunks and receives results from worker ranks, which increases communication and dispatch overhead. Because the Monty Hall workload is already balanced, static partitioning may perform better than dynamic scheduling in some cases.

### CUDA overhead paragraph

Use or adapt this:

CUDA performance is affected by kernel execution time, block size, memory transfer time, and GPU occupancy. The implementation reduces global memory contention by using shared-memory reduction inside each block and only performing one atomic update per block. The benchmark compares several manual block sizes and an occupancy-tuned block size to identify which configuration gives the best throughput.

## 5. Discussion and Conclusion

### Interpretation paragraph

Use or adapt this:

The results show that the Monty Hall simulation is a good candidate for parallelization because trials are independent and require little communication during computation. OpenMP provides a straightforward shared-memory approach and demonstrates the effect of scheduling policies and thread-level parallelism. MPI demonstrates distributed-memory design and shows the performance tradeoff between static partitioning and dynamic master-worker scheduling. CUDA demonstrates the strongest form of parallelism for this workload by mapping many independent trials to GPU workers.

### Limitations paragraph

Use or adapt this:

There are several limitations in the benchmark. First, Monte Carlo simulation has natural random sampling variation, so the observed probabilities will not exactly equal the theoretical values. Second, if the benchmark is run with only one repeat, the timing results may be affected by background processes, CPU scheduling, GPU warmup, or system load. Third, MPI results may not represent true cluster performance if the benchmark is run on a single machine. Fourth, CUDA results depend heavily on the available GPU model and CUDA runtime. Finally, CPU and GPU implementations use different random number generator mechanisms, so exact win counts are not expected to match across implementations.

### Future improvements paragraph

Use or adapt this:

Future improvements include increasing the benchmark repeat count to produce more reliable averages and standard deviations, adding confidence intervals to the dashboard, running MPI on a real multi-node cluster, testing larger trial counts for CUDA, and profiling the CUDA kernel using NVIDIA Nsight. The project could also be extended with another heterogeneous programming model such as OpenCL or SYCL to compare portability and performance against CUDA.

### Conclusion paragraph

Use or adapt this:

In conclusion, the project successfully implements and compares OpenMP, MPI, and CUDA versions of the Monty Hall simulation. The results confirm that all implementations produce probability outcomes close to the theoretical values. The performance results show that different parallel programming models have different strengths: OpenMP is practical for shared-memory CPU parallelism, MPI demonstrates distributed-memory coordination, and CUDA provides high throughput for large independent workloads. The sequential implementation remains useful as a baseline for measuring speedup, but the assessed implementations are OpenMP, MPI, and CUDA.

## 6. References

Include references for:

- Monty Hall problem explanation.
- OpenMP documentation.
- MPI documentation.
- NVIDIA CUDA programming guide.
- cuRAND documentation.

Example reference list:

```text
OpenMP Architecture Review Board. OpenMP Application Programming Interface.

Message Passing Interface Forum. MPI: A Message-Passing Interface Standard.

NVIDIA. CUDA C++ Programming Guide.

NVIDIA. cuRAND Library Documentation.

Selvin, S. The Monty Hall Problem.
```

## 7. Appendix

Put long supporting material here:

- Full benchmark command.
- Hardware and software environment.
- Extra dashboard screenshots.
- Full CSV table or selected CSV rows.
- Additional code snippets that are too long for the main report.

### Hardware and software table

Fill this in:

| Item | Value |
|---|---|
| CPU | TODO |
| CPU cores / threads | TODO |
| RAM | TODO |
| GPU | TODO |
| CUDA version | TODO |
| MPI implementation | TODO |
| Compiler | TODO |
| Operating system | TODO |
| Trial count | 10,000,000 |
| Benchmark repeats | TODO |

## Minimum Screenshot Checklist

Make sure the report includes:

1. Full dashboard Overview tab.
2. OpenMP tab.
3. MPI tab.
4. CUDA tab.
5. Table tab.
6. Terminal showing successful benchmark command.
7. Terminal showing successful build or test command.
8. One source-code screenshot per member implementation.

## Minimum Code Segment Checklist

Make sure the report includes:

1. Shared `simulate_trial` logic.
2. OpenMP `parallel for` reduction.
3. OpenMP padded counter.
4. MPI `MPI_Reduce`.
5. MPI dynamic `MPI_Send` and `MPI_Recv`.
6. CUDA `curand_init`.
7. CUDA shared-memory reduction.
8. Analyzer speedup and efficiency formulas.

## Member Responsibilities

Use this table in the report or presentation:

| Member | Implementation | What to explain |
|---|---|---|
| Member 1 | OpenMP | Schedule types, chunking, reductions, false-sharing-safe accumulator |
| Member 2 | MPI | Static partitioning, dynamic master-worker design, communication overhead |
| Member 3 | CUDA | Block size, occupancy tuning, cuRAND streams, shared-memory reduction |
| Shared | Sequential baseline | Baseline timing only, not assigned as assessed implementation |

## Final Reminder

For higher marks under Appendix 3, the report must not only show results. It must explain what the results mean. Every chart should have a short paragraph that answers:

1. What is being measured?
2. Which implementation performs best?
3. Why did it perform that way?
4. What limitation affects the result?
5. What could be improved in future work?
