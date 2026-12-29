-- ICENV MEAL — Rollback do Estagio 1 (MVP)
-- ATENCAO: remove todas as tabelas e dados do modulo meal. Use apenas com backup confirmado.

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS meal_minute_templates;
DROP TABLE IF EXISTS meal_audit_log;
DROP TABLE IF EXISTS meal_action_items;
DROP TABLE IF EXISTS meal_documents;
DROP TABLE IF EXISTS meal_minutes;
DROP TABLE IF EXISTS meal_events;
DROP TABLE IF EXISTS meal_login_attempts;
DROP TABLE IF EXISTS meal_password_tokens;
DROP TABLE IF EXISTS meal_sessions;
DROP TABLE IF EXISTS meal_users;

SET FOREIGN_KEY_CHECKS = 1;
