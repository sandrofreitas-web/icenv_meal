# ICENV MEAL — Suite automatizada de Smoke Tests (Auth, CSRF, RBAC, CORS, Public API e PDF)
param(
    [string]$BaseUrl = "http://localhost:8085"
)

$ErrorActionPreference = 'Stop'
$passed = 0
$failed = 0

function Assert-Check {
    param([string]$Name, [bool]$Condition, [string]$Detail = "")
    if ($Condition) {
        Write-Host "[OK]   $Name" -ForegroundColor Green
        $script:passed++
    } else {
        Write-Host "[FAIL] $Name $Detail" -ForegroundColor Red
        $script:failed++
    }
}

# 1. Health check
$health = curl.exe -s -w "`n%{http_code}" "$BaseUrl/api/health"
$healthLines = $health -split "`n"
Assert-Check "GET /api/health returns 200 ok" ($healthLines[-1].Trim() -eq "200" -and $healthLines[0] -match '"status":"ok"') $health

# 2. Public endpoints + CORS (icenvsp.com.br, www.icenvsp.com.br, localhost:3070)
foreach ($orig in @("https://icenvsp.com.br", "https://www.icenvsp.com.br", "http://localhost:3070")) {
    $headers = curl.exe -s -i -H "Origin: $orig" "$BaseUrl/api/public/sermons"
    Assert-Check "CORS allow-origin for $orig" ($headers -match "HTTP/1\.1 200" -and $headers -match [regex]::Escape("Access-Control-Allow-Origin: $orig"))
}

foreach ($ep in @("/api/public/events", "/api/public/sermons", "/api/public/schedules", "/api/public/carousel")) {
    $code = curl.exe -s -o NUL -w "%{http_code}" "$BaseUrl$ep"
    Assert-Check "GET $ep returns 200" ($code.Trim() -eq "200") "HTTP=$code"
}

# 3. Public messages validation + honeypot (no CSRF required)
$tmpJson1 = Join-Path $env:TEMP "icenv_smoke_invalid.json"
$tmpJson2 = Join-Path $env:TEMP "icenv_smoke_honey.json"
[System.IO.File]::WriteAllText($tmpJson1, '{"name":"","email":"bad","message":"x"}', [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($tmpJson2, '{"name":"Bot","email":"bot@test.com","message":"Spam message","website":"http://spam.tld"}', [System.Text.UTF8Encoding]::new($false))

$msgInvalid = curl.exe -s -o NUL -w "%{http_code}" -X POST -H "Content-Type: application/json" --data-binary "@$tmpJson1" "$BaseUrl/api/public/messages"
Assert-Check "POST /api/public/messages invalid payload returns 422" ($msgInvalid.Trim() -eq "422") "HTTP=$msgInvalid"

$msgHoney = curl.exe -s -o NUL -w "%{http_code}" -X POST -H "Content-Type: application/json" --data-binary "@$tmpJson2" "$BaseUrl/api/public/messages"
Assert-Check "POST /api/public/messages honeypot silently returns 201" ($msgHoney.Trim() -eq "201") "HTTP=$msgHoney"

Remove-Item -Force -ErrorAction SilentlyContinue $tmpJson1, $tmpJson2

# 4. Protected endpoints reject anonymous access (401/403)
foreach ($priv in @("/api/auth/me", "/api/dashboard", "/api/users", "/api/events", "/api/minutes", "/api/site/messages", "/api/documents/1/download")) {
    $code = curl.exe -s -o NUL -w "%{http_code}" "$BaseUrl$priv"
    Assert-Check "Anonymous GET $priv rejected with 401" ($code.Trim() -eq "401") "HTTP=$code"
}

$mutNoCsrf = curl.exe -s -o NUL -w "%{http_code}" -X POST -H "Content-Type: application/json" -d '{}' "$BaseUrl/api/events"
Assert-Check "POST /api/events without CSRF rejected with 403" ($mutNoCsrf.Trim() -eq "403") "HTTP=$mutNoCsrf"

$bulkNoCsrf = curl.exe -s -o NUL -w "%{http_code}" -X POST -H "Content-Type: application/json" -d '{}' "$BaseUrl/api/action-items/bulk"
Assert-Check "POST /api/action-items/bulk without CSRF rejected with 403" ($bulkNoCsrf.Trim() -eq "403") "HTTP=$bulkNoCsrf"

$ingestNoCsrf = curl.exe -s -o NUL -w "%{http_code}" -X POST "$BaseUrl/api/meal/ingest-ata-pdf"
Assert-Check "POST /api/meal/ingest-ata-pdf without CSRF rejected with 403" ($ingestNoCsrf.Trim() -eq "403") "HTTP=$ingestNoCsrf"

# 5. Pre-login CSRF endpoint sets cookie + returns token
$csrfRes = curl.exe -s -w "`n%{http_code}" "$BaseUrl/api/auth/csrf"
$csrfLines = $csrfRes -split "`n"
Assert-Check "GET /api/auth/csrf returns 200 and csrf_token" ($csrfLines[-1].Trim() -eq "200" -and $csrfLines[0] -match '"csrf_token":"[0-9a-f]{64}"')

Write-Host ""
Write-Host "Resultado Smoke Tests: $passed aprovados, $failed falhas."
if ($failed -gt 0) { exit 1 }
