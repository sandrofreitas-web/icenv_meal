# Runbook de Continuidade e Operação — `meal.icenvsp.com.br` (ICENV)

## 1. Onde Ficam os Recursos
* **Domínio & Hospedagem:** Hostinger (`icenvsp.com.br` / subdomínio `meal.icenvsp.com.br` → `meal.icenvsp.com.br.cdn.hstgr.net`).
* **Banco de Dados:** MariaDB `10.5` — `u928694573_icenv_meal` (gerenciado no hPanel).
* **PHP:** `8.3.38` (`nd_pdo_mysql` e `fileinfo` habilitadas).
* **Arquivos Institucionais:** Google Drive `I:\Meu Drive` (`icenvsp.admin@gmail.com`).
* **Arquivos Analíticos da Tesouraria:** Google Drive `J:\Meu Drive\00. Financeiro` (`tesourariaicenv@gmail.com`) — restrito aos dois tesoureiros.
* **Sistema de Tesouraria:** `https://tesouraria.icenvsp.com.br` (Oracle VPS 1 isolada — `ADR-003`).

## 2. Primeiro Provisionamento na Hostinger
1. Criar as pastas fora de `public_html`:
   - `domains/meal.icenvsp.com.br/meal_backend/` (enviar `backend/src`, `vendor`, `scripts`, `composer.json`)
   - `domains/meal.icenvsp.com.br/meal_private_storage/` (`chmod 750`)
   - `domains/meal.icenvsp.com.br/meal_backups/` (`chmod 700`)
2. Copiar `backend/config/.env.example` para `meal_backend/.env` e preencher as credenciais do banco `u928694573_icenv_meal`.
3. No phpMyAdmin (banco `u928694573_icenv_meal`), executar em ordem:
   - `backend/sql/001_schema.sql`
   - `backend/sql/002_seed_templates.sql`
4. Criar o primeiro administrador via SSH (CLI-only):
   ```bash
   php domains/meal.icenvsp.com.br/meal_backend/scripts/bootstrap_admin.php "Nome" "email@dominio" "SenhaForte>=10" SECRETARIA
   ```
5. Enviar `backend/public_html/api/` para `public_html/api/` e `frontend/dist/` para `public_html/`.
6. Testar `GET https://meal.icenvsp.com.br/api/health` → `{"status":"ok"}`.

## 3. Backup e Restauração
* Configurar Cron Job semanal no hPanel executando `meal_backend/scripts/backup_cron.sh` com `BACKUP_AGE_RECIPIENT` preenchido.
* Baixar periodicamente os arquivos `.sql.gz.age` e `.tar.gz.age` para cópia externa fora da Hostinger.
* Teste semestral: descriptografar e restaurar em banco temporário local antes de considerar válido.

## 4. Troca de Liderança Bienal (ex.: 2026–2027 → 2028–2029)
1. Cadastrar e convidar novos líderes em **Gestão da Liderança (`/lideranca`)**.
2. Somente após os novos administradores validarem o acesso, marcar como inativos (`active = 0`) os líderes que encerraram mandato (revoga sessões imediatamente).
3. Atualizar `mandate_end` dos membros reconduzidos para o próximo biênio (`2029-12-31`).
