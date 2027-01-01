-- ICENV MEAL — Acervo Institucional (DDL puro; seeds reais ficam fora do Git em I:\Meu Drive\01. MEAL\Acervo_Portal\_sql\)
-- Alvo: MariaDB 10.5+ | Collation: utf8mb4_unicode_ci

CREATE TABLE IF NOT EXISTS meal_kb_articles (
    slug            VARCHAR(80) NOT NULL PRIMARY KEY,
    category        VARCHAR(60) NOT NULL DEFAULT 'GERAL',
    title           VARCHAR(180) NOT NULL,
    notice          VARCHAR(255) NULL COMMENT 'Aviso contextual',
    access_scope    ENUM('MEAL_ALL', 'PRESBITERIO_ONLY') NOT NULL DEFAULT 'MEAL_ALL',
    body_markdown   LONGTEXT NOT NULL COMMENT 'Importado e sanitizado de forma unidirecional',
    drive_url       VARCHAR(255) NULL COMMENT 'Link HTTPS opcional para pasta/arquivo no Drive',
    source_note     VARCHAR(180) NOT NULL,
    synced_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_meal_kb_scope_cat (access_scope, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_contacts (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category        ENUM('UTILIDADE', 'MANUTENCAO', 'CONTABILIDADE', 'SEGURANCA') NOT NULL,
    provider        VARCHAR(120) NOT NULL,
    scope           VARCHAR(180) NOT NULL,
    reference_code  VARCHAR(120) NULL COMMENT 'RGI, UC, conta ou CNPJ (sem senhas e sem CPFs)',
    channel         VARCHAR(180) NULL COMMENT 'E-mail, telefone ou portal HTTPS',
    notes           VARCHAR(255) NULL,
    UNIQUE KEY uq_meal_contacts_provider_scope (provider, scope)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
