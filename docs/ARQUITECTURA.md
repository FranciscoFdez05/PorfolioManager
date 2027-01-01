# Arquitectura de PorfolioManager

> Actualizado: 2026-12-29 · Commit: 2aced06 · Cambios sin commit incluidos: no

## Resumen

- Aplicación web local y de un solo usuario: cartera de inversión, cripto, finanzas personales y fiscalidad española (FIFO, IRPF del ahorro).
- Backend Flask en `python/`, con una base SQLite por portfolio. Frontend en HTML, CSS y JavaScript sin framework ni empaquetado.
- Backend por capas: `routes/` (HTTP) → `stores/` (datos y saneado) → `core/` (cálculo puro e infraestructura) y `providers/` (APIs externas). `admin/` lleva portfolios, copias y tareas de fondo.
- En Docker hay cuatro servicios: web, `worker`, `caddy` (proxy y TLS) y `vigilante`.
- Referencia de uso y operación: `DOCUMENTACION.md` (en inglés, `DOCUMENTATION.en.md`). Convenciones: `CONTRIBUTING.md`.

## Compilar, ejecutar y probar

No hay compilación. Python 3.11 o superior; Node solo para lint y pruebas.

```bash
# Instalar (dentro de un entorno virtual)
pip install --require-hashes -r requirements-dev.txt
npm ci

# Ejecutar en local → http://localhost:5080
python python/server.py

# Ejecutar con Docker (prepara .env y levanta el stack) / actualizar
./docker-setup
./docker-update.sh

# Comprobar
ruff check .
pytest -m "not network"
pytest tests/test_fifo.py          # un solo archivo
npm run lint
npm run format:check               # npm run format lo arregla
npm test
npx vitest run tests-js/api.test.js
```

Comprobado en este commit: las cinco comprobaciones pasan (ESLint deja un aviso, no error) y el servidor local arranca. Docker no se ha probado.

Las suites completas tardan minutos. Se pueden partir por archivos en varios procesos de `pytest` (cada uno usa su propia carpeta de datos temporal) y con `npx vitest run --shard=1/2`.

Arrancar `server.py` usa los datos reales de `data/`, `logs/` y `API/`. Para probar sin tocarlos, apunta `PORTFOLIO_DATA_DIR`, `PORTFOLIO_LOGS_DIR` y `PORTFOLIO_API_DIR` a otra carpeta.

## Estructura

```
python/              raíz de importación (`from core.db import …`)
  server.py          crea la app Flask, registra blueprints y sirve estáticos
  vigilante.py       proceso aparte: avisa por Telegram si algo no responde
  core/              infraestructura, seguridad, cálculo puro y servicios de wallets
    datos/           datos de serie: carteras conocidas, monedas de Satoshi, BIP39, imágenes de avisos
  stores/            acceso a SQLite/JSON y saneado, un módulo por dominio
  routes/            un blueprint por área de la API
  providers/         clientes HTTP y WebSocket externos
  admin/             portfolios, copias, planificadores, Telegram, worker
index.html           armazón de la página: menú, modales y orden de todos los scripts y CSS
html/                fragmentos de cada pantalla (cartera, finanzas, cripto, analisis, sesion)
js/                  mismas carpetas que html/, más core, ajustes, locales y vendor
css/                 base y components; components/, pages/ y themes/
img/                 iconos y capturas de la documentación de Herramientas
assets/              capturas de los README
tests/, tests-js/    pytest y vitest
perf/                scripts de medición sobre una copia de los datos, y sus resultados
tools/               utilidades, paquete de la release y actualizador del host (systemd)
docs/                guías de usuario; herramientas.md también lo lee la aplicación
config.ini           valores de fábrica documentados de todos los ajustes
data/ logs/ API/     datos, registros y claves de la instalación (fuera de git)
```

## Módulos

### Backend

