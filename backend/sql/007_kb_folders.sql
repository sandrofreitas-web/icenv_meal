-- Migracao 007: Navegacao em pastas e gestao do catalogo do Acervo Institucional
SET NAMES utf8mb4;

ALTER TABLE meal_kb_articles
  MODIFY COLUMN category VARCHAR(60) NOT NULL DEFAULT 'GERAL',
  ADD COLUMN IF NOT EXISTS folder_path VARCHAR(180) NOT NULL DEFAULT '' AFTER category,
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 100 AFTER folder_path,
  ADD COLUMN IF NOT EXISTS is_published TINYINT(1) NOT NULL DEFAULT 1 AFTER access_scope,
  ADD COLUMN IF NOT EXISTS updated_by INT NULL AFTER synced_at;

CREATE INDEX IF NOT EXISTS idx_kb_folder_sort
  ON meal_kb_articles (folder_path, sort_order, title);
