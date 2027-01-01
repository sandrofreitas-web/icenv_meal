# ICENV MEAL (`meal.icenvsp.com.br`)

Sistema web de governança da **Mesa Administrativa Local (MEAL)** da **Igreja Cristã Evangélica Nova Vida (ICENV)**.

* **Design técnico:** `G:\Meu Drive\main_vault\docs\designs\icenv-meal-design-tecnico-hostinger.md`
* **Stack de produção (Hostinger):** React 19 + TypeScript + Vite 6 + Tailwind v4 | PHP `8.3` + **Slim 4** + `PDO` + `smalot/pdfparser` | MariaDB `10.5` (`u928694573_icenv_meal`)
* **Módulos ativos:**
  * **Início (`/`):** painel consolidado (`GET /api/dashboard`), avisos acionáveis, atalhos de gestão e destaque externo para a **Tesouraria** (`tesouraria.icenvsp.com.br`).
  * **MEAL (`/pendencias`):** quadro **Kanban** (`Em aberto`, `Em andamento`, `Finalizados`), visão **Lista**, aba **Contatos e utilidades operacionais** e **Ingestão efêmera de atas em PDF** (sem retenção do arquivo em disco).
  * **Agenda (`/agenda`):** calendário mensal + lista, eventos internos e públicos (`icenvsp.com.br`).
  * **Acervo (`/acervo`):** navegação em árvore de pastas com fichas sanitizadas vindas de `I:\Meu Drive\01. MEAL\Acervo_Portal\` e gestão de catálogo (`ADMIN`/`SECRETARIA`).
  * **Site Público (`/site`):** sermões, horários de cultos, carrossel e mensagens/orações.
  * **Liderança (`/lideranca`):** cadastro, bloqueio, mandatos, perfil `ADMIN` permanente e link de redefinição de senha (1h).

## Estrutura
```text
backend/                  # API Slim 4, DDL MariaDB 10.5 (sem dados reais no Git), scripts CLI e cron
frontend/                 # SPA React 19 com code-splitting (build -> frontend/dist)
deploy/deploy-meal.ps1    # Deploy FTPS sem credenciais hardcoded
docs/RUNBOOK_CONTINUIDADE.md
docker-compose.yml        # Dev local (MariaDB 10.5 + PHP 8.3 + Node 22)
```

## Desenvolvimento Local (Docker)
1. Instalar dependências PHP via Composer container:
   ```powershell
   docker run --rm -v "C:\Docker\projects\icenv_meal\backend:/app" -w /app composer:2 install
   ```
2. Subir banco, API e frontend:
   ```powershell
   docker compose up -d
   ```
3. Criar administrador inicial (exemplo local):
   ```powershell
   docker exec icenv_meal_api php /var/www/backend/scripts/bootstrap_admin.php "Admin Teste" "admin@icenvsp.local" "SenhaForte123!" ADMIN
   ```
4. Acessar `http://localhost:5173`.
5. Sincronizar notas sanitizadas do `main_vault` (grava cópia e SQL fora do Git em `I:\Meu Drive\01. MEAL\Acervo_Portal\`):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Docker\projects\icenv_meal\backend\scripts\sync_vault_kb.ps1"
   ```
6. Executar smoke tests da API (`21` verificações):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Docker\projects\icenv_meal\backend\scripts\smoke_test.ps1"
   ```
