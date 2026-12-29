[🇪🇸 Español](README-ESP.md) | [🇬🇧 English](../README.md)

<p align="center">
  <img src="../img/logo-192.png" alt="PorfolioManager" width="128">
</p>

<h1 align="center">PorfolioManager</h1>

<p align="center">
  <a href="../CHANGELOG.md"><img src="https://img.shields.io/badge/versi%C3%B3n-6.8.0-blue" alt="Versión"></a>
  <a href="https://github.com/FranciscoFdez05/PorfolioManager/actions/workflows/ci.yml"><img src="https://github.com/FranciscoFdez05/PorfolioManager/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Python-3.11%20%7C%203.12%20%7C%203.13-3776AB" alt="Python">
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED" alt="Docker">
  <a href="../LICENSE"><img src="https://img.shields.io/badge/Licencia-GPL--3.0-blue" alt="Licencia"></a>
</p>

---

Aplicación web **autoalojada** para el seguimiento de una cartera de inversión personal. Todo se guarda en SQLite y corre en tu máquina o en un servidor doméstico con Docker.

Las cotizaciones externas son opcionales: sin claves de API, los precios los introduces tú. La interfaz está en español.

## ✨ Características ✨

- **Cartera**: resumen, ficha por activo con precio medio, rendimiento y desglose entre efecto activo y efecto divisa, y planes de inversión.
- **Finanzas**: gastos, ingresos, ingresos recurrentes con pagas extra, mensualidades, cuentas de dinero, dividendos, renta fija y bonos.
- **Fiscalidad española**: ventas con FIFO, regla de los dos meses y compensación de pérdidas; fusiones y canjes de valores a mano, conservando el coste y la fecha de cada lote; informe anual en CSV y HTML.
- **Métricas**: TWR, XIRR, drawdown, volatilidad y comparación con índices.
- **Resumen anual** (en Planificación): los activos comprados cada año con su precio medio, lo vendido y su rendimiento, el reparto por tipo, los mejores y peores activos, y los días y velas diarias en que más ganó y perdió la cartera, en € y en %.
- **Estacionales** (en Planificación): cuánto ha ganado o perdido tu dinero cada año y cada mes con las posiciones que tenías de verdad en cada momento (vendidas incluidas): años naturales superpuestos de enero a diciembre, tabla mes a mes con la media de cada mes y comparativa por activo, en euros o en %, de todo, uno o varios tipos (cripto, acciones, ETFs, comoditis) o los activos que elijas.
- **Cripto**: stablecoins, operaciones, conversiones, staking y earn. Enlace de wallets en solo lectura (Bitcoin por dirección —Legacy, SegWit o Taproot—, xpub/ypub/zpub —también de cuentas Taproot— o clave pública suelta, con detección automática del formato; Ethereum y BNB Smart Chain por dirección o clave pública; Solana y XRP) que importa los movimientos on-chain a Transacciones, y un apartado **Seguimiento** con el saldo, el valor en euros y los últimos movimientos de tus wallets y de las ajenas que sigas, con avisos opcionales por Telegram de cada movimiento nuevo; las direcciones y xpub se guardan cifradas y nunca se muestran enteras.
- **Alertas**: alertas de precio por activo y avisos de caídas y subidas bruscas, rentabilidad de la posición, precio frente al precio medio, activos sin cotización, valor y caída de la cartera y peso de un activo (sobre un activo o sobre toda la cartera) por Telegram, vigiladas por el servidor aunque la web esté cerrada.
- **Operación**: backups automáticos, avisos y comandos por Telegram, verificación en dos pasos opcional con código por Telegram, HTTPS desde la propia aplicación y Atajo de iOS para apuntar gastos desde el móvil.
- **Actualización segura**: `docker-update.sh` comprueba que la versión nueva responde en `/api/health` y vuelve a la imagen anterior si no lo hace.

## 🖥️ Requisitos

| Para | Necesitas |
|---|---|
| **Usarlo** | Docker con Compose v2 (recomendado un servidor Linux), o Python 3.11+ sin Docker |
| **Desarrollar** | Python 3.11+ (la CI prueba 3.11, 3.12 y 3.13) y Node.js 20 para el linter y los tests del frontend |

## 📦 Guía de instalación ⚙️

### Opción 1: Docker (recomendada)

```bash
git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
./docker-setup   # crea .env, genera SECRET_KEY, pide credenciales y puerto, levanta el stack
```

El stack levanta la web, un servicio **worker** con la misma imagen para las tareas de fondo (copias automáticas, snapshots, Telegram y avisos de precios, wallets y monedas de Satoshi, para que nunca ocupen los hilos de gunicorn), el proxy Caddy y el vigilante de actualizaciones. Ejecútalo con tu usuario normal, sin `sudo`. La aplicación queda en `http://localhost:5080` (o `http://<IP_DEL_SERVIDOR>:5080` desde otro equipo de la red local). Los datos se guardan en `data/`, `logs/` y `API/`.

