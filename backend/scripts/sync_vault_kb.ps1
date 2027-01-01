# sync_vault_kb.ps1
# Importacao UNIDIRECIONAL e sanitizada das notas de 05_Areas\02_Igreja\ do main_vault:
#   1) Copia inicial sanitizada -> I:\Meu Drive\01. MEAL\Acervo_Portal\
#   2) Seed SQL -> backend/sql/003_seed_kb_from_vault.sql (com folder_path, sort_order, is_published)
# Seguranca:
#   - Remove frontmatter YAML e blocos mermaid
#   - Converte [[wikilinks|Texto]] -> Texto
#   - Remove links file:/// e caminhos locais (I:\, J:\, G:\, C:\Docker)
#   - Omite linhas com dados bancarios detalhados (Conta Corrente / Ag:) e referencias a nexus-mem / Oracle VPS 2
#   - NAO inclui senhas e NUNCA toca em I:\Meu Drive\02. Infraestrutura\cofre

param(
    [string]$VaultRoot = "G:\Meu Drive\main_vault",
    [string]$DriveAcervoRoot = "I:\Meu Drive\01. MEAL\Acervo_Portal",
    [string]$OutSql = "I:\Meu Drive\01. MEAL\Acervo_Portal\_sql\003_seed_kb_from_vault.sql"
)

$ErrorActionPreference = "Stop"

$specs = @(
    # Raiz
    @{
        Slug       = "memoria-institucional"
        Category   = "MEMORIA"
        FolderPath = ""
        SortOrder  = 10
        Title      = "Memorial Institucional - ICENV (desde 1912)"
        Notice     = ""
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\ICENV_Memoria_Institucional.md"
    },
    @{
        Slug       = "igreja-drive-indice"
        Category   = "GOVERNANCA"
        FolderPath = ""
        SortOrder  = 20
        Title      = "Guia de Pastas do Drive Institucional"
        Notice     = "Revisar se este guia deve permanecer visível após avaliação de conteúdo."
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\Igreja_Drive.md"
    },
    # 01_MEAL
    @{
        Slug       = "estatuto-icenv"
        Category   = "GOVERNANCA"
        FolderPath = "01_MEAL"
        SortOrder  = 5
        Title      = "Estatuto Social da ICENV"
        Notice     = ""
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\01_MEAL\Estatuto_ICENV.md"
    },
    @{
        Slug       = "governanca-e-lideranca"
        Category   = "GOVERNANCA"
        FolderPath = "01_MEAL"
        SortOrder  = 10
        Title      = "Governança, Estatuto e Liderança (Biênio 2026-2027)"
        Notice     = ""
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\01_MEAL\Governanca_e_Lideranca.md"
    },
    @{
        Slug       = "membresia-ativa"
        Category   = "MEMBRESIA"
        FolderPath = "01_MEAL"
        SortOrder  = 20
        Title      = "Relação Nominal de Membros Ativos (58 membros)"
        Notice     = "Referente à lista de presença da AGO de 24/09/2023. Aguardando atualização com a ata registrada de 2025."
        Scope      = "PRESBITERIO_ONLY"
        RelPath    = "05_Areas\02_Igreja\01_MEAL\Membresia_Ativa.md"
    },
    @{
        Slug       = "diretrizes-trabalhistas-esocial"
        Category   = "GOVERNANCA"
        FolderPath = "01_MEAL"
        SortOrder  = 30
        Title      = "Diretrizes Trabalhistas e eSocial"
        Notice     = "Conteúdo importado para avaliação da liderança antes da liberação geral."
        Scope      = "PRESBITERIO_ONLY"
        RelPath    = "05_Areas\02_Igreja\01_MEAL\Diretrizes_Trabalhistas_e_eSocial.md"
    },
    @{
        Slug       = "procedimentos-contratacao-limpeza-obras-2027"
        Category   = "GOVERNANCA"
        FolderPath = "01_MEAL"
        SortOrder  = 40
        Title      = "Procedimentos de Contratação (Limpeza e Obras 2027)"
        Notice     = "Conteúdo importado para avaliação da liderança."
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\01_MEAL\Procedimentos_Contratacao_Limpeza_e_Obras_2027.md"
    },
    @{
        Slug       = "tesouraria-e-fiscal"
        Category   = "GOVERNANCA"
        FolderPath = "01_MEAL"
        SortOrder  = 50
        Title      = "Tesouraria e Fiscal (Referência Institucional)"
        Notice     = "A gestão financeira detalhada permanece exclusivamente em tesouraria.icenvsp.com.br."
        Scope      = "PRESBITERIO_ONLY"
        RelPath    = "05_Areas\02_Igreja\01_MEAL\Tesouraria_e_Fiscal.md"
    },
    # 02_Infraestrutura
    @{
        Slug       = "manutencao-predial"
        Category   = "INFRAESTRUTURA"
        FolderPath = "02_Infraestrutura"
        SortOrder  = 10
        Title      = "Manutenção Predial"
        Notice     = "Conteúdo importado para avaliação da liderança."
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\02_Infraestrutura\Manutencao_Predial.md"
    },
    @{
        Slug       = "mapeamento-de-rede"
        Category   = "INFRAESTRUTURA"
        FolderPath = "02_Infraestrutura"
        SortOrder  = 20
        Title      = "Mapeamento de Rede"
        Notice     = "Revisar sensibilidade técnica antes da liberação aos demais membros."
        Scope      = "PRESBITERIO_ONLY"
        RelPath    = "05_Areas\02_Igreja\02_Infraestrutura\Mapeamento_de_Rede.md"
    },
    # 03_Projetos
    @{
        Slug       = "obras-icenv-2026"
        Category   = "PROJETOS"
        FolderPath = "03_Projetos"
        SortOrder  = 10
        Title      = "Obras ICENV 2026"
        Notice     = "Conteúdo importado para avaliação da liderança."
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\03_Projetos\Obras_ICENV_2026.md"
    },
    # 04_Ministerial
    @{
        Slug       = "vida-eclesiastica-e-ensino"
        Category   = "MINISTERIAL"
        FolderPath = "04_Ministerial"
        SortOrder  = 10
        Title      = "Vida Eclesiástica, Ensino, Ação Social e Missões"
        Notice     = ""
        Scope      = "MEAL_ALL"
        RelPath    = "05_Areas\02_Igreja\04_Ministerial\Vida_Eclesiastica_e_Ensino.md"
    }
)

