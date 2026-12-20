<#
  r6 deploy-check: proves the site and the AI service work together (local or deployed).
  Local (both servers running):
    powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-check.ps1
  Deployed:
    powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-check.ps1 -AppUrl https://YOUR.vercel.app -AiUrl https://YOUR.onrender.com
  It only sends read requests and 3 chat questions. It never prints keys or tokens.
  A free Render service may need up to ~1 minute to wake up: the first check waits for it.
#>
param(
  [string]$AppUrl = 'http://localhost:3000',
  [string]$AiUrl  = 'http://localhost:8000'
)
$ErrorActionPreference = 'Continue'
$AppUrl = $AppUrl.TrimEnd('/'); $AiUrl = $AiUrl.TrimEnd('/')
$results = New-Object System.Collections.Generic.List[object]
function Rec([string]$Name, [string]$Status, [string]$Detail) {
  $color = @{ PASS = 'Green'; WARN = 'Yellow'; FAIL = 'Red' }[$Status]
  Write-Host ("[{0}] {1} - {2}" -f $Status, $Name, $Detail) -ForegroundColor $color
  $results.Add([pscustomobject]@{ Check = $Name; Status = $Status; Detail = $Detail })
}
function Get-Json([string]$Url, [int]$Timeout = 90) {
  try { return Invoke-RestMethod -Uri $Url -TimeoutSec $Timeout -ErrorAction Stop } catch { return $null }
}
function Post-Json([string]$Url, $Body, [int]$Timeout = 120) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  try {
    $json = $Body | ConvertTo-Json -Depth 8 -Compress
    $r = Invoke-RestMethod -Uri $Url -Method Post -ContentType 'application/json' -Body $json -TimeoutSec $Timeout -ErrorAction Stop
    return @{ ok = $true; data = $r; ms = $sw.ElapsedMilliseconds }
  } catch {
    return @{ ok = $false; error = $_.Exception.Message; ms = $sw.ElapsedMilliseconds }
  }
}

# 1) AI service health (waits for a sleeping free instance)
$llmOn = $false
$h = $null
for ($i = 1; $i -le 3 -and -not $h; $i++) { $h = Get-Json "$AiUrl/health" 90 }
if (-not $h) { Rec 'AI service /health' 'FAIL' "no answer from $AiUrl" }
else {
  $provs = @($h.providers) -join ', '
  Rec 'AI service /health' 'PASS' "providers: $provs; resting: $(@($h.cooling_down) -join ', '); environment: $($h.environment)"
  if (-not (@($h.providers) | Where-Object { $_ -ne 'local-nlu' })) {
    Rec 'LLM provider configured' 'WARN' 'only local-nlu is active: set at least one key (GEMINI_API_KEY, GROQ_API_KEY, CEREBRAS_API_KEY, MISTRAL_API_KEY or OPENROUTER_API_KEY) on the AI service for full answers'
  } else { $llmOn = $true; Rec 'LLM provider configured' 'PASS' 'an LLM provider is active' }
}

# 2) Catalog from the site
$p = Get-Json "$AppUrl/api/products" 120
if (-not $p) { Rec 'Site /api/products' 'FAIL' "no answer from $AppUrl" }
else {
  $n = @($p.products).Count
  if ($n -ge 100) { Rec 'Site /api/products' 'PASS' "$n products, $(@($p.categories).Count) categories" }
  else { Rec 'Site /api/products' 'WARN' "only $n products (expected 100)" }
  $noCost = -not ($p.products | Where-Object { $_.PSObject.Properties.Name -contains 'costCents' })
  if ($noCost) { Rec 'Public catalog hides cost' 'PASS' 'no costCents in the public projection' } else { Rec 'Public catalog hides cost' 'FAIL' 'costCents is exposed' }
}

# 3) Site -> AI service link
$s = Get-Json "$AppUrl/api/assistant/status" 90
if (-not $s) { Rec 'Site -> AI link (/api/assistant/status)' 'FAIL' 'no answer' }
else { Rec 'Site -> AI link (/api/assistant/status)' 'PASS' ($s | ConvertTo-Json -Compress -Depth 4) }

# 4) Chat questions through the site (the real path the browser uses)
$session = 'check-' + [guid]::NewGuid().ToString('N').Substring(0, 12)
$questions = @(
  @{ text = 'I need a wireless charger under $60'; budget = 60 },
  @{ text = 'Show me cheaper options'; budget = 60 },
  @{ text = 'Compare two noise cancelling headphones'; budget = 0 }
)
$persian = '[\u0600-\u06FF]'
foreach ($q in $questions) {
  $body = @{ message = $q.text; sessionId = $session }
  $r = Post-Json "$AppUrl/api/assistant" $body 120
  if (-not $r.ok) {
    if (-not $llmOn -and "$($r.error)" -match '503') { Rec "Chat: $($q.text)" 'WARN' "needs an LLM key (503 without one) after $($r.ms) ms" }
    else { Rec "Chat: $($q.text)" 'FAIL' "$($r.error) after $($r.ms) ms" }
    continue
  }
  $d = $r.data
  $cards = @($d.cards)
  $first = if ($cards.Count) { "$($cards[0].name) `$$([math]::Round($cards[0].priceCents / 100, 2))" } else { 'no cards' }
  $snippet = ("$($d.answer)" -replace '\s+', ' '); if ($snippet.Length -gt 110) { $snippet = $snippet.Substring(0, 110) + '...' }
  $issues = @()
  if ($d.status -ne 'answered' -and $d.status -ne 'needs_input') { $issues += "status=$($d.status)" }
  if ("$($d.answer)" -match $persian) { $issues += 'non-English script in answer' }
  if ($q.budget -gt 0 -and $cards.Count) {
    $over = $cards | Where-Object { $_.priceCents -gt ($q.budget * 100) }
    if ($over) { $issues += "card over budget: $(@($over)[0].name)" }
  }
  $detail = "path=$($d.answerPath) status=$($d.status) cards=$($cards.Count) first=[$first] $($r.ms) ms | $snippet"
  if ($issues.Count) { Rec "Chat: $($q.text)" 'FAIL' ("$detail | ISSUES: " + ($issues -join '; ')) }
  else { Rec "Chat: $($q.text)" 'PASS' "$detail" }
}

Write-Host ''
Write-Host '================ SUMMARY ================' -ForegroundColor Cyan
$results | Format-Table Check, Status -AutoSize | Out-String -Width 160 | Write-Host
$fails = @($results | Where-Object Status -eq 'FAIL').Count
$warns = @($results | Where-Object Status -eq 'WARN').Count
Write-Host "FAIL=$fails WARN=$warns"
if ($fails) { exit 1 } else { exit 0 }