| Módulo | Responsabilidad | Archivos y funciones clave | Depende de |
|---|---|---|---|
| Arranque | App, blueprints, estáticos, tareas al iniciar | `server.py` (`serveIndex`, `serveStatic`) | todos |
| Seguridad HTTP | CSRF, tope de cuerpo, límite de escrituras, sesión, cabeceras, gzip | `core/seguridad_app.py` (`instalar`), `sesion.py`, `csp.py`, `rate_limit.py` | `tls`, `settings` |
| Acceso | Login, alta inicial, 2FA por Telegram | `routes/auth.py`, `core/alta_inicial.py`, `core/dos_factores.py` | `secret_store`, `telegram_notifier` |
| Base de datos | Conexión por hilo, esquema y migraciones | `core/db.py` (`getDb`, `useDbPath`, `openDbAt`, `transaction`, `_migracion`) | `centimos`, `bloqueo` |
| Configuración | Catálogo de ajustes y rutas | `core/settings.py` (`CATALOGO`), `config_ini.py`, `paths.py` | — |
| Utilidades | Errores, validación, escritura atómica, bloqueos entre procesos | `core/errors.py`, `validation.py`, `escritura.py`, `bloqueo.py`, `reclamo.py` | — |
| Dinero | Texto ↔ `Decimal` ↔ céntimos | `core/dinero.py`, `core/centimos.py` | — |
| Posición de cartera | Participaciones vivas, coste y rendimiento | `core/posicion.py`, `stores/eventos_posicion.py`, `rendimiento_activo.py`, `resumen_activo.py` (`resumir`) | `dinero`, `fx_historico` |
| Fiscal | FIFO, normativa, canjes, informe de la Renta | `core/fifo.py`, `fiscal_es.py`, `canjes.py`, `informe_renta.py`, `stores/ventas_fifo.py` (`calcularTodo`), `ventas_store.py` | `dinero`, `db` |
| Activos | Fichas y operaciones | `routes/activos.py`, `stores/asset_store.py`, `asset_utils.py`; el resto de tablas de inversión, en `stores/app_data.py` | posición, mercado |
| Mercado | Cotizaciones, series, fundamentales, noticias | `stores/market_data.py` (`fetchAssetQuote`), `routes/market.py`, `market_pulse.py`, `grafico_activo.py` | `providers/` |
| Histórico | Snapshots, rentabilidad, wrapped | `routes/snapshots.py` (`guardarSnapshot`), `stores/valoracion.py` (`valorarPortfolio`), `core/rentabilidad.py`, `stores/historico_*.py`, `wrapped_inversiones.py` | posición, mercado |
| Finanzas personales | Gastos, ingresos, cuentas, ahorro | `stores/gastos_store.py`, `ingresos_store.py`, `cuentas_store.py`, `cuentas_historico.py`, `categorias_store.py` | `centimos`, `revisiones` |
| Deudas y patrimonio | Hipotecas, financiaciones, microcréditos, neto | `core/amortizacion.py`, `hipotecas.py`, `financiaciones.py`, `microcreditos.py`, `patrimonio.py` y su `stores/*_store.py`; `stores/deudas_mensualidades.py` | cuentas, inversión |
| Wallets | Lectura on-chain, vigilancia, importación | `routes/wallets.py`, `core/wallets_*.py`, `core/cripto_direcciones.py` (`REDES`), `stores/wallets_store.py`, `providers/blockchain_clients.py` | mercado, Telegram |
| Alertas | Alertas de precio y reglas | `stores/alertas_store.py`, `reglas_alerta_store.py`, `reglas_alerta_motor.py` | mercado, Telegram |
| Portfolios y copias | Índice de carteras, copias, integridad | `admin/portfolios_manager.py`, `admin/backup_manager.py`, `routes/backup.py`, `core/exportables.py` | `db` |
| Tareas de fondo | Copias, snapshots, avisos, bot | `admin/worker.py`, `snapshot_scheduler.py`, `avisos_scheduler.py`, `telegram_listener.py`, `telegram_comandos.py` | rutas y stores |
| HTTPS | Gobierna Caddy por su API de admin | `core/tls.py`, `tls_aparatos.py`, `tls_bloqueos.py`, `tls_gestion.py`, `routes/tls.py` | — |
| Atajo de iOS | Alta de movimientos sin sesión | `routes/movimientos.py`, `routes/atajo.py`, `core/red_local.py`, `firma_hmac.py`, `atajo*.py`, `stores/movimientos_store.py` | gastos, ingresos |

