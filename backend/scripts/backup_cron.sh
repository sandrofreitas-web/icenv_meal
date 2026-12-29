#!/usr/bin/env bash
# ICENV MEAL — Backup diario/semanal criptografado (Hostinger Cron Job)
# Pre-requisitos: ~/.my.cnf (com [client] user/password/host) ou MYSQL_CNF, e `age` ou `gpg`.
# Exemplo Cron (todo domingo 03:00):
#   0 3 * * 0 /bin/bash /home/<USER>/domains/meal.icenvsp.com.br/meal_backend/scripts/backup_cron.sh

set -euo pipefail

BASE_DIR="/home/${USER}/domains/meal.icenvsp.com.br"
BACKUP_DIR="${BACKUP_DIR:-${BASE_DIR}/meal_backups}"
STORAGE_DIR="${PRIVATE_STORAGE_PATH:-${BASE_DIR}/meal_private_storage}"
DB_NAME="${DB_NAME:-u928694573_icenv_meal}"
MYSQL_CNF="${MYSQL_CNF:-${HOME}/.my.cnf}"
AGE_RECIPIENT="${BACKUP_AGE_RECIPIENT:-}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

SQL_GZ="${BACKUP_DIR}/db_${STAMP}.sql.gz"
FILES_TGZ="${BACKUP_DIR}/docs_${STAMP}.tar.gz"

mysqldump --defaults-extra-file="${MYSQL_CNF}" --single-transaction --routines --triggers "${DB_NAME}" | gzip -9 > "${SQL_GZ}"

if [ -d "${STORAGE_DIR}" ]; then
  tar -czf "${FILES_TGZ}" -C "${STORAGE_DIR}" .
fi

if [ -n "${AGE_RECIPIENT}" ] && command -v age >/dev/null 2>&1; then
  age -r "${AGE_RECIPIENT}" -o "${SQL_GZ}.age" "${SQL_GZ}" && rm -f "${SQL_GZ}"
  if [ -f "${FILES_TGZ}" ]; then
    age -r "${AGE_RECIPIENT}" -o "${FILES_TGZ}.age" "${FILES_TGZ}" && rm -f "${FILES_TGZ}"
  fi
fi

# Retencao rotativa de 30 dias
find "${BACKUP_DIR}" -type f -mtime +30 -delete

echo "[OK] Backup concluido em ${BACKUP_DIR} (${STAMP})"
