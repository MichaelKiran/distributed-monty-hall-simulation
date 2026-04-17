#!/usr/bin/env python3
"""
Analyze benchmark_results.csv and generate:
  - enriched CSV with speedup, efficiency, accuracy error, and repeat stats
  - self-contained HTML dashboard with SVG charts

Usage:
  scripts/analyze_benchmarks.py benchmark_results.csv results
"""

from __future__ import annotations

import csv
import html
import shutil
import statistics
import sys
from collections import defaultdict
from pathlib import Path


EXPECTED_STAY = 1.0 / 3.0
EXPECTED_SWITCH = 2.0 / 3.0


def as_float(row: dict[str, str], key: str) -> float:
    value = row.get(key, "")
    return float(value) if value else 0.0


def as_int(row: dict[str, str], key: str) -> int:
    value = row.get(key, "")
    return int(value) if value else 0


def mean(values: list[float]) -> float:
    return statistics.fmean(values) if values else 0.0


def stdev(values: list[float]) -> float:
    return statistics.stdev(values) if len(values) > 1 else 0.0


def load_rows(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        return [row for row in reader if row.get("implementation")]


def aggregate(rows: list[dict[str, str]]) -> list[dict[str, object]]:
    grouped: dict[tuple[str, str, int, int, str, str], list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        key = (
            row["implementation"],
            row["label"],
            as_int(row, "trials"),
            as_int(row, "workers"),
            row.get("workload_mode", ""),
            row.get("schedule_mode", ""),
        )
        grouped[key].append(row)

    sequential_elapsed_by_trials: dict[int, list[float]] = defaultdict(list)
    for row in rows:
        if row["implementation"] == "sequential":
            trials = as_int(row, "trials")
            elapsed = as_float(row, "elapsed_seconds")
            if elapsed > 0.0:
                sequential_elapsed_by_trials[trials].append(elapsed)

    baseline_by_trials = {
        trials: mean(elapsed_values)
        for trials, elapsed_values in sequential_elapsed_by_trials.items()
    }

    summaries: list[dict[str, object]] = []
    for key, group_rows in grouped.items():
        implementation, label, trials, workers, workload_mode, schedule_mode = key
        elapsed_values = [as_float(row, "elapsed_seconds") for row in group_rows]
        throughput_values = [as_float(row, "trials_per_second") for row in group_rows]
        stay_rate_values = [as_float(row, "stay_rate") for row in group_rows]
        switch_rate_values = [as_float(row, "switch_rate") for row in group_rows]
        compute_values = [as_float(row, "compute_seconds") for row in group_rows]
        comm_values = [as_float(row, "comm_seconds") for row in group_rows]

        elapsed_mean = mean(elapsed_values)
        if implementation == "sequential":
            speedup = 1.0
        else:
            speedup = baseline_by_trials.get(trials, 0.0) / elapsed_mean if elapsed_mean > 0.0 else 0.0
        efficiency = speedup / workers if workers > 0 else 0.0
        stay_rate = mean(stay_rate_values)
        switch_rate = mean(switch_rate_values)

        detail_parts = [implementation]
        if workload_mode:
            detail_parts.append(workload_mode)
        if schedule_mode:
            detail_parts.append(schedule_mode)
        if workers:
            detail_parts.append(f"{workers}w")

        summaries.append(
            {
                "implementation": implementation,
                "label": label,
                "implementation_detail": "-".join(detail_parts),
                "trials": trials,
                "workers": workers,
                "repeat_count": len(group_rows),
                "elapsed_mean": elapsed_mean,
                "elapsed_stdev": stdev(elapsed_values),
                "compute_mean": mean(compute_values),
                "comm_mean": mean(comm_values),
                "trials_per_second_mean": mean(throughput_values),
                "stay_rate_mean": stay_rate,
                "switch_rate_mean": switch_rate,
                "expected_stay_rate": EXPECTED_STAY,
                "expected_switch_rate": EXPECTED_SWITCH,
                "stay_error": abs(stay_rate - EXPECTED_STAY),
                "switch_error": abs(switch_rate - EXPECTED_SWITCH),
                "speedup_vs_sequential": speedup,
                "efficiency": efficiency,
                "workload_mode": workload_mode,
                "schedule_mode": schedule_mode,
            }
        )

    return sorted(summaries, key=lambda item: (int(item["trials"]), str(item["implementation"]), str(item["label"])))


def write_enriched_csv(path: Path, summaries: list[dict[str, object]]) -> None:
    fieldnames = [
        "implementation",
        "label",
        "implementation_detail",
        "trials",
        "workers",
        "repeat_count",
        "elapsed_mean",
        "elapsed_stdev",
        "compute_mean",
        "comm_mean",
        "trials_per_second_mean",
        "stay_rate_mean",
        "switch_rate_mean",
        "expected_stay_rate",
        "expected_switch_rate",
        "stay_error",
        "switch_error",
        "speedup_vs_sequential",
        "efficiency",
        "workload_mode",
        "schedule_mode",
    ]
    with path.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for row in summaries:
            writer.writerow(row)


def publish_next_data(summary_path: Path) -> Path:
    dashboard_public = Path("dashboard") / "public"
    dashboard_public.mkdir(parents=True, exist_ok=True)
    destination = dashboard_public / "benchmark_summary.csv"
    shutil.copyfile(summary_path, destination)
    return destination


def fmt(value: object, digits: int = 3) -> str:
    if isinstance(value, float):
        return f"{value:.{digits}f}"
    return str(value)


def svg_bar_chart(title: str, rows: list[dict[str, object]], metric: str, unit: str = "") -> str:
    if not rows:
        return "<p>No data available.</p>"

    width = 920
    row_h = 30
    left = 230
    right = 24
    top = 44
    height = top + row_h * len(rows) + 24
    max_value = max(float(row[metric]) for row in rows) or 1.0

    parts = [
        f'<svg viewBox="0 0 {width} {height}" role="img" aria-label="{html.escape(title)}">',
        f'<text x="0" y="22" class="chart-title">{html.escape(title)}</text>',
    ]
    for index, row in enumerate(rows):
        y = top + index * row_h
        value = float(row[metric])
        bar_w = (width - left - right) * value / max_value
        label = f'{row["implementation_detail"]} | {row["trials"]} trials'
        parts.append(f'<text x="0" y="{y + 18}" class="axis-label">{html.escape(label)}</text>')
        parts.append(f'<rect x="{left}" y="{y}" width="{bar_w:.2f}" height="20" rx="4" class="bar"></rect>')
        parts.append(f'<text x="{left + bar_w + 8:.2f}" y="{y + 16}" class="value-label">{fmt(value)}{unit}</text>')
    parts.append("</svg>")
    return "\n".join(parts)


def best_rows(summaries: list[dict[str, object]], trials: int) -> list[dict[str, object]]:
    candidates = [row for row in summaries if int(row["trials"]) == trials]
    return sorted(candidates, key=lambda row: float(row["trials_per_second_mean"]), reverse=True)[:12]


def write_dashboard(path: Path, summaries: list[dict[str, object]]) -> None:
    trial_counts = sorted({int(row["trials"]) for row in summaries})
    largest_trials = trial_counts[-1] if trial_counts else 0
    display_rows = best_rows(summaries, largest_trials)
    speedup_rows = sorted(display_rows, key=lambda row: float(row["speedup_vs_sequential"]), reverse=True)

    table_rows = "\n".join(
        "<tr>"
        f"<td>{html.escape(str(row['implementation_detail']))}</td>"
        f"<td>{row['trials']}</td>"
        f"<td>{row['workers']}</td>"
        f"<td>{row['repeat_count']}</td>"
        f"<td>{fmt(row['elapsed_mean'], 6)}</td>"
        f"<td>{fmt(row['elapsed_stdev'], 6)}</td>"
        f"<td>{fmt(row['trials_per_second_mean'], 0)}</td>"
        f"<td>{fmt(row['speedup_vs_sequential'], 2)}x</td>"
        f"<td>{fmt(row['efficiency'], 2)}</td>"
        f"<td>{fmt(row['stay_error'], 5)}</td>"
        f"<td>{fmt(row['switch_error'], 5)}</td>"
        "</tr>"
        for row in summaries
    )

    content = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Monty Hall Benchmark Dashboard</title>
  <style>
    :root {{
      --bg: #101112;
      --panel: #181a1b;
      --ink: #f5f0e8;
      --muted: #b8c0bf;
      --line: #303437;
      --accent: #2db3a3;
      --accent-2: #e4b84c;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      font-family: Arial, Helvetica, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
    }}
    main {{ max-width: 1180px; margin: 0 auto; padding: 28px 18px 44px; }}
    h1, h2 {{ margin: 0 0 12px; }}
    p {{ color: var(--muted); max-width: 860px; }}
    section {{
      margin-top: 22px;
      padding: 18px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
    }}
    svg {{ width: 100%; height: auto; display: block; }}
    .chart-title {{ fill: var(--ink); font-size: 20px; font-weight: 700; }}
    .axis-label {{ fill: var(--muted); font-size: 13px; }}
    .value-label {{ fill: var(--ink); font-size: 13px; }}
    .bar {{ fill: var(--accent); }}
    table {{ width: 100%; border-collapse: collapse; font-size: 14px; }}
    th, td {{ padding: 9px 8px; border-bottom: 1px solid var(--line); text-align: right; }}
    th:first-child, td:first-child {{ text-align: left; }}
    th {{ color: var(--accent-2); font-weight: 700; }}
    .scroll {{ overflow-x: auto; }}
  </style>
</head>
<body>
  <main>
    <h1>Monty Hall Benchmark Dashboard</h1>
    <p>Sequential is used only as the baseline. The assessed implementation models are OpenMP, MPI, and CUDA. Speedup and efficiency are calculated against the fastest sequential run for the same trial count.</p>

    <section>
      {svg_bar_chart("Top Throughput Runs", display_rows, "trials_per_second_mean", " trials/s")}
    </section>

    <section>
      {svg_bar_chart("Speedup vs Sequential Baseline", speedup_rows, "speedup_vs_sequential", "x")}
    </section>

    <section>
      <h2>Enriched Results</h2>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>Detail</th><th>Trials</th><th>Workers</th><th>Repeats</th>
              <th>Mean s</th><th>Stddev s</th><th>Trials/s</th>
              <th>Speedup</th><th>Efficiency</th><th>Stay err</th><th>Switch err</th>
            </tr>
          </thead>
          <tbody>
            {table_rows}
          </tbody>
        </table>
      </div>
    </section>
  </main>
</body>
</html>
"""
    path.write_text(content)


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__.strip(), file=sys.stderr)
        return 1

    input_path = Path(sys.argv[1])
    output_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("results")
    output_dir.mkdir(parents=True, exist_ok=True)

    rows = load_rows(input_path)
    if not rows:
        print(f"No benchmark rows found in {input_path}", file=sys.stderr)
        return 1

    summaries = aggregate(rows)
    summary_path = output_dir / "benchmark_summary.csv"
    write_enriched_csv(summary_path, summaries)
    write_dashboard(output_dir / "benchmark_dashboard.html", summaries)
    next_data_path = publish_next_data(summary_path)

    print(f"Wrote {output_dir / 'benchmark_summary.csv'}")
    print(f"Wrote {output_dir / 'benchmark_dashboard.html'}")
    print(f"Wrote {next_data_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
