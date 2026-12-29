# sync_vault_kb.ps1
# Importacao UNIDIRECIONAL e sanitizada das 4 notas autorizadas do main_vault -> backend/sql/003_seed_kb_from_vault.sql
# - Remove frontmatter YAML
# - Converte [[wikilinks|Texto]] -> Texto
# - Remove links file:/// e caminhos locais (I:\, J:\, G:\, C:\Docker)
# - Omite linhas com dados bancarios sensiveis (Conta Corrente / Ag:) e referencias a nexus-mem / Oracle VPS 2
# - NAO inclui senhas

param(
    [string]$VaultRoot = "G:\Meu Drive\main_vault",
    [string]$OutSql = "C:\Docker\projects\icenv_meal\backend\sql\003_seed_kb_from_vault.sql"
)

$ErrorActionPreference = "Stop"

$specs = @(
    @{
        Slug     = "memoria-institucional"
        Category = "MEMORIA"
        Title    = "Memorial Institucional — ICENV (desde 1912)"
        Notice   = ""
        Scope    = "MEAL_ALL"
        RelPath  = "05_Areas\02_Igreja\ICENV_Memoria_Institucional.md"
    },
    @{
        Slug     = "governanca-e-lideranca"
        Category = "GOVERNANCA"
        Title    = "Governança, Estatuto e Liderança (Biênio 2026–2027)"
        Notice   = ""
        Scope    = "MEAL_ALL"
        RelPath  = "05_Areas\02_Igreja\01_MEAL\Governanca_e_Lideranca.md"
    },
    @{
        Slug     = "vida-eclesiastica-e-ensino"
        Category = "MINISTERIAL"
        Title    = "Vida Eclesiástica, Ensino, Ação Social e Missões"
        Notice   = ""
        Scope    = "MEAL_ALL"
        RelPath  = "05_Areas\02_Igreja\04_Ministerial\Vida_Eclesiastica_e_Ensino.md"
    },
    @{
        Slug     = "membresia-ativa"
        Category = "MEMBRESIA"
        Title    = "Relação Nominal de Membros Ativos (58 membros)"
        Notice   = "Referente à lista de presença da AGO de 24/09/2023 — aguardando atualização com a ata registrada de 2025."
        Scope    = "PRESBITERIO_ONLY"
        RelPath  = "05_Areas\02_Igreja\01_MEAL\Membresia_Ativa.md"
    }
)

function Sanitize-Markdown([string]$raw) {
    # Remover BOM e frontmatter YAML
    $text = $raw.TrimStart([char]0xFEFF)
    $text = [regex]::Replace($text, '(?ms)\A---\r?\n.*?\r?\n---\r?\n?', '')

    # Remover blocos mermaid (nao renderizados no modo texto puro)
    $text = [regex]::Replace($text, '(?ms)```mermaid.*?```', '')

    # Converter wikilinks [[caminho|Rotulo]] -> Rotulo e [[caminho]] -> basename
    $text = [regex]::Replace($text, '\[\[[^\]|]+\|([^\]]+)\]\]', '$1')
    $text = [regex]::Replace($text, '\[\[([^\]]+)\]\]', '$1')

    # Remover links markdown apontando para file:/// (mantendo apenas o texto legivel)
    $text = [regex]::Replace($text, '\[([^\]]+)\]\(file:///[^)]+\)', '$1')

    $cleanLines = foreach ($line in ($text -split "\r?\n")) {
        # Omitir linhas que exponham conta bancaria detalhada, pastas locais restritas ou ferramentas pessoais do harness
        if ($line -match 'Conta Corrente:|Agência:|00\. Financeiro|J:\\Meu Drive|nexus-mem|Oracle VPS 2|C:\\Docker|file:///') {
            continue
        }
        # Remover referencias residuais de caminhos locais Windows entre crases
        $l = $line -replace '`[A-Z]:\\[^`]*`', ''
        $l = $l -replace '\*\*Pasta física.*?:?\*\*', ''
        $l
    }

    $result = ($cleanLines -join "`n").Trim()
    # Remover o titulo H1 duplicado no topo (ja exibido no cabecalho da pagina)
    $result = [regex]::Replace($result, '\A#\s+[^\n]+\n+', '')
    # Trocar mencao interna a main_vault por linguagem institucional
    $result = $result -replace 'dentro do `main_vault`', 'da igreja'
    $result = [regex]::Replace($result, "(\n){3,}", "`n`n")
    return $result.Trim()
}

function Escape-SqlString([string]$s) {
    return $s.Replace("\", "\\").Replace("'", "''").Replace("`r", "").Replace("`n", "\n")
}

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("-- Gerado automaticamente por backend/scripts/sync_vault_kb.ps1 (importacao unidirecional sanitizada)")
[void]$sb.AppendLine("-- Fonte canonica: G:\Meu Drive\main_vault\05_Areas\02_Igreja\")
[void]$sb.AppendLine("SET NAMES utf8mb4;")
[void]$sb.AppendLine("")

foreach ($sp in $specs) {
    $full = Join-Path $VaultRoot $sp.RelPath
    if (-not (Test-Path -LiteralPath $full)) {
        throw "Nota nao encontrada: $full"
    }
    $raw = Get-Content -LiteralPath $full -Raw -Encoding UTF8
    $clean = Sanitize-Markdown $raw

    $noticeSql = if ($sp.Notice) { "'" + (Escape-SqlString $sp.Notice) + "'" } else { "NULL" }
    $sql = @"
INSERT INTO meal_kb_articles (slug, category, title, notice, access_scope, body_markdown, source_note, synced_at)
VALUES (
  '$(Escape-SqlString $sp.Slug)',
  '$(Escape-SqlString $sp.Category)',
  '$(Escape-SqlString $sp.Title)',
  $noticeSql,
  '$(Escape-SqlString $sp.Scope)',
  '$(Escape-SqlString $clean)',
  '$(Escape-SqlString $sp.RelPath)',
  UTC_TIMESTAMP()
)
ON DUPLICATE KEY UPDATE
  category = VALUES(category),
  title = VALUES(title),
  notice = VALUES(notice),
  access_scope = VALUES(access_scope),
  body_markdown = VALUES(body_markdown),
  source_note = VALUES(source_note),
  synced_at = UTC_TIMESTAMP();

"@
    [void]$sb.AppendLine($sql)
    Write-Host "  [OK] Sanitizada: $($sp.RelPath) ($($sp.Scope) | $($clean.Length) chars)" -ForegroundColor Green
}

Set-Content -LiteralPath $OutSql -Value $sb.ToString() -Encoding UTF8 -NoNewline
Write-Host "Seed gerado em: $OutSql" -ForegroundColor Cyan
