<p align="center">
	<a href="README.md"><img src="https://img.shields.io/badge/Espa%C3%B1ol-30363D?style=for-the-badge" alt="Leer en español" /></a>
	<a href="README.en.md"><img src="https://img.shields.io/badge/English-238636?style=for-the-badge" alt="English (current language)" /></a>
</p>

<p align="center">
	<img src="img/logo-512.png" alt="PorfolioManager logo" width="140" />
</p>

<h1 align="center">PorfolioManager</h1>

<p align="center">
	<a href="https://github.com/FranciscoFdez05/PorfolioManager/releases/latest"><img src="https://img.shields.io/badge/version-7.0.0-3DDC97" alt="Version 7.0.0" /></a>
	<a href="https://github.com/FranciscoFdez05/PorfolioManager/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/FranciscoFdez05/PorfolioManager/ci.yml?branch=main&label=CI&logo=github" alt="CI status" /></a>
	<a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="GPL-3.0 license" /></a>
</p>

<p align="center">
	<img src="https://img.shields.io/badge/Windows-11-0078D4" alt="Windows 11" />
	<img src="https://img.shields.io/badge/Linux-compatible-E95420" alt="Linux compatible" />
	<img src="https://img.shields.io/badge/architecture-amd64%20%7C%20arm64-6E7681" alt="Docker image for amd64 and arm64" />
	<img src="https://img.shields.io/badge/Python-3.11%20%7C%203.12%20%7C%203.13-3776AB" alt="Python 3.11, 3.12 and 3.13" />
	<img src="https://img.shields.io/badge/Node.js-22-5FA04E" alt="Node.js 22 for development" />
	<img src="https://img.shields.io/badge/Docker-Compose-2496ED" alt="Docker Compose" />
</p>

Self-hosted web app to keep track of a personal investment portfolio, everyday finances and the Spanish taxes on both. It is built for a single person: data is stored in SQLite, on your computer or on a home server with Docker. External quotes are optional; without them, you type the prices yourself.

> [!NOTE]
> PorfolioManager is an independent project. It is not an official product of TradingView, Telegram or any other service it queries, nor is it endorsed by those companies.

<p align="center">
	<img src="assets/preview.en.png" alt="PorfolioManager main window" width="840" />
</p>

## ✨ Features ✨

- **Portfolio:** summary, a page per asset with average price, performance split into asset effect and currency effect, a chart with your purchases, sales and dividends, and investment plans.
- **Finances:** expenses, income, recurring income with extra payments, monthly payments, accounts, dividends, fixed income, bonds, mortgages, financed purchases and microloans. Each new year inherits the monthly payments and recurring income of the previous one.
- **Spanish taxation:** sales with FIFO, the two-month rule and loss offsetting; mergers and share exchanges that keep each lot's cost and date; annual report in CSV and HTML.
- **Metrics:** TWR, XIRR, drawdown, volatility and comparison against indices.
- **Yearly summary:** what you bought and sold each year, its average price and performance, the split by type, the best and worst assets, and the days with the biggest gains and losses, in € and %.
- **Seasonality:** how much your money gained or lost each year and month with the positions you held at the time, sold ones included. For everything, by type or by asset.
- **Crypto:** stablecoins, trades, conversions, staking and earn. Link wallets in read-only mode (Bitcoin, Ethereum, BNB Smart Chain, Solana and XRP) and import their transactions.
- **Wallet tracking:** balance, value and transactions of your own wallets and other people's. Addresses and xpubs are stored encrypted.
- **Telegram alerts:** price, sharp drops and rises, return, average cost, assets without a quote, and portfolio value, drop and asset weight. The server watches them even with the web app closed.
- **Tools:** projection, portfolio, market and tax calculators, plus the ones you build with formulas.
- **Operations:** automatic backups, Telegram commands, two-step verification, HTTPS set up from the app itself and an iOS Shortcut to log expenses.
- **Updates with rollback:** `docker-update.sh` checks that the new version responds and, if not, goes back to the previous image.

## 🖥 Requirements

| To | You need |
|---|---|
| **Use it with Docker** | Docker with Compose v2, preferably on a 64-bit Linux server (amd64 or arm64) |
| **Use it without Docker** | Python 3.11 or later |
| **Develop** | Python 3.11 or later (CI tests 3.11, 3.12 and 3.13) and Node.js 22 for the frontend linter and tests |

There is nothing to compile: the frontend is served as is.

## 📦 Installation guide ⚙

### Option 1: Docker with the repository (recommended)

1. Download the project:

   ```bash
   git clone https://github.com/FranciscoFdez05/PorfolioManager.git
   cd PorfolioManager
   ```