### Frontend

| Módulo | Responsabilidad | Archivos y funciones clave |
|---|---|---|
| Núcleo | Arranque, navegación, ajustes globales | `js/core/app-core.js` (`loadPage`, `_PAGE_DIRS`, `_MODULE_PAGES`, `loadGlobalSettings`) |
| Red | CSRF, errores, reintentos, caché de lecturas | `js/core/csrf.js`, `api.js` (`Api`), `cache-api.js` (`RUTAS_CACHEABLES`), `cache-paginas.js` |
| Compartido | DOM, importes, tablas, idioma, PDF, gráficos | `js/core/dom.js`, `shared-utils.js`, `tablas.js`, `i18n.js`, `informes.js`, `grafico-escala.js` |
| Activos | Barra lateral, ficha, vista general | `js/cartera/assets.js` y `assets-*.js`, `activos-pagina.js` |
| Paneles | Tableros con widgets | `js/cartera/paneles.js` y `paneles-*.js` |
| Finanzas | Una pantalla por archivo | `js/finanzas/` (`gastos.js`, `ingresos.js` y `cuentas*.js` son los mayores) |
| Cripto | Operaciones, transacciones, wallets | `js/cripto/`; `operaciones.js` sirve también a Operaciones de bolsa |
| Análisis | Métricas, herramientas, seguimiento, mapas | `js/analisis/metricas*.js`, `herramientas*.js`, `seguimiento*.js`, `heatmap.js` |
| Ajustes | Overlay de ajustes por paneles | `js/ajustes/ajustes.js` y `ajustes-*.js` |

Dos nombres engañan: la página «Fundamentales» es `noticias-activos.js` y la página «Técnicos» es `fundamentales.js`.

## Flujos principales

**1. Abrir una pantalla**
1. `server.py` (`serveIndex`) entrega `index.html` con el nonce de la CSP, la versión y un `?v=` por archivo (`core/estaticos.py`).
2. `app-core.js` carga los ajustes, pinta la barra lateral y llama a `loadPage`.
3. `loadPage` guarda lo pendiente (`flushPendingPageChanges`), pide el fragmento de `html/` y ejecuta su `init…Logic`.
4. La pantalla pide datos a `/api/…`. Los filtros de `seguridad_app.py` actúan antes que el blueprint.

**2. Actualizar la cotización de un activo**
1. `POST /api/activos/<id>/refresh-market-data` en `routes/activos.py`.
2. `market_data.fetchAssetQuote`: caché → proveedor del activo → cadena de respaldo; salta los pausados o en reposo.
3. Convierte a la divisa del activo y guarda con `asset_store.updateAssetQuote`.
4. La ficha vuelve con las cifras de `resumen_activo`; `buildOverviewRow` (`assets-resumen.js`) solo las lee.

**3. Guardar una venta y calcular el IRPF**
1. `js/finanzas/ventas.js` envía el año entero a `POST /api/ventas/<year>`.
2. `ventas_store.validarParaGuardar` y `writeVentasYear`, con control de revisión.
3. `ventas_fifo.calcularTodo` rehace todos los ejercicios: `core/fifo.py` reparte lotes y `core/fiscal_es.py` aplica la normativa.
4. Los informes CSV y HTML salen del mismo cálculo (`core/informe_renta.py`).

**4. Guardar un punto del histórico**
1. `admin/snapshot_scheduler.py` despierta en cada hueco; el navegador también puede pedirlo (`POST /api/portfolio/snapshot`).
2. `reservarBucket` evita puntos duplicados entre procesos.
3. `valorarPortfolio` refresca precios y suma en euros. Si la valoración está incompleta no se guarda nada.
4. `guardarSnapshot` escribe `portfolio_snapshots` y `asset_snapshots`, base de Métricas, rentabilidad y wrapped.

