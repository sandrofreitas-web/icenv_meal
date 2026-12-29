-- ICENV MEAL — Acervo Institucional (Opção C: fichas sanitizadas vindas do main_vault + contatos sem senhas)
-- Alvo: MariaDB 10.5+ | Collation: utf8mb4_unicode_ci

CREATE TABLE IF NOT EXISTS meal_kb_articles (
    slug            VARCHAR(80) NOT NULL PRIMARY KEY,
    category        ENUM('MEMORIA', 'GOVERNANCA', 'MINISTERIAL', 'MEMBRESIA') NOT NULL,
    title           VARCHAR(180) NOT NULL,
    notice          VARCHAR(255) NULL COMMENT 'Aviso contextual (ex.: lista de 2023 aguardando ata 2025)',
    access_scope    ENUM('MEAL_ALL', 'PRESBITERIO_ONLY') NOT NULL DEFAULT 'MEAL_ALL',
    body_markdown   LONGTEXT NOT NULL COMMENT 'Importado e sanitizado de forma unidirecional do main_vault',
    drive_url       VARCHAR(255) NULL COMMENT 'Link HTTPS opcional para pasta/arquivo no Drive I:',
    source_note     VARCHAR(180) NOT NULL,
    synced_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_meal_kb_scope_cat (access_scope, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_contacts (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category        ENUM('UTILIDADE', 'MANUTENCAO', 'CONTABILIDADE', 'SEGURANCA') NOT NULL,
    provider        VARCHAR(120) NOT NULL,
    scope           VARCHAR(180) NOT NULL,
    reference_code  VARCHAR(120) NULL COMMENT 'RGI, UC, conta ou CNPJ — SEM senhas e SEM CPFs',
    channel         VARCHAR(180) NULL COMMENT 'E-mail, telefone ou portal HTTPS',
    notes           VARCHAR(255) NULL,
    UNIQUE KEY uq_meal_contacts_provider_scope (provider, scope)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed de Contatos & Utilidades (SEM senhas e SEM CPFs de terceiros)
INSERT INTO meal_contacts (category, provider, scope, reference_code, channel, notes)
VALUES
  ('UTILIDADE', 'Sabesp', 'Água e Esgoto (Sede)', 'PDE/RGI 0101440723 | Forn. 101440723001', 'Débito automático / Portal Sabesp', 'Cadastro histórico sob ICE Chora Menino.'),
  ('UTILIDADE', 'Enel Distribuição SP', 'Energia — Casa Pastoral (CS 2)', 'Instalação 100176601011', 'Portal Enel SP', 'Titularidade PF legada (CPF omitido por LGPD).'),
  ('UTILIDADE', 'Enel Distribuição SP', 'Energia — Salas EBD (CS 3)', 'Instalação 100060284168', 'Portal Enel SP', 'Titularidade PF legada (CPF omitido por LGPD).'),
  ('UTILIDADE', 'Vivo Empresas', 'Internet / Telecom (Templo)', 'Conta 899938108708', 'Portal Vivo Empresas', 'Verificar centralização do e-mail de recebimento.'),
  ('MANUTENCAO', 'ROMMA LIFT (ex-MTS Elevadores)', 'Manutenção preventiva elevador / plataforma', 'Faturamento mensal (dia 11)', 'Conta Azul / eNotas', 'Transição ocorrida em ago/2025.'),
  ('SEGURANCA', 'Macor (Cecom)', 'Monitoramento eletrônico e alarme', 'Mensal', 'cecom@macor.com.br', 'Acompanhar eventuais alertas de perda de conexão.'),
  ('CONTABILIDADE', 'Diretriz Assessoria Contábil', 'Contabilidade, fiscal e eSocial', 'CNPJ 14.140.507/0001-55', 'contabil@diretrizcontabilidade.com.br', 'Envio documental mensal até o dia 05 via Tesouraria.')
ON DUPLICATE KEY UPDATE
  reference_code = VALUES(reference_code),
  channel = VALUES(channel),
  notes = VALUES(notes);
