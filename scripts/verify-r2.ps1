[CmdletBinding()]
param(
    [switch]$SkipBuild
)

# Read-only verification runner for the applied R2 batches.
# It does not start the app, alter the database, install packages, or print secret values.

$ErrorActionPreference = 'Continue'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$RunStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$LogDir = Join-Path $env:TEMP "rezlee-r2-verification-$RunStamp"
New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
$script:Results = New-Object System.Collections.Generic.List[object]

function Invoke-Check {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$WorkingDirectory,
        [Parameter(Mandatory = $true)][string]$Executable,
        [string[]]$Arguments = @()
    )

    $safeName = ($Name -replace '[^A-Za-z0-9._-]', '-')
    $logPath = Join-Path $LogDir "$safeName.log"
    Write-Host "`n===== $Name =====" -ForegroundColor Cyan
    $exitCode = 1
    Push-Location $WorkingDirectory
    try {
        & $Executable @Arguments 2>&1 | ForEach-Object {
            $line = [string]$_
            Write-Host $line
            Add-Content -LiteralPath $logPath -Value $line -Encoding UTF8
        }
        if ($null -ne $LASTEXITCODE) {
            $exitCode = [int]$LASTEXITCODE
        } else {
            $exitCode = 0
        }
    } catch {
        $message = $_.Exception.Message
        Write-Host $message -ForegroundColor Red
        Add-Content -LiteralPath $logPath -Value $message -Encoding UTF8
        $exitCode = 1
    } finally {
        Pop-Location
    }

    $status = if ($exitCode -eq 0) { 'PASS' } else { 'FAIL' }
    $script:Results.Add([pscustomobject]@{ Check = $Name; Status = $status; ExitCode = $exitCode; Log = $logPath })
    Write-Host "$status (exit $exitCode)" -ForegroundColor $(if ($exitCode -eq 0) { 'Green' } else { 'Red' })
}

function Read-DotEnvFile {
    param([string]$Path)
    $values = @{}
    if (-not (Test-Path -LiteralPath $Path)) { return $values }
    foreach ($line in Get-Content -LiteralPath $Path) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
            $value = $Matches[2].Trim()
            if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
                $value = $value.Substring(1, [Math]::Max(0, $value.Length - 2))
            }
            $values[$Matches[1]] = $value
        }
    }
    return $values
}

Write-Host 'Rezalee R2 verification — no browser will be opened.' -ForegroundColor Green
Write-Host "Repository: $RepoRoot"
Write-Host "Logs: $LogDir"

Write-Host "`n===== RUNTIME VERSIONS =====" -ForegroundColor Cyan
node --version
npm --version
python --version

Write-Host "`n===== LOCAL ENVIRONMENT CHECK (VALUES HIDDEN) =====" -ForegroundColor Cyan
$webEnvPath = Join-Path $RepoRoot 'app/.env.local'
$serviceEnvPath = Join-Path $RepoRoot 'ai-service/.env'
$webEnv = Read-DotEnvFile $webEnvPath
$serviceEnv = Read-DotEnvFile $serviceEnvPath
Write-Host ("app/.env.local: " + $(if (Test-Path $webEnvPath) { 'present' } else { 'missing' }))
Write-Host ("ai-service/.env: " + $(if (Test-Path $serviceEnvPath) { 'present' } else { 'missing' }))
foreach ($key in @('AI_SERVICE_URL', 'AI_SERVICE_TOKEN', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'OPERATOR_TOKEN')) {
    $present = $webEnv.ContainsKey($key) -and -not [string]::IsNullOrWhiteSpace([string]$webEnv[$key])
    if ($key -eq 'GEMINI_API_KEY' -or $key -eq 'OPENROUTER_API_KEY') {
        $present = ($serviceEnv.ContainsKey($key) -and -not [string]::IsNullOrWhiteSpace([string]$serviceEnv[$key])) -or ($webEnv.ContainsKey($key) -and -not [string]::IsNullOrWhiteSpace([string]$webEnv[$key]))
    }
    if ($key -eq 'OPERATOR_TOKEN') {
        Write-Host ("$key (web): " + $(if ($present) { 'SET' } else { 'NOT SET — allowed only in local development' }))
    } elseif ($key -eq 'AI_SERVICE_TOKEN') {
        $webToken = [string]$webEnv['AI_SERVICE_TOKEN']
        $serviceToken = [string]$serviceEnv['AI_SERVICE_TOKEN']
        $state = if ($webToken -and $serviceToken -and $webToken -ceq $serviceToken) { 'MATCH' } elseif ($webToken -or $serviceToken) { 'MISSING OR MISMATCHED ON ONE SIDE' } else { 'NOT SET (development may run without it; production must set it)' }
        Write-Host "$key (shared): $state"
    } else {
        Write-Host ("${key}: " + $(if ($present) { 'SET' } else { 'NOT SET' }))
    }
}

$AppDir = Join-Path $RepoRoot 'app'
$ServiceDir = Join-Path $RepoRoot 'ai-service'

Invoke-Check -Name 'Git diff check' -WorkingDirectory $RepoRoot -Executable 'git' -Arguments @('diff', '--check')
Invoke-Check -Name 'Frontend ESLint' -WorkingDirectory $AppDir -Executable 'npm.cmd' -Arguments @('run', 'lint')
Invoke-Check -Name 'Frontend TypeScript' -WorkingDirectory $AppDir -Executable 'npm.cmd' -Arguments @('run', 'typecheck')
Invoke-Check -Name 'Frontend Vitest' -WorkingDirectory $AppDir -Executable 'npm.cmd' -Arguments @('test', '--', '--reporter=dot')
if (-not $SkipBuild) {
    Invoke-Check -Name 'Next production build' -WorkingDirectory $AppDir -Executable 'npm.cmd' -Arguments @('run', 'build')
} else {
    $script:Results.Add([pscustomobject]@{ Check = 'Next production build'; Status = 'SKIPPED'; ExitCode = 0; Log = '' })
}
Invoke-Check -Name 'Python pytest' -WorkingDirectory $ServiceDir -Executable 'python' -Arguments @('-m', 'pytest', '-q')
Invoke-Check -Name 'Python compileall' -WorkingDirectory $ServiceDir -Executable 'python' -Arguments @('-m', 'compileall', '-q', 'app', 'scripts', 'tests')

Write-Host "`n===== SUMMARY =====" -ForegroundColor Cyan
$script:Results | Format-Table -AutoSize
$summaryPath = Join-Path $LogDir 'summary.txt'
$script:Results | Format-Table -AutoSize | Out-String | Set-Content -LiteralPath $summaryPath -Encoding UTF8
Write-Host "Detailed logs: $LogDir"

$failed = @($script:Results | Where-Object { $_.Status -eq 'FAIL' })
if ($failed.Count -gt 0) {
    Write-Host "`n$($failed.Count) check(s) failed. Do not treat R2 as verified yet." -ForegroundColor Red
    exit 1
}
Write-Host "`nAll selected checks passed. Browser E2E and live-provider checks remain separate." -ForegroundColor Green
exit 0
