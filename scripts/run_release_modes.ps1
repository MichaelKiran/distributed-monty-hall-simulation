param(
    [int]$Trials = 10000000,
    [int]$Seed = 12345,
    [string]$BuildDir = "build\Release",
    [string]$ResultsDir = "results",
    [int[]]$MpiProcesses = @(2, 4, 8),
    [int]$Repeats = 1
)

$ErrorActionPreference = "Stop"

$header = "implementation,label,trials,stay_wins,switch_wins,stay_rate,switch_rate,elapsed_seconds,seed,workers,parallel_runtime,compute_seconds,comm_seconds,trials_per_second,workload_mode,schedule_mode"
$mpiExec = "C:\Program Files\Microsoft MPI\Bin\mpiexec.exe"

function Require-Exe($Path) {
    if (-not (Test-Path $Path)) {
        throw "Missing executable: $Path"
    }
    (Resolve-Path $Path).Path
}

function Add-Row([System.Collections.Generic.List[string]]$Rows, [string]$Name, [scriptblock]$Command) {
    for ($repeat = 1; $repeat -le $Repeats; $repeat++) {
        Write-Host "running $Name repeat $repeat/$Repeats"
        $output = & $Command
        if ($LASTEXITCODE -ne 0) {
            throw "$Name failed with exit code $LASTEXITCODE"
        }
        $row = ($output | Where-Object { $_ -match "^[a-z]+," } | Select-Object -Last 1)
        if (-not $row) {
            throw "$Name did not produce a CSV row"
        }
        $Rows.Add($row)
    }
}

if ($Repeats -lt 1) {
    throw "Repeats must be at least 1"
}

New-Item -ItemType Directory -Force $ResultsDir | Out-Null

$seq = Require-Exe (Join-Path $BuildDir "monty_hall_sequential.exe")
$omp = Require-Exe (Join-Path $BuildDir "monty_hall_openmp.exe")
$mpi = Require-Exe (Join-Path $BuildDir "monty_hall_mpi.exe")
$cuda = Require-Exe (Join-Path $BuildDir "monty_hall_cuda.exe")
$mpiExec = Require-Exe $mpiExec

$rows = [System.Collections.Generic.List[string]]::new()
$rows.Add($header)

Add-Row $rows "sequential baseline" {
    & $seq --trials $Trials --seed $Seed --label sequential --csv
}

foreach ($schedule in @("static", "dynamic", "guided")) {
    Add-Row $rows "openmp $schedule 4 threads" {
        & $omp --trials $Trials --seed $Seed --threads 4 --omp-schedule $schedule --label "openmp-$schedule-t4" --csv
    }
}

foreach ($chunk in @(1000, 10000)) {
    Add-Row $rows "openmp dynamic chunk $chunk" {
        & $omp --trials $Trials --seed $Seed --threads 4 --omp-schedule dynamic --omp-chunk-size $chunk --label "openmp-dynamic-chunk$chunk" --csv
    }
}

Add-Row $rows "openmp safe accumulator" {
    & $omp --trials $Trials --seed $Seed --threads 4 --omp-schedule dynamic --omp-safe-accum --label "openmp-safe-dynamic-t4" --csv
}

foreach ($np in $MpiProcesses) {
    Add-Row $rows "mpi static np$np" {
        & $mpiExec -n $np $mpi --trials $Trials --seed $Seed --mpi-mode static --label "mpi-static-np$np" --csv
    }
}

foreach ($np in $MpiProcesses) {
    Add-Row $rows "mpi dynamic np$np" {
        & $mpiExec -n $np $mpi --trials $Trials --seed $Seed --mpi-mode dynamic --label "mpi-dynamic-np$np" --csv
    }
}

foreach ($chunk in @(10000, 100000)) {
    Add-Row $rows "mpi dynamic chunk $chunk" {
        & $mpiExec -n 4 $mpi --trials $Trials --seed $Seed --mpi-mode dynamic --mpi-chunk-size $chunk --label "mpi-dynamic-chunk$chunk" --csv
    }
}

foreach ($blockSize in @(64, 128, 256, 512, 1024)) {
    Add-Row $rows "cuda block size $blockSize" {
        & $cuda --trials $Trials --seed $Seed --block-size $blockSize --label "cuda-bs$blockSize" --csv
    }
}

Add-Row $rows "cuda auto block size" {
    & $cuda --trials $Trials --seed $Seed --auto-block-size --label "cuda-auto-bs" --csv
}

$rawResults = Join-Path $ResultsDir "benchmark_results.csv"
$rows | Set-Content $rawResults -Encoding utf8

& python scripts\analyze_benchmarks.py $rawResults $ResultsDir
if ($LASTEXITCODE -ne 0) {
    throw "Benchmark analysis failed with exit code $LASTEXITCODE"
}

Write-Host "Wrote $rawResults"
Write-Host "Wrote $(Join-Path $ResultsDir 'benchmark_summary.csv')"
Write-Host "Wrote $(Join-Path $ResultsDir 'benchmark_dashboard.html')"
Write-Host "Updated dashboard\public\benchmark_summary.csv"
