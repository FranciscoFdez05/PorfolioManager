[🇪🇸 Español](docs/README-ESP.md) | [🇬🇧 English](README.md)

<p align="center">
  <img src="img/logo-192.png" alt="PorfolioManager" width="128">
</p>

<h1 align="center">PorfolioManager</h1>

<p align="center">
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-6.8.0-blue" alt="Version"></a>
  <a href="https://github.com/FranciscoFdez05/PorfolioManager/actions/workflows/ci.yml"><img src="https://github.com/FranciscoFdez05/PorfolioManager/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Python-3.11%20%7C%203.12%20%7C%203.13-3776AB" alt="Python">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED" alt="Docker">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-blue" alt="License"></a>
</p>

---

**Self-hosted** web app to track a personal investment portfolio. Everything is stored in SQLite and runs on your own machine or a home server with Docker.

Market quotes are optional: without API keys you enter prices yourself. The interface is in Spanish.

## ✨ Features ✨

- **Portfolio**: summary, per-asset page with average price and performance split into asset effect and currency effect, and investment plans.
- **Finances**: expenses, income, recurring income with extra payments, monthly payments, cash accounts, dividends, fixed income and bonds.
- **Spanish taxation**: sales with FIFO, the two-month rule and loss offsetting; mergers and share exchanges entered by hand, keeping the cost and purchase date of each lot; annual report in CSV and HTML.
- **Metrics**: TWR, XIRR, drawdown, volatility and comparison against indices.
- **Yearly summary** (under Planning): the assets bought each year with their average price, what was sold and how they have performed, the split by asset type, the best and worst assets, and the days and daily candles with the portfolio's biggest gains and losses, in € and %.
- **Seasonality** (under Planning): how much your money gained or lost each year and month with the positions you actually held at each moment (sold ones included): calendar years overlaid from January to December, a month-by-month table with the average of each month and a comparison by asset, in euros or %, for everything, one or several types (crypto, stocks, ETFs, commodities) or any assets you pick.
- **Crypto**: stablecoins, trades, conversions, staking and earn. Read-only wallet linking (Bitcoin by address —Legacy, SegWit or Taproot—, xpub/ypub/zpub —including Taproot accounts— or single public key, with automatic format detection; Ethereum and BNB Smart Chain by address or public key; Solana and XRP) that imports on-chain movements into Transactions, plus a **Seguimiento** page with the balance, euro value and latest movements of your own wallets and of third-party ones you follow, with optional Telegram alerts on every new movement; addresses and xpubs are stored encrypted and never shown in full.
- **Alerts**: per-asset price alerts and sharp-drop and sharp-rise, position return, price vs. average cost, missing quote, portfolio value, portfolio drop and asset weight alerts (on one asset or the whole portfolio) sent by Telegram, watched by the server even with the web app closed.
- **Operations**: automatic backups, Telegram alerts and commands, optional two-step login with a code sent by Telegram, HTTPS enabled from the app itself, and an iOS Shortcut to log expenses from your phone.
- **Self-updating**: `docker-update.sh` checks that the new version answers on `/api/health` and rolls back to the previous image if it does not.

## 🖥️ Requirements

| To | You need |
|---|---|
| **Use it** | Docker with Compose v2 (Linux server recommended), or Python 3.11+ without Docker |
| **Develop** | Python 3.11+ (CI tests 3.11, 3.12 and 3.13) and Node.js 20 for the frontend linter and tests |

## 📦 Installation guide ⚙️

### Option 1: Docker (recommended)

```bash
git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
./docker-setup   # creates .env, generates SECRET_KEY, asks for credentials and port, starts the stack
```

The stack runs the web app, a **worker** service with the same image for background tasks (automatic backups, snapshots, Telegram and alerts for prices, wallets and Satoshi's coins, so they never take gunicorn's threads), the Caddy proxy and the update watcher. Run it as your normal user, without `sudo`. The app is served at `http://localhost:5080` (or `http://<SERVER_IP>:5080` from another device on the LAN). Data is kept in `data/`, `logs/` and `API/`.

