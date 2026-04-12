# Results Folder

Use this folder for generated benchmark evidence and report screenshots.

Recommended workflow:

```bash
BENCHMARK_REPEATS=3 ./scripts/run_all.sh build results
```

Generated files:

- `benchmark_results.csv`: raw benchmark rows from the executables.
- `benchmark_summary.csv`: enriched rows with repeat means, standard deviation, speedup, efficiency, and accuracy error.
- `benchmark_dashboard.html`: self-contained visual dashboard fallback for screenshots and presentation.
- `../dashboard/public/benchmark_summary.csv`: data file used by the Next.js dashboard.

Run the Next.js dashboard:

```bash
cd dashboard
npm install
npm run dev
```

Then open `http://localhost:3000`.

Record the test environment in the report:

- CPU model and core/thread count
- RAM
- GPU model, if CUDA is tested
- CUDA version, if CUDA is tested
- MPI implementation and version, if MPI is tested
- compiler version
- operating system

Sequential is the baseline only. The three assessed implementation owners should present OpenMP, MPI, and CUDA.
