# Script de Deploy FTPS para meal.icenvsp.com.br (Hostinger)
# Credenciais lidas de .env.deploy.local ou variaveis de ambiente (nunca hardcoded).
param (
    [string]$EnvFile = ".env.deploy.local",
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

$FtpHost   = $env:ICENV_MEAL_FTP_HOST
$FtpUser   = $env:ICENV_MEAL_FTP_USER
$FtpPass   = $env:ICENV_MEAL_FTP_PASS
$RemotePub = if ($env:ICENV_MEAL_REMOTE_PUBLIC) { $env:ICENV_MEAL_REMOTE_PUBLIC } else { "domains/meal.icenvsp.com.br/public_html" }

if (-not $FtpHost -or -not $FtpUser -or -not $FtpPass) {
    Write-Error "Defina ICENV_MEAL_FTP_HOST, ICENV_MEAL_FTP_USER e ICENV_MEAL_FTP_PASS em $EnvFile ou no ambiente."
    exit 1
}

if ($Rollback) {
    Write-Host "Para rollback: restaure a tag Git anterior e execute este script sem -Rollback (ou promova a pasta backup no hPanel)." -ForegroundColor Yellow
    exit 0
}

$distPath = Join-Path (Get-Location) "frontend\dist"
if (-not (Test-Path -LiteralPath $distPath)) {
    Write-Error "frontend\dist nao encontrado. Rode o build antes do deploy."
    exit 1
}

$user = "$($FtpUser):$($FtpPass)"
$ftpBase = "ftp://$FtpHost/$RemotePub"
$failed = 0

Write-Host "Enviando frontend/dist para $RemotePub via FTPS..." -ForegroundColor Cyan
Get-ChildItem -Path $distPath -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($distPath.Length).Replace("\", "/").TrimStart("/")
    $encodedRelative = [System.Uri]::EscapeUriString($relative)
    $url = "$ftpBase/$encodedRelative"
    curl.exe --fail --show-error --silent --ssl-reqd --ftp-create-dirs --user $user -T $_.FullName $url
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Falha no upload de: $relative (exit $LASTEXITCODE)"
        $failed++
    }
}

if ($failed -gt 0) {
    Write-Error "Deploy falhou em $failed arquivo(s)."
    exit 1
}

Write-Host "Deploy de meal.icenvsp.com.br concluido." -ForegroundColor Green
