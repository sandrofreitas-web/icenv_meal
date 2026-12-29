# Runbook de Continuidade e Operação — `meal.icenvsp.com.br` (ICENV)

## 1. Onde Ficam os Recursos
* **Domínio & Hospedagem:** Hostinger (`icenvsp.com.br` / subdomínio `meal.icenvsp.com.br` → `meal.icenvsp.com.br.cdn.hstgr.net`).
* **Estrutura Real no Servidor (Confirmada em `2026-12-29`):**
  * Frontend + API pública: `domains/icenvsp.com.br/public_html/meal/` *(subpasta do domínio principal; **não** sobrescrever `domains/icenvsp.com.br/public_html/`)*
  * Backend privado (fora de `public_html`): `domains/icenvsp.com.br/meal_backend/` (com `.env`, `src/`, `scripts/`, `vendor/`, `composer.json`)
  * Storage privado (fora de `public_html`): `domains/icenvsp.com.br/meal_private_storage/` (`chmod 750`)
  * Backups privados (fora de `public_html`): `domains/icenvsp.com.br/meal_backups/` (`chmod 700`)
* **Banco de Dados:** MariaDB `10.5` — `u928694573_icenv_meal` (host `srv1436.hstgr.io:3306`, usuário `u928694573_icenv_admin`, gerenciado no hPanel).
* **PHP:** `8.3.38` (`nd_pdo_mysql` e `fileinfo` habilitadas).
* **SSH:** `ssh -p 65002 u928694573@77.37.127.83` (senha própria definida no hPanel em *Sites → Acesso SSH*; não salva no Git nem em `.env`).
* **Arquivos Institucionais:** Google Drive `I:\Meu Drive` (`icenvsp.admin@gmail.com`).
* **Arquivos Analíticos da Tesouraria:** Google Drive `J:\Meu Drive\00. Financeiro` (`tesourariaicenv@gmail.com`) — restrito aos dois tesoureiros.
* **Sistema de Tesouraria:** `https://tesouraria.icenvsp.com.br` (Oracle VPS 1 isolada — `ADR-003`).

## 2. Provisionamento & Deploy FTPS na Hostinger
> **Status (`2026-12-29`):** Estágio 1 publicado (`338` arquivos enviados). Endpoints validados ao vivo: `GET /` (`200`), `GET /api/health` (`200 {"status":"ok"}`), `GET /api/public/events` (`200 {"events":[]}`), `GET /api/auth/csrf` (`200`). Portal principal `https://icenvsp.com.br/` intacto (`200`).

1. Criar `.env.deploy.local` na raiz do repositório a partir de `.env.deploy.local.example` (ignorado pelo Git).
2. Garantir no servidor (fora de `public_html`):
   - `domains/icenvsp.com.br/meal_backend/.env` (copiado de `backend/config/.env.example`, nunca enviado pelo script de deploy)
   - `domains/icenvsp.com.br/meal_private_storage/` (`chmod 750`)
   - `domains/icenvsp.com.br/meal_backups/` (`chmod 700`)
3. Enviar build via FTPS (como a Hostinger exibe apenas o IP `ftp://77.37.127.83`, usar `-AllowInsecureTls`, que mantém `--ssl-reqd`):
   ```powershell
   .\deploy\deploy-meal.ps1 -Full -AllowInsecureTls          # 1o deploy / atualizacao completa (incl. vendor)
   .\deploy\deploy-meal.ps1 -Full -SkipVendor -AllowInsecureTls # backend sem reenviar vendor/
   .\deploy\deploy-meal.ps1 -IncludeApi -AllowInsecureTls    # frontend + public_html/meal/api
   .\deploy\deploy-meal.ps1 -AllowInsecureTls                # apenas frontend/dist
   ```
4. No phpMyAdmin (banco `u928694573_icenv_meal`), executar em ordem (**não** importar `001_down.sql`):
   - `backend/sql/001_schema.sql`
   - `backend/sql/002_seed_templates.sql`
   - `backend/sql/003_kb_schema.sql`
   - `backend/sql/003_seed_kb_from_vault.sql`
5. Criar o primeiro administrador via SSH (CLI-only) e reforçar permissões:
   ```bash
   chmod 750 domains/icenvsp.com.br/meal_private_storage
   chmod 700 domains/icenvsp.com.br/meal_backups
   php domains/icenvsp.com.br/meal_backend/scripts/bootstrap_admin.php "Nome" "email@dominio" "SenhaForte>=10" SECRETARIA
   ```
6. Validar:
   - `GET https://meal.icenvsp.com.br/` → `200`
   - `GET https://meal.icenvsp.com.br/api/health` → `{"status":"ok"}`
   - `GET https://meal.icenvsp.com.br/api/public/events` → `{"events":[]}`

## 3. Backup e Restauração
* Configurar Cron Job semanal no hPanel executando `meal_backend/scripts/backup_cron.sh` com `BACKUP_AGE_RECIPIENT` preenchido.
* Baixar periodicamente os arquivos `.sql.gz.age` e `.tar.gz.age` para cópia externa fora da Hostinger.
* Teste semestral: descriptografar e restaurar em banco temporário local antes de considerar válido.

## 4. Troca de Liderança Bienal (ex.: 2026–2027 → 2028–2029)
1. Cadastrar e convidar novos líderes em **Gestão da Liderança (`/lideranca`)**.
2. Somente após os novos administradores validarem o acesso, marcar como inativos (`active = 0`) os líderes que encerraram mandato (revoga sessões imediatamente).
3. Atualizar `mandate_end` dos membros reconduzidos para o próximo biênio (`2029-12-31`).
