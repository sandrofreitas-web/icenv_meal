-- ICENV MEAL — Adiciona perfil ADMIN (sem vencimento de mandato)
-- Alvo: MariaDB 10.5+ (Hostinger e local)

SET NAMES utf8mb4;

ALTER TABLE meal_users
    MODIFY COLUMN role ENUM('ADMIN', 'SECRETARIA', 'PRESBITERIO', 'MEMBRO_MEAL', 'TESOUREIRO')
    NOT NULL DEFAULT 'MEMBRO_MEAL';