**5. Apuntar un gasto desde el iPhone**
1. `POST /api/movimiento` en `routes/movimientos.py`: filtro de red, token de dispositivo y firma HMAC.
2. `movimientos_store.crearMovimiento` escribe en `gastos_rows` o `ingresos_rows`. Con otro portfolio usa `openDbAt`.
3. Si la web tenía ese año abierto, su siguiente guardado recibe un 409 y fusiona con `js/core/fusion-anual.js`.

**6. Vigilar wallets y avisar**
1. `avisos_scheduler.py` recorre los portfolios con `useDbPath`.
2. `VigilanteWallets` (`core/wallets_vigilancia.py`) lee la red con `providers/blockchain_clients.py`.
3. `core/wallets_avisos.py` decide qué avisa y `telegram_notifier.notificar` lo envía según la categoría.

## Datos y configuración

| Qué | Dónde | Formato |
|---|---|---|
| Datos de cada portfolio | `data/portfolios/<id>.db` | SQLite (WAL), 57 tablas, esquema 44 en `PRAGMA user_version` |
| Índice y portfolio activo | `data/portfolios.json` | JSON |
| Ajustes globales y por portfolio | `data/JSON/ajustes.json`, `prefs_<id>.json` | JSON, saneado en `stores/ajustes_store.py` |
| Cuenta y 2FA | `data/auth.dat`, `data/dos_factores.dat` | cifrado |
| Copias | `data/backups/`; previas a migrar en `auto/`, a restaurar en `data/pre_restore/` | ZIP y `.db` |
| Borrados recuperables | `data/deleted/` | archivos movidos |
| Estado de HTTPS y del Atajo | `data/tls/`, `data/atajo/` | JSON |
| Coordinación entre procesos | `data/tmp/` | bloqueos, latidos, señales |
| Claves de API | `API/*.key` | cifradas con `SECRET_KEY` (`core/secret_store.py`) |
| Wallets | `API/portfolios/<id>/` | propias cifradas, ajenas en JSON |
| Preferencias de vista | `localStorage` del navegador | viajan en el ZIP como `ui.json` |

- **Importes:** en columnas `*_cent` (entero). La columna de texto original conserva lo que no se pudo convertir. Precios y cantidades siguen como texto; los snapshots, como `REAL`.
- **Cachés que se pueden borrar:** tablas `fx_rates` y `benchmark_prices`. Los snapshots no se pueden reconstruir.
- **Ajustes operativos:** se resuelven como variable de entorno → `config.ini` → defecto de `core/settings.py`. En una instalación se cambian en `.env`; `config.ini` se sustituye al actualizar.
- **Variables:** están todas en `.env.example`. Imprescindible: `SECRET_KEY`. Habituales: `PORT`, `PROXY_FIX_HOPS`, `CADDY_HTTPS_PORT`, `PUID`/`PGID`, `PORTFOLIO_TAREAS_EN_WEB`, `PORTFOLIO_*_DIR` y las claves de proveedores.

## Dependencias externas

| Dependencia | Uso |
|---|---|
| Flask, Werkzeug, gunicorn | servidor web |
| cryptography | cifrado de claves y credenciales; certificados |
| python-dotenv | carga de `.env` |
| Caddy | proxy de entrada y TLS en Docker |
| Chart.js, html2canvas-pro, jsPDF | gráficos e informes PDF, servidos desde `js/vendor/` |
| Finnhub, EODHD, Yahoo, Alpha Vantage, TradingView | cotizaciones; TradingView también noticias, macro y fundamentales |
| Binance Futures, alternative.me | derivados y Fear & Greed |
| Esplora, Etherscan, NodeReal, Solana RPC, XRPL | lectura de wallets |
| Telegram Bot API | avisos, comandos y códigos de 2FA |
| GitHub | comprobar si hay versión nueva |

## Dónde tocar

