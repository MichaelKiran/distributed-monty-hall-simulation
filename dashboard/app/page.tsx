import { promises as fs } from "fs";
import path from "path";
import DashboardClient from "./dashboard-client";

type BenchmarkRow = {
  implementation: string;
  label: string;
  implementation_detail: string;
  trials: number;
  workers: number;
  repeat_count: number;
  elapsed_mean: number;
  elapsed_stdev: number;
  compute_mean: number;
  comm_mean: number;
  trials_per_second_mean: number;
  stay_rate_mean: number;
  switch_rate_mean: number;
  expected_stay_rate: number;
  expected_switch_rate: number;
  stay_error: number;
  switch_error: number;
  speedup_vs_sequential: number;
  efficiency: number;
  workload_mode: string;
  schedule_mode: string;
};

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];

    if (char === '"' && quoted && next === '"') {
      current += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  values.push(current);
  return values;
}

function toNumber(value: string | undefined): number {
  const parsed = Number(value ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseSummary(csvText: string): BenchmarkRow[] {
  const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));

    return {
      implementation: row.implementation,
      label: row.label,
      implementation_detail: row.implementation_detail,
      trials: toNumber(row.trials),
      workers: toNumber(row.workers),
      repeat_count: toNumber(row.repeat_count),
      elapsed_mean: toNumber(row.elapsed_mean),
      elapsed_stdev: toNumber(row.elapsed_stdev),
      compute_mean: toNumber(row.compute_mean),
      comm_mean: toNumber(row.comm_mean),
      trials_per_second_mean: toNumber(row.trials_per_second_mean),
      stay_rate_mean: toNumber(row.stay_rate_mean),
      switch_rate_mean: toNumber(row.switch_rate_mean),
      expected_stay_rate: toNumber(row.expected_stay_rate),
      expected_switch_rate: toNumber(row.expected_switch_rate),
      stay_error: toNumber(row.stay_error),
      switch_error: toNumber(row.switch_error),
      speedup_vs_sequential: toNumber(row.speedup_vs_sequential),
      efficiency: toNumber(row.efficiency),
      workload_mode: row.workload_mode,
      schedule_mode: row.schedule_mode
    };
  });
}

async function loadRows(): Promise<BenchmarkRow[]> {
  const csvPath = path.join(process.cwd(), "public", "benchmark_summary.csv");
  try {
    const csvText = await fs.readFile(csvPath, "utf8");
    return parseSummary(csvText);
  } catch {
    return [];
  }
}

export default async function Page() {
  const rows = await loadRows();

  return (
    <main>
      <header className="hero">
        <p className="eyebrow">Distributed Monty Hall Simulation</p>
        <h1>Benchmark Dashboard</h1>
        <p>
          Every row uses the same seed and trial count. Sequential is the baseline for speedup;
          OpenMP, MPI, and CUDA are compared across their runtime modes.
        </p>
      </header>

      {rows.length === 0 ? (
        <section className="panel empty">
          <h2>No benchmark summary found</h2>
          <p>Run <code>powershell -ExecutionPolicy Bypass -File .\scripts\run_release_modes.ps1</code>.</p>
        </section>
      ) : (
        <DashboardClient rows={rows} />
      )}
    </main>
  );
}