2. Run the installer as your normal user, without `sudo`:

   ```bash
   ./docker-setup
   ```

3. Choose how to create the account: **1** from the web (it prints the `/setup` address and a one-time code), **2** from the terminal or **3** to quit.
4. Open `http://localhost:5080`, or `http://<SERVER_IP>:5080` from another computer on your network.

`docker-setup` creates `.env`, generates the `SECRET_KEY`, asks for the port and starts the web app, a worker for background tasks, the Caddy proxy and a watchdog that warns you on Telegram if the app stops responding. Your data is kept in `data/`, `logs/` and `API/`.

> [!WARNING]
> Out of the box it is served over HTTP: the password and the session cookie travel unencrypted. Before signing in from another device, enable **Settings › Security › HTTPS**. Do not expose it to the internet: use a VPN. More in [SECURITY.md](SECURITY.md) (in Spanish).

### Option 2: Docker without cloning

1. Download `porfoliomanager-docker-X.Y.Z.tar.gz` from the [latest release](https://github.com/FranciscoFdez05/PorfolioManager/releases/latest). It contains the Compose file and sample settings; the app is in the image, which is pulled from `ghcr.io`.
2. Extract it:

   ```bash
   tar -xzf porfoliomanager-docker-X.Y.Z.tar.gz
   cd porfoliomanager
   ```

3. Follow `LEEME.md` (in Spanish): create `.env` and run `docker compose up -d --wait`.

### Option 3: from source, without Docker

1. Download the project and create a virtual environment:

   ```bash
   git clone https://github.com/FranciscoFdez05/PorfolioManager.git
   cd PorfolioManager
   python -m venv .venv
   source .venv/bin/activate   # on Windows: .venv\Scripts\activate
   ```

2. Install the dependencies and start it:

   ```bash
   pip install -r requirements.txt
   python python/server.py
   ```

3. Open `http://localhost:5080`.

### Updating

| Installation | How |
|---|---|
| Docker with the repository | `./docker-update.sh`. With `--sin-pull` it does not fetch new code |
| Docker without cloning | Extract the new `.tar.gz` over the same folder and run `docker compose up -d --wait` again. `config.ini` is replaced; your data and `.env` are not |
| From Settings | **Settings › Automation › Actualizar la aplicación**, with the [update watcher](tools/actualizador/README.md) installed on the server |

## 📋 User guide 🕹

### Getting started

1. Sign in with the account you created.
2. Add your assets and their purchases. Without a quote provider, type the price yourself.
3. Pick a provider for each asset if you want automatic prices. TradingView and Yahoo Finance need no key; keys for Finnhub, EODHD and Alpha Vantage go in **Settings › API**.
4. Enter your accounts, expenses and income in **My money** and **My finances**.

### Where everything is

| Where | What you do there |
|---|---|
| **Overview** | See your portfolio (**Portfolio view**) or your money (**Wealth view**) |
| Asset page | Purchases, chart, market data, plans and alerts |
| **Assets** | Fundamentals, news, economic calendar, technicals, heatmaps and dashboards |
| **Investing** | Trades, dividends, fixed income, sales and the Spanish tax report |
| **Crypto** | Trades, linked wallets and tracking |
| **Planning** | Plans, alerts, yearly summary and seasonality |
| **Tools** | Calculators; **Guía completa** explains each one with an example |
| **Metrics** | Return, risk, evolution and dividends |
| **My money** | Net worth, expenses, income, account activity, calendar and monthly payments |
| **My finances** | Savings, accounts, mortgages, microloans and financed purchases |
| **··· › Wrapped del año** | Your year in review, from 20 December |

<p align="center">
	<img src="assets/metricas.en.png" alt="Metrics page with the evolution of the portfolio" width="840" />
</p>

<p align="center">
	<img src="assets/patrimonio.en.png" alt="Wealth view with expenses and income by category" width="840" />
</p>

### App settings

| Setting | What for | Default |
|---|---|---|
| **Appearance › Language** | Spanish or English | Spanish |
| **Account › Verificación en dos pasos** | Telegram code and recovery phrase | Off |
| **Security › HTTPS** | Encrypt the connection, on port 5443 | Off |
| **Automation › Actualización de precios** | Fetch quotes at regular intervals | Off |
| **Automation › Evolución del portfolio** | How often the history is saved | 60 min |
| **Connections › Telegram** | Alerts and commands (`/estado`, `/cartera`, `/backup`) | Not set up |
| **Connections › Atajo de iOS** | Log expenses from an iPhone | No key |
| **Data › Auto-backup** | Automatic backups | Off |
| **Modules** | What appears in the menu and what opens at startup | All visible |

### Environment variables

Secrets go in `.env`, which `docker-setup` creates from `.env.example`. All other settings are in `config.ini`, and each one can also be changed from `.env`.

| Variable | What for | Required | Default |
|---|---|---|---|
| `SECRET_KEY` | Signs sessions and encrypts keys and credentials | Yes | Generated by `docker-setup` |
| `LOGIN_USERNAME` | User for the first start | No | `admin` |
| `LOGIN_PASSWORD_HASH` | Hash of the first password; if empty, the account is created at `/setup` | No | empty |
| `PORT` | HTTP port | No | `5080` |
| `CADDY_HTTPS_PORT` | HTTPS port; the one chosen in Settings wins | No | `5443` |
| `TZ` | Time zone for logs and backups | No | `Europe/Madrid` |
| `PUID` / `PGID` | User and group that write the data (Linux) | No | Set by `docker-setup` |
| `PORTFOLIO_HOST_REPLICA_DIR` | Folder, ideally on another disk, where every automatic backup is duplicated | No | empty |
| `FINNHUB_API_KEY`, `EODHD_API_KEYS`, `ALPHA_VANTAGE_API_KEYS` | Market data keys; better set in Settings | No | empty |
| `ETHERSCAN_API_KEY`, `NODEREAL_API_KEY` | Read Ethereum and BNB Smart Chain wallets | No | empty |
| `FISCAL_ANTIAPLICACION_CRIPTO_MESES` | Two-month rule for crypto: `0`, `2`, `12` or `12-posterior`. The criterion is not settled: ask your tax advisor | No | `12` |

### Limitations

- Single user, meant for a local network or a VPN.
- Only the menu, header, sidebar and **Appearance** are in English; everything else is still in Spanish.
- Tax calculations are an aid, not advice. The report states what it does not cover.
- Wallets are read-only: never paste private keys or seed phrases.
- Reading BNB wallets through Etherscan needs a paid plan; NodeReal has a free one.

### Common problems

| Problem | What to do |
|---|---|
| It does not open from another computer | Open the port in the server's firewall, for example `sudo ufw allow 5080/tcp` |
| Nothing gets saved (Linux) | It is a permissions problem: `sudo chown -R "$(id -u):$(id -g)" data logs API` |
| Prices do not update | Check **Settings › API › Estado de las APIs** |
| You lost the `/setup` code | `docker compose logs porfoliomanager \| grep setup` |
| You have neither Telegram nor the recovery phrase | Delete `data/dos_factores.dat` on the server |

```bash
docker logs -f PorfolioManager          # web app log
docker logs -f PorfolioManager-worker   # background tasks log
docker compose down                     # stop
```

### Documentation

- [Full documentation](DOCUMENTATION.en.md)
- [Changelog](CHANGELOG.md)
- [User guide, screen by screen](docs/guia-de-uso.md) (in Spanish)
- [Tools guide](docs/herramientas.md) and [how to build your own](docs/herramientas-extra.md) (in Spanish)
- [iOS Shortcut](docs/atajo-ios.md) (in Spanish)

## 🤝 Contributing 🤝

1. Fork the repository and create a branch: `git checkout -b feature/new-feature`.
2. Install the tooling:

   ```bash
   pip install --require-hashes -r requirements-dev.txt
   npm ci
   ```

3. Check that everything passes:

   ```bash
   ruff check .
   pytest -m "not network"
   npm run lint
   npm run format:check
   npm test
   ```

4. Commit and open a Pull Request. Conventions are in [CONTRIBUTING.md](CONTRIBUTING.md); report security issues as described in [SECURITY.md](SECURITY.md). Both are in Spanish.

### Publishing a version

1. Bump the number in `python/core/version.py`, `pyproject.toml`, `package.json` and both READMEs, and add the entry to `CHANGELOG.md`.
2. Push to `main` and, once CI is green, push the tag:

   ```bash
   git tag -a vX.Y.Z -m X.Y.Z
   git push origin vX.Y.Z
   ```

3. GitHub Actions runs the tests, publishes the image to `ghcr.io` and leaves a draft release with its notes, the `.tar.gz` and `SHA256SUMS`. Review it and publish it:

   ```bash
   gh release edit vX.Y.Z --draft=false --latest
   ```

Details in [Publishing a version](DOCUMENTATION.en.md#publishing-a-version).

## 📜 License

[GPL-3.0](LICENSE). It includes third-party components under their own licenses, listed in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