function Sanitize-Markdown([string]$raw) {
    $text = $raw.TrimStart([char]0xFEFF)
    $text = [regex]::Replace($text, '(?ms)\A---\r?\n.*?\r?\n---\r?\n?', '')
    $text = [regex]::Replace($text, '(?ms)```mermaid.*?```', '')
    $text = [regex]::Replace($text, '\[\[[^\]|]+\|([^\]]+)\]\]', '$1')
    $text = [regex]::Replace($text, '\[\[([^\]]+)\]\]', '$1')
    $text = [regex]::Replace($text, '\[([^\]]+)\]\(file:///[^)]+\)', '$1')

    $cleanLines = foreach ($line in ($text -split "\r?\n")) {
        if ($line -match 'Conta Corrente:|Agência:|Agencia:|00\. Financeiro|J:\\Meu Drive|nexus-mem|Oracle VPS 2|C:\\Docker|file:///') {
            continue
        }
        $l = $line -replace '`[A-Z]:\\[^`]*`', ''
        $l = $l -replace '\*\*Pasta física.*?:?\*\*', ''
        $l
    }

    $result = ($cleanLines -join "`n").Trim()
    $result = [regex]::Replace($result, '\A#\s+[^\n]+\n+', '')
    $result = $result -replace 'dentro do `main_vault`', 'da igreja'
    $result = [regex]::Replace($result, "(\n){3,}", "`n`n")
    return $result.Trim()
}

