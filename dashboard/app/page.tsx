import { promises as fs } from "fs";
import path from "path";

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

function formatNumber(value: number, digits = 2): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

function formatCompact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 2
  }).format(value);
}

function largestTrialRows(rows: BenchmarkRow[]): BenchmarkRow[] {
  const largestTrials = Math.max(...rows.map((row) => row.trials), 0);
  return rows
    .filter((row) => row.trials === largestTrials)
    .sort((a, b) => b.trials_per_second_mean - a.trials_per_second_mean)
    .slice(0, 12);
}

function BarChart({
  title,
  rows,
  metric,
  suffix,
  compact
}: {
  title: string;
  rows: BenchmarkRow[];
  metric: keyof BenchmarkRow;
  suffix?: string;
  compact?: boolean;
}) {
  const maxValue = Math.max(...rows.map((row) => Number(row[metric])), 1);

  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="bars">
        {rows.map((row) => {
          const value = Number(row[metric]);
          const width = `${Math.max((value / maxValue) * 100, 2)}%`;
          return (
            <div className="bar-row" key={`${title}-${row.label}-${row.implementation_detail}`}>
              <div className="bar-label">
                <strong>{row.implementation_detail}</strong>
                <span>{row.trials.toLocaleString("en-US")} trials</span>
              </div>
              <div className="bar-track" aria-hidden="true">
                <div className="bar-fill" style={{ width }} />
              </div>
              <div className="bar-value">
                {compact ? formatCompact(value) : formatNumber(value)}
                {suffix ?? ""}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default async function Page() {
  const rows = await loadRows();
  const topRows = largestTrialRows(rows);
  const speedupRows = [...topRows].sort((a, b) => b.speedup_vs_sequential - a.speedup_vs_sequential);
  const bestThroughput = topRows[0];
  const bestSpeedup = speedupRows[0];
  const implementations = new Set(rows.map((row) => row.implementation)).size;

  return (
    <main>
      <header className="hero">
        <p className="eyebrow">Distributed Monty Hall Simulation</p>
        <h1>Benchmark Dashboard</h1>
        <p>
          Sequential is the baseline. OpenMP, MPI, and CUDA are the assessed implementations.
          Speedup and efficiency use the average sequential runtime for the same trial count.
        </p>
      </header>

      {rows.length === 0 ? (
        <section className="panel empty">
          <h2>No benchmark summary found</h2>
          <p>
            Run the benchmark workflow first, then restart this dashboard:
            <code> BENCHMARK_REPEATS=3 ./scripts/run_all.sh build results</code>
          </p>
        </section>
      ) : (
        <>
          <section className="metric-grid">
            <div className="metric">
              <span>Rows</span>
              <strong>{rows.length}</strong>
            </div>
            <div className="metric">
              <span>Implementations</span>
              <strong>{implementations}</strong>
            </div>
            <div className="metric">
              <span>Best Throughput</span>
              <strong>{bestThroughput ? formatCompact(bestThroughput.trials_per_second_mean) : "0"}</strong>
            </div>
            <div className="metric">
              <span>Best Speedup</span>
              <strong>{bestSpeedup ? `${formatNumber(bestSpeedup.speedup_vs_sequential)}x` : "0x"}</strong>
            </div>
          </section>

          <BarChart
            title="Top Throughput Runs"
            rows={topRows}
            metric="trials_per_second_mean"
            suffix=" trials/s"
            compact
          />

          <BarChart
            title="Speedup vs Sequential Baseline"
            rows={speedupRows}
            metric="speedup_vs_sequential"
            suffix="x"
          />

          <section className="panel">
            <h2>Enriched Results</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Detail</th>
                    <th>Trials</th>
                    <th>Workers</th>
                    <th>Repeats</th>
                    <th>Mean s</th>
                    <th>Stddev s</th>
                    <th>Trials/s</th>
                    <th>Speedup</th>
                    <th>Efficiency</th>
                    <th>Stay err</th>
                    <th>Switch err</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.implementation_detail}-${row.label}-${row.trials}-${row.workers}`}>
                      <td>{row.implementation_detail}</td>
                      <td>{row.trials.toLocaleString("en-US")}</td>
                      <td>{row.workers}</td>
                      <td>{row.repeat_count}</td>
                      <td>{formatNumber(row.elapsed_mean, 6)}</td>
                      <td>{formatNumber(row.elapsed_stdev, 6)}</td>
                      <td>{formatCompact(row.trials_per_second_mean)}</td>
                      <td>{formatNumber(row.speedup_vs_sequential)}x</td>
                      <td>{formatNumber(row.efficiency)}</td>
                      <td>{formatNumber(row.stay_error, 5)}</td>
                      <td>{formatNumber(row.switch_error, 5)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
