<p align="center">
	<a href="README.md"><img src="https://img.shields.io/badge/Espa%C3%B1ol-238636?style=for-the-badge" alt="Español (idioma actual)" /></a>
	<a href="README.en.md"><img src="https://img.shields.io/badge/English-30363D?style=for-the-badge" alt="Read in English" /></a>
</p>

<p align="center">
	<img src="img/logo-512.png" alt="Logo de PorfolioManager" width="140" />
</p>

<h1 align="center">PorfolioManager</h1>

<p align="center">
	<a href="https://github.com/FranciscoFdez05/PorfolioManager/releases/latest"><img src="https://img.shields.io/badge/versi%C3%B3n-7.0.0-3DDC97" alt="Versión 7.0.0" /></a>
	<a href="https://github.com/FranciscoFdez05/PorfolioManager/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/FranciscoFdez05/PorfolioManager/ci.yml?branch=main&label=CI&logo=github" alt="Estado de la CI" /></a>
	<a href="LICENSE"><img src="https://img.shields.io/badge/licencia-GPL--3.0-blue" alt="Licencia GPL-3.0" /></a>
</p>

<p align="center">
	<img src="https://img.shields.io/badge/Windows-11-0078D4" alt="Windows 11" />
	<img src="https://img.shields.io/badge/Linux-compatible-E95420" alt="Compatible con Linux" />
	<img src="https://img.shields.io/badge/arquitectura-amd64%20%7C%20arm64-6E7681" alt="Imagen Docker para amd64 y arm64" />
	<img src="https://img.shields.io/badge/Python-3.11%20%7C%203.12%20%7C%203.13-3776AB" alt="Python 3.11, 3.12 y 3.13" />
	<img src="https://img.shields.io/badge/Node.js-22-5FA04E" alt="Node.js 22 para desarrollo" />
	<img src="https://img.shields.io/badge/Docker-Compose-2496ED" alt="Docker Compose" />
</p>

Aplicación web autoalojada para llevar una cartera de inversión personal, las finanzas del día a día y la fiscalidad española de las dos. Es para una sola persona: los datos se guardan en SQLite, en tu equipo o en un servidor doméstico con Docker. Las cotizaciones externas son opcionales; sin ellas, los precios los escribes tú.

> [!NOTE]
> PorfolioManager es un proyecto independiente. No es un producto oficial de TradingView, Telegram ni de los demás servicios que consulta, ni está respaldado por esas empresas.

<p align="center">
	<img src="assets/preview.png" alt="Ventana principal de PorfolioManager" width="840" />
</p>

## ✨ Características ✨

- **Cartera:** resumen, ficha por activo con precio medio, rendimiento separado en efecto activo y efecto divisa, gráfico con tus compras, ventas y dividendos, y planes de inversión.
- **Finanzas:** gastos, ingresos, ingresos recurrentes con pagas extra, mensualidades, cuentas, dividendos, renta fija, bonos, hipotecas, compras financiadas y microcréditos. Cada año nuevo hereda las mensualidades y los ingresos recurrentes del anterior.
- **Fiscalidad española:** ventas con FIFO, regla de los dos meses y compensación de pérdidas; fusiones y canjes que conservan el coste y la fecha de cada lote; informe anual en CSV y HTML.
- **Métricas:** TWR, XIRR, drawdown, volatilidad y comparación con índices.
- **Resumen anual:** lo comprado y vendido cada año, su precio medio y rendimiento, el reparto por tipo, los mejores y peores activos y los días de mayor ganancia y pérdida, en € y en %.
- **Estacionales:** cuánto ganó o perdió tu dinero cada año y cada mes con las posiciones que tenías entonces, vendidas incluidas. De todo, por tipos o por activos.
- **Cripto:** stablecoins, operaciones, conversiones, staking y earn. Enlaza wallets en solo lectura (Bitcoin, Ethereum, BNB Smart Chain, Solana y XRP) e importa sus movimientos.
- **Seguimiento de wallets:** saldo, valor y movimientos de las tuyas y de las ajenas. Las direcciones y xpub se guardan cifradas.
- **Alertas por Telegram:** precio, caídas y subidas bruscas, rentabilidad, precio medio, activos sin cotización, y valor, caída y peso en la cartera. Las vigila el servidor aunque la web esté cerrada.
- **Herramientas:** calculadoras de proyección, cartera, mercado y fiscalidad, y las que crees tú con fórmulas.
- **Operación:** copias automáticas, comandos por Telegram, verificación en dos pasos, HTTPS desde la propia aplicación y Atajo de iOS para apuntar gastos.
- **Actualización con vuelta atrás:** `docker-update.sh` comprueba que la versión nueva responde y, si no, vuelve a la imagen anterior.