function Escape-SqlString([string]$s) {
    return $s.Replace("\", "\\").Replace("'", "''").Replace("`r", "").Replace("`n", "\n")
}

$copyToDrive = Test-Path -LiteralPath "I:\Meu Drive\01. MEAL"
if ($copyToDrive -and -not (Test-Path -LiteralPath $DriveAcervoRoot)) {
    New-Item -ItemType Directory -Path $DriveAcervoRoot -Force | Out-Null
}

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("-- Gerado automaticamente por backend/scripts/sync_vault_kb.ps1 (importacao unidirecional sanitizada)")
[void]$sb.AppendLine("-- Fonte canonica: G:\Meu Drive\main_vault\05_Areas\02_Igreja\")
[void]$sb.AppendLine("-- Copia sanitizada no Drive: I:\Meu Drive\01. MEAL\Acervo_Portal\")
[void]$sb.AppendLine("SET NAMES utf8mb4;")
[void]$sb.AppendLine("")

foreach ($sp in $specs) {
    $full = Join-Path $VaultRoot $sp.RelPath
    if (-not (Test-Path -LiteralPath $full)) {
        Write-Host "  [WARN] Nota nao encontrada: $full" -ForegroundColor Yellow
        continue
    }
    $raw = Get-Content -LiteralPath $full -Raw -Encoding UTF8
    $clean = Sanitize-Markdown $raw

    if ($copyToDrive) {
        $targetDir = if ($sp.FolderPath) { Join-Path $DriveAcervoRoot $sp.FolderPath } else { $DriveAcervoRoot }
        if (-not (Test-Path -LiteralPath $targetDir)) {
            New-Item -ItemType Directory -Path $targetDir -Force | Out-Null
        }
        $fileName = [System.IO.Path]::GetFileName($sp.RelPath)
        $targetFile = Join-Path $targetDir $fileName
        $mdHeader = "# $($sp.Title)`n`n"
        Set-Content -LiteralPath $targetFile -Value ($mdHeader + $clean + "`n") -Encoding UTF8 -NoNewline
    }

    $noticeSql = if ($sp.Notice) { "'" + (Escape-SqlString $sp.Notice) + "'" } else { "NULL" }
    $sql = @"
INSERT INTO meal_kb_articles (slug, category, folder_path, sort_order, title, notice, access_scope, is_published, body_markdown, source_note, synced_at)
VALUES (
  '$(Escape-SqlString $sp.Slug)',
  '$(Escape-SqlString $sp.Category)',
  '$(Escape-SqlString $sp.FolderPath)',
  $($sp.SortOrder),
  '$(Escape-SqlString $sp.Title)',
  $noticeSql,
  '$(Escape-SqlString $sp.Scope)',
  1,
  '$(Escape-SqlString $clean)',
  '$(Escape-SqlString $sp.RelPath)',
  UTC_TIMESTAMP()
)
ON DUPLICATE KEY UPDATE
  category = VALUES(category),
  folder_path = VALUES(folder_path),
  sort_order = VALUES(sort_order),
  title = VALUES(title),
  notice = VALUES(notice),
  access_scope = VALUES(access_scope),
  is_published = VALUES(is_published),
  body_markdown = VALUES(body_markdown),
  source_note = VALUES(source_note),
  synced_at = UTC_TIMESTAMP();

"@
    [void]$sb.AppendLine($sql)
    Write-Host "  [OK] $($sp.FolderPath)/$($sp.Slug) ($($sp.Scope) | $($clean.Length) chars)" -ForegroundColor Green
}

$outSqlDir = [System.IO.Path]::GetDirectoryName($OutSql)
if ($outSqlDir -and -not (Test-Path -LiteralPath $outSqlDir)) {
    New-Item -ItemType Directory -Path $outSqlDir -Force | Out-Null
}
Set-Content -LiteralPath $OutSql -Value $sb.ToString() -Encoding UTF8 -NoNewline
Write-Host "Seed gerado em: $OutSql" -ForegroundColor Cyan
if ($copyToDrive) {
    Write-Host "Copia sanitizada gravada em: $DriveAcervoRoot" -ForegroundColor Cyan
}
