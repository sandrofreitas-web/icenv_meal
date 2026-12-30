-- ICENV MEAL — Fase 1: Unificacao do CMS do Site Publico (substitui Supabase)
-- Alvo: MariaDB 10.5+ (Hostinger) | Collation: utf8mb4_unicode_ci
-- Banco: u928694573_icenv_meal

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Enriquecer meal_events (fonte unica de eventos publicos e internos)
ALTER TABLE meal_events
    ADD COLUMN IF NOT EXISTS image_url VARCHAR(500) NULL AFTER location_label,
    ADD COLUMN IF NOT EXISTS category ENUM('proximos', 'conferencias', 'ministerios') NOT NULL DEFAULT 'proximos' AFTER image_url;

-- 2. Sermoes (substitui public.sermons do Supabase)
CREATE TABLE IF NOT EXISTS site_sermons (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title_pt        VARCHAR(220) NOT NULL,
    title_en        VARCHAR(220) NULL,
    series_pt       VARCHAR(160) NOT NULL,
    series_en       VARCHAR(160) NULL,
    preacher_pt     VARCHAR(160) NOT NULL,
    preacher_en     VARCHAR(160) NULL,
    sermon_date     DATE NOT NULL,
    theme_pt        VARCHAR(180) NULL,
    theme_en        VARCHAR(180) NULL,
    duration        VARCHAR(40) NULL,
    video_url       VARCHAR(500) NULL,
    image_url       VARCHAR(500) NULL,
    verse           VARCHAR(120) NULL,
    created_by      BIGINT UNSIGNED NULL,
    updated_by      BIGINT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_site_sermons_date (sermon_date),
    CONSTRAINT fk_site_sermons_created_by FOREIGN KEY (created_by) REFERENCES meal_users (id) ON DELETE SET NULL,
    CONSTRAINT fk_site_sermons_updated_by FOREIGN KEY (updated_by) REFERENCES meal_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Programacao semanal / cultos (substitui public.schedules do Supabase)
CREATE TABLE IF NOT EXISTS site_schedules (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    day_time_pt     VARCHAR(120) NOT NULL,
    day_time_en     VARCHAR(120) NULL,
    title_pt        VARCHAR(180) NOT NULL,
    title_en        VARCHAR(180) NULL,
    description_pt  TEXT NULL,
    description_en  TEXT NULL,
    sort_order      INT NOT NULL DEFAULT 1,
    active          TINYINT(1) NOT NULL DEFAULT 1,
    created_by      BIGINT UNSIGNED NULL,
    updated_by      BIGINT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_site_schedules_order (active, sort_order),
    CONSTRAINT fk_site_schedules_created_by FOREIGN KEY (created_by) REFERENCES meal_users (id) ON DELETE SET NULL,
    CONSTRAINT fk_site_schedules_updated_by FOREIGN KEY (updated_by) REFERENCES meal_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Carrossel da Home (substitui public.carousel_slides do Supabase)
CREATE TABLE IF NOT EXISTS site_carousel_slides (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    tag_pt          VARCHAR(100) NOT NULL,
    tag_en          VARCHAR(100) NULL,
    title_pt        VARCHAR(200) NOT NULL,
    title_en        VARCHAR(200) NULL,
    description_pt  TEXT NULL,
    description_en  TEXT NULL,
    button_text_pt  VARCHAR(80) NOT NULL DEFAULT 'Saiba Mais',
    button_text_en  VARCHAR(80) NULL DEFAULT 'Learn More',
    button_link     VARCHAR(255) NOT NULL DEFAULT 'eventos',
    image_url       VARCHAR(500) NOT NULL,
    sort_order      INT NOT NULL DEFAULT 1,
    active          TINYINT(1) NOT NULL DEFAULT 1,
    created_by      BIGINT UNSIGNED NULL,
    updated_by      BIGINT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_site_carousel_order (active, sort_order),
    CONSTRAINT fk_site_carousel_created_by FOREIGN KEY (created_by) REFERENCES meal_users (id) ON DELETE SET NULL,
    CONSTRAINT fk_site_carousel_updated_by FOREIGN KEY (updated_by) REFERENCES meal_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Mensagens e pedidos de oracao (substitui public.messages do Supabase)
-- Acesso de leitura/gestao: SECRETARIA e PRESBITERIO (sem segregacao adicional por assunto)
CREATE TABLE IF NOT EXISTS site_messages (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    email           VARCHAR(190) NOT NULL,
    phone           VARCHAR(40) NULL,
    subject         ENUM('info', 'prayer', 'pastoral', 'admin', 'ministries') NOT NULL DEFAULT 'info',
    message         TEXT NOT NULL,
    status          ENUM('unread', 'read', 'answered', 'archived') NOT NULL DEFAULT 'unread',
    notes           TEXT NULL,
    ip_hash         CHAR(64) NULL COMMENT 'SHA-256 do IP para auditoria anti-spam sem expor IP puro',
    updated_by      BIGINT UNSIGNED NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_site_messages_status_date (status, created_at),
    CONSTRAINT fk_site_messages_updated_by FOREIGN KEY (updated_by) REFERENCES meal_users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Controle simples de rate-limit para POST /api/public/messages
CREATE TABLE IF NOT EXISTS site_message_rate_limits (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ip_hash         CHAR(64) NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_site_msg_rl_ip_time (ip_hash, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