> [!WARNING]
> De serie la aplicación se sirve por HTTP plano, así que la contraseña y la cookie de sesión viajan sin cifrar. Antes de usarla desde otro dispositivo, activa HTTPS en **Ajustes › Seguridad › HTTPS**. Consulta [SECURITY.md](../SECURITY.md).

Para actualizar una instalación existente:

```bash
./docker-update.sh              # última release: código, imagen ya construida, arranque y comprobación, con vuelta atrás automática
./docker-update.sh --sin-pull   # igual, sin traer código
```

**Sin clonar el repositorio.** Descarga `porfoliomanager-docker-X.Y.Z.tar.gz` de la [última release](https://github.com/FranciscoFdez05/PorfolioManager/releases/latest). Solo lleva el Compose y la configuración de ejemplo; la aplicación va en la imagen (amd64 y arm64), que Docker descarga de `ghcr.io`:

```bash
tar -xzf porfoliomanager-docker-X.Y.Z.tar.gz
cd porfoliomanager   # y sigue LEEME.md: crear .env y docker compose up -d
```

Para actualizarla, descomprime el `.tar.gz` de la versión nueva encima de la misma carpeta y repite `docker compose up -d`. Tus datos y tu `.env` no van en el paquete, así que se quedan como están.

### Opción 2: desde el código fuente

```bash
git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python python/server.py   # http://localhost:5080
```

### Publicar una versión

Sube el número de versión y el `CHANGELOG.md`, haz push a `main` y, con la CI en verde, sube la etiqueta:

```bash
git tag -a vX.Y.Z -m X.Y.Z
git push origin vX.Y.Z
```

GitHub Actions pasa los tests, publica la imagen en `ghcr.io` y crea la release **en borrador** con sus notas, el `.tar.gz` y `SHA256SUMS`. Revísala y publícala: `gh release edit vX.Y.Z --draft=false --latest`. El detalle está en [DOCUMENTACION.md](../DOCUMENTACION.md#publicar-una-versión).

### Variables de entorno

Los secretos van en `.env` (copia `.env.example`; `./docker-setup` lo hace por ti). El resto de ajustes están en `config.ini`.

| Variable | Descripción | Obligatoria | Por defecto |
|---|---|---|---|
| `SECRET_KEY` | Firma las sesiones y cifra en reposo las claves de API y las credenciales | Sí | La genera `docker-setup` |
| `LOGIN_USERNAME` | Usuario inicial, solo se usa en el primer arranque | Sí | `admin` |
| `LOGIN_PASSWORD_HASH` | Hash de la contraseña inicial (lo genera `docker-setup`) | Sí | vacío |
| `FINNHUB_API_KEY`, `EODHD_API_KEYS`, `ALPHA_VANTAGE_API_KEYS` | Claves de datos de mercado; lo normal es ponerlas en Ajustes › API | No | vacío |
| `ETHERSCAN_API_KEY` | Clave de Etherscan v2 para leer wallets de Ethereum (BNB solo con un plan de pago de Etherscan); también se puede guardar desde la pantalla de wallets, desde **Editar** en un seguimiento o en **Ajustes › API** (es una sola: guardar otra la sustituye) | No | vacío |
| `NODEREAL_API_KEY` | Clave de NodeReal, alternativa con plan gratuito para leer wallets de BNB Smart Chain; la API de BNB se elige en **Ajustes › API › Estado de las APIs**. También se puede guardar en **Ajustes › API** (es una sola: guardar otra la sustituye) | No | vacío |
| `TZ` | Zona horaria del contenedor (logs y backups) | No | `Europe/Madrid` |
| `PORT` | Puerto HTTP; sobrescribe `config.ini` | No | `5080` |
| `PUID` / `PGID` | Usuario y grupo con los que escribe el contenedor (Linux) | No | Los fija `docker-setup` |
| `PORTFOLIO_HOST_REPLICA_DIR` | Carpeta del host, mejor en otro disco o un NAS, donde se copia y se verifica cada copia automática (ZIP íntegro e `integrity_check` de cada portfolio); si falla, avisa por Telegram. Sin Docker, `[backups] replica_dir` en `config.ini` | No | vacío (sin réplica) |
| `FISCAL_ANTIAPLICACION_CRIPTO_MESES` | Meses de la regla de los dos meses (art. 33.5 LIRPF) aplicada a cripto: `0` (no se aplica), `2`, `12` (un año antes y después de la venta) o `12-posterior` (solo las recompras del año siguiente, art. 33.5.e). El criterio no está asentado: consúltalo con tu asesor; el aplicado sale en el informe de la Renta | No | `12` |

## 📋 Guía de uso 🕹️

1. Ejecuta `docker-setup` y elige cómo crear la cuenta: **1** web (te da la dirección de `/setup` y un código de un solo uso), **2** terminal, **3** cerrar.
2. Abre `http://localhost:5080` e inicia sesión.
3. Añade tus activos y operaciones. Sin claves de API, los precios se introducen a mano.
4. Opcional, en **Ajustes**:
   - **API**: claves de Finnhub, EODHD o Alpha Vantage para cotizaciones automáticas.
   - **Seguridad › HTTPS**: si entras desde otros dispositivos.
   - **Telegram**: avisos y comandos (`/estado`, `/cartera`, `/backup`).
   - **Cuenta**: verificación en dos pasos con código por Telegram y frase de recuperación.
   - **Módulos**: qué módulos salen en el menú y cuál se abre al iniciar.
   - **Apariencia › Idioma**: idioma de la interfaz, español o inglés. Es independiente de los formatos de número y fecha de la misma página. La traducción está en curso: el menú, la cabecera, el panel lateral y esta página de ajustes ya están; el resto de pantallas sigue en español.

| Dónde | Qué haces ahí |
| --- | --- |
| Ficha de un activo › **Gráfico** | Precio o rendimiento de tu posición, con tus compras y ventas marcadas |
| Ficha de un activo › **Mercado** | Capitalización, suministro, FDV y volumen; futuros (interés abierto, financiación) en cripto; tendencia y fundamentales en el resto |
| **Activos › Fundamentales** | Tabla de tus activos con el mismo formato que Técnicos: último trimestre frente al consenso (sorpresa en BPA y ventas), próximos resultados, crecimiento interanual, precio objetivo de los analistas y próximo ex-dividendo; cada fila se despliega con resultados, estimaciones, dividendos y los últimos titulares en el idioma de la app (pulsa uno para ver su resumen). Tres vistas más: todas las noticias juntas, un calendario mensual con fechas de resultados, ex-dividendo y pago de dividendo de los activos que tienes, y **Macro**, un calendario económico como el de Investing (IPC, PIB, empleo, tipos de interés...) con importancia, dato real, previsión y anterior, filtrable por día o semana, importancia y país. Datos de TradingView, sin clave |
| **Activos › Técnicos** | Screener de tus activos: rating técnico, ratios (PER, P/VC, BPA, ROE...) y, por fila, medias móviles, osciladores, pivotes y rendimiento. Cada activo usa su propio proveedor de mercado (TradingView por defecto): si el scanner de TradingView no tiene el ticker, o el activo cotiza con Yahoo Finance, el técnico se calcula con las velas diarias de ese proveedor; los proveedores sin estos datos (Finnhub, EODHD, Alpha Vantage) muestran "Sin datos en <proveedor>" |
| **Mi dinero › Cuentas / Movimientos / Cuenta remunerada** | Saldo e histórico de cada cuenta, transferencias e intereses cobrados. **Paso a paso** sigue el saldo movimiento a movimiento |
| **Mi dinero › Hipotecas / Compras financiadas** | Cuadro de amortización y métricas de cada hipoteca (fija o variable con revisiones de Euríbor y amortizaciones anticipadas) y tus compras a plazos (se cobran cada mes como mensualidades etiquetadas desde la cuenta que elijas, con pagos anticipados y calendario de cuotas) |
| **Mi dinero › Patrimonio** | Patrimonio neto: inversiones, cuentas y renta fija sin vencer menos hipotecas, compras financiadas y microcréditos, con el desglose de cada lado |
| **Mi dinero › Hipotecas › Simular amortización** | Compara una hipoteca con un pago anticipado hipotético, acortando el plazo o bajando la cuota, sin guardar nada |
| **Mi dinero › Calendario › Vencimientos** | Vencimientos de tu renta fija y bonos en el calendario, junto a gastos, ingresos y pagos recurrentes |
| **Vista general › Vista patrimonio** | Tu dinero de un vistazo: patrimonio neto, tasa de ahorro, gráficos de gastos e ingresos y próximos pagos. Pulsa una porción, en la página o en su ventana, para ver solo sus apuntes, y **Otras** para desglosarla. Las distintas formas de escribir un concepto se unen |
| **··· › Wrapped del año** | El resumen de tu año, cada 20 de diciembre: mejores y peores inversiones, o ingresos, gastos y en qué se fue el dinero |
| **Métricas › Dividendos** | Dividendos por activo, por dinero cobrado o por rendimiento sobre lo invertido |
| **Dividendos › Ingresos pasivos** | Dividendos de los últimos 12 meses, media mensual y rentabilidad sobre coste por activo y global |
| **Dividendos › Reinvertir** | Un dividendo se puede marcar como reinvertido: añade a la ficha del activo una compra «Reinvertido» que cuenta en la posición y en el FIFO |
| Ficha del activo **···** › **Registrar fusión o canje** | Apunta a mano una fusión o un canje de valores. En el régimen neutral (art. 81 LIS) los títulos recibidos conservan el coste y la fecha de adquisición de cada lote entregado: la compensación en dinero rebaja ese coste, y los picos liquidados en efectivo cuentan como una venta. En el régimen general tributa como una permuta a valor de mercado. Antes de guardar se previsualizan los lotes, y el canje sale en la posición, en Ventas y en el informe anual |
| **Ajustes › Exportar a CSV** | Descarga gastos, ingresos, dividendos, operaciones y cuentas en CSV listo para Excel |
| **Herramientas › Guía completa** | Qué hace cada herramienta, con ejemplo y captura. Cada una tiene además su botón **Documentación** |
| **Herramientas › Proyección** | Interés compuesto, independencia financiera (cuánto necesitas y cuándo llegas), cuánto dura un capital retirando cada año, Monte Carlo con la volatilidad de tu cartera y rentabilidad real tras impuestos e inflación |
| **Herramientas › Cartera / Mercado** | Simular una compra (unidades que salen por lo invertido, precio medio nuevo, posición y peso en la cartera, en automático desde tus posiciones o todo a mano), tamaño de posición por riesgo, cuánto hay que subir para recuperar una caída, DCA frente a invertir todo de golpe con precios históricos reales, el ratio entre dos activos cualesquiera frente a su historia, un comparador que solapa en un gráfico de dos a ocho activos (de tu cartera o buscados por ticker con cualquiera de las APIs) con su rentabilidad, volatilidad, caída máxima y correlación, y una tabla de equivalencias: escribes una cantidad de cualquier divisa, acción, ETF, cripto o metal y ves cuánto vale en todos los demás, con el rendimiento de cada uno en un gráfico |
| **Herramientas › Fiscal** | Simular una venta, ver qué posiciones en pérdidas vender para rebajar el IRPF del año (y cuándo recomprar), prever la cuota del ahorro con ventas, dividendos e intereses, y calcular la doble imposición de un dividendo extranjero |
| **Herramientas › Propias** | Crear tus propias calculadoras desde la página, sin código: campos de entrada y resultados calculados con fórmulas como `gastoAnual / (tasa / 100)`. Comunes a todos los portfolios y dentro de las copias de seguridad |
| **Mi dinero › Microcréditos** | Préstamos pequeños y de corta duración, con pago único (importe más comisión) o en cuotas mensuales: coste, TAE equivalente, vencimientos con aviso de los vencidos y calendario en los de cuotas |
| **Cripto › Transacciones › ··· › Wallets enlazadas** | Importar los movimientos de tus wallets desde la blockchain (nunca pegues claves privadas ni frases semilla) |
| **Cripto › Seguimiento** | Agrupar wallets propias o ajenas, ver su historial, UTXOs y tokens, y recibir avisos por Telegram |

El detalle de cada pantalla está en la [guía de uso completa](guia-de-uso.md).

```bash
docker logs -f PorfolioManager   # ver los logs en tiempo real
docker logs -f PorfolioManager-worker   # tareas de fondo
docker compose down              # parar el stack
```

Documentación adicional:

- [Guía de uso](guia-de-uso.md): cada pantalla paso a paso (wallets, tokens, avisos, Mi dinero, gráficos).
- [DOCUMENTACION.md](../DOCUMENTACION.md): guía completa (configuración, claves API, backups, HTTPS, Telegram, fiscalidad, desarrollo).
- [CHANGELOG.md](../CHANGELOG.md), [SECURITY.md](../SECURITY.md), [CONTRIBUTING.md](../CONTRIBUTING.md)
- [Guía de las herramientas](herramientas.md): qué hace cada calculadora, qué datos pide, un ejemplo con su captura y cuándo usarla. También dentro de la aplicación.
- [Atajo de iOS](atajo-ios.md) y [herramientas propias](herramientas-extra.md)
- [Vigilante de actualización](../tools/actualizador/README.md) para actualizar desde Ajustes

## 🤝 Contribuciones 🤝

1. Haz un fork del repositorio.
2. Crea una rama: `git checkout -b feature/nueva-funcionalidad`.
3. Comprueba que `pytest -m "not network"`, `ruff check .` y `npm test` pasan correctamente.
4. Haz commit y abre un Pull Request.

## 📜 Licencia

📄 Este proyecto está licenciado bajo la Licencia GPL-3.0. Consulta el archivo [`LICENSE`](../LICENSE) para más detalles.

---

<p align="center">
  Desarrollado con ❤️ por <a href="https://github.com/FranciscoFdez05">Francisco</a>
</p>