> [!WARNING]
> Out of the box the app is served over plain HTTP, so the password and session cookie travel unencrypted. Before using it from another device, enable HTTPS in **Ajustes › Seguridad › HTTPS**. See [SECURITY.md](SECURITY.md).

To update an existing installation:

```bash
./docker-update.sh              # latest release: code, prebuilt image, start and health check, with automatic rollback
./docker-update.sh --sin-pull   # same, without fetching code
```

**Without cloning the repository.** Download `porfoliomanager-docker-X.Y.Z.tar.gz` from the [latest release](https://github.com/FranciscoFdez05/PorfolioManager/releases/latest). It only contains the Compose file and sample settings; the app is in the image (amd64 and arm64), which Docker pulls from `ghcr.io`:

```bash
tar -xzf porfoliomanager-docker-X.Y.Z.tar.gz
cd porfoliomanager   # then follow LEEME.md: create .env and run docker compose up -d
```

To update it, extract the new version's `.tar.gz` over the same folder and run `docker compose up -d` again. Your data and `.env` are not in the package, so they stay as they are.

### Option 2: from source

```bash
git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python python/server.py   # http://localhost:5080
```

### Publishing a version

Update the version number and `CHANGELOG.md`, push to `main` and, once CI is green, push the tag:

```bash
git tag -a vX.Y.Z -m X.Y.Z
git push origin vX.Y.Z
```

GitHub Actions runs the tests, publishes the image to `ghcr.io` and creates a **draft** release with its notes, the `.tar.gz` and `SHA256SUMS`. Check it and publish it: `gh release edit vX.Y.Z --draft=false --latest`. Details in [DOCUMENTACION.md](DOCUMENTACION.md#publicar-una-versión).

### Environment variables

Secrets live in `.env` (copy `.env.example`; `./docker-setup` does it for you). The rest of the settings are in `config.ini`.

| Variable | Description | Required | Default |
|---|---|---|---|
| `SECRET_KEY` | Signs sessions and encrypts stored API keys and credentials | Yes | Generated by `docker-setup` |
| `LOGIN_USERNAME` | Initial user, used only on first start | Yes | `admin` |
| `LOGIN_PASSWORD_HASH` | Hash of the initial password (`docker-setup` generates it) | Yes | empty |
| `FINNHUB_API_KEY`, `EODHD_API_KEYS`, `ALPHA_VANTAGE_API_KEYS` | Market data keys; normally set in Ajustes › API instead | No | empty |
| `ETHERSCAN_API_KEY` | Etherscan v2 key to read Ethereum wallets (BNB only with a paid Etherscan plan); can also be saved from the wallets screen, a tracking's **Editar** window or **Ajustes › API** (a single key: saving another replaces it) | No | empty |
| `NODEREAL_API_KEY` | NodeReal key, a free-plan alternative to read BNB Smart Chain wallets; choose the BNB API in **Ajustes › API › Estado de las APIs**. Can also be saved in **Ajustes › API** (a single key: saving another replaces it) | No | empty |
| `TZ` | Container time zone (logs and backups) | No | `Europe/Madrid` |
| `PORT` | HTTP port; overrides `config.ini` | No | `5080` |
| `PUID` / `PGID` | User and group the container writes as (Linux) | No | Set by `docker-setup` |
| `PORTFOLIO_HOST_REPLICA_DIR` | Host folder, ideally on another disk or a NAS, where every automatic backup is copied and verified (ZIP check and `integrity_check` of each portfolio); a failed copy is reported on Telegram. Without Docker, use `[backups] replica_dir` in `config.ini` | No | empty (no replica) |
| `FISCAL_ANTIAPLICACION_CRIPTO_MESES` | Window, in months, of the two-month rule (art. 33.5 LIRPF) applied to crypto: `0` (not applied), `2`, `12` (a year before and after the sale) or `12-posterior` (only repurchases in the year after the sale, art. 33.5.e). The criterion is not settled, so check it with your tax advisor; the one applied is printed in the tax report | No | `12` |

## 📋 Usage guide 🕹️

1. Run `docker-setup` and choose how to create the account: **1** web (it prints the `/setup` address and a one-time code), **2** terminal, **3** quit.
2. Open `http://localhost:5080` and sign in.
3. Add your assets and operations. Without API keys, enter prices manually.
4. Optional, in **Ajustes** (Settings):
   - **API**: Finnhub, EODHD or Alpha Vantage keys for automatic quotes.
   - **Seguridad › HTTPS**: if you access it from other devices.
   - **Telegram**: alerts and commands (`/estado`, `/cartera`, `/backup`).
   - **Cuenta**: two-step verification with a Telegram code and a recovery phrase.
   - **Módulos**: which modules appear in the menu and which one opens at startup.
   - **Apariencia › Idioma**: interface language, Spanish or English. Independent of the number and date formats in the same page. The translation is in progress: the menu, header, sidebar and this settings page are done; the rest of the screens still show Spanish.

| Where | What you do there |
| --- | --- |
| Asset page › **Gráfico** | Dropdown with three charts: price or return of your position with your buys and sells, yearly return bars, and comparison against indices (S&P 500, Nasdaq 100...) |
| Asset page › **Mercado** | Market cap, supply, FDV and volume; futures (open interest, funding) for crypto; trend and fundamentals for the rest |
| **Activos › Fundamentales** | Table of your assets in the same format as Técnicos: last quarterly results against consensus (EPS and revenue surprise), next release date, year-over-year growth, analyst price target and next ex-dividend date; each row expands to show results, estimates, dividends and the latest headlines in the app language (click one for its summary). Three more views: a merged news feed, a monthly calendar with earnings, ex-dividend and dividend payment dates of the assets you hold, and **Macro**, an economic calendar like Investing's (CPI, GDP, jobs, rate decisions...) with importance, actual, forecast and previous, filterable by day or week, importance and country. Data from TradingView, no API key |
| **Activos › Técnicos** | Screener of your assets: technical rating, ratios (P/E, P/B, EPS, ROE...) and, per row, moving averages, oscillators, pivots and performance. Each asset uses its own market provider (TradingView by default): when TradingView's scanner lacks a ticker, or the asset is priced with Yahoo Finance, the technical data is calculated from that provider's daily candles; providers without this data (Finnhub, EODHD, Alpha Vantage) show "Sin datos en <provider>" |
| **Mi dinero › Cuentas / Movimientos / Cuenta remunerada** | Balance and history of each account, transfers and interest earned. **Paso a paso** follows the balance entry by entry |
| **Mi dinero › Hipotecas / Compras financiadas** | Amortization schedule and metrics of each mortgage (fixed or variable with Euribor reviews and early repayments) and your instalment purchases (charged monthly as labelled recurring payments from the account you choose, with early repayments and a schedule of instalments) |
| **Mi dinero › Patrimonio** | Net worth: investments, accounts and unmatured fixed income minus mortgages, instalment purchases and micro-loans, with the breakdown of each side |
| **Mi dinero › Hipotecas › Simular amortización** | Compare a mortgage with a hypothetical early repayment, shortening the term or lowering the instalment, without saving anything |
| **Mi dinero › Calendario › Vencimientos** | Maturities of your fixed income and bonds on the calendar, next to expenses, income and recurring payments |
| **Vista general › Vista patrimonio** | Your money at a glance: net worth, savings rate, expense and income charts and upcoming payments. Click a slice, on the page or in its window, to see only its entries, and **Otras** to break it down. Different spellings of the same item are merged |
| **··· › Wrapped del año** | Your year in review, out every 20 December: best and worst investments, or income, expenses and where the money went |
| **Métricas › Dividendos** | Dividends per asset, by money received or by yield on what you have invested |
| **Dividendos › Ingresos pasivos** | Dividends of the last 12 months, monthly average and yield on cost per asset and overall |
| **Dividendos › Reinvertir** | A dividend can be marked as reinvested: it adds a "Reinvertido" purchase to the asset sheet that counts in the position and in FIFO |
| Asset page **···** › **Registrar fusión o canje** | Enter a merger or share exchange by hand. Under the tax-neutral regime (art. 81 LIS) the new shares keep the cost and purchase date of each lot handed over: cash compensation lowers that cost, and fractional shares paid in cash count as a sale. Under the general regime it is taxed as a swap at market value. The lots are previewed before saving, and the exchange shows up in the position, under Ventas and in the annual report |
| **Ajustes › Exportar a CSV** | Download expenses, income, dividends, operations and accounts as Excel-ready CSV |
| **Herramientas › Guía completa** | What each tool does, with an example and a screenshot. Each tool also has its own **Documentación** button |
| **Herramientas › Proyección** | Compound interest, financial independence (how much you need and when you get there), how long savings last with yearly withdrawals, Monte Carlo with your portfolio's volatility, and real return after tax and inflation |
| **Herramientas › Cartera / Mercado** | Simulate a purchase (units you get for the amount invested, new average price, position and weight in the portfolio, automatic from your holdings or fully manual), position sizing by risk, how much a holding must rise to recover a drop, dollar-cost averaging versus lump sum with real historical prices, the ratio between any two assets against its own history, a comparison tool that overlays two to eight assets on one chart (from your portfolio or found by ticker with any of the data providers) with their return, volatility, maximum drawdown and correlation, and an equivalence table: type an amount of any currency, stock, ETF, crypto or metal and see what it is worth in all the others, with each one's performance on one chart |
| **Herramientas › Fiscal** | Simulate a sale, see which losing positions to sell to lower this year's Spanish income tax (and when you may buy back), forecast the savings-base tax with sales, dividends and interest, and work out double taxation on a foreign dividend |
| **Herramientas › Propias** | Build your own calculators from the page, no code: input fields plus results computed with formulas such as `annualSpend / (rate / 100)`. Shared by all portfolios and included in backups |
| **Mi dinero › Microcréditos** | Small short-term loans, either one single repayment (amount plus fee) or monthly instalments: cost, equivalent APR, due dates with overdue warnings, and a schedule for the instalment ones |
| **Cripto › Transacciones › ··· › Wallets enlazadas** | Import your wallets' movements from the blockchain (never paste private keys or seed phrases) |
| **Cripto › Seguimiento** | Group your own or third-party wallets, view their history, UTXOs and tokens, and get Telegram alerts |

Every screen is explained in detail in the [full usage guide](docs/guia-de-uso.md) (in Spanish).

```bash
docker logs -f PorfolioManager   # follow the logs
docker logs -f PorfolioManager-worker   # background tasks
docker compose down              # stop the stack
```

Extra documentation:

- [Usage guide](docs/guia-de-uso.md): every screen step by step (wallets, tokens, alerts, money, charts). In Spanish.
- [DOCUMENTACION.md](DOCUMENTACION.md): full guide (configuration, API keys, backups, HTTPS, Telegram, taxation, development). In Spanish.
- [CHANGELOG.md](CHANGELOG.md), [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md)
- [Tools guide](docs/herramientas.md): what each calculator does, its inputs, an example with a screenshot and when to use it. Also inside the app. In Spanish.
- [iOS Shortcut](docs/atajo-ios.md) and [custom tools](docs/herramientas-extra.md)
- [Update watcher](tools/actualizador/README.md) to update from the settings page

## 🤝 Contributing 🤝

1. Fork the repository.
2. Create a branch: `git checkout -b feature/new-feature`.
3. Make sure `pytest -m "not network"`, `ruff check .` and `npm test` pass.
4. Commit and open a Pull Request.

## 📜 License

📄 This project is licensed under the GPL-3.0 License. See the [`LICENSE`](LICENSE) file for details.

---

<p align="center">
  Developed with ❤️ by <a href="https://github.com/FranciscoFdez05">Francisco</a>
</p>