| Si quieres cambiar… | Ve a |
|---|---|
| Una pantalla existente | `js/<área>/<pantalla>.js`, `html/<área>/` y `css/pages/` |
| Añadir una pantalla | fragmento en `html/`; botón, script y CSS en `index.html`; `_PAGE_DIRS`, `_MODULE_PAGES` y `loadPage` en `app-core.js`; textos en `js/locales/` |
| Añadir un endpoint | `routes/<área>.py` y su store. Un blueprint nuevo se registra en `server.py`. Si es una lectura cacheable, `RUTAS_CACHEABLES` |
| Una tabla o columna | `core/db.py`: `_SCHEMA`, `ESQUEMA_VERSION` y un paso `@_migracion(N)`; después el store |
| Un ajuste de `config.ini` | `CATALOGO` en `core/settings.py`, `config.ini` y `.env.example` |
| Una preferencia de usuario | `_GLOBAL_DEFAULTS` o `_PORTFOLIO_DEFAULTS` en `stores/ajustes_store.py`, `routes/ajustes.py` y `js/ajustes/` |
| Participaciones, coste o rendimiento | `stores/resumen_activo.py`; por debajo, `core/posicion.py` y `stores/eventos_posicion.py` |
| Qué cuenta como compra o venta fiscal | `stores/ventas_fifo.py` |
| Tramos del IRPF o regla de los dos meses | `core/fiscal_es.py` (`_ESCALAS_POR_ANIO`, `ventanaAntiaplicacion`) |
| El informe de la Renta | `core/informe_renta.py` |
| TWR, XIRR, drawdown | `core/rentabilidad.py` |
| Un proveedor de cotizaciones | cliente en `providers/`; `_FETCHERS` en `stores/market_data.py`; `ALLOWED_MARKET_PROVIDERS` en `asset_utils.py`; `providers/estado.py`; `core/proveedores_pausados.py`; `fundamentales_proveedor.py` |
| Una red de wallets | `REDES` en `core/cripto_direcciones.py` y un lector en `blockchain_clients.py` (`lectorPara`) |
| Gastos o ingresos | `stores/gastos_store.py` o `ingresos_store.py`; `js/finanzas/gastos.js` o `ingresos.js` |
| Lo que pasa al cambiar de año | `conAnioEnCurso` en `core/validation.py` (selectores) y `js/core/anio-nuevo.js` (hereda mensualidades y recurrentes) |
| Saldos de las cuentas | `stores/cuentas_store.py`; su evolución, `cuentas_historico.py` |
| Cuotas de deudas en Mensualidades | `stores/deudas_mensualidades.py` |
| Unir conceptos parecidos | `js/core/conceptos.js` |
| Popups de Vista patrimonio | `js/finanzas/vista-patrimonio-popup.js` (`VP_POPUPS`) |
| Un tipo de regla de alerta | `stores/reglas_alerta_store.py` (`TipoRegla`) y `reglas_alerta_motor.py` |
| Una categoría de aviso de Telegram | `CATEGORIAS_AVISO` y `PRESENTACION_AVISO` en `core/telegram_notifier.py`; su imagen, con `tools/generar_imagenes_avisos.py` |
| Un comando del bot | `COMANDOS` en `admin/telegram_comandos.py` |
| Una herramienta de cálculo | `html/analisis/herramientas.html`, un `js/analisis/herramientas-*.js`, y su apartado y captura en `docs/herramientas.md` |
| Una exportación a CSV | `EXPORTABLES` en `stores/exportar_store.py` y la opción del selector en `index.html` (la usa `js/ajustes/ajustes-exportar-csv.js`) |
| Copias y restauración | `routes/backup.py`, `admin/backup_manager.py`, `core/exportables.py` |
| Qué rutas exigen sesión | `PUBLIC_ENDPOINTS` y `ATAJO_ENDPOINTS` en `core/seguridad_app.py` |
| Colores de un tema | `css/themes/` (`noche-clara.css` es el tema por defecto) |
| Publicar una versión | `python/core/version.py`, `pyproject.toml`, `package.json`, `CHANGELOG.md` y la insignia de `README.md` y `README.en.md`; pasos en `DOCUMENTACION.md` |

## Reglas y trampas

