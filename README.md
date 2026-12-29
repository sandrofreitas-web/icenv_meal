# ICENV MEAL (`meal.icenvsp.com.br`) — Estágio 1 (MVP)

Sistema web de governança da **Mesa Administrativa Local (MEAL)** da **Igreja Cristã Evangélica Nova Vida (ICENV)**.

* **Design técnico:** `G:\Meu Drive\main_vault\docs\designs\icenv-meal-design-tecnico-hostinger.md`
* **Stack de produção (Hostinger):** React 19 + TypeScript + Vite 6 + Tailwind v4 | PHP `8.3.38` + **Slim 4** + `PDO` (`nd_pdo_mysql`, `fileinfo`) | MariaDB `10.5` (`u928694573_icenv_meal`)
* **Escopo MVP (Estágio 1):** Autenticação & gestão bienal da liderança, **Calendário Unificado** (eventos públicos e internos), **Atas e Deliberações** (trava `HTTP 409`, exportação `@media print`, anexo PDF do 4º RTD fora de `public_html`, formatador WhatsApp local) e **Pendências Unificadas**.

## Estrutura
```text
backend/                  # API Slim 4, DDL MariaDB 10.5, scripts CLI e cron
frontend/                 # SPA React 19 (build -> frontend/dist)
deploy/deploy-meal.ps1    # Deploy FTPS sem credenciais hardcoded
docs/RUNBOOK_CONTINUIDADE.md
docker-compose.yml        # Dev local (MariaDB 10.5 + PHP 8.3 + Node 22)
```

## Desenvolvimento Local (Docker)
1. Instalar dependências PHP via Composer container:
   ```powershell
   docker run --rm -v "C:\Docker\projects\icenv_meal\backend:/app" -w /app composer install
   ```
2. Subir banco, API e frontend:
   ```powershell
   docker compose up -d
   ```
3. Criar administrador inicial (exemplo local):
   ```powershell
   docker exec icenv_meal_api php /var/www/backend/scripts/bootstrap_admin.php "Admin Teste" "admin@icenvsp.local" "SenhaForte123!" SECRETARIA
   ```
4. Acessar `http://localhost:5173`.
