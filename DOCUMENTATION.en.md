# Documentation

Complete PorfolioManager reference: installation, configuration, operation, security and development. For an overview of the project, see the [README](README.en.md); for what changed in each version, the [CHANGELOG](CHANGELOG.md) (in Spanish). Also available [in Spanish](DOCUMENTACION.md).

Menus and buttons are named as they appear with the interface in English. The screens that are not translated yet keep their Spanish names.

## Contents

| Getting started | Usage | Operation |
|---|---|---|
| [Features](#features) | [Sales and taxes (Spain)](#sales-and-taxes-spain) | [Configuration](#configuration) |
| [Installing with Docker](#quick-start--docker-recommended) | [Return and risk](#return-risk-and-comparison-with-indices) | [Updating](#updating) |
| [Installing without Docker](#quick-start--without-docker) | [Asset effect and currency effect](#asset-effect-and-currency-effect) | [Database and backups](#database-and-backups) |
| [API keys](#api-keys-optional) | [Portfolio history](#portfolio-history) | [Security](#security) |
| [iOS Shortcut](#ios-shortcut--log-expenses-from-your-phone) | [Telegram](#telegram-notifications-price-alerts-and-commands) | [Development](#development) |
| [App screens](#app-screens) | [API routes](#api-routes) | [All settings](#all-settings) |

---

## Features

- **Portfolio view** — portfolio summary with a table of assets and key metrics
- **Wealth view** — summary of your money: net worth, income, expenses, balance and savings rate per month, pie charts of expenses, income, assets and debts, and upcoming income and payments
- **Assets** — a page per asset: purchases/contributions, average price, performance and, for assets in a foreign currency, the split between **asset effect** and **currency effect**
- **Investment plans** — a named plan groups the assets you intend to buy and the operations you will use, linking open spot trades or creating new ones; the table says how much of each asset is already invested and the chart how much of the plan is done. Plans are archived without being deleted. Separately, each asset page keeps its price plans tab (at what price to enter, at what price to take profit and with how much capital)
- **Expenses & Income** — expenses by category, one-off income, **recurring income** with extra payments (one-off additions in a month, added to that month) and a collection calendar, and **monthly payments** (subscriptions) with their own charge day per month and a yearly calendar showing what was charged each day; a **money calendar** brings together expenses, income and monthly payments day by day, with chips to choose what is shown
- **Finances** — interest account, dividends, fixed income, bonds and sales
- **Sales with Spanish tax FIFO** — lots, the two-month rule and the savings tax scale calculated on the server, with an **annual tax report** in CSV and printable HTML ([details](#sales-and-taxes-spain))
- **Crypto** — stablecoins, trades, transactions and conversions
- **Earn / Staking / Trading** — additional modules for crypto yields
- **Metrics** — KPIs and interactive charts, with **TWR, XIRR, maximum drawdown and volatility**, and comparison of the evolution against an index ([details](#return-risk-and-comparison-with-indices))
- **Automatic history** — the server saves the evolution points in the background, without depending on an open tab
- **Tools** — calculators grouped by the question they answer: projection (compound interest, rule of 72, financial independence, drawdown of savings, Monte Carlo and real return after tax and inflation), performance (return, CAGR, dividend), portfolio (**average price** with your real purchases, **rebalancing** by asset type, position sizing by risk, recovering from a drop, and DCA versus a lump sum with historical prices), **taxes** (simulate a sale before making it, offset losses, savings income tax forecast and double taxation) and market (ratios, including that of any pair of tickers against its history, currency comparison and **equivalences** between currencies and assets). Extensible by dropping a file in a folder ([guide](docs/herramientas-extra.md), in Spanish)
- **Telegram** — notifications about backups, per-asset price alerts, providers, security and server status; commands to check it from your phone (`/estado`, `/cartera`, `/backup`…) and a watchdog that warns you if the app stops responding ([details](#telegram-notifications-price-alerts-and-commands))
- **Settings** — API keys, quote expiry, backup/restore, historical exchange rates and theme
- **iOS Shortcut** — quickly add expenses and income from Control Centre, restricted to the LAN and WireGuard ([guide](docs/atajo-ios.md), in Spanish)
- **Any screen** — it scales up on its own on 27" and 4K monitors, the sidebar becomes a drawer on tablets and phones, and tables wrap their headers to fit on an iPad

Quotes are optionally fetched from **TradingView** and **Yahoo Finance**, which need no key, or **Finnhub**, **EODHD** and **Alpha Vantage**, which do.

---

## App screens

| Where | What you do there |
| --- | --- |
| Asset page › **Gráfico** | Dropdown with four views: **Compras / ventas** (price or return of your position, with your trades marked), **Comparativa anual** (each year's return in bars), **Comparativa índices** (S&P 500, Nasdaq 100...) and **Estacionales** (seasonality) |
| Asset page › **Mercado** | Market cap, supply, FDV and volume; futures (open interest, funding) for crypto; trend and fundamentals for the rest |
| **Assets › Fundamentals** | Table of your assets in the same format as Technicals: last quarterly results against consensus (EPS and revenue surprise), next release date, year-over-year growth, analyst price target and next ex-dividend date; each row expands to show results, estimates, dividends and the latest headlines in the app language (click one for its summary). Three more views: a merged news feed, a monthly calendar with earnings, ex-dividend and dividend payment dates of the assets you hold, and **Macro**, an economic calendar like Investing's (CPI, GDP, jobs, rate decisions...) with importance, actual, forecast and previous, filterable by day or week, importance and country. Data from TradingView, no API key |
| **Assets › Technicals** | Screener of your assets: technical rating, ratios (P/E, P/B, EPS, ROE...) and, per row, moving averages, oscillators, pivots and performance. Each asset uses its own market provider (TradingView by default): when TradingView's scanner lacks a ticker, or the asset is priced with Yahoo Finance, the technical data is calculated from that provider's daily candles; providers without this data (Finnhub, EODHD, Alpha Vantage) show "Sin datos en (provider)" |
| **My finances › Accounts / Interest account** and **My money › Account activity** | Balance and history of each account, transfers and interest earned. **Paso a paso** follows the balance entry by entry |
| **My finances › Mortgages / Financed purchases** | Amortization schedule and metrics of each mortgage (fixed or variable with Euribor reviews and early repayments) and your instalment purchases (charged monthly as labelled recurring payments from the account you choose, with early repayments and a schedule of instalments) |
| **My money › Net worth** | Net worth: investments, accounts and unmatured fixed income minus mortgages, instalment purchases and micro-loans, with the breakdown of each side |
| **My finances › Mortgages › Simular amortización** | Compare a mortgage with a hypothetical early repayment, shortening the term or lowering the instalment, without saving anything |
| **My money › Calendar › Vencimientos** | Maturities of your fixed income and bonds on the calendar, next to expenses, income and recurring payments |
| **Overview › Wealth view** | Your money at a glance: net worth, savings rate, expense and income charts and upcoming payments. Click a slice, on the page or in its window, to see only its entries, and **Otras** to break it down. Different spellings of the same item are merged |
| **··· › Wrapped del año** | Your year in review, out every 20 December: best and worst investments, or income, expenses and where the money went |
| **Metrics › Dividendos** | Dividends per asset, by money received or by yield on what you have invested |
| **Dividends › Ingresos pasivos** | Dividends of the last 12 months, monthly average and yield on cost per asset and overall |
| **Dividends › Reinvertir** | A dividend can be marked as reinvested: it adds a "Reinvertido" purchase to the asset sheet that counts in the position and in FIFO |
| Asset page **···** › **Registrar fusión o canje** | Enter a merger or share exchange by hand. Under the tax-neutral regime (art. 81 LIS) the new shares keep the cost and purchase date of each lot handed over: cash compensation lowers that cost, and fractional shares paid in cash count as a sale. Under the general regime it is taxed as a swap at market value. The lots are previewed before saving, and the exchange shows up in the position, under Sales and in the annual report |
| **Settings › Data › Exportar a CSV** | Download expenses, income, dividends, operations and accounts as Excel-ready CSV |
| **Tools › Guía completa** | What each tool does, with an example and a screenshot. Each tool also has its own **Documentación** button |
| **Tools › Proyección** | Compound interest, financial independence (how much you need and when you get there), how long savings last with yearly withdrawals, Monte Carlo with your portfolio's volatility, and real return after tax and inflation |
| **Tools › Cartera / Mercado** | Simulate a purchase (units you get for the amount invested, new average price, position and weight in the portfolio, automatic from your holdings or fully manual), position sizing by risk, how much a holding must rise to recover a drop, dollar-cost averaging versus lump sum with real historical prices, the ratio between any two assets against its own history, a comparison tool that overlays two to eight assets on one chart (from your portfolio or found by ticker with any of the data providers) with their return, volatility, maximum drawdown and correlation, and an equivalence table: type an amount of any currency, stock, ETF, crypto or metal and see what it is worth in all the others, with each one's performance on one chart |
| **Tools › Fiscal** | Simulate a sale, see which losing positions to sell to lower this year's Spanish income tax (and when you may buy back), forecast the savings-base tax with sales, dividends and interest, and work out double taxation on a foreign dividend |
| **Tools › Propias** | Build your own calculators from the page, no code: input fields plus results computed with formulas such as `annualSpend / (rate / 100)`. Shared by all portfolios and included in backups |
| **My finances › Microloans** | Small short-term loans, either one single repayment (amount plus fee) or monthly instalments: cost, equivalent APR, due dates with overdue warnings, and a schedule for the instalment ones |
| **Crypto › Transactions › ··· › Wallets enlazadas** | Import your wallets' movements from the blockchain (never paste private keys or seed phrases) |
| **Crypto › Tracking** | Group your own or third-party wallets, view their history, UTXOs and tokens, and get Telegram alerts |

Every screen, step by step, in the [user guide](docs/guia-de-uso.md). The calculators, in the [tools guide](docs/herramientas.md). Both are in Spanish.

### Preferences in Settings

They are stored in `data/JSON/` and travel in the backups. They have no environment variable.

| Where | Setting | Default |
|---|---|---|
| Appearance | Language | Spanish |
| Appearance | Number format · Date format | `1.234,56` · `DD/MM/YYYY` |
| Security | Cierre por inactividad (inactivity sign-out) | Never sign out |
| Portfolio | Moneda base (base currency) | EUR |
| Portfolio | Decimales en precios (price decimals) | 4 for crypto, 2 for the rest |
| Automation | Actualización de precios (price refresh) | Off (by hand) |
| Automation | Umbral de cotizaciones (quote expiry) | 24 h |
| Automation | Evolución del portfolio (portfolio history) | One point every 60 min, active portfolio only |
| Automation | Solo horario de mercado (market hours only) | Off |
| Notifications | Each type of notification | On, except sign-ins, daily summary and sending the backup file |
| Data | Auto-backup | Off |
| Data | Límite de backups (backup limit) | No limit |
| Data | Incluir las claves de API en las copias (include API keys in backups) | Off |

---

## Quick start — Docker (recommended)

**Requirements:** Docker + Docker Compose.

```bash
git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
./docker-setup
```

`docker-setup` gets the stack ready in a single step: it checks Docker, creates `.env` from `.env.example` if it does not exist, generates the `SECRET_KEY`, asks for a user and password the first time (it stores the hash, never the password), asks for the port and runs `docker compose up -d --build`. It only prints the URL once the healthcheck confirms that the app is ready. You can pass it extra `docker compose up` arguments, for example `./docker-setup --force-recreate`.

### First account: terminal or web

If there is no account (neither `data/auth.dat` nor `LOGIN_PASSWORD_HASH`), `docker-setup` asks (from the web, from this terminal, quit):

```
1) Desde la web
2) Desde esta terminal
3) Cerrar
```

Any other answer asks again. In the terminal, if the passwords do not match, are empty or are too short, it asks for the password again without leaving the script.

With the web option (and whenever it starts without a terminal or with a bare `docker compose up`), the app starts without an account and generates a one-time code in `data/tmp/alta-inicial.txt`, which it also writes to the log. `docker-setup` shows it at the end next to the address `http://<IP>:<PORT>/setup`. That page asks for the code, the user and the password; an error shows the form again with what you typed. The code is what proves that whoever creates the account has access to the server: failed attempts count towards the same per-IP lockout as the login, and as soon as the account exists the code is deleted and `/setup` stops responding. An `auth.dat` that cannot be read (for example, after changing the `SECRET_KEY`) does not open the sign-up page.

If you cannot see the output of `docker-setup`: `docker compose logs porfoliomanager | grep setup`.

Run the script as your normal user, **without `sudo`**. If Docker asks for permissions, add your user to the `docker` group once with `sudo usermod -aG docker "$USER"` and sign in again.

Python does not need to be installed on the server: if the script does not find it, it uses the base image itself to generate the key and the hash.

| Access | URL |
|---|---|
| Same machine | `http://localhost:5080` |
| Local network | `http://<SERVER_IP>:5080` |

The container publishes the port on every interface of the host, so any device on the same network gets there with the server's IP and the port. If it does not respond from another computer, it is almost always the host's firewall: open that port (for example `sudo ufw allow 5080/tcp`).

> **That is plain HTTP.** The login password and the session cookie travel in the clear over the network, so anyone on the same Wi-Fi can read them. On the local machine it does not matter; as soon as you sign in from your phone or another computer, enable [HTTPS](#https) in Settings › Security › HTTPS — you issue the certificate, install it on the device and turn it on; HTTPS uses its own port (5443) and the usual one stays in the clear.

The default port is `5080`. `docker-setup` asks for it on every start —Enter keeps the current one— and saves your choice in `.env`, so you can also set it there by hand (see [Configuration](#configuration)). The starting value is resolved with the same layer the app uses —`.env`, then `config.ini`, then the default— and exported before starting the stack, so that `docker-compose.yml`, `entrypoint.sh` and the healthcheck cannot drift apart. `docker-update.sh` respects what is in `.env`, so updating does not change your port.

```bash
# Follow the logs
docker logs -f PorfolioManager

# Background tasks (backups, snapshots, Telegram and alerts)
docker logs -f PorfolioManager-worker

# Stop
docker compose down
```

### Services in the stack

| Service | Container | What it does |
|---|---|---|
| `porfoliomanager` | `PorfolioManager` | The web app and the API, with Gunicorn |
| `worker` | `PorfolioManager-worker` | Background tasks with the same image: automatic backups, snapshots, Telegram and alerts for prices, wallets and Satoshi's coins, so they never take Gunicorn's threads |
| `caddy` | `PorfolioManager-caddy` | Proxy: publishes the port and terminates [HTTPS](#https) |
| `vigilante` | `PorfolioManager-vigilante` | Warns you on Telegram if the app [does not respond](#warning-if-the-app-does-not-respond) |

The **update** watcher is something else: it is not in the stack but on the host, and is installed separately ([tools/actualizador/](tools/actualizador/README.md), in Spanish).

### Mounted volumes

| Local directory | Path in the container | Use |
|---|---|---|
| `data/` | `/app/data` | SQLite database + backups |
| `logs/` | `/app/logs` | Logs on disk |
| `API/` | `/app/API` | API key files (written from Settings) |

To keep them in another folder of the host, define `PORTFOLIO_HOST_DATA_DIR`, `PORTFOLIO_HOST_LOGS_DIR` or `PORTFOLIO_HOST_API_DIR` in `.env`.

#### Volume permissions (Linux)

On Linux a bind mount keeps **the owner it has on the host**, so the container can only write to `data/`, `logs/` and `API/` if it runs as a user with permission on them. When that is not the case the symptom is misleading: the app starts, you can browse and the list of backups shows up —reading needs no write permission— but **nothing gets saved**: neither backups, nor settings, nor API keys.

`docker-setup` takes care of it: it creates the three directories as your user and exports `PUID`/`PGID`, so the container writes with your uid and the files it creates are still yours. If you start the stack by hand with `docker compose up`, the container adopts the owner of `data/`.

To force another user, set it in `.env` (`id -u` and `id -g` give you yours):

```bash
PUID=1000
PGID=1000
```

If it still cannot write, the container **does not start** and says in the log which directory fails and how to fix it. The usual repair, from the project folder on the host:

```bash
sudo chown -R "$(id -u):$(id -g)" data logs API
```

A warning about where to put `data/`: it must be on a **local disk**. On a network folder (NFS, SMB/Samba) or an NTFS/exFAT disk, the locks SQLite needs do not work and the database fails on writes —or gets corrupted— even if the permissions are right.

---

## Quick start — Without Docker

**Requirements:** Python 3.11 or later (CI tests 3.11, 3.12 and 3.13).

```bash
python -m venv .venv

# macOS / Linux
source .venv/bin/activate

# Windows
.venv\Scripts\activate

pip install -r requirements.txt
python python/server.py
```

Open `http://localhost:5080`.

---

## Configuration

There are **two places** and they are not interchangeable. This is the part that causes the most trouble when updating, so it comes first:

| | `config.ini` | `.env` |
|---|---|---|
| What it is | The **factory values** | The configuration of **this** installation |
| In git? | Yes, it ships with the code | No, it is in `.gitignore` |
| Survives a `git pull`? | **No** — it is updated with the code | Yes |
| What it is for | Reading: it documents every option and its range | Changing whatever you want to change |

**In production, edit `.env`.** All 98 settings have an equivalent environment variable, and the comment of each option in `config.ini` tells you which one it is:

```ini
; Write requests (POST/PUT/PATCH/DELETE) accepted from a single IP per minute.
; It is not an anti-fraud system: it stops a browser loop or a runaway client
; from saturating SQLite. Beyond it the answer is 429 with Retry-After.
; 0 disables the limit. The counter lives in each worker's memory, so with
; several Gunicorn workers the real cap is multiplied by that number.
; [120] · env ESCRITURAS_POR_MINUTO
escrituras_por_minuto = 120
```

That `· env ESCRITURAS_POR_MINUTO` is the name that goes in `.env`:

```bash
ESCRITURAS_POR_MINUTO=240
```

If you edit `config.ini` on the server, the next `git pull` will give you a conflict right in the middle of the update. `docker-update.sh` checks for it before starting and warns you instead of leaving you halfway.

### Precedence

```
environment variable  →  config.ini  →  default in the code
```

It is resolved by `core/settings.py`, which also validates ranges and logs a warning about doubtful values at startup. A setting missing from `config.ini` breaks nothing: it falls back to the default in the code, which is why a new version can add options without you having to touch your configuration.

If, besides setting an option in `.env`, you **edit** that same option in `config.ini` with another value, you get a warning: in the log at startup and in the terminal when running `./docker-setup`. It does not change which one wins —the environment does—, but it stops being invisible that the file says one thing while the app does another. Using `.env` without touching `config.ini`, as recommended above, triggers no warning.

With Docker, `config.ini` is mounted in the container: editing it takes effect on restart, without rebuilding the image.

### What goes where

| Section | What for |
|---|---|
| `[server]` | Port, host, debug mode, HTTPS and reverse proxy |
| `[gunicorn]` | Workers, threads, timeouts |
| `[registros]` | Log level and format, and whether it is also saved in `logs/` |
| `[rutas]` | Where `data/`, `logs/` and `API/` live (in Docker the volumes set them) |
| `[seguridad]` | CSP, write limits, session |
| `[base_datos]` | SQLite waits and how often the `/api/health` integrity check is repeated |
| `[backups]` | SQLite timeouts when copying or repairing, and replication of backups to another folder (`max_copias` is obsolete: the limit is set in Settings) |
| `[atajo]` | iOS Shortcut endpoints and allowed networks |
| `[mercado]` | Providers, quote expiry, parallel requests |
| `[proveedores]` | Networking common to all providers: timeouts, retries, response size and how long to wait before reporting a failure |
| `[actualizacion]` | Whether GitHub is checked for a new version, and from which branch |
| `[avisos]` | How often alerts are checked and minimum disk space (which notifications arrive is chosen in Settings) |
| `[vigilante]` | What the process that warns you if the app does not respond watches, and how often |
| `[wallets]` | Services used to read each network, limits and public token lists |
| `[fiscal]` | Window of the two-month rule applied to cryptocurrencies |

Secrets (`SECRET_KEY`, credentials, API keys) go **only** in `.env` or in `API/*.key`, never in `config.ini`.

### `.env` variables that are not in `config.ini`

| Variable | Description | Required | Default |
|---|---|---|---|
| `SECRET_KEY` | Signs sessions and encrypts stored API keys and credentials | Yes | Generated by `docker-setup` |
| `LOGIN_USERNAME` | Initial user, used only on first start | Yes | `admin` |
| `LOGIN_PASSWORD_HASH` | Hash of the initial password (`docker-setup` generates it) | Yes | empty |
| `FINNHUB_API_KEY`, `EODHD_API_KEYS`, `ALPHA_VANTAGE_API_KEYS` | Market data keys; normally set in Settings › API instead | No | empty |
| `ETHERSCAN_API_KEY` | Etherscan v2 key to read Ethereum wallets (BNB only with a paid Etherscan plan); can also be saved from the wallets screen, a tracking's **Editar** window or **Settings › API** (a single key: saving another replaces it) | No | empty |
| `NODEREAL_API_KEY` | NodeReal key, a free-plan alternative to read BNB Smart Chain wallets; choose the BNB API in **Settings › API › Estado de las APIs**. Can also be saved in **Settings › API** (a single key: saving another replaces it) | No | empty |
| `TZ` | Container time zone (logs and backups) | No | `Europe/Madrid` |
| `PUID` / `PGID` | User and group the container writes as (Linux) | No | Set by `docker-setup` |
| `PORTFOLIO_HOST_REPLICA_DIR` | Host folder, ideally on another disk or a NAS, where every automatic backup is copied and verified (ZIP check and `integrity_check` of each portfolio); a failed copy is reported on Telegram. Without Docker, use `[backups] replica_dir` in `config.ini` | No | empty (no replica) |

### All settings

The 98 settings in `config.ini`, as defined by `CATALOGO` in `core/settings.py`. The accepted range of each one is in its comment in `config.ini`.


**`[server]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `host` | `0.0.0.0` | `HOST` | Interface the development server listens on. |
| `port` | `5080` | `PORT` | HTTP port. The project's source of truth: docker-up.sh reads it from here. |
| `tareas_en_web` | `true` | `PORTFOLIO_TAREAS_EN_WEB` | Whether the web app starts the background threads (backups, snapshots, Telegram, notifications). In Docker the worker service runs them and the web app has it set to false. |
| `debug` | `false` | `FLASK_DEBUG` | Flask debug mode. Never in production: it exposes the debugging console. |
| `https_activado` | `false` | `HTTPS_ENABLED` | Marks cookies as Secure. Only with HTTPS in front, or there will be no session. |
| `cookie_samesite` | `Lax` | `COOKIE_SAMESITE` | SameSite of the session cookie. 'None' requires https_activado. |
| `proxy_saltos` | `0` | `PROXY_FIX_HOPS` | Trusted reverse proxies in front. 0 = none; with Caddy, 1. |
| `max_cuerpo_mb` | `5` | `MAX_CUERPO_MB` | Maximum size of a normal request, in MB. |
| `max_subida_mb` | `256` | `MAX_SUBIDA_MB` | Maximum size on the import/restore endpoints, in MB. |

**`[gunicorn]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `workers` | `2` | `GUNICORN_WORKERS` | Gunicorn worker processes in the container. |
| `threads` | `4` | `GUNICORN_THREADS` | Threads per worker. |
| `timeout` | `120` | `GUNICORN_TIMEOUT` | Seconds before Gunicorn kills a stuck worker. |
| `keep_alive` | `5` | `GUNICORN_KEEP_ALIVE` | Seconds an idle connection is kept open. |
| `max_requests` | `10000` | `GUNICORN_MAX_REQUESTS` | Requests after which a worker is recycled. 0 never recycles them. |
| `max_requests_jitter` | `1000` | `GUNICORN_MAX_REQUESTS_JITTER` | Random margin over max_requests, so they are not all recycled at once. |
| `salud_intervalo_segundos` | `30` | `SUPERVISOR_INTERVALO` | How often, in seconds, the supervisor queries /api/health. |
| `salud_timeout_segundos` | `10` | `SUPERVISOR_TIMEOUT` | Seconds each check waits before it counts as failed. |
| `salud_fallos_para_reiniciar` | `6` | `SUPERVISOR_FALLOS` | Failed checks in a row before restarting the web app. 0 disables the restart (it is only logged). |
| `salud_gracia_arranque_segundos` | `300` | `SUPERVISOR_GRACIA_ARRANQUE` | Margin after startup during which failures do not count, unless it has already answered correctly: repairing the database at startup can take a while. |

**`[registros]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `nivel` | `INFO` | `LOG_NIVEL` | Minimum level written to the log. |
| `formato` | `%(asctime)s [%(levelname)s] %(name)s - %(message)s` | `LOG_FORMATO` | Format of each log line (logging's % style). |
| `archivo` | `true` | `LOG_ARCHIVO` | Copies each process's log (web, worker) to logs/&lt;proceso&gt;.log so it can be seen from Settings. With rotation; it does not replace standard output. |

**`[seguridad]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `max_intentos_login` | `8` | `MAX_INTENTOS_LOGIN` | Failed attempts per IP before the login is locked. |
| `bloqueo_segundos` | `300` | `BLOQUEO_SEGUNDOS` | Length of the lockout once attempts run out. |
| `max_ips_vigiladas` | `1000` | `MAX_IPS_VIGILADAS` | Cap on the in-memory record of attempts; keeps it from growing endlessly with spoofed IPs. |
| `hash_iteraciones` | `600000` | `HASH_ITERACIONES` | PBKDF2-SHA256 iterations of the access password. |
| `sesion_maxima_minutos` | `43200` | `SESION_MAXIMA_MINUTOS` | Maximum length of a session from sign-in, active or not. 30 days by default; 0 disables it. |
| `escrituras_por_minuto` | `120` | `ESCRITURAS_POR_MINUTO` | Write requests (POST/PUT/PATCH/DELETE) per IP and minute. 0 disables the limit. |
| `codigo_2fa_minutos` | `5` | `CODIGO_2FA_MINUTOS` | Minutes the two-step verification code sent by Telegram is valid. |
| `intentos_codigo_2fa` | `5` | `INTENTOS_CODIGO_2FA` | Wrong codes each send allows before it is cancelled. |
| `reenvio_2fa_segundos` | `60` | `REENVIO_2FA_SEGUNDOS` | Minimum wait between two sends of the two-step verification code. |
| `segundo_paso_minutos` | `15` | `SEGUNDO_PASO_MINUTOS` | Minutes to complete the login's second step once the password is right. |
| `fallos_2fa_por_hora` | `20` | `FALLOS_2FA_POR_HORA` | Wrong codes or phrases per hour, from any IP, that suspend the login's second step. |
| `escrituras_pesadas_por_hora` | `30` | `ESCRITURAS_PESADAS_POR_HORA` | Cap per IP and hour on backup/restore/import, which copy whole databases. 0 disables it. |
| `csp_activada` | `true` | `CSP_ACTIVADA` | Sends the Content-Security-Policy header. Disable it only for debugging. |
| `csp_origenes_scripts` | empty | `CSP_ORIGENES_SCRIPTS` | External origins allowed in script-src. Empty: Chart.js is served from js/vendor/. |

**`[atajo]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `activado` | `true` | `MOVIMIENTOS_ACTIVADO` | With false, the Shortcut's endpoints answer 404 as if they did not exist. |
| `redes_permitidas` | `192.168.0.0/16`<br>`10.0.0.0/8`<br>`172.16.0.0/12` | `MOVIMIENTOS_REDES_PERMITIDAS` | Accepted CIDR networks. Empty does not mean 'all': nobody is accepted. |
| `tolerancia_segundos` | `60` | `MOVIMIENTOS_TOLERANCIA_SEGUNDOS` | Maximum difference allowed between X-Timestamp and the server's clock. |
| `max_texto_firma` | `8192` | `MOVIMIENTOS_MAX_TEXTO_FIRMA` | Characters /api/firmar agrees to sign at once. |
| `fichero_clave` | `API/movimientos.key` | `MOVIMIENTOS_FICHERO_CLAVE` | File with the HMAC key, relative to the keys directory. The key never goes in config.ini. |

**`[backups]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `max_copias` | `14` | `BACKUPS_MAX_COPIAS` | Obsolete: the backup limit is set in Settings › Data. |
| `sqlite_timeout_segundos` | `15` | `BACKUPS_SQLITE_TIMEOUT` | Maximum wait for the SQLite lock when copying or repairing a database. |
| `replica_dir` | empty | `BACKUPS_REPLICA_DIR` | Folder, on another disk, where every automatic backup is replicated. Empty: no replica. |
| `replica_max_copias` | `30` | `BACKUPS_REPLICA_MAX_COPIAS` | Replicas kept; the oldest ones are deleted. |

**`[base_datos]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `timeout_segundos` | `10` | `DB_TIMEOUT` | How long sqlite3.connect waits for the file lock. |
| `busy_timeout_ms` | `5000` | `DB_BUSY_TIMEOUT_MS` | PRAGMA busy_timeout: milliseconds SQLite retries before giving 'database is locked'. |
| `health_quick_check_ttl_segundos` | `30` | `DB_HEALTH_QUICK_CHECK_TTL` | Seconds /api/health reuses the result of PRAGMA quick_check (SELECT 1 always runs). 0 runs it on every call. |

**`[mercado]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `historico_ttl_segundos` | `14400` | `MERCADO_HISTORICO_TTL` | Lifetime of the price history cache. 0 disables the cache. |
| `cotizacion_ttl_segundos` | `90` | `MERCADO_COTIZACION_TTL` | Lifetime of the in-memory quote cache (dashboard, portfolio and chart request the same asset almost at once). 0 disables the cache. |
| `serie_mapa_ttl_segundos` | `120` | `MERCADO_SERIE_MAPA_TTL` | Lifetime of the cache of TradingView candles that draw the line in the Dashboards map tiles and the stretch without its own history in the asset page chart. 0 disables the cache. |
| `orden_respaldo` | `finnhub`<br>`yahoo`<br>`tradingview`<br>`eodhd` | `MERCADO_ORDEN_RESPALDO` | Providers tried, in this order, when the asset's one fails. Empty: no fallback, only the chosen provider. |
| `reposo_limite_segundos` | `300` | `MERCADO_REPOSO_LIMITE` | Seconds a provider is left alone after a request limit (429/quota). 0 does not rest it. |
| `max_peticiones_paralelas` | `6` | `MERCADO_MAX_PARALELAS` | Quotes requested at the same time. Raising it uses up the provider's quota sooner. |
| `snapshot_intervalo_minimo_segundos` | `60` | `MERCADO_SNAPSHOT_MIN` | Floor of the interval between snapshots, whatever Settings asks for. |
| `snapshot_servidor` | `true` | `MERCADO_SNAPSHOT_SERVIDOR` | Thread that saves snapshots without an open browser. When off, the history depends again on the web app being open. |
| `snapshot_servidor_gracia_segundos` | `120` | `MERCADO_SNAPSHOT_GRACIA` | Margin that thread waits after each time slot so that, if there is an open tab, it saves the point and quotes are not requested twice. |

**`[proveedores]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `timeout_segundos` | `10.0` | `PROVEEDORES_TIMEOUT` | Timeout per attempt of the calls to the market APIs. |
| `timeout_conexion_segundos` | `3.0` | `PROVEEDORES_TIMEOUT_CONEXION` | Maximum time to connect to each IP of a server that has several: if one does not answer it moves on to the next instead of waiting for the whole timeout. |
| `reintentos` | `2` | `PROVEEDORES_REINTENTOS` | Retries after a transient failure (timeout, 5xx, 429). |
| `backoff_inicial_segundos` | `0.4` | `PROVEEDORES_BACKOFF` | Base of the exponential wait between retries. |
| `backoff_maximo_segundos` | `4.0` | `PROVEEDORES_BACKOFF_MAX` | Ceiling of that wait. |
| `max_retry_after_segundos` | `5.0` | `PROVEEDORES_MAX_RETRY_AFTER` | Cap on the provider's Retry-After: there is a user waiting. |
| `max_respuesta_mb` | `8` | `PROVEEDORES_MAX_RESPUESTA_MB` | Maximum size of a response. Protects the process's memory. |
| `cambio_vigencia_segundos` | `600` | `PROVEEDORES_CAMBIO_VIGENCIA` | Seconds a current exchange rate is reused before requesting it again. 0 disables it. |
| `cambio_obsoleto_max_segundos` | `86400` | `PROVEEDORES_CAMBIO_OBSOLETO_MAX` | Maximum age of the last known exchange rate used if the provider fails. 0 disables it. |
| `aviso_margen_segundos` | `900` | `PROVEEDORES_AVISO_MARGEN` | Seconds a provider must have been failing, without a single success, before notifying on Telegram. 0 notifies on the first failure. |
| `user_agent` | `PortfolioPython/1.0` | `PROVEEDORES_USER_AGENT` | User-Agent header the client identifies itself with. |

**`[actualizacion]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `comprobar_version` | `true` | `ACTUALIZACION_COMPROBAR` | Ask GitHub whether the published version is newer than the installed one. |
| `repositorio` | `FranciscoFdez05/PorfolioManager` | `ACTUALIZACION_REPO` | "user/name" repository the published version is read from. |
| `rama` | `main` | `ACTUALIZACION_RAMA` | Branch on the server. With main the releases are checked; with another, the branch itself. |
| `cache_minutos` | `360` | `ACTUALIZACION_CACHE_MINUTOS` | How long GitHub's answer is valid before asking again. |
| `timeout_segundos` | `6.0` | `ACTUALIZACION_TIMEOUT` | Timeout of the GitHub query. Someone is waiting for the panel to appear. |

**`[avisos]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `alertas_intervalo_minutos` | `5` | `AVISOS_ALERTAS_MINUTOS` | How often, in minutes, the assets' price alerts are checked. 0 stops watching them (they still fire when a price is refreshed by hand). |
| `reglas_intervalo_minutos` | `5` | `AVISOS_REGLAS_MINUTOS` | How often, in minutes, the alert rules are evaluated (drops, rises, return, portfolio…), sampling the price of the watched assets. 0 stops watching them. |
| `espacio_minimo_mb` | `1024` | `AVISOS_ESPACIO_MINIMO_MB` | Telegram warning when the data disk falls below this many free MB. 0 turns it off. |

**`[vigilante]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `url` | empty | `VIGILANTE_URL` | What to watch: one or more "name=url" separated by commas. Empty = http://127.0.0.1:&lt;port&gt;/api/health on this machine. |
| `intervalo_segundos` | `30` | `VIGILANTE_INTERVALO` | How often, in seconds, the app is checked. |
| `fallos_para_avisar` | `3` | `VIGILANTE_FALLOS` | Failed checks in a row before warning. Avoids a warning for a restart of a couple of seconds. |
| `recordatorio_minutos` | `60` | `VIGILANTE_RECORDATORIO_MINUTOS` | While it is still down, how often, in minutes, the warning is repeated. 0 does not repeat it. |

**`[wallets]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `esplora_url` | `https://mempool.space/api` | `WALLETS_ESPLORA_URL` | Esplora API for Bitcoin: mempool.space, blockstream.info/api or your own node. |
| `esplora_url_respaldo` | `https://blockstream.info/api` | `WALLETS_ESPLORA_URL_RESPALDO` | Esplora used if the main one does not connect or fails. To use none, set the same URL as the main one. |
| `esplora_intervalo_segundos` | `1.0` | `WALLETS_ESPLORA_INTERVALO` | Minimum gap between two calls to the same Esplora. 0 for your own node. |
| `ajenas_cada_minutos` | `360` | `WALLETS_AJENAS_CADA_MINUTOS` | How often, in minutes, at least, other people's wallets are checked. 0: on every pass, like your own. |
| `solana_rpc_url` | `https://api.mainnet-beta.solana.com` | `WALLETS_SOLANA_RPC_URL` | Solana JSON RPC. The public one limits requests heavily; your own or a paid one works better. |
| `xrpl_rpc_url` | `https://s1.ripple.com:51234/` | `WALLETS_XRPL_RPC_URL` | JSON RPC of a rippled server (XRP Ledger). |
| `max_movimientos` | `200` | `WALLETS_MAX_MOVIMIENTOS` | Most recent transactions read per wallet on each sync. |
| `gap_limit` | `20` | `WALLETS_GAP_LIMIT` | Unused addresses in a row after which an xpub stops being explored (BIP 44). |
| `max_historial` | `1000` | `WALLETS_MAX_HISTORIAL` | Maximum transactions that can be loaded in a wallet's history (Tracking). |
| `max_tokens_visor` | `40` | `WALLETS_MAX_TOKENS_VISOR` | Tokens of an ETH/BNB wallet whose balance is requested from Etherscan in the viewer (one call each). |
| `plazo_segundos` | `75` | `WALLETS_PLAZO_SEGUNDOS` | Maximum time of a sync. Keep it below gunicorn's timeout. |
| `plazo_vigilancia_segundos` | `300` | `WALLETS_PLAZO_VIGILANCIA_SEGUNDOS` | Maximum time to read a wallet in the background watch. |
| `listas_tokens` | `https://tokens.uniswap.org`<br>`https://tokens.coingecko.com/uniswap/all.json`<br>`https://tokens.coingecko.com/binance-smart-chain/all.json` | `WALLETS_LISTAS_TOKENS` | Public token lists whose contracts are shown as verified from the start. Empty: none. |
| `listas_tokens_horas` | `24` | `WALLETS_LISTAS_TOKENS_HORAS` | How often, in hours, the public token lists are downloaded again. |

**`[fiscal]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `antiaplicacion_cripto_meses` | `12` | `FISCAL_ANTIAPLICACION_CRIPTO_MESES` | Two-month rule for crypto: 0 (not applied), 2, 12 (before and after the sale) or 12-posterior (only repurchases in the following year, art. 33.5.e). |

**`[rutas]`**

| Option | Default | Variable | What it does |
|---|---|---|---|
| `datos` | `data` | `PORTFOLIO_DATA_DIR` | Directory for databases, configuration JSON and backups. |
| `logs` | `logs` | `PORTFOLIO_LOGS_DIR` | Log directory. |
| `claves` | `API` | `PORTFOLIO_API_DIR` | Directory for the encrypted API keys. |

---

## Updating

```bash
./docker-update.sh
```

It does the whole update and checks it:

1. Warns you if you have edited `config.ini` (see [Configuration](#configuration)) before touching anything.
2. Fetches the code of the **latest release** from GitHub (without releases, or on a branch other than `main`, it runs `git pull`) and shows you what is new from the [CHANGELOG](CHANGELOG.md).
3. Downloads the prebuilt image of that release (`ghcr.io`, for amd64 and arm64), leaves it **tagged with the version** and starts the stack. If it cannot download it, or you have changed the code, it builds it on the server.
4. Waits for `/api/health` to respond. This is not an "is the container up?" check: that endpoint queries the database and returns 503 if it fails.
5. If it does not respond within 90 seconds, it **goes back to the previous version on its own** and shows you the log.

`--sin-pull` skips step 2, for when you have already fetched the code by hand.

Run it **as your user, without `sudo`** (it refuses if you try): with `sudo`, the `git pull` and the data would end up owned by `root` and the next normal start could no longer write to them.

### If you installed from the release `.tar.gz`

Without a repository there is no `docker-update.sh` nor button in Settings: extract the package of the new version over the folder and run `docker compose up -d --wait` again. It is explained in the package's `LEEME.md`. `config.ini` is replaced, so your own settings go in `.env`.

### From Settings, without SSH

**Settings › Automation › Actualizar la aplicación** does the same, with a detour: the app cannot run `docker-update.sh` —there is no Docker or repository inside the container, and the script recreates the container that would be running it, killing it right before the startup check—. What the button does is leave a signal in `data/tmp/`, and a watcher on the host picks it up and runs the real script. It is installed once, with systemd or cron: [tools/actualizador/](tools/actualizador/README.md).

While that watcher is not installed, the panel says so instead of leaving the button spinning: the signal would sit there with nobody to pick it up.

**Before leaving the signal, the button makes a full backup** and sends it over Telegram as a ZIP, with the same switch as the automatic backup: "Enviar el fichero de las copias automáticas y al actualizar" in Settings › Notifications, off by default. With it off, or if the file cannot be sent, only the text message arrives. If the backup fails you get a critical warning and the update goes on. `./docker-update.sh` over SSH does not make this backup.

**Before you press it, the panel says whether there is anything to fetch.** It reads the latest GitHub release and compares it with the installed version (without releases, `python/core/version.py` of the branch):

- **There is an update** — the button changes to "Actualizar a la 2.1.4".
- **Up to date** — pressing it would rebuild the same version. That is legitimate (rebuilding the image, applying a new `.env`), but the dialog says so, so that nobody sits through two minutes of restart thinking it brings something new.

The app does do this on its own: it is a read, not an update, so it works even if the watcher is not installed. The answer is kept for six hours —the panel reloads every five seconds during an update— and **Comprobar si hay versión nueva** skips that cache. It is configured in `[actualizacion]`: the branch checked must be the one checked out on the server, or you would be comparing with a version the update is not going to bring. With `comprobar_version = false` the server makes no outgoing call for this and the panel stops showing the line.

### If `git pull` fails with "Permission denied"

```
fatal: Unable to create temporary file '.../.git/objects/pack/tmp_pack_XXXXXX': Permission denied
```

It is not a network problem —the objects have already been downloaded— but the result of something having been run with `sudo` at some point, leaving part of `.git/` owned by `root`. Fix it once:

```bash
sudo chown -R "$(id -un):$(id -gn)" .
```

### Starting from scratch

To reinstall without carrying anything over (a test deployment, or an installation whose permissions got messed up). **It wipes the data**, so if there is anything to keep, copy it first: `.env`, `data/` and `API/`.

```bash
cd ~/dockers/PorfolioManager
docker compose down                      # stops the container
docker rm -f PorfolioManager 2>/dev/null # in case it was left behind
docker image rm $(docker images -q porfoliomanager) 2>/dev/null

cd ..
sudo chown -R "$(id -un):$(id -gn)" PorfolioManager   # so it can be deleted
rm -rf PorfolioManager

git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
./docker-setup
```

`docker-setup` asks for a user and password again, generates a new `SECRET_KEY` and leaves the stack running. From then on, updates are `./docker-update.sh`.

> With a new `SECRET_KEY`, the API keys in an old `API/` can no longer be decrypted: if you reuse that directory, copy the old `.env` too, or enter the keys again from Settings.

### Which version am I running

```bash
curl -s http://localhost:5080/api/health
```

```json
{ "ok": true, "estado": "ok", "version": "1.3.0" }
```

When signed in, it adds the details: database schema, active portfolio, size and uptime.

### Rolling back

It depends on whether the version changed the schema, and the CHANGELOG says so in every entry.

**If it did not** — the previous image is enough, the data has not changed:

```bash
git checkout v<previous-version>
PORTFOLIO_VERSION=<previous-version> docker compose up -d --no-build
```

**If it did** — the data has already been migrated, so the file has to be restored too. Before migrating, the app leaves an identifiable copy that is **outside the backup rotation**:

```
data/backups/auto/<portfolio>_pre-esquema-1-a-2_2026-08-25_193000.db
```

```bash
docker compose down
cp data/backups/auto/principal_pre-esquema-1-a-2_*.db data/portfolios/principal.db
rm -f data/portfolios/principal.db-wal data/portfolios/principal.db-shm
git checkout v<previous-version>
PORTFOLIO_VERSION=<previous-version> docker compose up -d --no-build
```

> The `-wal` and `-shm` files must be deleted: a WAL from the new version replayed over the restored database would corrupt it.

### How migrations work

The schema carries its number in `PRAGMA user_version`. When opening each file, `core/db.py` compares that number with the one the code expects:

- **Equal** — it does nothing. This is the normal case and does not cost a single extra query.
- **Lower** — it saves the prior copy and applies the missing steps, in order.
- **Higher** (a database created by a later version, typically when restoring a backup) — it opens it untouched and logs a warning, instead of blindly trying an `ALTER TABLE` on a schema it does not know.

Migrations only go forward. Going back means restoring the file, which is exactly what the prior copy is for.

---

## API keys (optional)

The app supports five quote providers:

| Provider | Needs a key | File | Several keys |
|---|---|---|---|
| **TradingView** | No — uses public endpoints | — | — |
| **Yahoo Finance** | No — uses public endpoints | — | — |
| **Finnhub** | Yes | `API/finnhub.key` | No |
| **EODHD** | Yes | `API/eodhd.key` | Yes |
| **Alpha Vantage** | Yes | `API/alphavantage.key` | Yes |

To use Finnhub, EODHD or Alpha Vantage, create the `API/` directory and put the key in the matching file:

```
API/
├── finnhub.key
├── eodhd.key
└── alphavantage.key
```

**TradingView** and **Yahoo Finance** need no key file: choose them as provider on each asset page and they work straight away.

### Several keys per provider (EODHD and Alpha Vantage)

EODHD and Alpha Vantage accept multiple keys to avoid being cut off by request limits. When a key fails, the app automatically moves on to the next one.

**Option 1 — file:** one key per line (lines starting with `#` are ignored):

```
# API/alphavantage.key
MAIN_KEY
SECOND_KEY
THIRD_KEY
```

**Option 2 — environment variable** (useful in Docker):

```
FINNHUB_API_KEY=KEY
ALPHA_VANTAGE_API_KEYS=KEY1,KEY2,KEY3
EODHD_API_KEYS=KEY1,KEY2
```

> **The file wins.** If `API/<provider>.key` has keys, those are used; the environment variable is the fallback for when none is saved (for example, a deployment without a volume for `API/`). The API keys panel always says which of the two places is in charge.
>
> Until 1.5.0 it was the other way round, and that precedence —invisible from the interface— broke whole installations: `.env.example` came with `FINNHUB_API_KEY=tu_clave_finnhub`, so anyone who copied the example and then entered their real keys in Settings was stuck with the provider on "Clave rechazada" (key rejected) forever, with nothing hinting at it. Since 1.6.1 the keys you see on screen win, and **the sample values from the documentation are discarded** in both places: `tu_clave_...`, `CLAVE1`, `changeme` and the like are not keys, and the only effect they could have is breaking the provider.

Keys are rotated round-robin between requests, spreading the load.

Without any key file the app still works; it just will not get real-time quotes from the providers that need one.

### Provider status

**Settings › API › Estado de las APIs** shows how the last real request the app made to each provider ended, and tells apart the cases that get confused when prices stop updating:

| Status | What it means | What to do |
|---|---|---|
| **Operativa** (working) | It responds and returns data. | — |
| **Sin clave** (no key) | No key is configured; no call is made. | Add it above, under Claves API. |
| **Clave rechazada** (key rejected) | The provider returns 401. | The key expired, was copied wrong, or `.env` is hiding the good one (see above). |
| **Fuera del plan** (outside the plan) | 403: the key is valid, but the plan does not cover the request. | Free Finnhub only covers the US market and gives no history. |
| **Cuota agotada** (quota used up) | 429/402, or Alpha Vantage's notice inside a 200. | Wait for the daily reset or add another key. |
| **No responde / Caída** (no response / down) | Timeout, network cut or 5xx. | It is not your installation. |

Opening the screen does not call any provider. Only "Comprobar ahora" probes them, with a test quote that does use quota. A limit stops being shown if nobody has called the provider again: after 5 minutes if it was per second and after 24 hours if it was the quota; the row changes to **Sin datos** (no data).

When an asset's provider fails, the ones in `[mercado] orden_respaldo` in `config.ini` are tried. Alpha Vantage is no longer in that list by default: it is only called if an asset or token has it selected, if you search with its button or if you press "Comprobar ahora".

### Encryption at rest

The `API/*.key` files are stored encrypted (Fernet with a key derived from `SECRET_KEY`), and encrypted files start with `ENC1:`. Conversion is automatic at startup: if you have plain-text keys from an earlier version, they are read all the same and rewritten encrypted.

> **Important:** the keys are tied to your `SECRET_KEY`. If you change it, you will have to enter them again in Settings. The same goes for `data/auth.dat` (user and password).

---

## iOS Shortcut — log expenses from your phone

Optional extra to add an expense or an income from the iPhone's Control Centre, without opening the web app. It writes to the same tables as the app, so what you log from your phone appears in the Expenses or Income tab like any other row. The web app works exactly the same with this on or off.

Only requests from the LAN and from the WireGuard tunnel are accepted, signed with HMAC-SHA256.

### 1. Generate the signing key

Do it **on the machine where the server runs**, not on your development one: the key is encrypted with the `SECRET_KEY` of that `.env` and read from there.

```bash
# With Docker (the usual case)
docker compose exec -u appuser porfoliomanager python tools/generar_clave_movimientos.py

# Without Docker
python tools/generar_clave_movimientos.py
```

It writes `API/movimientos.key`, ignored by git and encrypted with `SECRET_KEY` just like the provider keys. Without this step the endpoints answer `503`.

> The `-u appuser` matters: the container serves the app as `appuser` and the file is created with `600` permissions. If generated as root, gunicorn could not read it until the next restart (`entrypoint.sh` runs `chown` on `API/` at startup).

### 2. Set the allowed networks

In `config.ini`, section `[atajo]`:

```ini
[atajo]
activado = true
redes_permitidas = 192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12
tolerancia_segundos = 60
max_texto_firma = 8192
fichero_clave = API/movimientos.key
```

The first range is your LAN; the second, WireGuard's — adjust it to the `Address` of your `wg0` interface. Restart the server after generating the key.

### 3. Find the server's address

The Shortcut needs an IP and a port. The port is the one in `[server] port` (5080 by default).

```bash
# On the server (Linux / Banana Pi)
ip -4 addr show | grep inet

# On the server (Windows)
ipconfig

# The WireGuard tunnel's IP
wg show
```

That gives you two addresses: the LAN one (`192.168.1.X`) and the tunnel one (`10.0.0.X`).

> **Recommendation:** use the **LAN IP** in the Shortcut away from home too, with the router's VPN in *On-Demand* mode on the iPhone. With the VPN connected, the router already takes the phone to the LAN through the tunnel, so the VPN configuration needs no changes. That way a single Shortcut works inside and outside, without changing the URL when you leave, and with [HTTPS](#https) enabled the certificate is valid over the VPN as well: when connecting by IP no SNI is sent and Caddy can only present the certificate of one IP, the LAN one. The phone arrives with the IP assigned by the VPN (`10.x`) or with the router's (`192.168.x`), depending on how it routes; both are in `redes_permitidas` by default.

### 4. Check the connection from the iPhone

With the phone on the same Wi-Fi (or with WireGuard connected), open in Safari:

```
http://192.168.1.X:5080/api/categorias
```

| What you see | What it means |
|---|---|
| A JSON with `categorias` | All good, you can build the Shortcut |
| `403 Origen no autorizado` | The phone's IP is not in `redes_permitidas` (by default, any private network: 192.168.x, 10.x and 172.16-31.x) |
| `404 Recurso no encontrado` | `activado = false` in `config.ini` |
| Nothing loads | Server firewall, wrong IP, or WireGuard disconnected |

**If you get `403`, the response tells you which IP the server sees you with** — no need to guess it or log in over SSH:

```json
{ "ok": false, "error": "Origen no autorizado", "ip": "10.6.0.2" }
```

Add that IP (or its range) to `redes_permitidas`. Easier: in Settings › Connections › Atajo de iOS, step 2 lists the IPs the server has rejected since it started, with an **Permitir** (allow) button —or **Su red** (its network), if your Wi-Fi hands out more than one subnet— that saves it on the spot. Do the test **twice, once over Wi-Fi and once with the VPN connected**: depending on whether the tunnel masquerades or routes the traffic, the phone may show up with its tunnel IP or the router's, and this way you set up both ranges at once. The same information is in the log:

```bash
docker logs --tail=20 PorfolioManager | grep red_local
```

This endpoint is why the Shortcut has no hard-coded categories: it asks for them here every time it runs, so a new category created in the web app shows up on the phone by itself.

### 5. Build the Shortcut

**Settings › Connections › Atajo de iOS** gathers everything you need: the state of the configuration, a button to generate the signing key, a dry run that says what is missing, the recipe to build it with this server's URLs and token, and a button that downloads the finished shortcut. **But the file is not signed by Apple, and since iOS 15 it cannot be imported like that**: the *Allow Untrusted Shortcuts* option is gone. It is only useful if you sign it first on a Mac (`shortcuts sign --mode anyone --input atajo.shortcut --output firmado.shortcut`). Without a Mac, build it by hand: the recipe in Settings › Connections › "Montarlo a mano, paso a paso" gives you the URLs and the token (with a button to copy it), which goes in the `X-Atajo-Token` header of **every** call.

To build it by hand, the exact steps, with the name of each action in the Shortcuts app, are in **[docs/atajo-ios.md](docs/atajo-ios.md)** (in Spanish). The flow is:

```
Choose from Menu (Expense / Income)
        ↓
GET  /api/categorias        → Choose from List
        ↓
Ask for item and amount
        ↓
Build the JSON in a "Text" action
        ↓
POST /api/firmar            → returns signature + timestamp
        ↓
POST /api/movimiento        → X-Signature and X-Timestamp headers
```

`/api/firmar` exists because the native *Hash* action in Shortcuts does not support keyed HMAC: the server calculates the signature. It also uses its own clock, so the Shortcut does not have to work out any epoch or worry about time differences.

### 6. Add it to Control Centre

Control Centre → `+` at the top left → **Add a Control** → search for *Shortcut* → choose yours. You can also assign it to the Action button (Settings → Action Button → Shortcut).

### Turning it off

`activado = false` in `[atajo]`. The three endpoints then answer `404` and the web app does not notice.

---

## Sales and taxes (Spain)

Capital gains and losses are calculated on the server, not in the browser. The code is split into pieces because they age at different rates: lot arithmetic does not expire, the rules change with every reform, and "what counts as an acquisition" depends on how this app stores its data.

| Piece | What it solves |
|---|---|
| `core/fifo.py` | Allocation into lots in `Decimal`, pure and deterministic. Fees **add** to the acquisition value and **subtract** from the transfer value (art. 35 LIRPF). |
| `core/fiscal_es.py` | Savings base scale by tax year (art. 66), the two-month or anti-abuse rule (art. 33.5.f/g) and offsetting of the negative balance with carry-over to the following four years (art. 49.1.b). |
| `stores/ventas_fifo.py` | Timeline of each asset: which rows of its page, of the crypto trades and of the sales table acquire and which transfer. |
| `core/canjes.py` | Which FIFO operations a share exchange generates under each regime (Strategy: `RegimenNeutral`, `RegimenGravado`). Pure, like `fifo`. |
| `stores/canjes_store.py` | Validation and access to the `canjes` table (Repository). |

FIFO goes through the **whole** history of the asset, not just the sales of the year open on screen — which was the underlying error of the previous calculation in the browser: two different years consumed the same lots and the acquisition cost came out duplicated. Losses are no longer clipped to zero, and selling more than there is in the portfolio (or entering the same sale on the asset page *and* in the sales table) shows up as an **incident** instead of being silently swallowed.

**Savings scale.** It goes by tax year since 2015. Since 2025 the part of the base above €300,000 is taxed at 30 % (Law 7/2024); in 2023-2024 it was 28 %.

**Two-month rule for crypto.** The criterion is not settled. Cryptocurrencies are not traded securities, so letter f) of art. 33.5 (two months) does not reach them; some apply letter e) (repurchase of the same item within the following year) and some apply none. By default the app uses a 12-month window around the sale, and you can change it with `[fiscal] antiaplicacion_cripto_meses` (`0` = not applied, `2`, `12` or `12-posterior`, which only counts repurchases in the year after the sale, like letter e). The criterion used appears in the warnings of the tax report. Confirm it with your tax advisor.

### Mergers and share exchanges

**Asset page › ··· › Registrar fusión o canje** enters an exchange by hand (a company absorbing another); exchanges are listed, edited and deleted under Sales. The user chooses the regime, because it depends on facts the app cannot check; whether a merger between companies not resident in the EU qualifies for the special regime depends on the DGT's rulings for each operation.

- **Neutral** (arts. 76 to 89 LIS; art. 81 for the shareholder): the handover consumes the lots of the delivered asset by FIFO without declaring anything, and each consumed piece enters the received asset as a lot with its cost and its **original acquisition date** (`Operacion.fechaAntiguedad`). `core/fifo.py` places those lots by age, ahead of the ones acquired later, and any loss deferred by the anti-abuse rule travels with them. They do not count as a repurchase for the two-month rule. Cash compensation lowers the inherited cost in proportion to the shares handed over; if it exceeds it, the cost is left at zero and an incident is raised. Fractional shares are a declarable transfer of shares already exchanged.
- **General**: a swap (art. 37.1.h LIRPF). The handover is transferred at the market value of what is received plus the cash, and the received asset gains a lot dated on the day of the exchange.

Since the destination depends on the origin's FIFO up to the day of the exchange, `stores/ventas_fifo._añadirCanjes` first settles the origin with everything earlier and goes through the exchanges in chronological order (a chained exchange sees the lots inherited from the previous one). The portfolio position does the same in `stores/rendimiento_activo._incorporarCanjes`, with asset-page rows marked with `canje`, and the result reaches the browser inside the `resumen` of each asset. `GET /api/canjes` still returns them resolved in `posicion`.

Routes: `GET/POST /api/canjes`, `PUT/DELETE /api/canjes/<id>` and `POST /api/canjes/previsualizar`, which calculates the lots and what would be declared without saving anything. The exchanges of each year appear in `GET /api/ventas/<year>` (`canjes`) and in the annual report, neutral ones included, with the transferred lots as evidence.

### Simulate a sale before making it

**Tools › Fiscal › Simular venta** answers what you would pay if you sold today: FIFO cost, lots consumed, two-month rule and tax due. It saves nothing and does not repeat the arithmetic — `GET /api/herramientas/simular-venta` calls `stores/ventas_fifo.simularVenta()`, the same engine that settles the sales table.

The tax it returns is **incremental**: it settles the year with and without the sale, and subtracts. Applying a fixed rate to the gain would give another number, because the scale is progressive and the balance can be offset with losses from previous years.

### Offset losses

**Tools › Fiscal › Compensar pérdidas** simulates selling, at the last saved price, every position at a loss, first one by one and then all together. For each one it gives the savings tax you would save this year, the part of the loss that would carry over to the following four years and the first date on which you could buy back without the two-month rule blocking the loss (for crypto, the window in `[fiscal] antiaplicacion_cripto_meses`). It saves nothing. `GET /api/herramientas/compensacion?fecha=dd-mm-yyyy` (today by default) calls `stores/ventas_fifo.simularVariasVentas()`, which runs each asset's FIFO only once and only redoes that of the asset being sold.

Positions without a saved quote, or with a FIFO incident (they sell more than there is, or lack an exchange rate), are listed separately as "sin evaluar" (not evaluated).

### Savings income tax forecast

**Tools › Fiscal › IRPF del ahorro** adds up the gains and losses from the Sales screen, the dividends (gross = total received + taxes entered) and the interest on interest accounts for a tax year, and integrates them according to art. 49 LIRPF: cross-offsetting of up to 25 % between investment income and capital gains, and then the negative balances of the four previous years. It subtracts the withholdings entered, or the ones you type by hand. `GET /api/herramientas/irpf-ahorro?anio=2026&retenciones=` calls `stores/herramientas_fiscal.previsionIrpfAhorro()`.

That cross-offsetting is in `core/fiscal_es.integrarBaseAhorro()` and **only this tool uses it**: the Sales screen and the tax report still leave it out. Dividends in another currency are converted to euros with the cached rate for their date; if it is missing, that dividend is left out and you are told (nothing is downloaded). It does not include staking, fixed income or bonds.

### International double taxation

**Tools › Fiscal › Doble imposición** is a manual calculator, because saved dividends do not tell foreign withholding from Spanish withholding and there is no table of treaties by country. With the gross amount, the withholding at source, the treaty limit and your savings rate, it applies art. 80 LIRPF: you deduct the lower of what was withheld abroad (at most, the treaty limit) and what Spain would charge on that income. What was withheld above the treaty is claimed from the other country; what exceeds your Spanish rate is lost.

### Equivalences between currencies and assets

**Tools › Mercado › Equivalencias** is a list of fiat currencies and TradingView tickers (stocks, ETFs, crypto, metals, indices...). They are added from the **Mi cartera** tab (one by one or "Añadir toda la cartera"; the ticker is the one from `buildTVSymbol`, the same that opens each asset's chart, and those without any market symbol are left out instead of guessing from the name), with the ticker search or with the currency dropdown, and when you type the amount in any row the others switch to its equivalent: 10 EUR are 10.97 USD, 0.00019 BTC, 0.0031 ounces of gold... On the right, the performance in % of all of them on the same chart (1 day to 5 years) and, for the one you click, its statistics and its change per period, as in the currency comparison.

Everything is expressed in the **base currency** from Settings, so the performance of an asset quoted in another currency includes the exchange rate. `GET /api/herramientas/equivalencias?divisas=USD,GBP&tickers=BITSTAMP:BTCUSD&referencia=EUR&rango=1M` (`stores/equivalencias.py`) requests nothing that other screens do not already request: the candles come from `series_tradingview.velasDelGrafico`, which says in which currency each ticker is quoted, and the rate from that currency to the reference one from `divisas_historico.historicoPar` (the comparison's). No currency or exchange is hard-coded: if TradingView does not give a ticker's currency or there is no rate for it, that row shows "Sin cotización" and the rest carry on. At most 25 items per list. You can have **several lists** (up to 20), each with its name, items and amounts, and switch between them with the dropdown at the top. Inside it, "+ Nueva lista" creates an empty one ready to be named; the pencil next to it renames the active one and the bin deletes it after confirmation (the last one cannot be deleted, only emptied). Lists, amounts and period are stored in the browser (`localStorage`, key `hEqLista`), not in the database: each device has its own. Anyone coming from the version with a single list will find it converted into "Mi lista".

### Tax report

Each tax year can be downloaded from the Sales screen in two formats of the same calculation:

| Format | Route | What for |
|---|---|---|
| CSV | `/api/ventas/<year>/informe.csv` | Opening it in a spreadsheet and checking it against the tax information sent by the broker |
| Printable HTML | `/api/ventas/<year>/informe.html` | *Print → Save as PDF*, without adding a PDF generation dependency to the Docker image |

The report names the **concepts** ("net balance of capital gains and losses to be included in the savings base"), not box numbers: the numbering of form 100 changes from one year to the next, and a wrong box in a document that is going to be copied into Renta Web is worse than giving none.

> **Out of scope, and stated in the report itself:** offsetting with investment income (the 25 % of art. 49.1), exemption for reinvestment and the abatement coefficients of DT 9ª.

---

## Return, risk and comparison with indices

On the **Metrics** tab, calculated by the server (`core/rentabilidad.py`) from the history of snapshots:

| Measure | What it tells you |
|---|---|
| **TWR** (cumulative and annualised) | Chains the return of each sub-period after removing the flow: it measures *the portfolio*, without contributions distorting it. It is the figure to compare against an index. |
| **XIRR** | The IRR of the real flows with their dates: it measures *your money*. If you contributed heavily just before a rise, XIRR goes up and TWR does not. |
| **Maximum drawdown** and **volatility** | Calculated on the TWR index, not on the value in euros: a €5,000 withdrawal sinks the value without anything having been lost, and would show up as a 30 % drop that never happened. |

They need several days of history to appear; until then the card says so. The response also includes the **coverage** of the year, so you know how many gaps the measurement has. The endpoint is `/api/portfolio/rentabilidad`, and it accepts `value`/`invested` to pin the last point to what is on screen: snapshots are saved every few minutes and without that the KPIs would not match the ones above.

**Comparison with an index** — the evolution chart overlays a reference series of your choice: S&P 500, MSCI World, Nasdaq 100, Euro Stoxx 50, IBEX 35 or Bitcoin. It is compared against the portfolio's TWR index, not its value in euros: the portfolio line should not rise just because you contributed. Closing prices are requested from **Yahoo Finance** (among the connected providers, the one that serves long series without a key) and stored in the `benchmark_prices` table, because the past does not change and without a cache every visit to Metrics would download years of quotes again.

**Yearly summary of assets** — its own page under **Planning › Yearly summary** (it goes with the Plans module; it used to be a section of Metrics). It groups purchases by acquisition year and shows:

- **All years**: invested, what is still in the portfolio (with the % sold), cost sold, number of purchases, current value and unrealised return, and two charts with the cost and value of what remains of each year and its return.
- **Chosen year**: the same KPIs for the year plus the weight of what remains of that year in the cost of the whole portfolio, the split by asset type (current value), the three best and worst assets of the year by return, and the table by asset with purchases (open lots), invested, average purchase price, current price, % and cost sold, cost in portfolio, current value, weight in the year, return in € and %, and a total row.
- **Extreme days and candles**: the five days you gained and lost the most (close against previous close) and the five daily candles that rose and fell the most (from the first to the last snapshot of the day, with high and low), for the chosen year or the whole history, sorted by € or by %.

The server calculates it. Purchases come from `stores/compras_anuales.py` (`GET /api/metricas/compras-anuales`) with the same position FIFO as the asset page (`rendimiento_activo.comprasPorAnio`), so the sum of all years matches the portfolio's gross invested. Days and candles come from `core/dias_extremos.py` (`GET /api/portfolio/dias-extremos`) over the snapshot history. Notes:

- The cost is the gross cost of the lot (fees included): each year's return is already net of them. The average price is the cost of everything bought that year divided by the units bought.
- What was sold only appears as % and cost sold; its gain or loss is under Sales.
- What FIFO deducts for fees (the crypto fee of a sale and the network fee of a transfer sent or between wallets) goes in the **Comisiones** column and does not count as sold. `stores/eventos_posicion.py` emits those fees as separate events (`esComision`), which does not change the open lots.
- Shares received in a neutral exchange count in the year of the ones handed over.
- Amounts in another currency are converted to euros at today's rate; if it is missing, they are added unconverted and the page says so.
- Days and candles exclude money that came in or went out: a purchase does not count as a gain. The percentage is over the starting value. For each stretch between snapshots, whichever of the saved flow and the change in invested better explains the change in value is used; if it had to be estimated and more than 5 % is still unexplained, the stretch is treated as a data jump and does not count (`core/dias_extremos.py`, `UMBRAL_SALTO_ESTIMADO`). Rows with any estimated stretch are marked with `*`; a stretch covering several days because of missing snapshots says how many.
- Clicking a row opens the daily candle chart, with a month on each side. The chosen candle has its real values and the others are shifted by what came in or went out between them and that day (`flujoPrevio` of each candle), so that purchases and sales do not draw steps.

**Wrapped del año** — a popup from the **···** menu (`js/core/wrapped.js`). The release date (20 December, `WR_DIA_SALIDA`) is applied by the browser; the server returns every year with data.

- Investments: `GET /api/portfolio/wrapped` (years) and `GET /api/portfolio/wrapped/<year>`, in `stores/wrapped_inversiones.py`. Result = unrealised at the end − unrealised at the start + realised in the year (Sales FIFO, without the anti-abuse rule); the % is over the initial value plus purchases. It is calculated on the fly from `asset_snapshots`; `POST /api/snapshots/purge` first saves the affected closed years in `wrapped_anual`.
- Money: `js/finanzas/wrapped-dinero.js`, in the browser, with `/api/gastos/todos` and `/api/ingresos/todos`.

**Seasonality** — page under **Planning › Seasonality** (Plans module) with the result of your money by year and month, with the real positions of each day, for everything, some types or the chosen assets. It is calculated entirely in the browser; it has no server route of its own:

- Data: `GET /api/activos` and, per asset, `GET /api/activos/<id>/grafico?rango=TODO&tv=<ticker>` (the series of the asset page chart: position value and price in euros for each day, from TradingView candles or from the snapshots, and the operations with `precioEur`). Four requests at a time at most and a half-hour cache in the page; they are made on entry, and choosing assets or unit only recalculates. Assets that ever had a quantity are included, sold ones too.
- Position per day (`estPosicionPorDia` in `js/cartera/estacionales-calculo.js`): quantity = value / price. The price goes to the session day (`estDiaSesion`: the feed dates the candle at the UTC open, with gold and currencies at 21:00-23:00 the day before; 4 h are added). The quantity goes to the local date of the instant, which is the one the server uses (`date.fromtimestamp`), and operations after that date that it does not yet include are added (Friday's gold candle carries Thursday's quantity).
- Daily result (`estDiarioDinero`): yesterday's quantity × (today's price − yesterday's price) + Σ signed quantity × (close − operation price). The day's capital is the value at the previous close of everything held (also in markets closed that day) plus what was bought that day. In euros it is added up; in % each day's result / capital is chained (time-weighted return).
- Years and months (`estSeriesAnuales`, `estTablaMensual`, `estTotales`): cumulative from 1 January; a month without any day with money stays empty. A year whose first day with money falls after the first week is marked with `*`. The yearly average and the Año (year) column count closed years (all but the current one).
- Selection by type (`estAlternarTipo`): with everything selected, a type leaves only that type; otherwise it adds it or, if it was complete, removes it; removing the last one goes back to everything.
- Order and comparison: assets follow the order of the Overview (`order` from `/api/activos`, the sidebar's). The comparison has a row with the selection and one per asset, without rows per type.
- It does not include fees or dividends; what is received without buying (staking, transfers) raises the quantity without counting as a gain.
- Preferences in `chartViewPrefs`: `estacionalesSeleccion` (`*` = all, or ids separated by commas), `estacionalesModo` (`eur`/`pct`), `estacionalesEscala`, `estacionalesAniosElegidos` (`*` or not saved = all years; separate from the asset page's years) and `estacionalesPlegados` (closed blocks: `grafico`, `tabla`, `comparativa`). The blocks are native `<details>`; when the chart one is reopened, Chart.js's `resize()` is called. The year and type buttons override the 560 px scrolling cap of `.metricasPage .mToggleGroup`; the year box is as wide as its buttons and grows with each year up to the card's width, where it wraps.

**Inconsistent flow when saving a snapshot** — `stores/flujos_snapshot.flujoCoherente` saves the flow as empty (NULL, "not reliable") when it leaves more than 5 % of the previous value unexplained and the change in invested explains it better. It happens with a cash total that does not belong to the stretch, for example after a restore: there was a €0 flow in a stretch with €1,604 of purchases. A sale with a large gain does not fall there, because the proceeds explain the change in value. With an empty flow, TWR and XIRR use the change in invested for that stretch, as in the snapshots from before the flow existed.

---

## Asset effect and currency effect

An asset bought in dollars used to show a single performance figure in euros, and that figure mixed two things that have nothing to do with each other: what the asset did and what the dollar did. The asset page now separates them:

```
total result    = V₁·r₁ − V₀·r₀
asset effect    = (V₁ − V₀)·r₀     ← the asset, at the exchange rate of the purchase day
currency effect = V₁·(r₁ − r₀)     ← the currency, on today's position
```

The two add up exactly to the total, so the split does not contradict the figure already being shown. For assets in euros the line does not appear: there is nothing to separate.

**Historical exchange rates.** The rate **on the day of each operation** is needed, and that figure was nowhere: operations store amount and currency, but the rate they were exchanged at was lost. It is rebuilt by requesting daily series from Yahoo Finance (`USDEUR=X`) and cached in the `fx_rates` table of each portfolio — in SQLite and not in memory, so that a restart does not mean spending the quota again. A rate for a past date never changes, so it does not expire.

**Settings › Data › Tipos de cambio históricos** shows how many operations are waiting for a rate and fills them in batches (a portfolio with years of history means hundreds of requests; asking for them all at once would end in a timeout). For Saturdays, Sundays and holidays —when the currency market is closed— the last previous close is used and it is noted which one: saying so is better than interpolating a rate that never existed.

---

## Portfolio history

The evolution points used to be scheduled by a `setInterval` in the browser: a week without opening the web app was a week without history, and since the yearly return is calculated with Modified Dietz over those points, every gap degrades the metric.

Now a **thread on the server** (`admin/snapshot_scheduler.py`) does the same job, with the same interval from Settings and through the same write function, so the two paths cannot diverge. It values the portfolio with no browser involved (`stores/valoracion.py`), reusing the server's FIFO for the open position and the same quote dispatch as `/api/market/quote` (`stores/market_data.py`).

Points are not duplicated: whoever arrives first claims the time slot, and the server waits a grace period in case there is an open tab that already has the prices on screen, so as not to request the quotes twice.

```ini
[mercado]
snapshot_servidor = true                  ; env MERCADO_SNAPSHOT_SERVIDOR
snapshot_servidor_gracia_segundos = 120   ; env MERCADO_SNAPSHOT_GRACIA
snapshot_intervalo_minimo_segundos = 60   ; floor, the actual interval is chosen in Settings
```

The interval and the scope (only the active portfolio or all of them) are chosen in **Settings › Automation › Evolución del portfolio**. With `snapshot_servidor = false` the history depends on the browser again.

---

## Telegram: notifications, price alerts and commands

A Telegram bot (you create it with [@BotFather](https://t.me/BotFather) and paste the token and your chat ID in **Settings › Connections › Telegram**; the token is stored encrypted in `API/telegram.key`) acts as the server's channel to your phone. First of all, open the chat with the bot and press **Start**: a bot cannot write to anyone first.

**What it notifies.** Each type is turned on or off separately in **Settings › Notifications**:

| Type | Notifies you of |
|---|---|
| Proveedores (providers) | a quote provider's quota used up, or no response or failures lasting `[proveedores] aviso_margen_segundos` without a single good quote (15 min by default; the same problem is not repeated within 30 min), when it responds again, and an asset valued with a fallback value for more than 6 h |
| Copias de seguridad (backups) | manual or automatic backup created (name, size, how many there are), failed backup or restore, backup restored or deleted |
| Enviar el fichero de las copias automáticas y al actualizar (send the backup file) | every automatic backup, and the one made when pressing Update, arrives as a ZIP, with the API keys if they are included in backups; if it exceeds Telegram's 50 MB only a notice arrives (off by default). Other manual backups are not sent |
| Alertas de precio (price alerts) | an asset reaches the price you set or moves the requested % in the day; each alert fires once |
| Caídas y subidas bruscas (sharp drops and rises) | an asset falls or rises the % you set within the chosen window (15 min, 1 h, 4 h or 24 h), measured from the high or low of the window; it does not notify again about the same asset until the cooldown has passed |
| Rentabilidad y precio medio (return and average cost) | your position gains or loses the % or euros you set, or its price moves away from your average cost by the requested %; it notifies when crossing the threshold and not again until it crosses it once more |
| Valor y peso de la cartera (portfolio value and weight) | the total value falls below or rises above the amount set, falls the requested % within a window, or an asset exceeds the portfolio % set |
| Movimientos en las wallets (wallet transactions) | new transactions, balance outside the limits, a wallet waking up or suspicious activity in the wallets whose switch is on in Crypto › Tracking; Satoshi's coins being spent, if that watch is enabled |
| Seguridad (security) | an IP uses up its login attempts, password or user changed, two-step verification enabled, disabled or the recovery phrase used |
| Estado del servidor (server status) | server started, database damaged at startup (repaired or restored), disk almost full, more than an hour without saving snapshots for lack of prices or exchange rates. The "app down" warning is sent by the watchdog and does not depend on this switch |
| Versión nueva (new version) | a version newer than the installed one has been published (once per version) |
| Inicio de sesión (sign-in) | every successful login, with or without two-step verification, with the source IP (off by default) |
| Resumen diario (daily summary) | value, invested, result, 24 h change and positions of each portfolio, plus its active alerts, at the chosen time (off by default) |

**How to tell them apart.** Each notification arrives with a header image showing its type and severity (success, information, warning or critical), with the text below. If the image cannot be sent, the notification still goes out as text. Verification codes, answers to commands and the backup files have no header. The images are in `python/core/datos/avisos/` and are generated with `python tools/generar_imagenes_avisos.py`, which needs Playwright with Chromium only for that step.

**Price alerts.** *Alertas* tab on each asset page: price at or above X, at or below X, or a daily change of ±N %. The server checks them every `[avisos] alertas_intervalo_minutos` even if the web app is closed, requesting only the quote of assets that have an active alert. Each alert fires **once** and stays marked until you reactivate it.

**Alerts menu.** **Planning › Alerts** gathers all the portfolio's alerts in a list you can filter by type and by asset, with a form that asks only for the fields of the chosen type; next to it, a column warns you if the Telegram bot is not configured, is muted or has any alert category turned off in Settings › Notifications (with a button that takes you there), and shows the last five notifications and what each family watches. The *Alertas* tab on each asset page uses the same form with the asset already set and shows its alerts next to the general ones that also watch it. **Planning › Recent alerts** lists what has fired. Besides price alerts there are these types, which are not turned off when they fire:

| Type | Notifies when | About |
|---|---|---|
| Sharp drop / rise | it falls (or rises) X % in less than 15 min, 1 h, 4 h or 24 h, measured from the high (or low) of the window | one asset, or all those with a position |
| Position return | the gain or loss, with fees, reaches X % or €X | one asset with a position, or all |
| Price against your average cost | the price is X % below (or above) the average purchase price, without fees | one asset with a position, or all |
| No quote | an asset has not been quoted for more than 1, 3, 6, 12 or 24 h | one asset, or all ("Proveedores" category in Telegram) |
| Total portfolio value | the value in euros falls below or rises above €X | the portfolio |
| Portfolio drop | the value falls X % in less than 1, 4 or 24 h | the portfolio |
| Asset weight | an asset exceeds X % of the portfolio's value | one asset, or any |

Movement alerts (drops and rises) start measuring again from the last notification; the others notify when **entering** the condition and do not repeat until they leave it and enter again. For all of them, the cooldown (15 min to 24 h) is the minimum time between two notifications about the same thing. Every `[avisos] reglas_intervalo_minutos` the server requests the quote of the watched assets and saves a sample (table `muestras_precio`, which purges itself after 24 h); portfolio rules also value the whole portfolio and save its value in `muestras_cartera`. An incomplete valuation (without an exchange rate or with a lot of fallback value) is not used. Cost: one quote per watched asset on each pass, plus the portfolio valuation if there are portfolio rules; with many assets and a low-quota provider, raise the interval. Short windows need frequent passes: with a 10 min interval, a 15 min window only sees two prices.

**Commands.** Send them to the bot (it only answers the chat saved in Settings; it ignores any other without replying):

| Command | What it does |
|---|---|
| `/status` (or `/estado`) | version, database, disk, last backup, background threads |
| `/cartera` · `/activos` · `/precio btc` | portfolio value, quotes |
| `/alertas` | see the active alerts (they are created and deleted from the web app) |
| `/backup` · `/backups` | make a backup now, see the latest ones |
| `/proveedores` | today's calls to each provider |
| `/ping` | check that the bot responds |
| `/comandos` (or `/ayuda`) | list of available commands |

### Warning if the app does not respond

The app cannot report that it is down, so a separate process does: `python/vigilante.py`. It queries `/api/health` every `[vigilante] intervalo_segundos` and warns after `fallos_para_avisar` failed checks in a row (it tells "does not respond" from "responds but degraded"), reminds you every `recordatorio_minutos` while it is still down and tells you how long it lasted when it comes back.

- **Docker:** it is already included as the `vigilante` service in `docker-compose.yml`. It asks through Caddy —the same door the browser uses—, so it also notices if the proxy is down.
- **Without Docker:** run it next to the server with `python python/vigilante.py` (another terminal, a scheduled task at startup or a systemd service). It reads `.env` in order to decrypt the token.

```ini
[avisos]
alertas_intervalo_minutos = 5      ; env AVISOS_ALERTAS_MINUTOS · 0 does not watch them
reglas_intervalo_minutos = 5       ; env AVISOS_REGLAS_MINUTOS · alert rules pass · 0 does not watch them
espacio_minimo_mb = 1024           ; env AVISOS_ESPACIO_MINIMO_MB · disk almost full warning

[vigilante]
url =                              ; env VIGILANTE_URL · empty = 127.0.0.1:<port>/api/health · accepts latido:<file>
intervalo_segundos = 30            ; env VIGILANTE_INTERVALO
fallos_para_avisar = 3             ; env VIGILANTE_FALLOS
recordatorio_minutos = 60          ; env VIGILANTE_RECORDATORIO_MINUTOS · 0 does not repeat
```

Notifications are turned on or off by type in Settings › Notifications.

---

## Database and backups

- **Active database:** `data/portfolios/<id>.db` (one per portfolio; `data/portfolio.db` is only the file inherited from earlier versions)
- **Backups:** `data/backups/` — ZIP with all portfolios, settings and preferences. The ones from the button are called `backup_<date>.zip`; the ones from the **Auto-backup** schedule carry `_auto` and appear in the same list in Settings, from which they are restored. **Límite de backups** rotates both
- **Replica outside the data disk:** with `PORTFOLIO_HOST_REPLICA_DIR` in `.env` (Docker) or `[backups] replica_dir` in `config.ini` (without Docker), every automatic backup is also copied to that folder, meant for another disk or a NAS. The replica is verified when written (sound ZIP and `integrity_check` of each portfolio) and rotates on its own according to `[backups] replica_max_copias` (30 by default). If it fails, the local backup is still valid and you get a Telegram warning; if the folder is on the same disk as the data, the log says so
- **Copies made before a schema migration:** `data/backups/auto/` — exempt from rotation (see below). The daily `.db` files that auto-backup made until 2.1.0 are also there; they still serve as a last resort if the active database is found damaged
- **What a backup contains:** the database and preferences of each portfolio (dashboards, top panel metrics, modules and the Watchlist), the general settings and, encrypted, the wallets in Crypto › Tracking, the address book and the catalogue. API keys are only included with "Incluir las claves de API en las copias"; the "Contraseña de las copias" (backup password) in Settings › Data protects them, along with the wallets, so they can be opened on another server. The browser's view preferences (filters, table order, theme) are left out
- **What restoring checks:** each database is validated before being written and, once written, compared table by table with the backup. Profiles and preferences that were not in the backup are moved to `data/deleted/`. Whatever could not be recovered appears in the "restauración parcial" (partial restore) notice
- **Importing an export ZIP:** data and configuration go to the destination portfolio, whatever its id. Importing it as a new portfolio also brings its configuration
- **Copies made before a restore:** `data/pre_restore/<date>/` — created automatically before overwriting anything, in case you restore the wrong backup
- **Temporary files and locks:** `data/tmp/` — half-made backups and the files the two gunicorn workers use to coordinate. It can be emptied with the server stopped; it contains nothing that needs keeping

At startup the integrity of the active database is verified (`integrity_check` + `foreign_key_check`). If it fails, a repair is attempted and, if that is not possible, it is restored from the most recent valid automatic backup. The automatic backup due that day is made right afterwards, in the background, so it does not delay startup. It is only made before the server starts responding if the active database has a schema migration pending.

The schema updates itself. It carries its number in `PRAGMA user_version`, and before raising it an identifiable copy **exempt from rotation** is saved — `data/backups/auto/<portfolio>_pre-esquema-N-a-M_*.db` — which is the return point if an update goes wrong. Details in [Updating](#updating).

Inside the portfolio's database there are two tables that are **cache and not user data** — `fx_rates` (historical exchange rates) and `benchmark_prices` (index closes). They can be deleted without losing anything: they are downloaded again, at the cost of provider quota. `portfolio_snapshots`, on the other hand, cannot be rebuilt, so purging from Settings first dumps a JSON copy to `data/pre_restore/`.

### Database schema (version 44)

Each portfolio is a SQLite file with **57 tables**, on schema 44 (`ESQUEMA_VERSION` in `core/db.py`). The diagrams show only the keys and the columns that link tables; the remaining columns are in `_SCHEMA` and in the `@_migracion(N)` steps of the same file.

- **Solid line** — a real foreign key with `ON DELETE CASCADE`: deleting the parent takes the child rows with it.
- **Dashed line** — a reference by convention, without a foreign key. It is on purpose: tables such as `operaciones` are rewritten in full on every save (DELETE + INSERT) and a cascade would empty whatever hangs from them. An identifier that no longer exists is ignored when reading.

How numbers are stored:

- **Amounts in euros** — in whole cents, in `INTEGER` columns with the `_cent` suffix (`cantidad_cent`, `total_cent`…). The text column with the same name and no suffix only stores what does not fit in exact cents: another currency, more than two decimals or unreadable text. If `_cent` is null, the amount is that text (see `core/centimos.py`).
- **Prices, quantities and exchange rates** — as `TEXT`, and calculated in `Decimal` (see `core/dinero.py`).
- **Snapshots and index closes** — as `REAL`.

#### Investment: assets, plans and crypto

```mermaid
erDiagram
    activos {
        TEXT id PK
        TEXT symbol
        TEXT market_provider
        TEXT currency
    }
    activo_rows {
        INTEGER id PK
        TEXT asset_id FK
        TEXT fx_rate "exchange rate of the day"
    }
    activo_operation_rows {
        TEXT id PK
        TEXT asset_id PK,FK
    }
    activo_conversion_rows {
        TEXT id PK
        TEXT asset_id PK,FK
    }
    alertas_precio {
        INTEGER id PK
        TEXT asset_id FK
        TEXT condicion
    }
    alertas_reglas {
        INTEGER id PK
        TEXT tipo
        TEXT asset_id FK "NULL = whole portfolio"
        TEXT valor
    }
    alertas_reglas_avisos {
        INTEGER regla_id PK,FK
        TEXT clave PK "asset or *cartera*"
        INTEGER avisada_ts
        INTEGER dentro
    }
    muestras_precio {
        TEXT asset_id PK,FK
        INTEGER ts PK
        TEXT precio
    }
    planes_inversion {
        TEXT id PK
        TEXT asset_id FK
    }
    planes_cartera {
        TEXT id PK
        TEXT nombre
    }
    planes_cartera_activos {
        TEXT plan_id PK,FK
        TEXT asset_id PK,FK
    }
    planes_cartera_operaciones {
        TEXT plan_id PK,FK
        TEXT operacion_id PK
    }
    operaciones {
        TEXT id PK
        TEXT asset_id
        TEXT estado
    }
    ventas {
        TEXT id PK
        TEXT year PK
        TEXT asset_id
    }
    ventas_years {
        TEXT year PK
    }
    canjes {
        TEXT id PK
        TEXT activo_origen FK
        TEXT activo_destino FK
        TEXT regimen
    }
    asset_price_snapshots {
        INTEGER id PK
        INTEGER ts
        TEXT asset_id
    }
    asset_snapshots {
        INTEGER id PK
        INTEGER ts
        TEXT asset_id
    }
    transacciones {
        TEXT id PK
        TEXT asset_id
        TEXT wallet_desde
        TEXT wallet_destino
    }
    staking_criptos {
        TEXT id PK
    }
    staking_rows {
        INTEGER id PK
        TEXT cripto_id FK
    }
    earn_criptos {
        TEXT id PK
    }
    earn_rows {
        INTEGER id PK
        TEXT cripto_id FK
    }
    stablecoins_catalog {
        TEXT symbol PK
    }
    stablecoins_enabled {
        TEXT symbol PK
    }
    stablecoins_rows {
        TEXT id PK
        TEXT stablecoin_symbol
    }

    activos ||--o{ activo_rows : "buys and sells"
    activos ||--o{ activo_operation_rows : "orders"
    activos ||--o{ activo_conversion_rows : "conversions"
    activos ||--o{ alertas_precio : "alerts"
    activos |o--o{ alertas_reglas : "rules"
    alertas_reglas ||--o{ alertas_reglas_avisos : "last notification"
    activos ||--o{ muestras_precio : "samples"
    activos ||--o{ planes_inversion : "plan on the asset page"
    activos ||--o{ planes_cartera_activos : "included in"
    planes_cartera ||--o{ planes_cartera_activos : "groups"
    planes_cartera ||--o{ planes_cartera_operaciones : "groups"
    operaciones ||..o{ planes_cartera_operaciones : "operacion_id"
    activos ||..o{ operaciones : "asset_id"
    activos ||..o{ ventas : "asset_id"
    ventas_years ||..o{ ventas : "year"
    activos ||--o{ canjes : "origin / destination"
    activos ||..o{ asset_snapshots : "asset_id"
    activos |o..o{ asset_price_snapshots : "asset_id"
    activos ||..o{ transacciones : "asset_id"
    staking_criptos ||--o{ staking_rows : "rewards"
    earn_criptos ||--o{ earn_rows : "yields"
    stablecoins_catalog ||..o| stablecoins_enabled : "enabled"
    stablecoins_catalog ||..o{ stablecoins_rows : "stablecoin_symbol"
```

#### Money: accounts, expenses, income and debts

```mermaid
erDiagram
    cuentas {
        TEXT id PK
        TEXT tipo "banco | ahorro | exchange | broker"
        INTEGER dividendos "1 = receives the dividends"
        INTEGER ahorro "1 = shown in Savings account"
    }
    cuentas_remuneradas {
        TEXT id PK
    }
    cuenta_remunerada_vinculo {
        TEXT remunerada_id PK,FK
        TEXT cuenta_id FK,UK
    }
    intereses_v2 {
        INTEGER id PK
        TEXT cuenta_id FK
    }
    transferencias {
        INTEGER id PK
        TEXT origen
        TEXT destino
    }
    gastos_years {
        TEXT year PK
    }
    gastos_rows {
        INTEGER id PK
        TEXT year
        TEXT month
        TEXT cuenta
    }
    mensualidades {
        INTEGER id PK
        TEXT year UK
        TEXT nombre UK
        TEXT cuenta
        TEXT cuentas_cobro "JSON per month"
        TEXT financiacion_id "debt that generates the row"
    }
    financiaciones {
        TEXT id PK
        TEXT cuenta
    }
    hipotecas {
        TEXT id PK
        TEXT cuenta
    }
    microcreditos {
        TEXT id PK
        TEXT cuenta
    }
    ingresos_rows {
        INTEGER id PK
        TEXT year
        TEXT month
        TEXT cuenta
    }
    ingresos_recurrentes {
        INTEGER id PK
        TEXT year UK
        TEXT nombre UK
        TEXT cuenta
        TEXT cuentas_cobro "JSON per month"
        TEXT pagas_extra "JSON: name, month, amount"
    }
    dividendos {
        INTEGER id PK
        TEXT instrumento
        TEXT cuenta
    }

    cuentas ||--o| cuenta_remunerada_vinculo : "one per side"
    cuentas_remuneradas ||--o| cuenta_remunerada_vinculo : "one per side"
    cuentas_remuneradas ||--o{ intereses_v2 : "interest"
    cuentas ||..o{ transferencias : "origin / destination"
    cuentas ||..o{ gastos_rows : "cuenta"
    cuentas ||..o{ mensualidades : "cuenta"
    cuentas ||..o{ ingresos_rows : "cuenta"
    cuentas ||..o{ ingresos_recurrentes : "cuenta"
    cuentas ||..o{ dividendos : "cuenta"
    gastos_years ||..o{ gastos_rows : "year"
    cuentas ||..o{ financiaciones : "cuenta"
    cuentas ||..o{ hipotecas : "cuenta"
    cuentas ||..o{ microcreditos : "cuenta"
    financiaciones |o..o{ mensualidades : "financiacion_id"
    hipotecas |o..o{ mensualidades : "financiacion_id"
    microcreditos |o..o{ mensualidades : "financiacion_id"
```

Debt payments are rows in `mensualidades` generated by the server (`stores/deudas_mensualidades.py`). Their `financiacion_id` is the id of the financed purchase, or that of the mortgage or microloan with the prefix `hipoteca:` or `microcredito:`. In monthly payments entered by hand it is empty.

In the `cuenta` columns of expenses, income and monthly payments, empty means the bank account: that is what they all were before schema 11. In `dividendos`, empty means the account marked with `cuentas.dividendos`.

#### Standalone tables

They do not link to any other.

| Area | Tables |
|---|---|
| Other investments | `renta_fija`, `bonos`, `private_market`, `trading` |
| Interest and dividends | `intereses` (the one from before interest accounts), `dividendo_calendar` |
| Catalogues | `gastos_tipos`, `ingresos_tipos` |
| History | `portfolio_snapshots`, `snapshot_flujo_base` (cash total of the last flow calculated), `snapshot_jobs` (reservation of the time slot between workers), `wrapped_anual` (wrapped of closed years whose history was purged) |
| Alerts | `muestras_cartera` (recent portfolio value, for the drop rules) |
| Cache, can be deleted | `fx_rates`, `benchmark_prices` |
| Control | `settings`, `revisiones_anuales` (a counter per year that avoids overwriting a more recent save) |

If a change raises `ESQUEMA_VERSION`, this section is updated in the same version.

### What the "Exportar como ZIP" file contains

| File | What it is |
|---|---|
| `portfolio-export-<date>.json` | Dump of all the tables of the active portfolio |
| `portfolio-<date>.db` | The database, copied live without half-written pages |
| `ajustes.json` and `prefs_<portfolio>.json` | Server settings and portfolio preferences |
| `ui.json` | Interface preferences: order of the Settings cards, order of each table and display modes |
| `claves-api.json` | The provider keys and the Shortcut's. **Only if you tick the box** |

`ui.json` is sent by the browser when you press the button, because those preferences live in its `localStorage` and the server does not see them. On import they are written back into the browser doing the import.

> **The keys box turns the file into a secret.** They are unencrypted, on purpose: stored with the `SECRET_KEY` they could only be restored on a server that kept it —and then they would not have been lost—. On import they are encrypted again with the key of the destination installation, which is what makes the copy useful after reinstalling from scratch. Keep that ZIP as you would keep a password.

Quick manual backup (with the server stopped):

```bash
cp data/portfolios/principal.db data/portfolios/principal.db.bak
```

### If something is not saved

Save error messages state the cause (volume permissions, disk full, read-only file system, locked database). To see the full state, while signed in:

```
http://<server>:<port>/api/health
```

The `almacenamiento` block lists **the path the app has resolved inside the container** for each directory and whether it can write to it, and `proceso` the uid/gid it runs with. With Docker, almost every "it does not save" shows up there: either the path is not the one you thought you had mounted, or the container's user cannot write to it ([volume permissions](#volume-permissions-linux)).

The same is logged at startup; in the container:

```bash
docker compose logs | grep "\[rutas\]"
```

---

## Security

Everything that decides whether a request gets in is gathered in `core/seguridad_app.py`, mounted on Flask with `instalar(app)`. It used to be loose in `server.py` as a series of `@app.before_request`, which left it **out of reach of the tests**: importing `server` writes to the real data, so the suite is forbidden to import it, and the five controls that filter every request were exactly the only thing nobody checked.

The registration order matters:

1. **CSRF** — cheap, and it rejects before touching anything (`403`).
2. **Body cap** — cuts off huge bodies before reading them (`413`). `[server] max_cuerpo_mb`, with a separate cap for imports and restores.
3. **Write limit** — only counts what is going to reach the view (`429` with `Retry-After`).
4. **Session** — last, so that a `401` does not reveal whether the endpoint existed or the token was valid.
5. **Response headers** — `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (camera, microphone, geolocation and payments closed), CSP and, only behind [your own HTTPS proxy](#if-you-already-have-your-own-proxy-in-front), `Strict-Transport-Security`.

### HTTPS

The app speaks HTTP and does not terminate TLS itself. With nothing in front, `POST /login` carries the password in the body and the response returns the session cookie, both in plain text: anyone sharing the Wi-Fi, the switch or the access point can read them and get in. It is not a theoretical risk, it is reading a packet.

**It is enabled from the app itself: Settings › Security › HTTPS.** Nothing has to be restarted and no file has to be touched. HTTPS uses **its own port** (5443 by default): `https://192.168.1.50:5443`. The usual one, `http://192.168.1.50:5080`, **keeps working in the clear**, so a certificate that stops being valid does not lock anyone out.

1. **Review the list of names.** It comes filled in with the address you came in through and with the server's IP on the local network: `docker-up.sh` works that one out on the host and passes it to the container, because from inside only the Compose network is visible. Add any other you use —another DNS name, the tunnel's IP—, because **the certificate is only valid for the ones listed**.
2. **Press *Emitir el certificado* (issue the certificate).** It is issued, and **nothing changes yet**: you still come in through the same address and in the clear. The only thing that happens is that from then on the CA exists and can be downloaded.
3. **Install it on every device you sign in from**, with the instructions the panel itself gives for iOS, Android, Windows, macOS and Firefox. This step comes **before** turning on HTTPS on purpose, and the order is what defuses the trap: with TLS already on, a device without the CA runs into the browser's warning right in front of the page it would have to download it from.
4. **Check it, with HTTPS still off.** They are two different questions and there is a button for each:
   - ***Probar desde el servidor*** (test from the server) opens a TLS connection for each declared name and validates the certificate against that same CA: it says which one is not covered and how many days the one expiring first has left.
   - ***Comprobar en este aparato*** (check on this device) is done by the panel itself: it asks the browser in front of you for `https://<your-server>:5443`, the HTTPS port, which before activation serves only a fixed page with **that same certificate**. If the browser validates it, the CA is properly installed here and HTTPS is going to work; if it does not trust it, the request fails and the panel says so, with HTTPS still off. Repeat it from each device: open the panel on the phone and press it there.
5. **And then, *Activar HTTPS*.** The button is enabled once this device's check has passed —if it could not be done, there is a box to confirm it by hand—. HTTPS opens on its port and the page reloads itself at `https://IP:5443`.

Step 4 exists because **installing a certificate looks like it went well even when it did not**. Windows says "The import was successful" even if you left it in the *Personal* store, which is useless for trusting anything; iOS installs it but does not trust it until you flip the switch in the trust settings; and Firefox does not even look at the system store. Without checking, you find all that out when turning on HTTPS, that is, from the other side of the warning.

Issuing and turning on used to be the same click, and in that order it cannot go well: by the time the response came back, the port only spoke TLS with a certificate no device recognised, so the browser cut the connection and locked you out **before** you could download what would have let you in. To avoid touching the port you are coming in through, the certificate is issued on the HTTPS port (5443 by default), which until activation only serves the check page.

#### How it is built, and why

TLS is terminated by a **Caddy** that is always in the stack, in front of the app. It is the one that publishes the port; the app no longer publishes it and is only reachable through the proxy.

That last part matters: if the app's port were still open on the LAN, typing it in the address bar would be enough to skip TLS, and having the proxy in front would be useless.

Enabling HTTPS means the app sending Caddy a new configuration through its **admin API**, which lives on the internal Compose network and is not published to the host. There are two configurations, one per click:

```
1. Issue   ──POST :2019/load──> Caddy ─┬─ the usual port stays in the clear
                                       └─ issues the certificate on an internal port,
                                          and with it creates the CA you will install

2. Enable  ──POST :2019/load──> Caddy ─┬─ opens HTTPS on its port (5443)
                                       ├─ with the same certificate, already installed
                                       └─ the usual port stays in the clear
```

#### The check, on the same HTTPS port

There is no separate port for checking the certificate: the HTTPS one is used (5443 by default).

- **Before activation**, that port serves **a fixed page** with the certificate already issued, and **does not `reverse_proxy` to anything**: it is not an entry to the app, it carries no session and all it answers is that the certificate works.
- **With HTTPS enabled**, that same port serves the app, and a new device is checked against it. Since the main port stays in the clear, checking does not put your way in at risk.

The panel requests it with `fetch` in `no-cors` mode: the response is opaque, but it only arrives if the browser has accepted the certificate, which is all we want to know. It is published because that question —*does this phone trust the CA I have just installed?*— can only be answered by the device asking it.

#### Existing certificates and connected devices

At the end of the HTTPS panel there are two lists:

- **Certificates that exist right now** (`GET /api/tls/certificados`). It shows the root and the intermediate of the internal CA, requested through Caddy's admin API, and the certificate the proxy serves for each name in the list. The latter is obtained with one handshake per name, validated against that same CA, and names that receive the same certificate are grouped. For each certificate you see who issues it, which names it covers, the issue date, the expiry date and the SHA-256 fingerprint, which is the same one iOS, macOS and Windows show when installing the profile. Before HTTPS is enabled the check port is looked at, as in "Probar desde el servidor". This list is not loaded when opening the page; it is requested with the button.
- **Devices that come in over HTTPS** (`GET /api/tls/aparatos`; `DELETE` empties it). Each device (a pair of IP and browser) that has opened an encrypted connection to the server, with the TLS version, the ALPN, the cipher and the name (SNI) it came in through, and the first and last time it was seen. A green dot means that device has signed in. Emptying the list does not close any session.

The handshake data is added by Caddy only on the encrypted site, with the headers `X-Tls-Version`, `X-Tls-Cipher`, `X-Tls-Server-Name` and `X-Tls-Proto`. `header_up` replaces any the client sends with the same name. The app only records requests that arrive encrypted and with a declared proxy (`PROXY_FIX_HOPS` / `[server] proxy_saltos` > 0). Without a proxy in front anyone could make those headers up, so nothing is recorded. With HTTPS imposed through `.env` the proxy is not this Caddy: devices are still recorded, but without handshake data.

The list is stored in `data/tls/aparatos.json`, with a maximum of 200 devices; beyond that, the ones not seen for longest are forgotten. Each device is rewritten at most every 5 minutes, except when it signs in. If `aparatos.json` gets corrupted, a new list is started and the app keeps working.

#### Sign out a device and block its IP

Each row of the device list has two actions (`POST /api/tls/gestion`):

- **Cerrar sesión** (sign out) revokes that device's latest sessions on the server (the last 5 per device are kept). It will have to sign in again and the other devices stay in. The session you are asking from cannot be closed this way: that is what signing out is for.
- **Bloquear IP** (block IP) makes the app answer `403` to everything coming from that address: the login, the API and the pages, through both the HTTPS port and the `http://` one. It also closes the sessions recorded for that IP, so they are not valid again when you unblock it. Blocked IPs appear below the list, each with its **Desbloquear** (unblock) button.

Before each action the following is checked:

1. **That it does not lock you out.** You cannot block the IP you are coming in from or the loopback ones (`127.0.0.1`, `::1`), which are those of the container's healthcheck and of emergency access from the server itself. `/api/health` is never blocked. This is checked before asking for the password, so as not to spend an attempt on something that was going to be rejected anyway.
2. **The current password.** A failure counts in the same per-IP counter as the login: when attempts run out, the IP is locked out of the login and of this.
3. **With two-step verification on, also the code** sent by Telegram (`POST /api/tls/gestion/codigo`) **or the recovery phrase.** Failures also count towards the global 2FA cap.
4. **Notification.** Each action taken is logged and reported on Telegram ("Seguridad y acceso" category) with the IP it was requested from.

Blocked IPs are stored in `data/tls/bloqueados.json`, with a maximum of 100. The IP is blocked as the app sees it behind Caddy (the one in `X-Forwarded-For`, according to `PROXY_FIX_HOPS`). If several devices go out through the same IP (a VPN, another network's router), blocking it locks them all out.

**If you lock yourself out**, delete `data/tls/bloqueados.json` on the server, or remove your IP from that file. It takes effect on the next request, without restarting anything. If the file gets corrupted, nobody is blocked until it is fixed and the log says so.

#### Two ports: HTTP always, HTTPS separately

With HTTPS on, the main port (`PORT`, 5080 by default) **still serves in the clear** and HTTPS goes on **its own port** (`CADDY_HTTPS_PORT`, 5443 by default). If the certificate stops being valid —Caddy's volume is lost and the CA with it, or a device stops trusting it—, `http://<ip>:5080` still works as always to fix it or disable HTTPS.

- **The HTTPS port is chosen** in Settings › Security › HTTPS › "Puerto del HTTPS". It is saved in `data/tls/estado.json`, and **`./docker-update.sh` publishes it** the next time it runs: Docker only opens ports when creating the container, and recreating it from the app would require the Docker socket. Until then the panel says the change is pending and the published one remains valid. What you choose in the panel beats `CADDY_HTTPS_PORT` in `.env`. **With HTTPS on it cannot be changed**, and neither can the list of names: the certificate, the devices and the Shortcut already point to that address; to change them, disable it first. It cannot be the main port or the check one.
- **Testing the port** opens TLS against Caddy on that port from the server, validates the certificate with the CA (presenting itself as `localhost`, which is always in it) and requests `/api/health`: it says whether it is listening and leads to the app, whether it is closed (expected with HTTPS off) or whether something else is listening. Whether Docker publishes it on the host can only be seen from outside: that is what the "Abrir en una pestaña" link is for.
- **Through the port in the clear, the password and the cookie travel unencrypted.** For everyday use, come in through `https://`.
- **They are two sessions.** With HTTPS on, the cookies of the clear port carry the `_http` suffix and are not `Secure`; the HTTPS ones are `Secure` and never travel in the clear. Without their own name you could not sign in over HTTP in a browser that had signed in over HTTPS before: Chromium does not let an origin in the clear overwrite a `Secure` cookie.
- **No HSTS.** The header applies to the whole host, regardless of the port: when coming in by name, the browser would turn the main port's `http://` into `https://` and make it useless. It is only sent with `HTTPS_ENABLED` (your own proxy), where there is no port in the clear.
- **The iOS Shortcut** always points to the HTTPS port when it is on, even if you download it while viewing the panel through the main one.

Whether a request arrives encrypted is told by `X-Forwarded-Proto`, which Caddy sets on every request (it needs `PROXY_FIX_HOPS` ≥ 1, the default in Docker).

The alternative —starting Caddy on demand from the app— would require mounting the Docker socket into it, and that turns any flaw in the app into root on the host: a far worse hole than the one we came to plug. Reconfiguring a proxy that is already running needs no privilege. Putting TLS inside gunicorn was no good either: it reads the certificate at startup, so enabling it from the interface would mean restarting the container in the middle of the request that enables it.

#### Signature, or trusted network

The Shortcut's endpoints have two barriers: **where** the request comes from and **who signs it**. The second can be removed in Settings › Connections, and it is worth knowing what that means before doing it.

With the signature required (the default), each request carries an HMAC-SHA256 over the body and the timestamp, calculated with a key that only the server and whoever types it into the Shortcut have. Coming from the home Wi-Fi is not enough: you have to prove who you are.

Without it, the source network is the only barrier. Anyone who reaches the port from one of the allowed ranges can write entries in your database. On a home Wi-Fi that means "whoever is on your Wi-Fi"; with a wide range there, quite a lot more.

**When it makes sense to remove it:** when the real alternative is not "with or without a signature", but "with a signature or without the Shortcut". If `API/movimientos.key` has been lost —a reinstall, a backup that did not include it— the Shortcut answers 503 and cannot send anything. Removing the signature brings it back while you regenerate the key, which is a button in that same panel.

The network filter cannot be removed, and it is still *fail-closed*: without valid ranges everything is rejected. Ranges are now typed in the panel itself (in CIDR notation: `192.168.1.0/24`, or `192.168.1.100/32` for a single IP) and saved in `data/atajo/acceso.json`; what you type there **replaces** `[atajo] redes_permitidas` from `config.ini`, and leaving it empty goes back to it. By default that value covers the three private networks in full (192.168.x, 10.x and 172.16-31.x), so a Wi-Fi with several subnets does not leave the phone out without you having touched anything. The panel is a list of four steps —key, networks, install, check— with the state of each one; step 2 lists the IPs the filter has rejected since the server started, with a button that allows each one —or its subnet— on the spot: that is what to look at if the Shortcut says "Origen no autorizado".

With the signature disabled, startup writes it in the log, just like the warning about HTTPS being off. If one day you do not remember how you left it, it is there.

#### The certificate's names

The certificate **is only valid for the names you declare**. If you come in through an IP or a name that is not in the list, the browser will warn you even with the CA installed, because what does not match is the name. Put in the server's IP and any name you use.

**By IP, only one works.** Whoever comes in by IP sends no SNI, and Caddy, inside Docker, does not see through which of the server's IPs it arrived: it always presents the certificate of the LAN IP (the one `docker-up.sh` detects; if it is not in the list, the first IP). That is why a second IP is no use as another entry: from the router's VPN, use the same LAN IP, which the router already routes through the tunnel (see [iOS Shortcut › Find the server's address](#3-find-the-servers-address)). The panel warns you if the list has more than one IP. Host names (`portfolio.casa`, or the one your router hands out) do send SNI and each has its own certificate.

`localhost` and `127.0.0.1` are always added, whether you type them or not: the proxy's own healthcheck, the app's and the `docker-update.sh` check come in through there. If the certificate did not cover them, Caddy would reject those connections: Docker would consider the proxy unhealthy and an update would be taken as failed and roll back on its own.

#### Install the certificate on iPhone or iPad

There are two parts: installing the profile and, separately, telling iOS to trust it. The second is the one people forget.

1. **Download it with Safari** (not Chrome): go to `http://<ip>:5080`, Settings › Security › HTTPS › **Descargar certificado**, and **Allow** when it asks about the configuration profile.
2. **Install it**: in the Settings app, **Profile Downloaded** appears at the top › **Install** (it asks for the iPhone's passcode) › **Install**. If it does not appear, it is in Settings › General › VPN & Device Management.
3. **Turn on trust**: Settings › General › About › scroll to the bottom › **Certificate Trust Settings**, turn on **Caddy Local Authority** and confirm with "Continue".
4. **Check it in Safari** by opening `https://<ip>:5443`: it has to load without "This Connection Is Not Private". Then close the Shortcuts app completely and run the Shortcut again.

If it still fails: the iPhone's time has to be automatic (Caddy issues certificates lasting hours, and a wrong clock makes them look expired), and there must be no profile left from another server: all Caddy CAs have the same name ("Caddy Local Authority – 2026 ECC Root"), but each server has its own.

#### What happens if something goes wrong

| Situation | What happens |
|---|---|
| Caddy rejects the configuration | Nothing is saved and you stay connected as you were. The state is only written **after** the proxy accepts it: the other way round, a state saying "HTTPS on" over a proxy in the clear would make the cookies go out as `Secure`, the browser would discard them and nobody could sign in. |
| The proxy's container is recreated | Caddy starts with `--resume` and recovers the last loaded configuration. And just in case, the app reapplies the saved state at startup, retrying while the proxy finishes starting. |
| You come in through an address the certificate does not cover | It does not get enabled: the panel warns you as you type and the server returns a 400 saying which name is missing. It is the only way to lock yourself out, so it is not accepted. |
| "Este aparato no acepta el certificado" | It is the result that saves you the trouble: with HTTPS off, the browser has already said no. Either the CA is not installed there —on Windows it has to end up in "Trusted Root Certification Authorities", not in "Personal"—, or the HTTPS port (5443) is not reachable. The link next to it opens the page by hand and the browser says which of the two it is. |
| You install the certificate and it still does not work | It is almost always installed where it is no use. On Windows, the wizard suggests the store of the tab you opened it from and says "import successful" anyway: it has to end up in **Trusted Root Certification Authorities**, not in *Personal*; the most reliable way is to install it with `certutil -user -addstore Root "$env:USERPROFILE\Downloads\PorfolioManager-CA.crt"` from PowerShell, without administrator rights. In Vivaldi, Chrome, Edge and Brave you also **have to close the browser completely and open it again**: they do not see a new CA until they restart. On iOS the switch in Settings › General › About › Certificate Trust Settings is missing. In Firefox, its own store. *Comprobar en este aparato* tells them apart in one click and with HTTPS still off. |
| A device keeps warning about the certificate | *Probar desde el servidor* tells them apart: if it says that name **is not covered**, add it to the list and enable it again; if it says it is fine, what is missing is installing the CA **on that device**. |
| You enable it without having installed the CA | The browser warns on that device and, until you skip the warning, you cannot even reach the panel to download it. That is why issuing and installing come first: the enable button stays disabled until the check passes or you confirm that it is installed. If it happens anyway, skip the warning once, download the certificate from Settings and install it. |
| `data/tls/estado.json` is unreadable | It is read as "HTTPS off", which is the state that always works. |
| The Shortcut says "Could not connect to the server" | The URL does not point to a port that is listening: check that it is `https://` and the HTTPS port (5443), without typos, in **every** "Get Contents of" action. The easiest way is to download the Shortcut again from Settings › Connections. |
| The Shortcut skips the database and goes straight to "¿Gasto o ingreso?" | "Choose from" received an empty list: the server answered with an error instead of the list, and a hand-made Shortcut does not check for it. The `X-Atajo-Token` header is almost always missing (it can get lost when duplicating a Shortcut or changing its URL): it has to be in **every** "Get Contents of" action. To see it, add "Quick Look" after the first call. The Shortcut downloaded from Settings › Connections skips nothing: it stops and shows the error. With a single database the question is skipped too, and that is normal: iOS picks it by itself. |
| The Shortcut says "The certificate for this server is invalid" | It gets there, but the iPhone does not trust the CA: the switch in Settings › General › About › Certificate Trust Settings is missing, or the profile belongs to another server. See [Install the certificate on iPhone or iPad](#install-the-certificate-on-iphone-or-ipad). |
| The certificate stops being valid with HTTPS on | Come in through the usual port, `http://<ip>:5080`, which stays in the clear; sign in and disable HTTPS or issue it again. |
| You change the HTTPS port and it does not open | Docker still publishes the previous one: run `./docker-update.sh` on the server. Until then the panel shows it as pending. |
| You want to go back to HTTP | *Desactivar* in the same panel. By hand: delete `data/tls/estado.json` and restart. |

#### If you already have your own proxy in front

If the whole stack sits behind an Nginx, a Traefik or a Cloudflare tunnel that already does TLS, the switch in Settings is unnecessary: say so in `.env` and the app will not touch anything.

```bash
HTTPS_ENABLED=true
PROXY_FIX_HOPS=2   # your proxy + the stack's Caddy
```

**Why `PROXY_FIX_HOPS` is not optional.** With a proxy in front, the connection Gunicorn sees always comes from it, so `request.remote_addr` would be the proxy's IP on *every* request. And three things depend on that IP: the write limit, the lockout after N failed login attempts and the network filter of the iOS Shortcut. Without `ProxyFix` it is not just that the log looks ugly — a single attacker uses up everyone's bucket and **the failed-attempt lockout shuts out anyone coming through the same proxy**. In Docker `docker-compose.yml` sets it to 1, which is the number of proxies in the stack.

The number of hops is declared, not guessed: `ProxyFix` takes the *n*-th item from the right of `X-Forwarded-For`, so declaring more proxies than there are lets the client prefix the header and choose which IP it is counted under.

**This does not turn the app into something to expose to the internet.** There is still no isolation between users, and [two-step verification](#two-step-verification) is optional; what HTTPS solves is that the password and the session stop travelling in the clear over your own network. To get in from outside, use a VPN (see [SECURITY.md](SECURITY.md), in Spanish).

### Two-step verification

Optional, and it can only be enabled with the [Telegram](#telegram-notifications-price-alerts-and-commands) bot configured. With it, user and password are no longer enough: the server sends a 6-digit code to the bot's chat and the session is not opened until you type it at `/login/2fa`.

**Turning it on.** Settings › Account › Verificación en dos pasos: current password and length of the recovery phrase (6, 12 or 24 words). A code arrives by Telegram and the phrase is shown **only once**; to finish you have to type both. That way it is checked that the bot works and that the phrase is written down before requiring them.

**The recovery phrase** is a set of random words from the [Spanish BIP39 list](https://github.com/bitcoin/bips/blob/master/bip-0039/spanish.txt) (`python/core/datos/bip39_es.txt`, 2048 words, 11 bits each). It is compared without accents, capitals or extra spaces. It works **once**: signing in with it turns verification off, a Telegram notice arrives and you have to turn it on again (with a new phrase) when the bot works again.

**Turning it off.** From the same section, with the current password plus a code ("Enviar código") or the phrase. With verification on, the bot cannot be removed from Settings › Connections › Telegram, and changing the token or the chat ID asks for the same as turning it off: the password plus a code sent to the **current** chat or the phrase (the way out when the current bot no longer works). The previous chat gets a notice before the change. Saving without changing anything (which is what "Enviar prueba" does) asks for nothing.

**What protects it.** The code expires (`[seguridad] codigo_2fa_minutos`, 5 by default), allows few attempts per send (`intentos_codigo_2fa`, 5) and every failure, of code or phrase, counts towards the same per-IP lockout as the password. A correct password does not clear those failures while the second step is missing. Resends wait `reenvio_2fa_segundos` (60) and are capped. From the moment the password is right you have `segundo_paso_minutos` (15) to complete the second step, also with the phrase, which moreover is only valid while that login's code is still alive; if the password or the user change in the meantime, you have to start again. Above the per-IP lockout there is a global cap: `fallos_2fa_por_hora` (20) code or phrase failures in an hour, from any IP, suspend the login's second step for an hour and notify you on Telegram. Only someone who already knows the password can cause it. The pending code is stored in `data/tmp`, never in the cookie, which is signed but not encrypted.

**If you get locked out** (without Telegram and without the phrase): delete `data/dos_factores.dat` on the server. That turns verification off and you sign in with just the password. The file is encrypted with the `SECRET_KEY`; if it changes, it is treated as off and the log says so.

Chats with Telegram bots are not end-to-end encrypted. For a code that expires in minutes it is enough, but it protects less than a TOTP app.

### Write request limit

The login already had a failed-attempt lockout, but it was the only brake: a valid session could fire thousands of `POST` requests at `/api/restore` or `/api/backup`, and each one opens connections, copies `.db` files and checkpoints the WAL. It is a counter, not an anti-fraud system — it only aims to stop an accidental loop from bringing the server down. The window is sliding (a counter per fixed interval would let through double the amount across two intervals) and lives in the process's memory, so with several Gunicorn workers the effective cap is multiplied by that number; that was preferred over adding Redis to a deployment that today is one app and a SQLite file.

```ini
[seguridad]
escrituras_por_minuto = 120         ; 0 disables the limit
escrituras_pesadas_por_hora = 30    ; backup, restore and import
```

### Content-Security-Policy

`core/csp.py`, enabled with `[seguridad] csp_activada` and testable without starting the server:

- **`script-src` closed to `'self'` and with a nonce, not `'unsafe-inline'`.** `index.html` has a single inline script (the one that applies the saved theme before painting, so there is no white flash on load); with `'unsafe-inline'` the directive would protect nothing. **There is no external origin**: Chart.js is served from `js/vendor/`, so `csp_origenes_scripts` comes empty. That setting still exists in case you knowingly add an external library, but emptying it is what stops injected HTML from bringing in code from outside — and, along the way, what lets the app work without internet.
- **`style-src` does allow `'unsafe-inline'`**: the HTML uses `style=` attributes and several modules position tooltips with `el.style.…`. The risk covered by removing it (exfiltration through CSS) is much smaller than that of a script.
- **`connect-src 'self'`**: the server makes all the calls to providers. If the frontend ever called an external API directly, this directive would give it away.
- **`frame-src` with `www.tradingview.com`**: the only exception to `default-src 'self'`. An asset's chart window embeds the TradingView widget; without the directive the browser blocks the iframe and paints its own error page, which does not mention the CSP.

---

## Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.11+ · Flask · Gunicorn |
| Database | SQLite 3 (WAL), versioned schema |
| Frontend | HTML + CSS + JavaScript, without frameworks or bundling |
| Charts | Chart.js, served locally from `js/vendor/` |
| Deployment | Docker · Docker Compose |
| Quality | pytest · coverage · ruff · vitest · eslint · prettier |

---

## Development

**Backend**

```bash
pip install --require-hashes -r requirements-dev.txt   # production + tooling, exact versions and hashes
# requirements-dev.txt is generated from requirements-dev.in with pip-compile --generate-hashes

pytest                      # full suite
pytest -m "not network"     # what CI runs
pytest --cov --cov-report=term-missing   # coverage per module
ruff check .                # lint
ruff check . --fix          # automatic fixes
```

**Production dependencies.** They are declared in `requirements.in` (what is used directly, with minimum versions) and installed from `requirements.txt`, which is generated from it with exact versions and hashes. Dependabot updates both at once. To add or upgrade one by hand:

```bash
pip install pip-tools
pip-compile --generate-hashes --strip-extras --no-emit-index-url \
            --output-file=requirements.txt requirements.in      # add --upgrade-package <name> to upgrade one
```

**Frontend** — there is no bundling: `js/` is served as is with `<script>` tags, so `package.json` only brings the linter, the formatter and the tests.

```bash
npm ci

npm run lint          # eslint on js/
npm run lint:fix
npm run format        # prettier on js/ and css/
npm run format:check
npm test              # vitest, every test in tests-js/
npm run test:watch
npm run test:coverage
```

The frontend tests live in `tests-js/` and run on jsdom. The modules export nothing —they declare functions in the page's global scope—, so `tests-js/cargar.js` reproduces what the browser does with a `<script>` tag and evaluates the source in the global context. The alternative was rewriting them as ESM modules so they could be imported, but then the tests would not be exercising the code that is served.

The linter is not cosmetic here: the page loads more than 140 of its own scripts into a single global scope, and without it a misspelled name or a variable that no longer exists only shows up when the user opens that screen. The configuration (`eslint.config.js`) takes into account that the modules share the page's global scope, which is what makes `no-undef` useful.

The pytest, ruff and coverage configuration is in `pyproject.toml`. The tests **never touch `data/`**: they use a temporary database through `setActiveDbPath()` and do not import `server`, because that module initialises the real portfolios when imported. To test the HTTP layer, `tests/conftest.py` offers `crearApp` and `clienteAutenticado`, which build a minimal app with the blueprints you need and the `core/seguridad_app.py` layer on top — so you can really check that a `POST` without a CSRF token gets `403` or that `/api/restore` requires a session.

The coverage threshold (`fail_under = 60`) **is not a goal, it is a ratchet**: it stops a PR from lowering coverage without anyone noticing, and it goes up when coverage does. That number is for the whole project and mixes an HTTP client with the tax return calculation, so there is a second threshold, of 90 %, only for the modules where a mistake does not give a failure but a wrong figure: `fifo`, `fiscal_es`, `informe_renta`, `pnl_divisa`, `rentabilidad` and `dinero`.

Two tests deserve a mention because they check invariants rather than behaviour, and they hold up decisions that would otherwise be lost:

- `tests/test_frontera_dinero.py` walks the AST to require that the modules handling amounts do not call `float()` outside serialisation. Money is calculated in `Decimal` from start to finish and this test is what stops it from creeping back in.
- `tests-js/globales.test.js` checks that no name is declared in two files of `js/` —all the scripts share a single scope and the last one loaded overwrites the previous one— and that `csrf.js` and `api.js` are still loaded before the rest.

**Performance:** `perf/` has reproducible scripts to measure interface loading (Playwright), the latency of each endpoint, an HTTP load test, query plans, startup and Docker, always on an isolated copy of `data/`. How to use them, in `perf/README.md`; the latest audit, in `perf/report.md`. A change made for performance should come with its before and after measurement.

### Continuous integration

`.github/workflows/ci.yml` runs four jobs:

| Job | What it does |
|---|---|
| `test` | ruff + pytest with coverage on Python 3.11/3.12/3.13, a separate threshold for the calculation modules, and publishes `coverage.xml` as an artifact |
| `frontend` | `npm ci` + eslint + prettier + vitest, all three blocking |
| `auditoria` | `pip-audit` on the production and development dependencies, informational: an advisory published today should not block a PR that did not introduce it |
| `docker` | builds the image, checks that it carries no secrets or data, starts it with host volumes, and installs and starts the release package with Caddy and the worker |

`.github/dependabot.yml` opens the update PRs (pip, npm, GitHub Actions and Docker), grouping minor and patch changes into a single one per week and leaving major ones separate, since those do need reading.

### Publishing a version

The version lives in **`python/core/version.py`** and `/api/health` reads it from there. `pyproject.toml`, `package.json` and the CHANGELOG have to say the same; `tests/test_version.py` fails if any of them lags behind, which is the typical oversight because nothing breaks at runtime.

In a single commit:

1. Bump `__version__` in `python/core/version.py`, `pyproject.toml`, `package.json` and the badge in both READMEs.
2. Add the section to `CHANGELOG.md`, at the top of the file, with its **"Esquema de base de datos:"** line — it is what tells whoever updates whether they can undo it by going back to the previous image or will have to restore the file.
3. If the change touches the schema, raise `ESQUEMA_VERSION` in `core/db.py` and register the step with `@_migracion(N)`. Steps must be idempotent: a database may have part of a later one applied, because before the counter existed they all ran on every startup.

Then:

```bash
pytest -m "not network" && npm test
version=$(sed -n 's/^__version__ = "\(.*\)"/\1/p' python/core/version.py)
git push
# once CI on main is green:
git tag -a "v$version" -m "$version"
git push origin "v$version"
```

The tag carries the `v` in front: without it the workflow does not start. You can also create it from the website, in *Releases › Draft a new release*, ticking **Set as a pre-release**: the workflow completes it and leaves it as a draft when done.

If publishing fails, the `release.yml` of the tag's commit is the one that runs: for it to pick up a fix you have to move the tag to the new commit, and only while that version has not been published. A `denied` when pushing the image that persists after the three attempts is looked at in *Package settings › Manage Actions access*: the repository needs the Write role.

Pushing the tag prepares everything except the last step. `.github/workflows/release.yml` checks that it matches the code, runs the whole CI, builds the image for amd64 and arm64, pushes it to `ghcr.io/franciscofdez05/porfoliomanager` and, only if everything went well, creates the release **as a draft** with the CHANGELOG notes, `porfoliomanager-docker-<version>.tar.gz` (the package for installing without cloning that `tools/paquete_docker.sh` generates) and `SHA256SUMS`. Nothing has to be attached by hand. While it is a draft, servers do not see the new version. Review it and publish it:

```bash
gh release edit "v$version" --draft=false --latest
```

When you publish it, `.github/workflows/latest.yml` moves the image's `latest` tag to that version. Until then it stays on the previous one.

The **first time**, GitHub creates the package as private: make it public in *Packages › porfoliomanager › Package settings › Change visibility*. While it is private, `docker-update.sh` cannot download it and builds the image on the server.

The version is read from the code instead of typed by hand: it is the same line `docker-update.sh` uses to know what it is updating from and to, so the tag cannot say one thing and the code another.

The tag matters: it is what lets anyone with that version deployed go back to it with `git checkout v<version>`.

### Which number to bump

| | When |
|---|---|
| **MAJOR** | The update asks for manual work: moving files, reconfiguring, or a migration that is not undone by restoring the prior backup |
| **MINOR** | New functionality. It may raise the schema; the migration applies itself |
| **PATCH** | Fixes. It does not touch the schema |

### Project structure

```
python/              import root
  server.py          creates the Flask app, registers the routes and serves the static files
  vigilante.py       separate process that warns if the app does not respond
  core/              infrastructure, security, pure calculation and wallet services
  stores/            data access and sanitising, one module per domain
  routes/            one blueprint per API area
  providers/         clients for quotes, news and blockchains
  admin/             portfolios, backups, schedulers, Telegram and worker

index.html           shell: menu, Settings, dialogs and script order
html/                fragment of each screen: cartera, finanzas, cripto,
                     analisis and sesion (login, sign-up and second step)
js/                  the html/ folders except sesion, plus core, ajustes,
                     locales (es, en) and vendor
css/                 variables, base, components and responsive
  components/        shared pieces
  pages/             one sheet per screen
  themes/            one palette per theme
img/                 logo, icons and screenshots for the tools guide
assets/              README screenshots

tests/               backend tests (pytest)
tests-js/            frontend tests (vitest)
perf/                performance measurements
tools/               utilities, release package and host updater
docs/                user guides and code map
config.ini           factory values of every setting
data/ logs/ API/     data, logs and keys of the installation, outside git
```

The detailed map, with the main flows and where to go for each change, is in [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) (in Spanish).

`python/` is the import root (`gunicorn --chdir python server:app`), so packages are imported as `from core.db import …`, `from stores.gastos_store import …`.

**File system paths:** they all come from `core/paths.py` (`BASE_DIR`, `DATA_DIR`, `API_DIR`, `HTML_DIR`…). No module should work out the root again with `Path(__file__).parent.parent`: that count depends on how deep the file is and breaks as soon as anything is moved.

**HTML fragments:** `loadPage()` resolves the folder with the `_PAGE_DIRS` map in `js/core/app-core.js`. When adding a new page inside a subfolder you have to register it there; if it is not in the map it is looked up in the root of `html/`.

### API routes

The API is internal: the web app itself uses it, it can change between versions and it requires a session and, to write, the CSRF header. `/api/health` answers without a session, and the Shortcut's endpoints use their [own authentication](#signature-or-trusted-network). Each row is a file in `python/routes/`.

| File | Area | Routes |
|---|---|---|
| `activos` | Assets, exchange rates and yearly purchases | `/api/activos` GET POST<br>`/api/activos/rendimiento-batch` GET<br>`/api/activos/reorder` POST<br>`/api/activos/<assetId>` DELETE GET POST<br>`/api/activos/<assetId>/resumen` POST<br>`/api/activos/<assetId>/grafico` GET<br>`/api/activos-serie-dia` GET<br>`/api/activos-lote` GET<br>`/api/activos/<assetId>/refresh-market-data` POST<br>`/api/activos/<assetId>/currency` POST<br>`/api/fx/pendientes` GET<br>`/api/fx/rellenar` POST<br>`/api/metricas/inversiones` GET<br>`/api/metricas/compras-anuales` GET |
| `actualizacion` | Updating the app | `/api/actualizacion` GET POST |
| `ajustes` | Settings, keys, Telegram, export and import | `/api/settings` GET POST<br>`/api/settings/seguimiento/migrar` POST<br>`/api/settings/apikeys` GET<br>`/api/settings/apikey/ver` POST<br>`/api/settings/apikey` DELETE POST<br>`/api/stats/api-calls` GET<br>`/api/stats/api-estado` GET<br>`/api/settings/apis-pausadas` POST<br>`/api/settings/bnb-proveedor` POST<br>`/api/settings/telegram` DELETE GET POST<br>`/api/settings/telegram/avisos` POST<br>`/api/settings/telegram/prueba` POST<br>`/api/export/json` GET<br>`/api/export/zip` GET POST<br>`/api/import/json` POST<br>`/api/import/zip` POST |
| `alertas` | Price alerts | `/api/alertas` GET POST<br>`/api/alertas/<int:alertaId>/estado` POST<br>`/api/alertas/<int:alertaId>` DELETE |
| `alertas_reglas` | Alert rules | `/api/alertas/activos` GET<br>`/api/alertas-reglas` GET POST<br>`/api/alertas-reglas/<int:reglaId>/estado` POST<br>`/api/alertas-reglas/<int:reglaId>` DELETE |
| `atajo` | iOS Shortcut panel | `/api/atajo` GET<br>`/api/atajo/acceso` POST<br>`/api/atajo/clave` POST<br>`/api/atajo/token` POST<br>`/api/atajo/prueba` POST<br>`/api/atajo/descargar` GET |
| `auth` | Sign-in, credentials and second step | `/login` GET POST<br>`/setup` GET POST<br>`/login/2fa` GET POST<br>`/logout` GET POST<br>`/api/settings/credentials/username` POST<br>`/api/settings/credentials/password` POST<br>`/api/settings/2fa` GET<br>`/api/settings/2fa/activar/iniciar` POST<br>`/api/settings/2fa/activar/confirmar` POST<br>`/api/settings/2fa/codigo` POST<br>`/api/settings/2fa/desactivar` POST<br>`/api/settings/telegram/codigo` POST |
| `backup` | Backups and restore | `/api/backup` POST<br>`/api/backups` GET<br>`/api/restore` POST<br>`/api/backup/contrasena` DELETE POST<br>`/api/backup/contrasena/ver` POST<br>`/api/backups/<filename>` DELETE |
| `canjes` | Mergers and exchanges | `/api/canjes` GET POST<br>`/api/canjes/<canjeId>` DELETE PUT<br>`/api/canjes/previsualizar` POST |
| `carteras_conocidas` | Catalogue of known wallets | `/api/wallets/catalogo` GET<br>`/api/wallets/catalogo/guardar` POST<br>`/api/wallets/catalogo/eliminar` POST<br>`/api/wallets/catalogo/restaurar` POST |
| `categorias` | Expense and income categories | `/api/categorias/resumen` GET<br>`/api/categorias/renombrar` POST<br>`/api/categorias/eliminar` POST |
| `cuenta_ahorro` | Savings account | `/api/cuenta-ahorro` GET |
| `cuentas` | Accounts and transfers | `/api/cuentas` GET POST<br>`/api/cuentas/historico` GET<br>`/api/cuentas/gastos-categorias` GET<br>`/api/cuentas/<cuentaId>/movimientos` GET<br>`/api/cuentas/saldos-mes` GET<br>`/api/cuentas/reiniciar` POST<br>`/api/cuentas/orden` PUT<br>`/api/cuentas/<cuentaId>` DELETE PUT<br>`/api/transferencias` GET POST<br>`/api/transferencias/<int:transferenciaId>` DELETE PUT |
| `exportar` | Export to CSV | `/api/exportar/<modulo>.csv` GET |
| `financiaciones` | Financed purchases | `/api/financiaciones` GET POST |
| `gastos` | Expenses and monthly payments | `/api/gastos` GET POST<br>`/api/gastos-tipos` GET POST<br>`/api/gastos/todos` GET<br>`/api/gastos/<year>` DELETE GET POST |
| `herramientas` | Tools | `/api/herramientas-extra` GET<br>`/api/herramientas/documentacion` GET<br>`/api/herramientas-propias` GET POST<br>`/api/herramientas-propias/<identificador>` DELETE PUT<br>`/api/herramientas/simular-venta` GET<br>`/api/herramientas/compensacion` GET<br>`/api/herramientas/irpf-ahorro` GET<br>`/api/herramientas/capitalizacion` GET<br>`/api/herramientas/equivalencias` GET |
| `hipotecas` | Mortgages | `/api/hipotecas` GET POST<br>`/api/hipotecas/<hipotecaId>/simulacion` POST |
| `ingresos` | Income and recurring income | `/api/ingresos` GET POST<br>`/api/ingresos-tipos` GET POST<br>`/api/ingresos/todos` GET<br>`/api/ingresos/<year>` DELETE GET POST |
| `ingresos_pasivos` | Passive income | `/api/dividendos/resumen` GET |
| `market` | Market, currencies and news | `/api/exchange-rate` GET<br>`/api/divisas` GET<br>`/api/divisas/historico` GET<br>`/api/divisas/cambio` GET<br>`/api/finnhub/search` GET<br>`/api/market/search` GET<br>`/api/historical-changes` GET<br>`/api/market/benchmarks` GET<br>`/api/market/benchmark` GET<br>`/api/historical-changes/invalidate` POST<br>`/api/eodhd/search` GET<br>`/api/yahoo/search` GET<br>`/api/alphavantage/search` GET<br>`/api/tradingview/search` GET<br>`/api/tradingview/stats` GET<br>`/api/market/fundamentales` GET<br>`/api/market/ficha` GET<br>`/api/market/noticias` GET<br>`/api/market/macro` GET<br>`/api/market/noticia` GET<br>`/api/market/quote` GET<br>`/api/market/series` GET<br>`/api/market/velas` GET<br>`/api/market/historico` GET |
| `market_pulse` | Market sentiment | `/api/market/pulse` GET<br>`/api/market/pulse/universe` GET |
| `microcreditos` | Microloans | `/api/microcreditos` GET POST |
| `movimientos` | iOS Shortcut | `/api/movimiento` POST<br>`/api/portfolios-lista` GET<br>`/api/cuentas-lista` GET<br>`/api/categorias` GET<br>`/api/preparar` POST<br>`/api/firmar` POST |
| `operaciones` | Trades and stablecoins | `/api/operaciones` GET POST<br>`/api/stablecoins` GET POST |
| `patrimonio` | Net worth | `/api/patrimonio` GET |
| `planes` | Price plans of an asset | `/api/planes` GET POST |
| `planes_cartera` | Investment plans | `/api/planes-cartera` GET POST |
| `portfolios` | Portfolios | `/api/portfolios` GET POST<br>`/api/portfolios/switch` POST<br>`/api/portfolios/<pid>` DELETE<br>`/api/portfolios/<pid>/rename` POST<br>`/api/portfolios/<pid>/export` GET<br>`/api/portfolios/import` POST<br>`/api/portfolios/all-assets` GET<br>`/api/portfolios/<pid>/activo/<assetId>` GET |
| `registro_interno` | Internal log | `/api/registro/estado` GET<br>`/api/registro/<proceso>` GET<br>`/api/registro/cliente` POST |
| `registros` | Interest, dividends, transactions, fixed income, bonds, private market, staking and earn | `/api/intereses` GET POST<br>`/api/intereses/reset` POST<br>`/api/dividendos` GET POST<br>`/api/dividendos/reset` POST<br>`/api/dividendos/calendar` GET POST<br>`/api/transacciones` GET POST<br>`/api/bonos` GET POST<br>`/api/rentafija` GET POST<br>`/api/privatemarket` GET POST<br>`/api/staking` GET POST<br>`/api/earn` GET POST |
| `salud` | Server status | `/api/health` GET |
| `satoshi` | Satoshi's coins | `/api/wallets/satoshi` GET<br>`/api/wallets/satoshi/ajustes` POST<br>`/api/wallets/satoshi/revisar` POST |
| `snapshots` | History, return and wrapped | `/api/portfolio/snapshot` POST<br>`/api/portfolio/history` GET<br>`/api/portfolio/history/by-type` GET<br>`/api/portfolio/rentabilidad` GET<br>`/api/portfolio/dias-extremos` GET<br>`/api/portfolio/wrapped` GET<br>`/api/portfolio/wrapped/<int:anio>` GET<br>`/api/snapshots/purge` POST |
| `tls` | HTTPS and devices | `/api/tls` GET POST<br>`/api/tls/preparar` POST<br>`/api/tls/comprobacion` POST<br>`/api/tls/prueba` GET<br>`/api/tls/puerto` POST<br>`/api/tls/puerto/prueba` GET<br>`/api/tls/certificados` GET<br>`/api/tls/aparatos` DELETE GET<br>`/api/tls/gestion/codigo` POST<br>`/api/tls/gestion` POST<br>`/api/tls/ca.crt` GET |
| `trading` | Trading journal | `/api/trading` GET POST |
| `ventas` | Sales and tax report | `/api/ventas` GET POST<br>`/api/ventas/<year>` DELETE GET POST<br>`/api/ventas/<year>/informe.csv` GET<br>`/api/ventas/<year>/informe.html` GET |
| `wallets` | Wallets and tracking | `/api/wallets` GET POST<br>`/api/wallets/validar-propias` POST<br>`/api/wallets/<walletId>/ajustes` POST<br>`/api/wallets/seguimientos/renombrar` POST<br>`/api/wallets/seguimientos/avisos` POST<br>`/api/wallets/seguimientos/ver-completas` POST<br>`/api/wallets/<walletId>` DELETE<br>`/api/wallets/seguimientos/eliminar` POST<br>`/api/wallets/<walletId>/actualizar` POST<br>`/api/wallets/<walletId>/movimientos` GET<br>`/api/wallets/seguimientos/lecturas` GET<br>`/api/wallets/<walletId>/movimientos/marcar` POST<br>`/api/wallets/<walletId>/utxos` GET<br>`/api/wallets/<walletId>/tokens` GET<br>`/api/wallets/<walletId>/sincronizar` POST<br>`/api/wallets/transacciones/completar-comisiones` POST<br>`/api/wallets/transacciones/corregir-comisiones-exchange` POST<br>`/api/wallets/tokens/verificar` POST<br>`/api/wallets/tokens/olvidar` POST<br>`/api/wallets/tokens/marcar` POST<br>`/api/wallets/tokens/desmarcar` POST<br>`/api/wallets/tokens/sospechoso` POST<br>`/api/wallets/tokens/precio` POST<br>`/api/wallets/tokens/precio/quitar` POST<br>`/api/wallets/watchlist` GET<br>`/api/wallets/direcciones/guardar` POST<br>`/api/wallets/direcciones/olvidar` POST<br>`/api/wallets/direcciones/vincular` POST<br>`/api/wallets/<walletId>/seguimiento` POST<br>`/api/wallets/<walletId>/a-libreta` POST<br>`/api/wallets/direcciones/ver-completas` POST<br>`/api/wallets/direcciones/saldo` POST<br>`/api/wallets/vigilancia` POST<br>`/api/wallets/etherscan` POST |

### Cross-cutting backend pieces

| Module | Responsibility |
|---|---|
| `core/errors.py` | Business exceptions (`ValidationError`, `NotFoundError`, `ConflictError`, `UpstreamError`) and global handlers. Everything under `/api/` answers JSON `{ok:false, error, requestId}`, even on an unexpected failure, and the internal detail only goes to the log. |
| `core/validation.py` | Normalisation of route input (`asText`, `asNumber`, `asYear`, `asRows`, `oneOf`…) with limits on length and number of rows. |
| `core/paths.py` | Single source of truth for the project's paths, and the check that each data directory is writable (what `/api/health` publishes and is logged at startup). |
| `core/escritura.py` | Temporary files with unique names and atomic writes (tmp → fsync → rename). Each module used to do it on its own with a fixed name, which with two gunicorn workers was no longer unique; and several of those temporaries were `.db` files inside `data/portfolios/`, where the project looks for portfolios with `glob("*.db")`. |
| `core/bloqueo.py` | Mutual exclusion **between processes** (`fcntl` on Linux, `msvcrt` on Windows) for what cannot be done twice at once: migrating the schema and the daily automatic backup. A `threading.Lock` only protects from threads of the same worker. |
| `core/config_ini.py` | Reading of `config.ini` with an mtime cache and environment → file → default precedence. Settings live in the `.ini`, not as constants scattered through the code. |
| `core/red_local.py` + `core/firma_hmac.py` | Authentication of the endpoints that cannot use the web app's session (the iOS Shortcut): IP filter by CIDR and HMAC-SHA256 signature over timestamp + raw body. Configured in `[atajo]` of `config.ini`. See [docs/atajo-ios.md](docs/atajo-ios.md) (in Spanish). |
| `core/seguridad_app.py` | CSRF, session, body cap, write limit and response headers, mounted with `instalar(app)` on any Flask app — including the minimal one built by the tests. See [Security](#security). |
| `core/csp.py` + `core/rate_limit.py` | Content-Security-Policy with a nonce and a sliding window of writes per IP. Kept apart from `seguridad_app` so that a test can state exactly what they contain. |
| `core/estaticos.py` | Automatic version in the URLs of our own JS/CSS: `index.html` goes out with a `?v=` taken from the date and size of each file, and the URL with the current version is served `immutable` for a year. The versioned template is kept in memory and a thread rebuilds it if `index.html` or any of those files changed in the last second. A URL with a `v` that is no longer the current one is served with `no-cache`, so an old file never goes out. The ones in `js/vendor/` carry their `?v=` by hand and are left alone. |
| `stores/historico_tipos.py` | Aggregate of `asset_snapshots` by date and asset type for `/api/portfolio/history/by-type`, cached per process. It is extended with the new rows and recalculated in full if anything else changes (purge, type or deletion of an asset, restore or change of portfolio). |
| `core/fifo.py` + `core/fiscal_es.py` + `core/informe_renta.py` | Lot arithmetic, Spanish rules and the year's CSV/HTML output. The arithmetic does not expire and the rules change with every reform: that is why they are separate. See [Sales and taxes](#sales-and-taxes-spain). |
| `stores/resumen_activo.py` | The position figures every screen shows (units, invested, fees, average price, return, split by source). It is the only place where they are calculated: they travel in `resumen` inside the asset (`GET /api/activos/<id>`, `/api/activos-lote`, `/api/portfolios/<pid>/activo/<id>`) and `buildOverviewRow` only reads them. With an asset page half edited, `POST /api/activos/<id>/resumen` does the sums with the rows in the body without saving anything. If an exchange rate is missing it says so in `sinCambio`, and the interface does not show figures that would mix currencies. It is pinned down by `tests/test_resumen_golden.py`. |
| `core/posicion.py` + `stores/eventos_posicion.py` + `stores/rendimiento_activo.py` | Portfolio position: open units, cost and invested of each asset (main table, asset page, charts, valuation, yearly summary). `eventos_posicion` turns each source (asset page, trades, sales, transactions, conversions, exchanges) into events; `core/posicion` sorts them and applies them to the lots, pure like `core/fifo`; `rendimiento_activo` is the façade used by routes and stores, with the caches and the totals. All its functions take a `Posicion` (`Posicion.deActivo`); `admiteListas` keeps the old signature, of loose lists, only for the tests. Within a day it follows the tax FIFO rule (entries before exits), but **it is not the tax FIFO**: a sale larger than what is available takes what there is instead of staying as an incident (`tests/test_posicion_contrato_fiscal.py`). That gap is not hidden: `rendimiento_activo.salidasSinExistencias` lists it, `GET /api/activos/rendimiento-batch` returns it in `salidasSinExistencias` and the portfolio shows a "!" next to the quantity on the asset page and next to the name in the Overview. The `orden` of the events comes from how the sources are chained in `construirEventos`; changing it moves figures, and `tests/test_posicion_caracterizacion.py` detects it. |
| `core/rentabilidad.py` + `core/pnl_divisa.py` | TWR, XIRR, drawdown and volatility over the snapshots; and the split of the result between asset effect and currency effect. Pure modules: they take lists and return numbers, without Flask or SQLite. |
| `stores/market_data.py` | Single dispatch point for quotes by provider. The `if provider ==` used to live inside `/api/market/quote`, so adding a provider fixed the screen and left the history valuing with old prices. |
| `providers/` | Common layer of the quote clients: `http.py` (retries with backoff, `Retry-After`, response size cap, malformed JSON treated as a network error) and `text.py` (number format and symbol normalisation). |

Every response carries the `X-Request-Id` header; that same identifier appears in the log and in the error body, so a failure reported by the user is found by searching for that string in `logs/`.

### Cross-cutting frontend pieces

| File | Responsibility |
|---|---|
| `js/core/csrf.js` | Wraps `fetch` to attach the CSRF header. It must be loaded first. |
| `js/core/zoom.js` | On large screens `css/responsive.css` enlarges the interface with `zoom` on `<html>` (`--ui-zoom`). With standard zoom, `getBoundingClientRect`, the mouse coordinates and `innerWidth` come in screen px and the rest in page px; this file returns them all in page px so that menus and popups do not end up out of place. It goes right after `csrf.js`. For the same reason, **CSS does not use bare `vh`/`vw`** but `calc(N * var(--vh))` / `var(--vw)` (`css/variables.css`), which discount the zoom. |
| `js/core/tablas.js` | Shares out the space between columns evenly in every table (widths in a `<colgroup>`). If they do not fit, it tries with the headers split into lines; if they still do not, it leaves the table as its CSS paints it. In the tables it manages, cell `width`/`min-width` are ignored. |
| `js/core/api.js` | `Api.get/post/put/del`: timeout, retry of reads, the server's real error message and redirection to the login when the session expires (the latter also applies to `fetch` calls that have not been migrated). |
| `js/core/dom.js` | `escapeHtml`, node builders (`el`, `setText`, `clearNode`) and non-blocking notices (`showToast`, `showError`). |
| `js/core/tooltips.js` | Replaces the browser's native `title` with a tooltip in the app's style (`.appTooltip`). |
| `js/core/informes.js` | PDF reports of the portfolio and of finances: they are laid out in HTML with SVG charts, `html2canvas-pro` turns them into an image and `jsPDF` spreads them over A4 pages (without splitting rows or leaving headings alone at the bottom) and downloads them. Both libraries are in `js/vendor/`. The figures come from the same functions as the Overview and Metrics. |

---

## License

GPL-3.0. See the [LICENSE](LICENSE) file. The licenses of the third-party components distributed with the app are in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
