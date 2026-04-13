"use client";

import { useState } from "react";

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

type TabId = "overview" | "sequential" | "openmp" | "mpi" | "cuda" | "table";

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

function displayName(row: BenchmarkRow): string {
  return row.label || row.implementation_detail || row.implementation;
}

function groupRows(rows: BenchmarkRow[], implementation: string): BenchmarkRow[] {
  return rows
    .filter((row) => row.implementation === implementation)
    .sort((a, b) => b.trials_per_second_mean - a.trials_per_second_mean);
}

function topRows(rows: BenchmarkRow[], limit = 16): BenchmarkRow[] {
  return [...rows].sort((a, b) => b.trials_per_second_mean - a.trials_per_second_mean).slice(0, limit);
}

function withoutCuda(rows: BenchmarkRow[]): BenchmarkRow[] {
  return rows.filter((row) => row.implementation !== "cuda");
}

function rowKey(row: BenchmarkRow, prefix = ""): string {
  return [
    prefix,
    row.implementation,
    row.label,
    row.implementation_detail,
    row.workers,
    row.workload_mode,
    row.schedule_mode
  ].join("-");
}

function BarChart({
  title,
  rows,
  metric,
  suffix,
  compact,
  emptyText = "No data available."
}: {
  title: string;
  rows: BenchmarkRow[];
  metric: keyof BenchmarkRow;
  suffix?: string;
  compact?: boolean;
  emptyText?: string;
}) {
  const maxValue = Math.max(...rows.map((row) => Number(row[metric])), 1);

  return (
    <section className="panel">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p>{emptyText}</p>
      ) : (
        <div className="bars">
          {rows.map((row) => {
            const value = Number(row[metric]);
            const width = `${Math.max((value / maxValue) * 100, 2)}%`;

            return (
              <div className="bar-row" key={rowKey(row, title)}>
                <div className="bar-label">
                  <strong>{displayName(row)}</strong>
                  <span>
                    {row.workers} workers - {row.trials.toLocaleString("en-US")} trials
                  </span>
                </div>
                <div className="bar-track" aria-hidden="true">
                  <div className={`bar-fill ${row.implementation}`} style={{ width }} />
                </div>
                <div className="bar-value">
                  {compact ? formatCompact(value) : formatNumber(value)}
                  {suffix ?? ""}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function NormalizedBarChart({
  title,
  rows,
  metric,
  baseline
}: {
  title: string;
  rows: BenchmarkRow[];
  metric: keyof BenchmarkRow;
  baseline: number;
}) {
  const ratios = rows.map((row) => Number(row[metric]) / Math.max(baseline, 1));
  const maxRatio = Math.max(...ratios, 1);

  return (
    <section className="panel">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p>No data available.</p>
      ) : (
        <div className="bars">
          {rows.map((row) => {
            const ratio = Number(row[metric]) / Math.max(baseline, 1);
            const width = `${Math.max((ratio / maxRatio) * 100, 2)}%`;

            return (
              <div className="bar-row" key={rowKey(row, title)}>
                <div className="bar-label">
                  <strong>{displayName(row)}</strong>
                  <span>{formatCompact(Number(row[metric]))} trials/s</span>
                </div>
                <div className="bar-track" aria-hidden="true">
                  <div className={`bar-fill ${row.implementation}`} style={{ width }} />
                </div>
                <div className="bar-value">{formatNumber(ratio, 2)}x</div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ScatterChart({
  title,
  rows,
  xLabel = "workers"
}: {
  title: string;
  rows: BenchmarkRow[];
  xLabel?: string;
}) {
  const width = 900;
  const height = 360;
  const pad = { top: 40, right: 42, bottom: 76, left: 60 };
  const sortedRows = [...rows].sort((a, b) => a.workers - b.workers || a.speedup_vs_sequential - b.speedup_vs_sequential);
  const minWorkers = Math.min(...sortedRows.map((row) => row.workers), 1);
  const maxWorkers = Math.max(...sortedRows.map((row) => row.workers), 1);
  const maxSpeedup = Math.max(...sortedRows.map((row) => row.speedup_vs_sequential), 1);
  const axisMax = Math.max(1, Math.ceil(maxSpeedup));
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const workerTicks = [...new Set(sortedRows.map((row) => row.workers))].sort((a, b) => a - b);
  const yTicks = [0, axisMax / 2, axisMax];

  function baseX(row: BenchmarkRow): number {
    if (maxWorkers === minWorkers) return width / 2;
    return pad.left + ((row.workers - minWorkers) / (maxWorkers - minWorkers)) * plotW;
  }

  function x(row: BenchmarkRow): number {
    const sameWorkerRows = sortedRows.filter((candidate) => candidate.workers === row.workers);
    const duplicateIndex = sameWorkerRows.findIndex((candidate) => rowKey(candidate, title) === rowKey(row, title));
    const offset = (duplicateIndex - (sameWorkerRows.length - 1) / 2) * 18;

    return baseX(row) + offset;
  }

  function y(row: BenchmarkRow): number {
    return height - pad.bottom - (row.speedup_vs_sequential / axisMax) * plotH;
  }

  return (
    <section className="panel">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p>No data available.</p>
      ) : (
        <>
          <svg className="scatter" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
            <line x1={pad.left} y1={height - pad.bottom} x2={width - pad.right} y2={height - pad.bottom} />
            <line x1={pad.left} y1={pad.top} x2={pad.left} y2={height - pad.bottom} />
            <text x={pad.left} y={24}>speedup</text>
            <text x={width - 150} y={height - 16}>{xLabel}</text>
            {yTicks.map((tick) => {
              const tickY = height - pad.bottom - (tick / axisMax) * plotH;

              return (
                <g className="axis-tick" key={tick}>
                  <line x1={pad.left - 5} y1={tickY} x2={width - pad.right} y2={tickY} />
                  <text x={pad.left - 12} y={tickY + 4}>{formatNumber(tick, tick % 1 === 0 ? 0 : 1)}x</text>
                </g>
              );
            })}
            {workerTicks.map((worker) => {
              const tickX = maxWorkers === minWorkers
                ? width / 2
                : pad.left + ((worker - minWorkers) / (maxWorkers - minWorkers)) * plotW;

              return (
                <g className="x-axis-tick" key={worker}>
                  <line x1={tickX} y1={height - pad.bottom} x2={tickX} y2={height - pad.bottom + 5} />
                  <text x={tickX} y={height - pad.bottom + 22}>{worker}</text>
                </g>
              );
            })}
            {sortedRows.map((row, index) => {
              const pointX = x(row);
              const pointY = y(row);
              const valueOffset = 18 + (index % 3) * 12;
              const valueLabelY = Math.max(pointY - valueOffset, pad.top + 12);

              return (
                <g key={rowKey(row, title)}>
                  <circle className={row.implementation} cx={pointX} cy={pointY} r="9" />
                  <text className="point-index" x={pointX} y={pointY + 3}>{index + 1}</text>
                  <text className="point-value" x={pointX} y={valueLabelY}>{formatNumber(row.speedup_vs_sequential, 1)}x</text>
                </g>
              );
            })}
          </svg>
          <div className="scatter-key" aria-label={`${title} run labels`}>
            {sortedRows.map((row, index) => (
              <span key={rowKey(row, `${title}-key`)}>
                <i className={`swatch ${row.implementation}`} />
                <strong>{index + 1}</strong>
                {displayName(row)}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ModeScatterChart({
  title,
  rows,
  xLabel = "mode"
}: {
  title: string;
  rows: BenchmarkRow[];
  xLabel?: string;
}) {
  const width = 900;
  const height = 360;
  const pad = { top: 40, right: 42, bottom: 76, left: 60 };
  const sortedRows = [...rows].sort((a, b) => a.speedup_vs_sequential - b.speedup_vs_sequential);
  const maxSpeedup = Math.max(...sortedRows.map((row) => row.speedup_vs_sequential), 1);
  const axisMax = Math.max(1, Math.ceil(maxSpeedup / 10) * 10);
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const yTicks = [0, axisMax / 2, axisMax];

  function x(index: number): number {
    if (sortedRows.length <= 1) return width / 2;
    return pad.left + (index / (sortedRows.length - 1)) * plotW;
  }

  function y(row: BenchmarkRow): number {
    return height - pad.bottom - (row.speedup_vs_sequential / axisMax) * plotH;
  }

  return (
    <section className="panel">
      <h3>{title}</h3>
      {sortedRows.length === 0 ? (
        <p>No data available.</p>
      ) : (
        <svg className="scatter" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
          <line x1={pad.left} y1={height - pad.bottom} x2={width - pad.right} y2={height - pad.bottom} />
          <line x1={pad.left} y1={pad.top} x2={pad.left} y2={height - pad.bottom} />
          <text x={pad.left} y={24}>speedup</text>
          <text x={width - 150} y={height - 16}>{xLabel}</text>
          {yTicks.map((tick) => {
            const tickY = height - pad.bottom - (tick / axisMax) * plotH;

            return (
              <g className="axis-tick" key={tick}>
                <line x1={pad.left - 5} y1={tickY} x2={width - pad.right} y2={tickY} />
                <text x={pad.left - 12} y={tickY + 4}>{formatNumber(tick, tick % 1 === 0 ? 0 : 1)}x</text>
              </g>
            );
          })}
          {sortedRows.map((row, index) => {
            const pointX = x(index);
            const pointY = y(row);
            const valueLabelY = Math.max(pointY - 12, pad.top + 12);

            return (
              <g key={rowKey(row, title)}>
                <circle className={row.implementation} cx={pointX} cy={pointY} r="7" />
                <text className="point-value" x={pointX} y={valueLabelY}>{formatNumber(row.speedup_vs_sequential, 1)}x</text>
                <line className="x-tick" x1={pointX} y1={height - pad.bottom} x2={pointX} y2={height - pad.bottom + 5} />
                <text className="x-value" x={pointX} y={height - pad.bottom + 22}>{displayName(row)}</text>
              </g>
            );
          })}
        </svg>
      )}
    </section>
  );
}

function ResultsTable({ rows }: { rows: BenchmarkRow[] }) {
  return (
    <section className="panel">
      <h3>Enriched Results</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Mode</th>
              <th>Implementation</th>
              <th>Detail</th>
              <th>Trials</th>
              <th>Workers</th>
              <th>Repeats</th>
              <th>Mean s</th>
              <th>Stddev s</th>
              <th>Compute s</th>
              <th>Comm s</th>
              <th>Trials/s</th>
              <th>Speedup</th>
              <th>Efficiency</th>
              <th>Stay rate</th>
              <th>Switch rate</th>
              <th>Stay err</th>
              <th>Switch err</th>
              <th>Workload</th>
              <th>Schedule</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row, "table")}>
                <td>{displayName(row)}</td>
                <td>{row.implementation}</td>
                <td>{row.implementation_detail}</td>
                <td>{row.trials.toLocaleString("en-US")}</td>
                <td>{row.workers}</td>
                <td>{row.repeat_count}</td>
                <td>{formatNumber(row.elapsed_mean, 6)}</td>
                <td>{formatNumber(row.elapsed_stdev, 6)}</td>
                <td>{formatNumber(row.compute_mean, 6)}</td>
                <td>{formatNumber(row.comm_mean, 6)}</td>
                <td>{formatCompact(row.trials_per_second_mean)}</td>
                <td>{formatNumber(row.speedup_vs_sequential)}x</td>
                <td>{formatNumber(row.efficiency)}</td>
                <td>{formatNumber(row.stay_rate_mean, 5)}</td>
                <td>{formatNumber(row.switch_rate_mean, 5)}</td>
                <td>{formatNumber(row.stay_error, 5)}</td>
                <td>{formatNumber(row.switch_error, 5)}</td>
                <td>{row.workload_mode || "-"}</td>
                <td>{row.schedule_mode || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DashboardTabs({
  sequentialRows,
  openmpRows,
  mpiRows,
  cudaRows,
  cpuRows,
  sortedRows,
  bestCudaThroughput
}: {
  sequentialRows: BenchmarkRow[];
  openmpRows: BenchmarkRow[];
  mpiRows: BenchmarkRow[];
  cudaRows: BenchmarkRow[];
  cpuRows: BenchmarkRow[];
  sortedRows: BenchmarkRow[];
  bestCudaThroughput: number;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const tabs: Array<{ id: TabId; label: string; count: number }> = [
    { id: "overview", label: "Overview", count: sortedRows.length },
    { id: "sequential", label: "Sequential", count: sequentialRows.length },
    { id: "openmp", label: "OpenMP", count: openmpRows.length },
    { id: "mpi", label: "MPI", count: mpiRows.length },
    { id: "cuda", label: "CUDA", count: cudaRows.length },
    { id: "table", label: "Table", count: sortedRows.length }
  ];

  return (
    <div className="tabs">
      <div className="tab-list" aria-label="Benchmark sections">
        {tabs.map((tab) => (
          <button
            className={activeTab === tab.id ? "active" : ""}
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label} <span>{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="tab-panels">
        {activeTab === "overview" ? (
          <section className="tab-section overview-panel">
            <h2>Overview</h2>
            <BarChart title="Overall Throughput, CPU and MPI Modes" rows={topRows(cpuRows, cpuRows.length)} metric="trials_per_second_mean" suffix=" trials/s" compact />
            <BarChart title="CUDA Throughput, Separate Scale" rows={cudaRows} metric="trials_per_second_mean" suffix=" trials/s" compact />
            <BarChart title="Speedup vs Sequential, CPU and MPI Modes" rows={[...cpuRows].sort((a, b) => b.speedup_vs_sequential - a.speedup_vs_sequential)} metric="speedup_vs_sequential" suffix="x" />
            <BarChart title="CUDA Speedup, Separate Scale" rows={[...cudaRows].sort((a, b) => b.speedup_vs_sequential - a.speedup_vs_sequential)} metric="speedup_vs_sequential" suffix="x" />
            <ScatterChart title="CPU and MPI Speedup by Worker Count" rows={cpuRows.filter((row) => row.implementation !== "sequential")} />
          </section>
        ) : null}

        {activeTab === "sequential" ? (
          <section className="tab-section sequential-panel">
            <h2>Sequential</h2>
            <BarChart title="Sequential Baseline Throughput" rows={sequentialRows} metric="trials_per_second_mean" suffix=" trials/s" compact />
            <BarChart title="Sequential Baseline Elapsed Time" rows={sequentialRows} metric="elapsed_mean" suffix=" s" />
          </section>
        ) : null}

        {activeTab === "openmp" ? (
          <section className="tab-section openmp-panel">
            <h2>OpenMP</h2>
            <BarChart title="OpenMP Schedule and Accumulator Modes" rows={openmpRows} metric="trials_per_second_mean" suffix=" trials/s" compact />
            <BarChart title="OpenMP Speedup" rows={[...openmpRows].sort((a, b) => b.speedup_vs_sequential - a.speedup_vs_sequential)} metric="speedup_vs_sequential" suffix="x" />
            <BarChart title="OpenMP Elapsed Time, Lower Is Better" rows={[...openmpRows].sort((a, b) => a.elapsed_mean - b.elapsed_mean)} metric="elapsed_mean" suffix=" s" />
            <ModeScatterChart title="OpenMP Speedup by Mode" rows={openmpRows} />
          </section>
        ) : null}

        {activeTab === "mpi" ? (
          <section className="tab-section mpi-panel">
            <h2>MPI</h2>
            <BarChart title="MPI Static and Dynamic Modes" rows={mpiRows} metric="trials_per_second_mean" suffix=" trials/s" compact />
            <BarChart title="MPI Speedup by Runtime Mode" rows={[...mpiRows].sort((a, b) => b.speedup_vs_sequential - a.speedup_vs_sequential)} metric="speedup_vs_sequential" suffix="x" />
            <BarChart title="MPI Communication Time" rows={[...mpiRows].sort((a, b) => b.comm_mean - a.comm_mean)} metric="comm_mean" suffix=" s" />
            <ScatterChart title="MPI Speedup by Process Count" rows={mpiRows} />
          </section>
        ) : null}

        {activeTab === "cuda" ? (
          <section className="tab-section cuda-panel">
            <h2>CUDA</h2>
            <BarChart title="CUDA Block Size Modes" rows={cudaRows} metric="trials_per_second_mean" suffix=" trials/s" compact />
            <BarChart title="CUDA Speedup by Block Mode" rows={[...cudaRows].sort((a, b) => b.speedup_vs_sequential - a.speedup_vs_sequential)} metric="speedup_vs_sequential" suffix="x" />
            <NormalizedBarChart title="CUDA Modes Normalized to Best CUDA Run" rows={cudaRows} metric="trials_per_second_mean" baseline={bestCudaThroughput} />
            <ModeScatterChart title="CUDA Speedup by Block Mode" rows={cudaRows} xLabel="block mode" />
          </section>
        ) : null}

        {activeTab === "table" ? (
          <section className="tab-section table-panel">
            <h2>Table</h2>
            <ResultsTable rows={sortedRows} />
          </section>
        ) : null}
      </div>
    </div>
  );
}

export default function DashboardClient({ rows }: { rows: BenchmarkRow[] }) {
  const sortedRows = topRows(rows, rows.length);
  const sequentialRows = groupRows(rows, "sequential");
  const openmpRows = groupRows(rows, "openmp");
  const mpiRows = groupRows(rows, "mpi");
  const cudaRows = groupRows(rows, "cuda");
  const cpuRows = withoutCuda(rows);
  const bestThroughput = sortedRows[0];
  const bestSpeedup = [...rows].sort((a, b) => b.speedup_vs_sequential - a.speedup_vs_sequential)[0];
  const bestCudaThroughput = Math.max(...cudaRows.map((row) => row.trials_per_second_mean), 1);
  const trialCount = rows[0]?.trials ?? 0;
  const implementations = new Set(rows.map((row) => row.implementation)).size;

  return (
    <>
      <section className="metric-grid">
        <div className="metric">
          <span>Rows</span>
          <strong>{rows.length}</strong>
        </div>
        <div className="metric">
          <span>Trial Count</span>
          <strong>{trialCount ? formatCompact(trialCount) : "0"}</strong>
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

      <section className="legend">
        <span><i className="swatch sequential" /> Sequential</span>
        <span><i className="swatch openmp" /> OpenMP</span>
        <span><i className="swatch mpi" /> MPI</span>
        <span><i className="swatch cuda" /> CUDA</span>
        <span>{implementations} implementations compared</span>
      </section>

      <DashboardTabs
        sequentialRows={sequentialRows}
        openmpRows={openmpRows}
        mpiRows={mpiRows}
        cudaRows={cudaRows}
        cpuRows={cpuRows}
        sortedRows={sortedRows}
        bestCudaThroughput={bestCudaThroughput}
      />
    </>
  );
}
