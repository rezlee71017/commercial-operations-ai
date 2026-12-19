<#
  r6 check-all: runs every check in one go and saves one report you can paste back.
  Run from anywhere inside the repo:
    powershell -ExecutionPolicy Bypass -File .\scripts\r6\check-all.ps1
  Skip the slow production build:  add  -SkipBuild
  It never changes any source file. It only runs tests and writes the report to Downloads.
#>
param([switch]$SkipBuild)

$ErrorActionPreference = 'Continue'
$root = (git rev-parse --show-toplevel 2>$null)
if (-not $root) { Write-Host 'Run this inside the repo.' -ForegroundColor Red; exit 1 }
$root = $root.Trim()

$env:CI = 'true'   # makes vitest run once instead of watch mode

$py = 'python'
$venvPy = Join-Path $root '.venv\Scripts\python.exe'
if (Test-Path $venvPy) { $py = $venvPy }

$dl = Join-Path $HOME 'Downloads'
if (-not (Test-Path $dl)) { $dl = $HOME }
$reportPath = Join-Path $dl 'r6_check_report.txt'

$report = New-Object System.Collections.Generic.List[string]
$summary = New-Object System.Collections.Generic.List[object]

function Add-Result([string]$Name, [string]$Status, $Code, [string[]]$Tail) {
  $summary.Add([pscustomobject]@{ Step = $Name; Status = $Status; ExitCode = $Code })
  $report.Add('')
  $report.Add("=== $Name : $Status (exit $Code) ===")
  foreach ($l in $Tail) { $report.Add($l) }
}

function Invoke-Step([string]$Name, [string]$Dir, [scriptblock]$Cmd, [string]$NeedsDir) {
  Write-Host ("== {0} ==" -f $Name) -ForegroundColor Cyan
  $full = Join-Path $root $Dir
  if ($NeedsDir -and -not (Test-Path (Join-Path $full $NeedsDir))) {
    Write-Host "   SKIPPED ($NeedsDir missing - run npm ci first)" -ForegroundColor Yellow
    Add-Result $Name 'SKIPPED' '-' @("$NeedsDir missing in $Dir")
    return
  }
  Push-Location $full
  $global:LASTEXITCODE = 0
  $out = & $Cmd 2>&1 | ForEach-Object { "$_" }
  $code = $LASTEXITCODE
  Pop-Location
  $tail = @($out | Where-Object { $_ -and $_.Trim() } | Select-Object -Last 15)
  if ($code -eq 0) { $status = 'PASS'; $color = 'Green' } else { $status = 'FAIL'; $color = 'Red' }
  $tail | Select-Object -Last 4 | ForEach-Object { Write-Host "   $_" }
  Write-Host "   -> $status" -ForegroundColor $color
  Add-Result $Name $status $code $tail
}

# 1) git state
Push-Location $root
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
$head   = (git rev-parse --short HEAD).Trim()
$dirty  = @(git status --short).Count
Pop-Location
$report.Add("branch=$branch  head=$head  uncommitted_files=$dirty  date=$(Get-Date -Format s)")
Write-Host "branch=$branch head=$head uncommitted_files=$dirty" -ForegroundColor Cyan

# 2) checks
Invoke-Step 'ai-service pytest' 'ai-service' { & $py -m pytest -q } $null
Invoke-Step 'app tsc'           'app' { npx tsc --noEmit } 'node_modules'
Invoke-Step 'app lint'          'app' { npm run lint }     'node_modules'
Invoke-Step 'app vitest'        'app' { npm test }         'node_modules'
if (-not $SkipBuild) {
  Invoke-Step 'app build'       'app' { npm run build }    'node_modules'
}

# 3) summary
$summaryText = (($summary.ToArray() | Format-Table Step, Status, ExitCode -AutoSize | Out-String -Width 200))
Write-Host ''
Write-Host '================ SUMMARY ================' -ForegroundColor Cyan
Write-Host $summaryText
$final = @($report[0], '', $summaryText) + @($report | Select-Object -Skip 1)
$final | Set-Content -Path $reportPath -Encoding UTF8
Write-Host "Full report saved to: $reportPath" -ForegroundColor Cyan
Write-Host 'Paste the SUMMARY table (and the report file if anything FAILed) back to Claude.'