## 🖥 Requisitos

| Para | Necesitas |
|---|---|
| **Usarlo con Docker** | Docker con Compose v2, mejor en un servidor Linux de 64 bits (amd64 o arm64) |
| **Usarlo sin Docker** | Python 3.11 o superior |
| **Desarrollar** | Python 3.11 o superior (la CI prueba 3.11, 3.12 y 3.13) y Node.js 22 para el linter y las pruebas del frontend |

No hay nada que compilar: el frontend se sirve tal cual.

## 📦 Guía de instalación ⚙

### Opción 1: Docker con el repositorio (recomendada)

1. Descarga el proyecto:

   ```bash
   git clone https://github.com/FranciscoFdez05/PorfolioManager.git
   cd PorfolioManager
   ```

2. Ejecuta el instalador con tu usuario normal, sin `sudo`:

   ```bash
   ./docker-setup
   ```

3. Elige cómo crear la cuenta: **1** desde la web (te da la dirección de `/setup` y un código de un solo uso), **2** desde la terminal o **3** para cerrar.
4. Abre `http://localhost:5080`, o `http://<IP_DEL_SERVIDOR>:5080` desde otro equipo de tu red.

`docker-setup` crea `.env`, genera la `SECRET_KEY`, pregunta el puerto y levanta la web, un worker para las tareas de fondo, el proxy Caddy y un vigilante que avisa por Telegram si la aplicación no responde. Los datos quedan en `data/`, `logs/` y `API/`.

> [!WARNING]
> De serie se sirve por HTTP: la contraseña y la cookie de sesión viajan sin cifrar. Antes de entrar desde otro dispositivo, activa **Ajustes › Seguridad › HTTPS**. No la expongas a internet: usa una VPN. Más en [SECURITY.md](SECURITY.md).

### Opción 2: Docker sin clonar

