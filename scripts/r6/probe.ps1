<#
  r6 probe: READ-ONLY look at the repo so Claude can build the next pieces (deploy, DB, AI wiring)
  against the real files instead of guessing.
  Run from anywhere inside the repo:
    powershell -ExecutionPolicy Bypass -File .\scripts\r6\probe.ps1
  It changes nothing. It prints env variable NAMES only (never values) and saves the output
  to Downloads\r6_probe.txt.
#>
$ErrorActionPreference = 'Continue'
$root = (git rev-parse --show-toplevel 2>$null)
if (-not $root) { Write-Host 'Run this inside the repo.' -ForegroundColor Red; exit 1 }
Set-Location $root.Trim()

$dl = Join-Path $HOME 'Downloads'
if (-not (Test-Path $dl)) { $dl = $HOME }
$outPath = Join-Path $dl 'r6_probe.txt'

$lines = New-Object System.Collections.Generic.List[string]
function Section([string]$t) { $lines.Add(''); $lines.Add("## $t") }
function Put($x) { foreach ($l in @($x)) { if ($null -ne $l -and "$l".Length -gt 0) { $lines.Add("$l") } } }
function Safe([scriptblock]$b) { try { & $b 2>&1 | ForEach-Object { "$_" } } catch { "error: $_" } }

$tracked = @(git ls-files)

Section 'Git'
Put ("branch: " + (git rev-parse --abbrev-ref HEAD))
Put ("head:   " + (git log -1 --format='%h %s'))
Put ("uncommitted files: " + @(git status --short).Count)
git rev-parse --verify -q origin/main *> $null
if ($LASTEXITCODE -eq 0) { Put ("behind/ahead of origin/main: " + (Safe { git rev-list --left-right --count origin/main...HEAD })) } else { Put 'origin/main not found locally (run: git fetch origin)' }
Put 'local branches:'
Put (Safe { git branch -vv } | Select-Object -First 40)

Section 'Tool versions'
Put ("node:   " + (Safe { node -v }))
Put ("npm:    " + (Safe { npm -v }))
Put ("python: " + (Safe { python --version }))
Put ("git:    " + (Safe { git --version }))

Section 'Tracked env example files and variable NAMES (no values)'
$envFiles = $tracked | Where-Object { $_ -match '(^|/)\.env[^/]*\.(example|sample)$' -or $_ -match '(^|/)env\.example$' }
if (-not $envFiles) { Put '(no .env example file is tracked)' }
foreach ($f in $envFiles) {
  $names = Get-Content $f | ForEach-Object { if ($_ -match '^\s*#?\s*([A-Z][A-Z0-9_]+)\s*=') { $Matches[1] } }
  Put "${f}: $($names -join ', ')"
}
Section 'SECURITY: real env files that are tracked by git (should be empty)'
$bad = $tracked | Where-Object { $_ -match '(^|/)\.env($|\.local$|\.production$|\.development$)' }
if ($bad) { Put $bad } else { Put '(none - good)' }

Section 'Deployment-related files that exist'
$dep = $tracked | Where-Object { $_ -match '(^|/)(Dockerfile|docker-compose[^/]*|vercel\.json|render\.yaml|fly\.toml|railway\.[a-z]+|Procfile|netlify\.toml)$' -or $_ -match '^\.github/workflows/' }
if ($dep) { Put $dep } else { Put '(none)' }

Section 'app/package.json script names'
if (Test-Path 'app/package.json') {
  $pj = Get-Content 'app/package.json' -Raw | ConvertFrom-Json
  Put (($pj.scripts.PSObject.Properties | ForEach-Object { $_.Name }) -join ', ')
} else { Put '(app/package.json not found)' }

Section 'Next.js API routes'
Put ($tracked | Where-Object { $_ -match '^app/src/app/api/.*route\.(ts|js)$' })

Section 'FastAPI endpoints (ai-service)'
Put (Safe { git grep -n -E "@(router|app)\.(get|post|put|delete|patch)\(" -- ai-service } | Select-Object -First 40)

Section 'Where the site chat is wired (api/assistant, chatAdapter)'
Put (Safe { git grep -n -E "api/assistant|chatAdapter" -- app/src } | Select-Object -First 30)

Section 'Images: tracked files per type under app/public, manifests, remote image hosts in source'
$img = $tracked | Where-Object { $_ -match '^app/public/.*\.(png|jpe?g|webp|avif|svg)$' }
Put ("tracked image files under app/public: " + @($img).Count)
Put ($img | ForEach-Object { [System.IO.Path]::GetExtension($_).ToLower() } | Group-Object | ForEach-Object { "  $($_.Name): $($_.Count)" })
Put ("manifest-like files: " + (($tracked | Where-Object { $_ -match 'manifest' }) -join ', '))
Put (Safe { git grep -c -E "unsplash|pexels|pixabay" -- app/src })

Section 'Database'
Put ($tracked | Where-Object { $_ -match '(\.sql$|drizzle.*\.(ts|json)$|schema\.ts$)' } | Select-Object -First 30)
Put 'files mentioning supabase:'
Put (Safe { git grep -l -i supabase -- app ai-service } | Select-Object -First 15)

$lines | Set-Content -Path $outPath -Encoding UTF8
$lines | ForEach-Object { Write-Host $_ }
Write-Host ''
Write-Host "Saved to: $outPath" -ForegroundColor Cyan
Write-Host 'Paste the whole output back to Claude.'