**Backend**
- Código, comentarios y commits en español. `camelCase` en funciones y variables, `snake_case` en archivos Python y `kebab-case` en los del frontend. Los comentarios explican el porqué.
- No uses `ruff format`: deshace la alineación en columnas. Prettier sí es obligatorio en `js/` y `css/`.
- El dinero va en `Decimal` y se convierte solo con `core/dinero.py`. `tests/test_frontera_dinero.py` falla si aparece `float()` donde no debe.
- Ninguna prueba importa `server`: al importarse inicializa los portfolios reales. Usa `crearApp` y `clienteAutenticado` de `tests/conftest.py`.
- Las rutas de archivos salen de `core/paths.py`; los archivos se escriben con `core/escritura.py`.
- La web tiene varios procesos: un `threading.Lock` no basta. Usa `core/bloqueo.py` o `core/reclamo.py`.
- Para trabajar con otro portfolio usa `useDbPath` u `openDbAt`. `setActiveDbPath` cambia el de todo el proceso.
- Las migraciones solo van hacia delante y son idempotentes. Antes de migrar se guarda una copia automática.
- La tabla `intereses` es antigua: `readInteresesFile` pasa sus filas a `intereses_v2` y la vacía. Los datos actuales están en la segunda.
- Hay dos FIFO a propósito: el fiscal (`core/fifo.py`) deja en incidencia una venta sin saldo; el de posición (`core/posicion.py`) consume lo que haya. `tests/test_posicion_contrato_fiscal.py` fija la relación.
- El coste fiscal se calcula siempre sobre todo el histórico, nunca sobre un año suelto.
- Los guardados que sustituyen un año, una ficha o una lista entera llevan `revision` (`stores/revisiones.py`). Si no coincide, 409.
- Las capas no son estrictas: `core/wallets_*.py` importa `stores/` y `providers/`, y `admin/` importa `routes/`. Algunos imports van dentro de funciones para evitar ciclos.
- El HTTPS se activa cargando configuración en Caddy, no en gunicorn, que lee el certificado al arrancar. No se monta el socket de Docker porque equivale a root en el host.
- La aplicación no se actualiza sola: deja una señal en `data/tmp/` y la recoge `tools/actualizador/` en el host.

**Frontend**
- No hay módulos: todos los scripts comparten el ámbito global. Un nombre no puede declararse en dos archivos y todo `js/` debe cargarse desde `index.html` (`tests-js/globales.test.js`).
- El orden de los scripts importa: `csrf.js` va el primero y `api.js` antes que el resto. Los `archivo-*.js` son trozos de `archivo.js` y van detrás.
- El orden de los CSS en `index.html` es el de la cascada.
- Escapa con `escapeHtml` todo dato del usuario que vaya a `innerHTML`.
- La CSP solo admite el script en línea que lleva nonce. No añadas otros ni uses CDN.
- Usa `calc(N * var(--vh))` y `var(--vw)`, no `vh` ni `vw` directos: la interfaz aplica `zoom` en pantallas grandes.
- El español es el idioma de respaldo: los textos nuevos van en `js/locales/es.js` y `en.js`.

**Deben cambiar juntos**
- La versión, en los cuatro archivos de «Publicar una versión» (`tests/test_version.py`).
- `core/settings.py` y `config.ini`, incluidos los valores por defecto (`tests/test_settings.py`).
- Las pestañas de Herramientas y `docs/herramientas.md`, en el mismo orden y con captura (`tests/test_documentacion_herramientas.py`).
- La lectura de importes en `core/dinero.py` y `js/core/shared-utils.js` (`tests-js/importes-casos.json`).
- Los `.in` y sus `requirements*.txt`, que se generan con `pip-compile` y llevan hashes.
- Las cifras de posición y `tests/datos/resumen_golden.json`, solo si el cambio es deliberado: `python tests/test_resumen_golden.py`.
- Un cambio de esquema, la línea «Esquema de base de datos» del `CHANGELOG.md` y el apartado «Esquema de la base» de `DOCUMENTACION.md`.
- `README.md` y `README.en.md`, y `DOCUMENTACION.md` y `DOCUMENTATION.en.md`: cada par cuenta lo mismo en los dos idiomas.

## Sin aclarar

- Si `PAGE_HTML_VERSION` (`app-core.js`) sigue siendo necesario: los fragmentos ya solo se guardan en memoria durante la vida de la pestaña.
- El despliegue con Docker, Caddy y el actualizador del host se ha leído, pero no ejecutado.