1. Descarga `porfoliomanager-docker-X.Y.Z.tar.gz` de la [última release](https://github.com/FranciscoFdez05/PorfolioManager/releases/latest). Lleva el Compose y la configuración de ejemplo; la aplicación va en la imagen, que se descarga de `ghcr.io`.
2. Descomprímelo:

   ```bash
   tar -xzf porfoliomanager-docker-X.Y.Z.tar.gz
   cd porfoliomanager
   ```

3. Sigue `LEEME.md`: crear `.env` y ejecutar `docker compose up -d --wait`.

### Opción 3: desde el código, sin Docker

1. Descarga el proyecto y crea un entorno virtual:

   ```bash
   git clone https://github.com/FranciscoFdez05/PorfolioManager.git
   cd PorfolioManager
   python -m venv .venv
   source .venv/bin/activate   # en Windows: .venv\Scripts\activate
   ```

2. Instala las dependencias y arranca:

   ```bash
   pip install -r requirements.txt
   python python/server.py
   ```

3. Abre `http://localhost:5080`.

### Actualizar

| Instalación | Cómo |
|---|---|
| Docker con el repositorio | `./docker-update.sh`. Con `--sin-pull` no trae código nuevo |
| Docker sin clonar | Descomprime el `.tar.gz` nuevo encima y repite `docker compose up -d --wait`. `config.ini` se reemplaza; tus datos y `.env`, no |
| Desde Ajustes | **Ajustes › Automatización › Actualizar la aplicación**, con el [vigilante de actualización](tools/actualizador/README.md) instalado en el servidor |

## 📋 Guía de uso 🕹

### Primeros pasos

1. Entra con la cuenta que has creado.
2. Añade tus activos y sus compras. Sin proveedor de cotizaciones, escribe el precio a mano.
3. Elige un proveedor en cada activo si quieres precios automáticos. TradingView y Yahoo Finance no piden clave; las de Finnhub, EODHD y Alpha Vantage van en **Ajustes › API**.
4. Apunta tus cuentas, gastos e ingresos en **Mi dinero** y **Mis finanzas**.

### Dónde está cada cosa

| Dónde | Qué haces ahí |
|---|---|
| **Vista general** | Ver tu cartera (**Vista inversiones**) o tu dinero (**Vista patrimonio**) |
| Ficha de un activo | Compras, gráfico, datos de mercado, planes y alertas |
| **Activos** | Fundamentales, noticias, calendario económico, técnicos, mapas y paneles |
| **Bolsa e Inversión** | Operaciones, dividendos, renta fija, ventas e informe de la Renta |
| **Cripto** | Operaciones, wallets enlazadas y seguimiento |
| **Planificación** | Planes, alertas, resumen anual y estacionales |
| **Herramientas** | Calculadoras; **Guía completa** explica cada una con un ejemplo |
| **Métricas** | Rentabilidad, riesgo, evolución y dividendos |
| **Mi dinero** | Patrimonio, gastos, ingresos, movimientos, calendario y mensualidades |
| **Mis finanzas** | Ahorro, cuentas, hipotecas, microcréditos y compras financiadas |
| **··· › Wrapped del año** | El resumen de tu año, desde el 20 de diciembre |

<p align="center">
	<img src="assets/metricas.png" alt="Página de métricas con la evolución de la cartera" width="840" />
</p>

<p align="center">
	<img src="assets/patrimonio.png" alt="Vista patrimonio con gastos e ingresos por categoría" width="840" />
</p>

### Ajustes de la aplicación

| Ajuste | Para qué | Por defecto |
|---|---|---|
| **Apariencia › Idioma** | Español o inglés | Español |
| **Cuenta › Verificación en dos pasos** | Código por Telegram y frase de recuperación | Apagada |
| **Seguridad › HTTPS** | Cifrar la conexión, en el puerto 5443 | Apagado |
| **Automatización › Actualización de precios** | Pedir cotizaciones cada cierto tiempo | Apagada |
| **Automatización › Evolución del portfolio** | Cada cuánto se guarda el histórico | 60 min |
| **Conexiones › Telegram** | Avisos y comandos (`/estado`, `/cartera`, `/backup`) | Sin configurar |
| **Conexiones › Atajo de iOS** | Apuntar gastos desde el iPhone | Sin clave |
| **Datos › Auto-backup** | Copias automáticas | Apagado |
| **Módulos** | Qué sale en el menú y qué se abre al iniciar | Todos visibles |

### Variables de entorno

Los secretos van en `.env`, que `docker-setup` crea a partir de `.env.example`. El resto de ajustes están en `config.ini` y cada uno se puede cambiar también desde `.env`.

| Variable | Para qué | Obligatoria | Por defecto |
|---|---|---|---|
| `SECRET_KEY` | Firma las sesiones y cifra claves y credenciales | Sí | La genera `docker-setup` |
| `LOGIN_USERNAME` | Usuario del primer arranque | No | `admin` |
| `LOGIN_PASSWORD_HASH` | Hash de la primera contraseña; vacío, la cuenta se crea en `/setup` | No | vacío |
| `PORT` | Puerto HTTP | No | `5080` |
| `CADDY_HTTPS_PORT` | Puerto HTTPS; manda el elegido en Ajustes | No | `5443` |
| `TZ` | Zona horaria de logs y copias | No | `Europe/Madrid` |
| `PUID` / `PGID` | Usuario y grupo que escriben los datos (Linux) | No | Los fija `docker-setup` |
| `PORTFOLIO_HOST_REPLICA_DIR` | Carpeta, mejor en otro disco, para duplicar cada copia automática | No | vacío |
| `FINNHUB_API_KEY`, `EODHD_API_KEYS`, `ALPHA_VANTAGE_API_KEYS` | Claves de mercado; mejor en Ajustes | No | vacío |
| `ETHERSCAN_API_KEY`, `NODEREAL_API_KEY` | Leer wallets de Ethereum y de BNB Smart Chain | No | vacío |
| `FISCAL_ANTIAPLICACION_CRIPTO_MESES` | Regla de los dos meses en cripto: `0`, `2`, `12` o `12-posterior`. No hay criterio asentado: consulta a tu asesor | No | `12` |

### Limitaciones

- Un solo usuario y pensada para red local o VPN.
- En inglés solo están el menú, la cabecera, el panel lateral y **Apariencia**; el resto sigue en español.
- Los cálculos fiscales son una ayuda, no asesoramiento. El informe avisa de lo que no cubre.
- Las wallets son de solo lectura: nunca pegues claves privadas ni frases semilla.
- Leer wallets de BNB con Etherscan exige un plan de pago; NodeReal tiene uno gratuito.

### Problemas frecuentes

| Problema | Qué hacer |
|---|---|
| No abre desde otro equipo | Abre el puerto en el firewall del servidor, por ejemplo `sudo ufw allow 5080/tcp` |
| No se guarda nada (Linux) | Es un problema de permisos: `sudo chown -R "$(id -u):$(id -g)" data logs API` |
| Los precios no se actualizan | Mira **Ajustes › API › Estado de las APIs** |
| Has perdido el código de `/setup` | `docker compose logs porfoliomanager \| grep setup` |
| No tienes Telegram ni la frase de recuperación | Borra `data/dos_factores.dat` en el servidor |

```bash
docker logs -f PorfolioManager          # registro de la web
docker logs -f PorfolioManager-worker   # registro de las tareas de fondo
docker compose down                     # parar
```

### Documentación

- [Documentación completa](DOCUMENTACION.md)
- [Historial de cambios](CHANGELOG.md)
- [Guía de uso, pantalla a pantalla](docs/guia-de-uso.md)
- [Guía de las herramientas](docs/herramientas.md) y [cómo crear las tuyas](docs/herramientas-extra.md)
- [Atajo de iOS](docs/atajo-ios.md)

## 🤝 Contribuciones 🤝

1. Haz un fork y crea una rama: `git checkout -b feature/nueva-funcionalidad`.
2. Instala las herramientas:

   ```bash
   pip install --require-hashes -r requirements-dev.txt
   npm ci
   ```

3. Comprueba que todo pasa:

   ```bash
   ruff check .
   pytest -m "not network"
   npm run lint
   npm run format:check
   npm test
   ```

4. Haz commit y abre un Pull Request. Las convenciones están en [CONTRIBUTING.md](CONTRIBUTING.md); los fallos de seguridad se comunican como indica [SECURITY.md](SECURITY.md).

### Publicar una versión

1. Sube el número en `python/core/version.py`, `pyproject.toml`, `package.json` y los dos README, y añade la entrada al `CHANGELOG.md`.
2. Haz push a `main` y, con la CI en verde, sube la etiqueta:

   ```bash
   git tag -a vX.Y.Z -m X.Y.Z
   git push origin vX.Y.Z
   ```

3. GitHub Actions pasa las pruebas, publica la imagen en `ghcr.io` y deja la release en borrador con sus notas, el `.tar.gz` y `SHA256SUMS`. Revísala y publícala:

   ```bash
   gh release edit vX.Y.Z --draft=false --latest
   ```

El detalle está en [Publicar una versión](DOCUMENTACION.md#publicar-una-versión).

## 📜 Licencia

[GPL-3.0](LICENSE). Incluye componentes de terceros con sus propias licencias, recogidas en [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).

---

<p align="center">Developed with ❤ by <a href="https://github.com/FranciscoFdez05">Francisco</a></p>
