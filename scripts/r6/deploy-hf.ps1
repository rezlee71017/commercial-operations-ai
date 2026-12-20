<#
  Publishes the AI service or the website to a free Hugging Face Docker Space (no card, no phone).
  One time: create an account at huggingface.co and a token with WRITE access (Settings -> Access Tokens).
  Check what would be uploaded (uploads nothing):
    powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-hf.ps1 -Target ai -HfUser YOURNAME -DryRun
  Upload:
    $env:HF_TOKEN = "hf_..."      # the token stays in this terminal only
    powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-hf.ps1 -Target ai -HfUser YOURNAME
    powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-hf.ps1 -Target store -HfUser YOURNAME
  Each run replaces the Space's files and triggers a rebuild. Secrets (API keys) are set in the Space's
  Settings -> Variables and secrets, never in files.
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('ai', 'store')][string]$Target,
  [Parameter(Mandatory = $true)][string]$HfUser,
  [string]$SpaceName = '',
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$root = (git rev-parse --show-toplevel).Trim()
if (-not $SpaceName) { $SpaceName = if ($Target -eq 'ai') { 'rezalee-ai' } else { 'rezalee-store' } }

function Copy-Tree([string]$Src, [string]$Dst, [string[]]$SkipDirs, [string[]]$SkipFiles) {
  New-Item -ItemType Directory -Force -Path $Dst | Out-Null
  foreach ($item in Get-ChildItem -LiteralPath $Src -Force) {
    if ($item.PSIsContainer) {
      $skipDir = $false
      foreach ($pattern in $SkipDirs) { if ($item.Name -like $pattern) { $skipDir = $true } }
      if ($skipDir) { continue }
      Copy-Tree $item.FullName (Join-Path $Dst $item.Name) $SkipDirs $SkipFiles
    } else {
      $skip = $false
      foreach ($pattern in $SkipFiles) { if ($item.Name -like $pattern) { $skip = $true } }
      if (-not $skip) { Copy-Item -LiteralPath $item.FullName -Destination (Join-Path $Dst $item.Name) }
    }
  }
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("hf-$Target-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
$skipDirs = @('node_modules', '.next', '.data', '__pycache__', '.venv', '.pytest_cache', '.git', '*.egg-info')
$skipFiles = @('.env', '.env.local', '*.log', '*.pyc')

if ($Target -eq 'ai') {
  Copy-Tree (Join-Path $root 'ai-service') $tmp ($skipDirs + @('tests', 'evals', 'scripts')) ($skipFiles + @('README.md', '.env.example', 'openapi.json'))
  $port = 8000; $title = 'Rezalee AI service'
} else {
  Copy-Tree (Join-Path $root 'app') $tmp $skipDirs $skipFiles
  Copy-Item (Join-Path $root 'deploy/hf/store.Dockerfile') (Join-Path $tmp 'Dockerfile')
  Copy-Item (Join-Path $root 'deploy/hf/store.dockerignore') (Join-Path $tmp '.dockerignore')
  $port = 3000; $title = 'Rezalee store'
}
$readme = "---`ntitle: $title`nsdk: docker`napp_port: $port`npinned: false`n---`n`n$title. Built from https://github.com/rezlee71017/commercial-operations-ai`n"
[IO.File]::WriteAllText((Join-Path $tmp 'README.md'), $readme)

$files = @(Get-ChildItem -LiteralPath $tmp -Recurse -File)
Write-Host "Prepared $($files.Count) files for Space '$HfUser/$SpaceName' ($Target) in $tmp" -ForegroundColor Cyan
Get-ChildItem -LiteralPath $tmp -Force | ForEach-Object { Write-Host "  $($_.Name)" }
if ($DryRun) { Write-Host 'Dry run: nothing was uploaded.' -ForegroundColor Yellow; exit 0 }

$token = $env:HF_TOKEN
if (-not $token) {
  $secure = Read-Host 'Hugging Face token (write access)' -AsSecureString
  $token = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}
# Create the Space if it does not exist yet (409 = already exists, fine).
try {
  $body = @{ type = 'space'; name = $SpaceName; sdk = 'docker'; private = $false } | ConvertTo-Json -Compress
  Invoke-RestMethod -Uri 'https://huggingface.co/api/repos/create' -Method Post -ContentType 'application/json' -Headers @{ Authorization = "Bearer $token" } -Body $body | Out-Null
  Write-Host "Created Space $HfUser/$SpaceName"
} catch { Write-Host "Space create step: $($_.Exception.Message) (continuing; create it by hand on huggingface.co if the push fails)" -ForegroundColor Yellow }

Push-Location $tmp
git init -q -b main
git config user.email 'deploy@rezalee.local'; git config user.name 'rezalee-deploy'
git add -A; git commit -q -m "deploy $Target $(Get-Date -Format s)"
git push --force "https://${HfUser}:${token}@huggingface.co/spaces/${HfUser}/${SpaceName}" main 2>&1 | ForEach-Object { $_ -replace [regex]::Escape($token), '***' }
$code = $LASTEXITCODE
Pop-Location
Remove-Item -Recurse -Force $tmp
if ($code -ne 0) { Write-Host 'Push failed. Check the token (write access) and the Space name.' -ForegroundColor Red; exit 1 }
Write-Host "Done. Space: https://huggingface.co/spaces/$HfUser/$SpaceName" -ForegroundColor Green
Write-Host "Live URL (after the build finishes): https://$($HfUser.ToLower())-$($SpaceName.ToLower()).hf.space"
