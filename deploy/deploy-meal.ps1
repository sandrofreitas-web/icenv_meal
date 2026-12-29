# Script de Deploy FTPS para meal.icenvsp.com.br (Hostinger)
# Credenciais lidas de .env.deploy.local ou variaveis de ambiente (nunca hardcoded).
#
# Exemplos:
#   .\deploy\deploy-meal.ps1                 # Envia apenas frontend/dist para public_html
#   .\deploy\deploy-meal.ps1 -IncludeApi     # Envia frontend/dist + public_html/api
#   .\deploy\deploy-meal.ps1 -Full           # Envia frontend/dist + public_html/api + meal_backend (src, scripts, composer.json, vendor)
#   .\deploy\deploy-meal.ps1 -Full -SkipVendor # Envia backend sem reenviar vendor/
#   .\deploy\deploy-meal.ps1 -Full -DryRun         # Apenas lista o que seria enviado
#   .\deploy\deploy-meal.ps1 -Full -AllowInsecureTls # Quando o host FTP da Hostinger for apenas IP (ex.: 77.37.127.83)
param (
    [string]$EnvFile = ".env.deploy.local",
    [switch]$IncludeApi,
    [switch]$Full,
    [switch]$SkipVendor,
    [switch]$AllowInsecureTls,
    [switch]$DryRun,
    [switch]$Rollback
)

if (Test-Path -LiteralPath $EnvFile) {
    Get-Content -LiteralPath $EnvFile | ForEach-Object {
        $line = $_.Trim()
        if (-not $line -or $line.StartsWith("#")) { return }
        $idx = $line.IndexOf("=")
        if ($idx -gt 0) {
            $k = $line.Substring(0, $idx).Trim()
            $v = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
            if (-not [Environment]::GetEnvironmentVariable($k)) {
                [Environment]::SetEnvironmentVariable($k, $v, "Process")
            }
        }
    }
}

$FtpHost       = $env:ICENV_MEAL_FTP_HOST
$FtpUser       = $env:ICENV_MEAL_FTP_USER
$FtpPass       = $env:ICENV_MEAL_FTP_PASS
$RemotePub     = if ($env:ICENV_MEAL_REMOTE_PUBLIC)  { $env:ICENV_MEAL_REMOTE_PUBLIC.TrimEnd("/") }  else { "domains/icenvsp.com.br/public_html/meal" }
$RemoteBackend = if ($env:ICENV_MEAL_REMOTE_BACKEND) { $env:ICENV_MEAL_REMOTE_BACKEND.TrimEnd("/") } else { "domains/icenvsp.com.br/meal_backend" }

if ($Rollback) {
    Write-Host "Para rollback: restaure a tag Git anterior e execute este script sem -Rollback (ou promova a pasta backup no hPanel)." -ForegroundColor Yellow
    exit 0
}

if (-not $DryRun -and (-not $FtpHost -or -not $FtpUser -or -not $FtpPass)) {
    Write-Error "Defina ICENV_MEAL_FTP_HOST, ICENV_MEAL_FTP_USER e ICENV_MEAL_FTP_PASS em $EnvFile ou no ambiente."
    exit 1
}

$RepoRoot = (Get-Location).Path
$user = "$($FtpUser):$($FtpPass)"
$curlTlsArgs = @("--ssl-reqd")
if ($AllowInsecureTls) {
    $curlTlsArgs += "--insecure"
}
$failed = 0
$uploaded = 0

function Upload-Directory {
    param (
        [string]$LocalDir,
        [string]$RemoteDir,
        [string]$Label
    )
    if (-not (Test-Path -LiteralPath $LocalDir)) {
        Write-Error "$Label nao encontrado: $LocalDir"
        $script:failed++
        return
    }

    $files = Get-ChildItem -Path $LocalDir -Recurse -File
    Write-Host "[$Label] $($files.Count) arquivo(s) -> $RemoteDir" -ForegroundColor Cyan

    foreach ($file in $files) {
        $relative = $file.FullName.Substring($LocalDir.Length).Replace("\", "/").TrimStart("/")
        if ($relative -eq ".env" -or $relative -like "*/.env") {
            Write-Host "  (ignorado por seguranca) $relative" -ForegroundColor Yellow
            continue
        }
        $encodedRelative = [System.Uri]::EscapeUriString($relative)
        $url = "ftp://$FtpHost/$RemoteDir/$encodedRelative"

        if ($DryRun) {
            Write-Host "  [DRY-RUN] $relative -> $RemoteDir/$relative"
            $script:uploaded++
            continue
        }

        curl.exe --fail --show-error --silent @curlTlsArgs --ftp-create-dirs --user $user -T $file.FullName $url
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Falha no upload de [$Label]: $relative (exit $LASTEXITCODE)"
            $script:failed++
        } else {
            $script:uploaded++
        }
    }
}

function Upload-SingleFile {
    param (
        [string]$LocalFile,
        [string]$RemoteFilePath,
        [string]$Label
    )
    if (-not (Test-Path -LiteralPath $LocalFile)) {
        Write-Error "$Label nao encontrado: $LocalFile"
        $script:failed++
        return
    }
    if ($DryRun) {
        Write-Host "  [DRY-RUN] $Label -> $RemoteFilePath"
        $script:uploaded++
        return
    }
    $url = "ftp://$FtpHost/$RemoteFilePath"
    curl.exe --fail --show-error --silent @curlTlsArgs --ftp-create-dirs --user $user -T $LocalFile $url
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Falha no upload de [$Label] (exit $LASTEXITCODE)"
        $script:failed++
    } else {
        $script:uploaded++
    }
}

# 1. Frontend (sempre)
$distPath = Join-Path $RepoRoot "frontend\dist"
if (-not (Test-Path -LiteralPath $distPath)) {
    Write-Error "frontend\dist nao encontrado. Rode o build antes do deploy."
    exit 1
}
Upload-Directory -LocalDir $distPath -RemoteDir $RemotePub -Label "frontend/dist"

# 2. API publica (public_html/api)
if ($IncludeApi -or $Full) {
    $apiPath = Join-Path $RepoRoot "backend\public_html\api"
    Upload-Directory -LocalDir $apiPath -RemoteDir "$RemotePub/api" -Label "public_html/api"
}

# 3. Backend privado (meal_backend fora de public_html)
if ($Full) {
    Upload-Directory -LocalDir (Join-Path $RepoRoot "backend\src")     -RemoteDir "$RemoteBackend/src"     -Label "meal_backend/src"
    Upload-Directory -LocalDir (Join-Path $RepoRoot "backend\scripts") -RemoteDir "$RemoteBackend/scripts" -Label "meal_backend/scripts"
    Upload-SingleFile -LocalFile (Join-Path $RepoRoot "backend\composer.json") -RemoteFilePath "$RemoteBackend/composer.json" -Label "meal_backend/composer.json"
    if (-not $SkipVendor) {
        Upload-Directory -LocalDir (Join-Path $RepoRoot "backend\vendor") -RemoteDir "$RemoteBackend/vendor" -Label "meal_backend/vendor"
    }
}

if ($failed -gt 0) {
    Write-Error "Deploy falhou em $failed arquivo(s)."
    exit 1
}

if ($DryRun) {
    Write-Host "Dry-run concluido: $uploaded arquivo(s) seriam enviados." -ForegroundColor Green
} else {
    Write-Host "Deploy de meal.icenvsp.com.br concluido ($uploaded arquivo(s) enviados)." -ForegroundColor Green
}
