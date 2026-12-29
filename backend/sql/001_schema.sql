-- ICENV MEAL — Estagio 1 (MVP)
-- Alvo: MariaDB 10.5+ (Hostinger) | Collation: utf8mb4_unicode_ci
-- Banco: u928694573_icenv_meal

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS meal_users (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    email           VARCHAR(190) NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    role            ENUM('SECRETARIA', 'PRESBITERIO', 'MEMBRO_MEAL', 'TESOUREIRO') NOT NULL DEFAULT 'MEMBRO_MEAL',
    active          TINYINT(1) NOT NULL DEFAULT 1,
    mandate_end     DATE NULL COMMENT 'Alerta de revisao bienal (nao bloqueia login sozinho)',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_meal_users_email (email),
    KEY idx_meal_users_active_role (active, role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_sessions (
    id              CHAR(64) NOT NULL PRIMARY KEY COMMENT 'SHA-256 do token opaco de sessao',
    user_id         BIGINT UNSIGNED NOT NULL,
    csrf_token      CHAR(64) NOT NULL,
    last_seen_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at      DATETIME NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_meal_sessions_user (user_id),
    KEY idx_meal_sessions_expires (expires_at),
    CONSTRAINT fk_meal_sessions_user
        FOREIGN KEY (user_id) REFERENCES meal_users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_password_tokens (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id         BIGINT UNSIGNED NOT NULL,
    token_hash      CHAR(64) NOT NULL COMMENT 'SHA-256 do token CSPRNG',
    purpose         ENUM('INVITE', 'RESET') NOT NULL,
    expires_at      DATETIME NOT NULL,
    used_at         DATETIME NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_meal_pwd_token_hash (token_hash),
    KEY idx_meal_pwd_user_purpose (user_id, purpose),
    CONSTRAINT fk_meal_pwd_user
        FOREIGN KEY (user_id) REFERENCES meal_users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_login_attempts (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email_key       CHAR(64) NOT NULL COMMENT 'SHA-256 do e-mail normalizado',
    ip_addr         VARCHAR(45) NOT NULL,
    failed_count    INT UNSIGNED NOT NULL DEFAULT 0,
    locked_until    DATETIME NULL,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_meal_login_key_ip (email_key, ip_addr),
    KEY idx_meal_login_locked (locked_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_events (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title               VARCHAR(180) NOT NULL,
    description_public  TEXT NULL,
    notes_internal      TEXT NULL,
    starts_at           DATETIME NOT NULL COMMENT 'UTC',
    ends_at             DATETIME NOT NULL COMMENT 'UTC',
    location_label      VARCHAR(180) NULL,
    visibility          ENUM('MEAL_INTERNAL', 'PUBLIC') NOT NULL DEFAULT 'MEAL_INTERNAL',
    status              ENUM('AGENDADO', 'CANCELADO') NOT NULL DEFAULT 'AGENDADO',
    created_by          BIGINT UNSIGNED NOT NULL,
    updated_by          BIGINT UNSIGNED NOT NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_meal_events_range (starts_at, ends_at),
    KEY idx_meal_events_public (visibility, status, starts_at),
    CONSTRAINT fk_meal_events_created_by
        FOREIGN KEY (created_by) REFERENCES meal_users (id),
    CONSTRAINT fk_meal_events_updated_by
        FOREIGN KEY (updated_by) REFERENCES meal_users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_minutes (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    meeting_type        ENUM('MEAL_ORDINARIA', 'MEAL_EXTRAORDINARIA', 'ASSEMBLEIA_GERAL') NOT NULL DEFAULT 'MEAL_ORDINARIA',
    access_scope        ENUM('MEAL_ALL', 'PRESBITERIO_ONLY') NOT NULL DEFAULT 'MEAL_ALL',
    meeting_date        DATE NOT NULL,
    title               VARCHAR(200) NOT NULL,
    attendees_json      LONGTEXT NULL COMMENT 'JSON: lista minima de nomes/presenca (sem CPF/telefone)',
    quorum_count        INT UNSIGNED NULL,
    quorum_met          TINYINT(1) NULL,
    body_markdown       LONGTEXT NOT NULL COMMENT 'Texto puro ou Markdown simples (sem HTML bruto)',
    status              ENUM('RASCUNHO', 'APROVADA_TRAVADA', 'REGISTRADA_4RTD') NOT NULL DEFAULT 'RASCUNHO',
    approved_by         BIGINT UNSIGNED NULL,
    approved_at         DATETIME NULL,
    rtd_protocol        VARCHAR(80) NULL,
    rtd_registered_at   DATE NULL,
    rtd_document_id     BIGINT UNSIGNED NULL,
    amends_minute_id    BIGINT UNSIGNED NULL COMMENT 'Referencia para Ata de Retificacao',
    version             INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Optimistic locking',
    created_by          BIGINT UNSIGNED NOT NULL,
    updated_by          BIGINT UNSIGNED NOT NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_meal_minutes_date_status (meeting_date, status),
    KEY idx_meal_minutes_scope (access_scope),
    CONSTRAINT fk_meal_minutes_approved_by
        FOREIGN KEY (approved_by) REFERENCES meal_users (id),
    CONSTRAINT fk_meal_minutes_amends
        FOREIGN KEY (amends_minute_id) REFERENCES meal_minutes (id),
    CONSTRAINT fk_meal_minutes_created_by
        FOREIGN KEY (created_by) REFERENCES meal_users (id),
    CONSTRAINT fk_meal_minutes_updated_by
        FOREIGN KEY (updated_by) REFERENCES meal_users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_documents (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    minute_id           BIGINT UNSIGNED NULL COMMENT 'Herda access_scope da ata',
    storage_rel_path    VARCHAR(255) NOT NULL COMMENT 'Nome UUID relativo a PRIVATE_STORAGE_PATH',
    original_name       VARCHAR(255) NOT NULL,
    mime_type           VARCHAR(100) NOT NULL,
    size_bytes          INT UNSIGNED NOT NULL,
    sha256              CHAR(64) NOT NULL,
    category            VARCHAR(60) NOT NULL DEFAULT 'ATA_4RTD',
    uploaded_by         BIGINT UNSIGNED NOT NULL,
    uploaded_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_meal_docs_storage (storage_rel_path),
    KEY idx_meal_docs_minute (minute_id),
    CONSTRAINT fk_meal_docs_minute
        FOREIGN KEY (minute_id) REFERENCES meal_minutes (id) ON DELETE SET NULL,
    CONSTRAINT fk_meal_docs_uploaded_by
        FOREIGN KEY (uploaded_by) REFERENCES meal_users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_action_items (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    minute_id           BIGINT UNSIGNED NULL,
    event_id            BIGINT UNSIGNED NULL,
    title               VARCHAR(255) NOT NULL,
    owner_user_id       BIGINT UNSIGNED NULL COMMENT 'Fonte canonica quando preenchido',
    owner_label         VARCHAR(150) NULL COMMENT 'Texto apenas para voluntarios fora da MEAL',
    due_date            DATE NULL,
    status              ENUM('ABERTA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA') NOT NULL DEFAULT 'ABERTA',
    created_by          BIGINT UNSIGNED NOT NULL,
    updated_by          BIGINT UNSIGNED NOT NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_meal_actions_owner_status (owner_user_id, status),
    KEY idx_meal_actions_due (due_date),
    KEY idx_meal_actions_minute (minute_id),
    KEY idx_meal_actions_event (event_id),
    CONSTRAINT fk_meal_actions_minute
        FOREIGN KEY (minute_id) REFERENCES meal_minutes (id) ON DELETE SET NULL,
    CONSTRAINT fk_meal_actions_event
        FOREIGN KEY (event_id) REFERENCES meal_events (id) ON DELETE SET NULL,
    CONSTRAINT fk_meal_actions_owner
        FOREIGN KEY (owner_user_id) REFERENCES meal_users (id) ON DELETE SET NULL,
    CONSTRAINT fk_meal_actions_created_by
        FOREIGN KEY (created_by) REFERENCES meal_users (id),
    CONSTRAINT fk_meal_actions_updated_by
        FOREIGN KEY (updated_by) REFERENCES meal_users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_audit_log (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    entity_type         VARCHAR(60) NOT NULL,
    entity_id           BIGINT UNSIGNED NOT NULL,
    action              VARCHAR(60) NOT NULL,
    actor_user_id       BIGINT UNSIGNED NULL,
    diff_summary_json   LONGTEXT NULL COMMENT 'Sem senhas, tokens ou texto integral PRESBITERIO_ONLY',
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_meal_audit_entity (entity_type, entity_id),
    KEY idx_meal_audit_actor (actor_user_id, created_at),
    CONSTRAINT fk_meal_audit_actor
        FOREIGN KEY (actor_user_id) REFERENCES meal_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meal_minute_templates (
    template_key        VARCHAR(60) NOT NULL PRIMARY KEY,
    meeting_type        ENUM('MEAL_ORDINARIA', 'MEAL_EXTRAORDINARIA', 'ASSEMBLEIA_GERAL') NOT NULL,
    title               VARCHAR(160) NOT NULL,
    body_markdown       LONGTEXT NOT NULL,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
