# Runbook de Continuidade e Operação — `meal.icenvsp.com.br` (ICENV)

## 1. Onde Ficam os Recursos
* **Domínio & Hospedagem:** Hostinger (`icenvsp.com.br` / subdomínio `meal.icenvsp.com.br`).
* **Estrutura Real no Servidor:**
  * Frontend + API pública: `domains/icenvsp.com.br/public_html/meal/` *(subpasta do domínio principal; **não** sobrescrever `domains/icenvsp.com.br/public_html/`)*
  * Config PHP de upload (`api/.user.ini`): `upload_max_filesize = 12M`, `post_max_size = 14M`, `memory_limit = 256M`.
  * Backend privado (fora de `public_html`): `domains/icenvsp.com.br/meal_backend/` (com `.env`, `src/`, `scripts/`, `vendor/` incl. `smalot/pdfparser`, `composer.json`)
  * Storage privado (fora de `public_html`): `domains/icenvsp.com.br/meal_private_storage/` (`chmod 750`)
  * Backups privados (fora de `public_html`): `domains/icenvsp.com.br/meal_backups/` (`chmod 700`)
* **Banco de Dados:** MariaDB `10.5` — `u928694573_icenv_meal` (host `srv1436.hstgr.io:3306`, usuário `u928694573_icenv_admin`, acesso externo à porta `3306` bloqueado — gerenciar via phpMyAdmin no hPanel).
* **PHP:** `8.3` (`nd_pdo_mysql`, `fileinfo`, `smalot/pdfparser`).
* **SSH:** `ssh -p 65002 u928694573@77.37.127.83` (senha própria definida no hPanel em *Sites → Acesso SSH*; não salva no Git nem em `.env`).
* **Seeds privados e cópia sanitizada do Acervo (fora do Git):**
  * `I:\Meu Drive\01. MEAL\Acervo_Portal\` (12 notas `.md` sanitizadas)
  * `I:\Meu Drive\01. MEAL\Acervo_Portal\_sql\003_seed_kb_from_vault.sql`
  * `I:\Meu Drive\01. MEAL\Acervo_Portal\_sql\003_seed_contacts.sql`
* **Sistema de Tesouraria:** `https://tesouraria.icenvsp.com.br` (Oracle VPS 1 isolada — `ADR-003`).

## 2. Provisionamento & Deploy FTPS na Hostinger
> **Status (`2027-01-01`):** Publicado em produção (`411` arquivos enviados, commit `19c2bde`; higienização de repositório em `713e23f`). Verificações ao vivo: `GET /` (`200`), `GET /api/health` (`200`), CORS liberado para `icenvsp.com.br`/`www.icenvsp.com.br`, `401` em `/api/dashboard` e `403` sem CSRF em `/api/action-items/bulk` e `/api/meal/ingest-ata-pdf`. Liderança Biênio 2026–2027 carregada no banco de produção.

1. Criar `.env.deploy.local` na raiz do repositório a partir de `.env.deploy.local.example` (ignorado pelo Git).
2. Garantir no servidor (fora de `public_html`):
   - `domains/icenvsp.com.br/meal_backend/.env` (copiado de `backend/config/.env.example`, nunca enviado pelo script de deploy)
   - `domains/icenvsp.com.br/meal_private_storage/` (`chmod 750`)
   - `domains/icenvsp.com.br/meal_backups/` (`chmod 700`)
3. Enviar build via FTPS (usar `-AllowInsecureTls`, que mantém `--ssl-reqd`):
   ```powershell
   .\deploy\deploy-meal.ps1 -Full -AllowInsecureTls          # atualizacao completa (incl. vendor/ e .user.ini)
   .\deploy\deploy-meal.ps1 -Full -SkipVendor -AllowInsecureTls # backend sem reenviar vendor/
   .\deploy\deploy-meal.ps1 -IncludeApi -AllowInsecureTls    # frontend + public_html/meal/api
   .\deploy\deploy-meal.ps1 -AllowInsecureTls                # apenas frontend/dist
   ```
4. No phpMyAdmin (banco `u928694573_icenv_meal`), executar DDL em ordem (**não** importar `001_down.sql`):
   - `backend/sql/001_schema.sql`
   - `backend/sql/002_seed_templates.sql`
   - `backend/sql/003_kb_schema.sql` *(DDL puro)*
   - `backend/sql/004_site_cms_schema.sql`
   - `backend/sql/006_add_admin_role.sql`
   - `backend/sql/007_kb_folders.sql`
   - Seeds privados fora do Git (em `I:\Meu Drive\01. MEAL\Acervo_Portal\_sql\`): `003_seed_kb_from_vault.sql` e `003_seed_contacts.sql`.
5. Validar após deploy:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Docker\projects\icenv_meal\backend\scripts\smoke_test.ps1" -BaseUrl "https://meal.icenvsp.com.br"
   ```
   *(Em produção, `CORS allow-origin for http://localhost:3070` deve retornar `[FAIL]` — comportamento esperado.)*

## 3. Atualização do Acervo (Fluxo `main_vault` → Drive → Portal)
1. Executar `backend/scripts/sync_vault_kb.ps1` (atualiza `.md` sanitizados e gera `I:\Meu Drive\01. MEAL\Acervo_Portal\_sql\003_seed_kb_from_vault.sql`).
2. Validar no banco Docker local (`icenv_meal_db`).
3. Importar `003_seed_kb_from_vault.sql` no phpMyAdmin da Hostinger (`ON DUPLICATE KEY UPDATE`).

## 4. Ingestão Efêmera de Atas em PDF (MEAL)
* Endpoint `POST /api/meal/ingest-ata-pdf` (`ADMIN`, `SECRETARIA`, `PRESBITERIO`) lê PDFs com texto nativo usando `smalot/pdfparser`, sugere encaminhamentos com responsável/prazo/status e **remove o arquivo temporário no bloco `finally`** antes da resposta (zero retenção em disco).
* Endpoint `POST /api/action-items/bulk` grava apenas os itens confirmados no quadro Kanban (com `SHA-256` e nome no log de auditoria).

## 5. Backup e Restauração
* Configurar Cron Job semanal no hPanel executando `meal_backend/scripts/backup_cron.sh` com `BACKUP_AGE_RECIPIENT` preenchido.
* Baixar periodicamente os arquivos `.sql.gz.age` e `.tar.gz.age` para cópia externa fora da Hostinger.
* Teste semestral: descriptografar e restaurar em banco temporário local antes de considerar válido.

## 6. Troca de Liderança Bienal (ex.: 2026–2027 → 2028–2029)
1. Cadastrar novos líderes em **Gestão da Liderança (`/lideranca`)** e gerar links de senha (`1h`) via **Resetar senha**.
2. Somente após os novos administradores validarem o acesso, bloquear (`active = 0`) os líderes que encerraram mandato (revoga sessões imediatamente).
3. Atualizar `mandate_end` dos membros reconduzidos para o próximo biênio (`2029-12-31`).
