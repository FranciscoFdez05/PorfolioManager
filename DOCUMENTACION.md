# Documentación

Referencia completa de PorfolioManager: instalación, configuración, operación, seguridad y desarrollo. Para una visión general del proyecto, consulta el [README](README.md); para las novedades de cada versión, el [CHANGELOG](CHANGELOG.md). También [en inglés](DOCUMENTATION.en.md).

## Índice

| Empezar | Uso | Operación |
|---|---|---|
| [Características](#características) | [Ventas y fiscalidad (España)](#ventas-y-fiscalidad-españa) | [Configuración](#configuración) |
| [Instalación con Docker](#quick-start--docker-recomendado) | [Rentabilidad y riesgo](#rentabilidad-riesgo-y-comparación-con-índices) | [Actualizar](#actualizar) |
| [Instalación sin Docker](#quick-start--sin-docker) | [Efecto activo y efecto divisa](#efecto-activo-y-efecto-divisa) | [Base de datos y backups](#base-de-datos-y-backups) |
| [Claves API](#claves-api-opcional) | [Histórico del portfolio](#histórico-del-portfolio) | [Seguridad](#seguridad) |
| [Atajo de iOS](#atajo-de-ios--apuntar-gastos-desde-el-móvil) | [Telegram](#telegram-avisos-alertas-de-precio-y-comandos) | [Desarrollo](#desarrollo) |
| [Pantallas de la aplicación](#pantallas-de-la-aplicación) | [Rutas de la API](#rutas-de-la-api) | [Todos los ajustes](#todos-los-ajustes) |

---

## Características

- **Vista inversiones** — resumen del portfolio con tabla de activos y métricas clave
- **Vista patrimonio** — resumen del dinero: patrimonio neto, ingresos, gastos, balance y tasa de ahorro por mes, gráficos circulares de gastos, ingresos, activos y deudas, y próximos cobros y pagos
- **Activos** — ficha por activo: compras/aportes, precio medio, rendimiento y, en los activos en divisa extranjera, el desglose entre **efecto activo** y **efecto divisa**
- **Planes de inversión** — un plan con nombre agrupa los activos que se piensan comprar y las operaciones con las que se va a hacer, vinculando operaciones spot abiertas o creando nuevas; la tabla dice qué parte de cada activo está ya invertida y la gráfica cuánto del plan está realizado. Los planes se archivan sin borrarse. Aparte, la ficha de cada activo conserva su pestaña de planes de precio (a qué precio entrar, a qué precio recoger el beneficio y con cuánto capital)
- **Gastos & Ingresos** — gastos por categoría, ingresos puntuales, **ingresos recurrentes** con pagas extra (añadidos puntuales en un mes, sumados a ese mes) y calendario de cobros, y **mensualidades** (suscripciones) con día de cobro propio por mes y un calendario del año que dice qué se cobró cada día; un **calendario del dinero** junta gastos, ingresos y mensualidades día a día, con chips para elegir qué se ve
- **Finanzas** — cuenta remunerada, dividendos, renta fija, bonos y ventas
- **Ventas con FIFO fiscal español** — lotes, regla de los dos meses y escala del ahorro calculados en el servidor, con **informe anual de la Renta** en CSV y en HTML imprimible ([detalle](#ventas-y-fiscalidad-españa))
- **Cripto** — stablecoins, operaciones, transacciones y conversiones
- **Earn / Staking / Trading** — módulos adicionales para rendimientos cripto
- **Métricas** — KPIs y gráficos interactivos, con **TWR, XIRR, máximo drawdown y volatilidad**, y comparación de la evolución contra un índice ([detalle](#rentabilidad-riesgo-y-comparación-con-índices))
- **Histórico automático** — el servidor guarda los puntos de evolución en segundo plano, sin depender de que haya una pestaña abierta
- **Herramientas** — calculadoras agrupadas por lo que contestan: proyección (interés compuesto, regla del 72, independencia financiera, desacumulación, Monte Carlo y rentabilidad real tras impuestos e inflación), rendimiento (rentabilidad, CAGR, dividendo), cartera (**precio medio** con tus compras reales, **rebalanceo** por tipo de activo, tamaño de posición por riesgo, recuperar una caída y DCA frente a aportación única con precios históricos), **fiscalidad** (simular una venta antes de hacerla, compensar pérdidas, previsión del IRPF del ahorro y doble imposición) y mercado (ratios, incluido el de cualquier pareja de tickers frente a su historia, comparador de divisas y **equivalencias** entre divisas y activos). Ampliables dejando un fichero en una carpeta ([guía](docs/herramientas-extra.md))
- **Telegram** — avisos de copias de seguridad, alertas de precio por activo, proveedores, seguridad y estado del servidor; comandos para consultarlo desde el móvil (`/estado`, `/cartera`, `/backup`…) y un vigilante que avisa si la aplicación deja de responder ([detalle](#telegram-avisos-alertas-de-precio-y-comandos))
- **Ajustes** — claves API, caducidad de cotizaciones, backup/restauración, tipos de cambio históricos y tema
- **Atajo de iOS** — alta rápida de gastos e ingresos desde el Centro de Control, restringida a la LAN y a WireGuard ([guía](docs/atajo-ios.md))
- **Cualquier pantalla** — se amplía sola en monitores de 27" y 4K, el lateral pasa a ser un cajón en tablet y móvil, y las tablas parten sus cabeceras para caber en un iPad

Las cotizaciones se obtienen opcionalmente vía **TradingView** y **Yahoo Finance**, que no piden clave, o **Finnhub**, **EODHD** y **Alpha Vantage**, que sí.

---

## Pantallas de la aplicación

| Dónde | Qué haces ahí |
| --- | --- |
| Ficha de un activo › **Gráfico** | Desplegable con cuatro vistas: **Compras / ventas** (precio o rendimiento de tu posición, con tus operaciones marcadas), **Comparativa anual** (rentabilidad de cada año en barras), **Comparativa índices** (S&P 500, Nasdaq 100...) y **Estacionales** |
| Ficha de un activo › **Mercado** | Capitalización, suministro, FDV y volumen; futuros (interés abierto, financiación) en cripto; tendencia y fundamentales en el resto |
| **Activos › Fundamentales** | Tabla de tus activos con el mismo formato que Técnicos: último trimestre frente al consenso (sorpresa en BPA y ventas), próximos resultados, crecimiento interanual, precio objetivo de los analistas y próximo ex-dividendo; cada fila se despliega con resultados, estimaciones, dividendos y los últimos titulares en el idioma de la app (pulsa uno para ver su resumen). Tres vistas más: todas las noticias juntas, un calendario mensual con fechas de resultados, ex-dividendo y pago de dividendo de los activos que tienes, y **Macro**, un calendario económico como el de Investing (IPC, PIB, empleo, tipos de interés...) con importancia, dato real, previsión y anterior, filtrable por día o semana, importancia y país. Datos de TradingView, sin clave |
| **Activos › Técnicos** | Screener de tus activos: rating técnico, ratios (PER, P/VC, BPA, ROE...) y, por fila, medias móviles, osciladores, pivotes y rendimiento. Cada activo usa su propio proveedor de mercado (TradingView por defecto): si el scanner de TradingView no tiene el ticker, o el activo cotiza con Yahoo Finance, el técnico se calcula con las velas diarias de ese proveedor; los proveedores sin estos datos (Finnhub, EODHD, Alpha Vantage) muestran «Sin datos en (proveedor)» |
| **Mis finanzas › Cuentas / Cuenta remunerada** y **Mi dinero › Movimientos** | Saldo e histórico de cada cuenta, transferencias e intereses cobrados. **Paso a paso** sigue el saldo movimiento a movimiento |
| **Mis finanzas › Hipotecas / Compras financiadas** | Cuadro de amortización y métricas de cada hipoteca (fija o variable con revisiones de Euríbor y amortizaciones anticipadas) y tus compras a plazos (se cobran cada mes como mensualidades etiquetadas desde la cuenta que elijas, con pagos anticipados y calendario de cuotas) |
| **Mi dinero › Patrimonio** | Patrimonio neto: inversiones, cuentas y renta fija sin vencer menos hipotecas, compras financiadas y microcréditos, con el desglose de cada lado |
| **Mis finanzas › Hipotecas › Simular amortización** | Compara una hipoteca con un pago anticipado hipotético, acortando el plazo o bajando la cuota, sin guardar nada |
| **Mi dinero › Calendario › Vencimientos** | Vencimientos de tu renta fija y bonos en el calendario, junto a gastos, ingresos y pagos recurrentes |
| **Vista general › Vista patrimonio** | Tu dinero de un vistazo: patrimonio neto, tasa de ahorro, gráficos de gastos e ingresos y próximos pagos. Pulsa una porción, en la página o en su ventana, para ver solo sus apuntes, y **Otras** para desglosarla. Las distintas formas de escribir un concepto se unen |
| **··· › Wrapped del año** | El resumen de tu año, cada 20 de diciembre: mejores y peores inversiones, o ingresos, gastos y en qué se fue el dinero |
| **Métricas › Dividendos** | Dividendos por activo, por dinero cobrado o por rendimiento sobre lo invertido |
| **Dividendos › Ingresos pasivos** | Dividendos de los últimos 12 meses, media mensual y rentabilidad sobre coste por activo y global |
| **Dividendos › Reinvertir** | Un dividendo se puede marcar como reinvertido: añade a la ficha del activo una compra «Reinvertido» que cuenta en la posición y en el FIFO |
| Ficha del activo **···** › **Registrar fusión o canje** | Apunta a mano una fusión o un canje de valores. En el régimen neutral (art. 81 LIS) los títulos recibidos conservan el coste y la fecha de adquisición de cada lote entregado: la compensación en dinero rebaja ese coste, y los picos liquidados en efectivo cuentan como una venta. En el régimen general tributa como una permuta a valor de mercado. Antes de guardar se previsualizan los lotes, y el canje sale en la posición, en Ventas y en el informe anual |
| **Ajustes › Datos › Exportar a CSV** | Descarga gastos, ingresos, dividendos, operaciones y cuentas en CSV listo para Excel |
| **Herramientas › Guía completa** | Qué hace cada herramienta, con ejemplo y captura. Cada una tiene además su botón **Documentación** |
| **Herramientas › Proyección** | Interés compuesto, independencia financiera (cuánto necesitas y cuándo llegas), cuánto dura un capital retirando cada año, Monte Carlo con la volatilidad de tu cartera y rentabilidad real tras impuestos e inflación |
| **Herramientas › Cartera / Mercado** | Simular una compra (unidades que salen por lo invertido, precio medio nuevo, posición y peso en la cartera, en automático desde tus posiciones o todo a mano), tamaño de posición por riesgo, cuánto hay que subir para recuperar una caída, DCA frente a invertir todo de golpe con precios históricos reales, el ratio entre dos activos cualesquiera frente a su historia, un comparador que solapa en un gráfico de dos a ocho activos (de tu cartera o buscados por ticker con cualquiera de las APIs) con su rentabilidad, volatilidad, caída máxima y correlación, y una tabla de equivalencias: escribes una cantidad de cualquier divisa, acción, ETF, cripto o metal y ves cuánto vale en todos los demás, con el rendimiento de cada uno en un gráfico |
| **Herramientas › Fiscal** | Simular una venta, ver qué posiciones en pérdidas vender para rebajar el IRPF del año (y cuándo recomprar), prever la cuota del ahorro con ventas, dividendos e intereses, y calcular la doble imposición de un dividendo extranjero |
| **Herramientas › Propias** | Crear tus propias calculadoras desde la página, sin código: campos de entrada y resultados calculados con fórmulas como `gastoAnual / (tasa / 100)`. Comunes a todos los portfolios y dentro de las copias de seguridad |
| **Mis finanzas › Microcréditos** | Préstamos pequeños y de corta duración, con pago único (importe más comisión) o en cuotas mensuales: coste, TAE equivalente, vencimientos con aviso de los vencidos y calendario en los de cuotas |
| **Cripto › Transacciones › ··· › Wallets enlazadas** | Importar los movimientos de tus wallets desde la blockchain (nunca pegues claves privadas ni frases semilla) |
| **Cripto › Seguimiento** | Agrupar wallets propias o ajenas, ver su historial, UTXOs y tokens, y recibir avisos por Telegram |

Cada pantalla, paso a paso, en la [guía de uso](docs/guia-de-uso.md). Las calculadoras, en la [guía de las herramientas](docs/herramientas.md).

### Preferencias de Ajustes

Se guardan en `data/JSON/` y viajan en las copias. No tienen variable de entorno.

| Dónde | Ajuste | De fábrica |
|---|---|---|
| Apariencia | Idioma | Español |
| Apariencia | Formato de números · Formato de fecha | `1.234,56` · `DD/MM/AAAA` |
| Seguridad | Cierre por inactividad | No cerrar |
| Portfolio | Moneda base | EUR |
| Portfolio | Decimales en precios | 4 en cripto, 2 en el resto |
| Automatización | Actualización de precios | Apagada (a mano) |
| Automatización | Umbral de cotizaciones | 24 h |
| Automatización | Evolución del portfolio | Un punto cada 60 min, solo el portfolio activo |
| Automatización | Solo horario de mercado | Apagado |
| Avisos | Cada tipo de aviso | Encendidos, salvo inicio de sesión, resumen diario y envío del fichero de las copias |
| Datos | Auto-backup | Apagado |
| Datos | Límite de backups | Sin límite |
| Datos | Incluir las claves de API en las copias | Apagado |

---

## Quick start — Docker (recomendado)

**Requisitos:** Docker + Docker Compose.

```bash
git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
./docker-setup
```

`docker-setup` deja el stack listo en un solo paso: comprueba Docker, crea `.env` a partir de `.env.example` si no existe, genera la `SECRET_KEY`, pide usuario y contraseña la primera vez (guarda el hash, nunca la contraseña), pregunta el puerto y lanza `docker compose up -d --build`. Solo imprime la URL cuando el healthcheck confirma que la aplicación está lista. Puedes pasarle argumentos extra de `docker compose up`, por ejemplo `./docker-setup --force-recreate`.

### Primera cuenta: terminal o web

Si no hay cuenta (ni `data/auth.dat` ni `LOGIN_PASSWORD_HASH`), `docker-setup` pregunta:

```
1) Desde la web
2) Desde esta terminal
3) Cerrar
```

Cualquier otra respuesta vuelve a preguntar. En la terminal, si las contraseñas no coinciden, están vacías o no llegan al mínimo, se vuelve a pedir la contraseña sin salir del script.

Con la opción web (y siempre que se arranque sin terminal o con `docker compose up` a pelo) la aplicación arranca sin cuenta y genera un código de un solo uso en `data/tmp/alta-inicial.txt`, que también escribe en el log. `docker-setup` lo muestra al terminar junto a la dirección `http://<IP>:<PUERTO>/setup`. En esa página se introducen el código, el usuario y la contraseña; un error vuelve a mostrar el formulario con lo escrito. El código es lo que demuestra que quien crea la cuenta tiene acceso al servidor: los intentos fallidos cuentan para el mismo bloqueo por IP que el login, y en cuanto existe la cuenta el código se borra y `/setup` deja de atender. Un `auth.dat` que no se puede leer (por ejemplo, tras cambiar la `SECRET_KEY`) no abre el alta.

Si no tienes acceso a la salida de `docker-setup`: `docker compose logs porfoliomanager | grep setup`.

Ejecuta el script con tu usuario normal, **sin `sudo`**. Si Docker exige permisos,
añade una vez tu usuario al grupo `docker` con `sudo usermod -aG docker "$USER"`
y vuelve a iniciar sesión.

No hace falta tener Python instalado en el servidor: si no lo encuentra, usa la propia imagen base para generar la clave y el hash.

| Acceso | URL |
|---|---|
| Misma máquina | `http://localhost:5080` |
| Red local | `http://<IP_DEL_SERVIDOR>:5080` |

El contenedor publica el puerto en todas las interfaces del host, así que cualquier dispositivo de la misma red llega poniendo la IP del servidor y el puerto. Si no responde desde otro equipo, casi siempre es el firewall del host: hay que abrir ese puerto (por ejemplo `sudo ufw allow 5080/tcp`).

> **Eso es HTTP plano.** La contraseña del login y la cookie de sesión viajan en claro por la red, así que cualquiera con acceso a la misma wifi puede leerlas. Para la máquina local da igual; en cuanto entres desde el móvil o desde otro equipo, activa [HTTPS](#https) desde Ajustes › Seguridad › HTTPS — emites el certificado, lo instalas en el aparato y lo enciendes; el HTTPS va en su propio puerto (5443) y el de siempre sigue en claro.

El puerto por defecto es `5080`. `docker-setup` lo pregunta en cada arranque —Enter deja el que ya hay— y guarda en `.env` el que elijas, así que también puedes ponerlo ahí a mano (ver [Configuración](#configuración)). El valor de partida se resuelve con la misma capa que usa la aplicación —`.env`, luego `config.ini`, luego el defecto— y se exporta antes de levantar el stack, de modo que `docker-compose.yml`, `entrypoint.sh` y el healthcheck no puedan desincronizarse. `docker-update.sh` respeta lo que haya en `.env`, para que actualizar no te cambie el puerto.

```bash
# Ver logs en tiempo real
docker logs -f PorfolioManager

# Tareas de fondo (copias, snapshots, Telegram y alertas)
docker logs -f PorfolioManager-worker

# Parar
docker compose down
```

### Servicios del stack

| Servicio | Contenedor | Qué hace |
|---|---|---|
| `porfoliomanager` | `PorfolioManager` | La web y la API, con Gunicorn |
| `worker` | `PorfolioManager-worker` | Tareas de fondo con la misma imagen: copias automáticas, snapshots, Telegram y avisos de precios, wallets y monedas de Satoshi, para que nunca ocupen los hilos de Gunicorn |
| `caddy` | `PorfolioManager-caddy` | Proxy: publica el puerto y termina el [HTTPS](#https) |
| `vigilante` | `PorfolioManager-vigilante` | Avisa por Telegram si la aplicación [no responde](#aviso-si-la-aplicación-no-responde) |

El vigilante de **actualizaciones** es otra cosa: no va en el stack, sino en el host, y se instala aparte ([tools/actualizador/](tools/actualizador/README.md)).

### Volúmenes montados

| Directorio local | Ruta en contenedor | Uso |
|---|---|---|
| `data/` | `/app/data` | Base de datos SQLite + backups |
| `logs/` | `/app/logs` | Logs en disco |
| `API/` | `/app/API` | Archivos de claves API (se escriben desde Ajustes) |

Para tenerlos en otra carpeta del host, define `PORTFOLIO_HOST_DATA_DIR`, `PORTFOLIO_HOST_LOGS_DIR` o `PORTFOLIO_HOST_API_DIR` en `.env`.

#### Permisos de los volúmenes (Linux)

En Linux un bind mount conserva **el propietario que tiene en el host**, así que
el contenedor solo puede escribir en `data/`, `logs/` y `API/` si corre con un
usuario que tenga permiso sobre ellos. Cuando no es así el síntoma despista: la
aplicación arranca, se navega y la lista de backups se ve —leer no necesita
permiso de escritura— pero **no se guarda nada**: ni las copias, ni los ajustes,
ni las claves de API.

`docker-setup` lo deja resuelto: crea los tres directorios con tu usuario y
exporta `PUID`/`PGID`, de modo que el contenedor escribe con tu uid y los
ficheros que crea siguen siendo tuyos. Si levantas el stack a mano con
`docker compose up`, el contenedor adopta el propietario de `data/`.

Para forzar otro usuario, ponlo en `.env` (`id -u` y `id -g` dan los tuyos):

```bash
PUID=1000
PGID=1000
```

Si aun así no puede escribir, el contenedor **no arranca** y dice en el log qué
directorio falla y cómo arreglarlo. La reparación habitual, desde la carpeta del
proyecto en el host:

```bash
sudo chown -R "$(id -u):$(id -g)" data logs API
```

Un aviso sobre dónde poner `data/`: tiene que estar en un **disco local**. En
una carpeta de red (NFS, SMB/Samba) o en un disco NTFS/exFAT, los bloqueos que
SQLite necesita no funcionan y la base de datos falla al escribir —o se
corrompe— aunque los permisos sean correctos.

---

## Quick start — Sin Docker

**Requisitos:** Python 3.11 o superior (CI prueba 3.11, 3.12 y 3.13).

```bash
python -m venv .venv

# macOS / Linux
source .venv/bin/activate

# Windows
.venv\Scripts\activate

pip install -r requirements.txt
python python/server.py
```

Abre `http://localhost:5080`.

---

## Configuración

Hay **dos sitios** y no dan lo mismo. Esta es la parte que más problemas da al actualizar, así que va antes que nada:

| | `config.ini` | `.env` |
|---|---|---|
| Qué es | Los **valores de fábrica** | La configuración de **esta** instalación |
| ¿Va en git? | Sí, se distribuye con el código | No, está en `.gitignore` |
| ¿Sobrevive a un `git pull`? | **No** — se actualiza con el código | Sí |
| Para qué sirve | Leerlo: documenta cada opción y su rango | Cambiar lo que quieras cambiar |

**En producción, edita `.env`.** Los 98 ajustes tienen su variable de entorno equivalente, y el comentario de cada opción en `config.ini` te dice cuál es:

```ini
; Peticiones de escritura (POST/PUT/PATCH/DELETE) que se aceptan de una misma IP
; por minuto. No es un antifraude: evita que un bucle del navegador o un cliente
; descontrolado saturen SQLite. Al superarlo se responde 429 con Retry-After.
; 0 desactiva el límite. El contador vive en memoria de cada worker, así que con
; varios workers de Gunicorn el tope real se multiplica por ese número.
; [120] · env ESCRITURAS_POR_MINUTO
escrituras_por_minuto = 120
```

Ese `· env ESCRITURAS_POR_MINUTO` es el nombre que va en `.env`:

```bash
ESCRITURAS_POR_MINUTO=240
```

Si editas `config.ini` en el servidor, el siguiente `git pull` te dará un conflicto justo en mitad de la actualización. `docker-update.sh` lo comprueba antes de empezar y te avisa en vez de dejarte a medias.

### Prioridad

```
variable de entorno  →  config.ini  →  valor por defecto del código
```

La resuelve `core/settings.py`, que además valida rangos y avisa en el log de los valores dudosos al arrancar. Un ajuste que falte en `config.ini` no rompe nada: cae al valor por defecto del código, y por eso una versión nueva puede añadir opciones sin que tengas que tocar tu configuración.

Si además de poner un ajuste en `.env` **editas** esa misma opción en `config.ini` con otro valor, se avisa: en el log al arrancar y en la terminal al lanzar `./docker-setup`. No cambia quién manda —manda el entorno—, pero deja de ser invisible que el fichero esté diciendo una cosa mientras la aplicación hace otra. Usar el `.env` sin tocar `config.ini`, que es lo recomendado aquí arriba, no avisa de nada.

Con Docker, `config.ini` va montado en el contenedor: editarlo surte efecto al reiniciarlo, sin reconstruir la imagen.

### Qué hay en cada sitio

| Sección | Para qué |
|---|---|
| `[server]` | Puerto, host, modo debug, HTTPS y proxy inverso |
| `[gunicorn]` | Workers, hilos, timeouts |
| `[registros]` | Nivel y formato del log, y si se guarda también en `logs/` |
| `[rutas]` | Dónde viven `data/`, `logs/` y `API/` (en Docker las fijan los volúmenes) |
| `[seguridad]` | CSP, límites de escritura, sesión |
| `[base_datos]` | Esperas de SQLite y cada cuánto se repite la comprobación de integridad de `/api/health` |
| `[backups]` | Timeouts de SQLite al copiar o reparar y réplica de las copias en otra carpeta (`max_copias` es obsoleto: el límite se fija en Ajustes) |
| `[atajo]` | Endpoints del Atajo de iOS y redes permitidas |
| `[mercado]` | Proveedores, caducidad de cotizaciones, peticiones en paralelo |
| `[proveedores]` | Red común a los proveedores: timeouts, reintentos, tamaño de respuesta y margen antes de avisar de un fallo |
| `[actualizacion]` | Si se comprueba en GitHub que hay versión nueva, y de qué rama |
| `[avisos]` | Cada cuánto se comprueban las alertas y espacio mínimo en disco (qué avisos llegan se elige en Ajustes) |
| `[vigilante]` | Qué vigila el proceso que avisa si la aplicación no responde, y cada cuánto |
| `[wallets]` | Servicios de lectura de cada red, límites y listas públicas de tokens |
| `[fiscal]` | Ventana de la regla de los dos meses aplicada a las criptomonedas |

Los secretos (`SECRET_KEY`, credenciales, claves de API) van **solo** en `.env` o en `API/*.key`, nunca en `config.ini`.

### Variables de `.env` que no están en `config.ini`

| Variable | Descripción | Obligatoria | Por defecto |
|---|---|---|---|
| `SECRET_KEY` | Firma las sesiones y cifra en reposo las claves de API y las credenciales | Sí | La genera `docker-setup` |
| `LOGIN_USERNAME` | Usuario inicial, solo se usa en el primer arranque | Sí | `admin` |
| `LOGIN_PASSWORD_HASH` | Hash de la contraseña inicial (lo genera `docker-setup`) | Sí | vacío |
| `FINNHUB_API_KEY`, `EODHD_API_KEYS`, `ALPHA_VANTAGE_API_KEYS` | Claves de datos de mercado; lo normal es ponerlas en **Ajustes › API** | No | vacío |
| `ETHERSCAN_API_KEY` | Clave de Etherscan v2 para leer wallets de Ethereum (BNB solo con un plan de pago de Etherscan); también se puede guardar desde la pantalla de wallets, desde **Editar** en un seguimiento o en **Ajustes › API** (es una sola: guardar otra la sustituye) | No | vacío |
| `NODEREAL_API_KEY` | Clave de NodeReal, alternativa con plan gratuito para leer wallets de BNB Smart Chain; la API de BNB se elige en **Ajustes › API** › Estado de las APIs**. También se puede guardar en **Ajustes › API** (es una sola: guardar otra la sustituye) | No | vacío |
| `TZ` | Zona horaria del contenedor (logs y backups) | No | `Europe/Madrid` |
| `PUID` / `PGID` | Usuario y grupo con los que escribe el contenedor (Linux) | No | Los fija `docker-setup` |
| `PORTFOLIO_HOST_REPLICA_DIR` | Carpeta del host, mejor en otro disco o un NAS, donde se copia y se verifica cada copia automática (ZIP íntegro e `integrity_check` de cada portfolio); si falla, avisa por Telegram. Sin Docker, `[backups] replica_dir` en `config.ini` | No | vacío (sin réplica) |

### Todos los ajustes

Los 98 ajustes de `config.ini`, tal como los define `CATALOGO` en `core/settings.py`. El rango admitido de cada uno está en el comentario de `config.ini`.


**`[server]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `host` | `0.0.0.0` | `HOST` | Interfaz en la que escucha el servidor de desarrollo. |
| `port` | `5080` | `PORT` | Puerto HTTP. Fuente de verdad del proyecto: docker-up.sh lo lee de aquí. |
| `tareas_en_web` | `true` | `PORTFOLIO_TAREAS_EN_WEB` | Si la web arranca los hilos de fondo (copias, snapshots, Telegram, avisos). En Docker los lleva el servicio worker y la web lo tiene a false. |
| `debug` | `false` | `FLASK_DEBUG` | Modo debug de Flask. Nunca en producción: expone la consola de depuración. |
| `https_activado` | `false` | `HTTPS_ENABLED` | Marca las cookies como Secure. Solo con HTTPS delante, o no habrá sesión. |
| `cookie_samesite` | `Lax` | `COOKIE_SAMESITE` | SameSite de la cookie de sesión. 'None' exige https_activado. |
| `proxy_saltos` | `0` | `PROXY_FIX_HOPS` | Proxies inversos de confianza delante. 0 = ninguno; con Caddy, 1. |
| `max_cuerpo_mb` | `5` | `MAX_CUERPO_MB` | Tamaño máximo de una petición normal, en MB. |
| `max_subida_mb` | `256` | `MAX_SUBIDA_MB` | Tamaño máximo en los endpoints de importación/restauración, en MB. |

**`[gunicorn]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `workers` | `2` | `GUNICORN_WORKERS` | Procesos worker de Gunicorn en el contenedor. |
| `threads` | `4` | `GUNICORN_THREADS` | Hilos por worker. |
| `timeout` | `120` | `GUNICORN_TIMEOUT` | Segundos antes de que Gunicorn mate un worker atascado. |
| `keep_alive` | `5` | `GUNICORN_KEEP_ALIVE` | Segundos que se mantiene abierta una conexión ociosa. |
| `max_requests` | `10000` | `GUNICORN_MAX_REQUESTS` | Peticiones tras las que un worker se recicla. 0 no los recicla nunca. |
| `max_requests_jitter` | `1000` | `GUNICORN_MAX_REQUESTS_JITTER` | Margen aleatorio sobre max_requests, para que no se reciclen todos a la vez. |
| `salud_intervalo_segundos` | `30` | `SUPERVISOR_INTERVALO` | Cada cuántos segundos el supervisor pregunta a /api/health. |
| `salud_timeout_segundos` | `10` | `SUPERVISOR_TIMEOUT` | Segundos de espera de cada comprobación antes de darla por fallida. |
| `salud_fallos_para_reiniciar` | `6` | `SUPERVISOR_FALLOS` | Comprobaciones fallidas seguidas antes de reiniciar la web. 0 desactiva el reinicio (solo se registra en el log). |
| `salud_gracia_arranque_segundos` | `300` | `SUPERVISOR_GRACIA_ARRANQUE` | Margen tras arrancar en el que los fallos no cuentan, salvo que ya haya respondido bien: la reparación de la BD al iniciar puede tardar. |

**`[registros]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `nivel` | `INFO` | `LOG_NIVEL` | Nivel mínimo que se escribe en el log. |
| `formato` | `%(asctime)s [%(levelname)s] %(name)s - %(message)s` | `LOG_FORMATO` | Formato de cada línea de log (estilo % de logging). |
| `archivo` | `true` | `LOG_ARCHIVO` | Copia el log de cada proceso (web, worker) en logs/<proceso>.log para verlo desde Ajustes. Con rotación; no sustituye a la salida estándar. |

**`[seguridad]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `max_intentos_login` | `8` | `MAX_INTENTOS_LOGIN` | Intentos fallidos por IP antes de bloquear el login. |
| `bloqueo_segundos` | `300` | `BLOQUEO_SEGUNDOS` | Duración del bloqueo tras agotar los intentos. |
| `max_ips_vigiladas` | `1000` | `MAX_IPS_VIGILADAS` | Tope del registro de intentos en memoria; evita crecer sin fin con IPs falsificadas. |
| `hash_iteraciones` | `600000` | `HASH_ITERACIONES` | Iteraciones PBKDF2-SHA256 de la contraseña de acceso. |
| `sesion_maxima_minutos` | `43200` | `SESION_MAXIMA_MINUTOS` | Duración máxima de una sesión desde el login, haya actividad o no. Por defecto 30 días; 0 lo desactiva. |
| `escrituras_por_minuto` | `120` | `ESCRITURAS_POR_MINUTO` | Peticiones de escritura (POST/PUT/PATCH/DELETE) por IP y minuto. 0 desactiva el límite. |
| `codigo_2fa_minutos` | `5` | `CODIGO_2FA_MINUTOS` | Minutos que vale el código de la verificación en dos pasos enviado por Telegram. |
| `intentos_codigo_2fa` | `5` | `INTENTOS_CODIGO_2FA` | Códigos incorrectos que admite cada envío antes de anularlo. |
| `reenvio_2fa_segundos` | `60` | `REENVIO_2FA_SEGUNDOS` | Espera mínima entre dos envíos del código de la verificación en dos pasos. |
| `segundo_paso_minutos` | `15` | `SEGUNDO_PASO_MINUTOS` | Minutos que se tiene para completar el segundo paso del login desde que se acierta la contraseña. |
| `fallos_2fa_por_hora` | `20` | `FALLOS_2FA_POR_HORA` | Códigos o frases incorrectos por hora, de cualquier IP, que suspenden el segundo paso del login. |
| `escrituras_pesadas_por_hora` | `30` | `ESCRITURAS_PESADAS_POR_HORA` | Tope por IP y hora de backup/restore/importación, que copian bases enteras. 0 lo desactiva. |
| `csp_activada` | `true` | `CSP_ACTIVADA` | Envía la cabecera Content-Security-Policy. Desactívalo solo para depurar. |
| `csp_origenes_scripts` | vacío | `CSP_ORIGENES_SCRIPTS` | Orígenes externos permitidos en script-src. Vacío: Chart.js se sirve desde js/vendor/. |

**`[atajo]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `activado` | `true` | `MOVIMIENTOS_ACTIVADO` | Con false, los endpoints del Atajo responden 404 como si no existieran. |
| `redes_permitidas` | `192.168.0.0/16`<br>`10.0.0.0/8`<br>`172.16.0.0/12` | `MOVIMIENTOS_REDES_PERMITIDAS` | Redes CIDR aceptadas. Vacío no significa 'todas': no se acepta a nadie. |
| `tolerancia_segundos` | `60` | `MOVIMIENTOS_TOLERANCIA_SEGUNDOS` | Desfase máximo admitido entre X-Timestamp y el reloj del servidor. |
| `max_texto_firma` | `8192` | `MOVIMIENTOS_MAX_TEXTO_FIRMA` | Caracteres que /api/firmar acepta firmar de una vez. |
| `fichero_clave` | `API/movimientos.key` | `MOVIMIENTOS_FICHERO_CLAVE` | Fichero con la clave HMAC, relativo al directorio de claves. La clave nunca va en config.ini. |

**`[backups]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `max_copias` | `14` | `BACKUPS_MAX_COPIAS` | Obsoleto: el límite de copias se fija en Ajustes > Datos. |
| `sqlite_timeout_segundos` | `15` | `BACKUPS_SQLITE_TIMEOUT` | Espera máxima por el lock de SQLite al copiar o reparar una BD. |
| `replica_dir` | vacío | `BACKUPS_REPLICA_DIR` | Carpeta, en otro disco, donde se replica cada copia automática. Vacío: sin réplica. |
| `replica_max_copias` | `30` | `BACKUPS_REPLICA_MAX_COPIAS` | Réplicas que se conservan; las más antiguas se borran. |

**`[base_datos]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `timeout_segundos` | `10` | `DB_TIMEOUT` | Espera de sqlite3.connect por el lock del fichero. |
| `busy_timeout_ms` | `5000` | `DB_BUSY_TIMEOUT_MS` | PRAGMA busy_timeout: milisegundos que SQLite reintenta antes de dar 'database is locked'. |
| `health_quick_check_ttl_segundos` | `30` | `DB_HEALTH_QUICK_CHECK_TTL` | Segundos que /api/health reutiliza el resultado de PRAGMA quick_check (SELECT 1 se ejecuta siempre). 0 lo ejecuta en cada llamada. |

**`[mercado]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `historico_ttl_segundos` | `14400` | `MERCADO_HISTORICO_TTL` | Vida de la caché del histórico de precios. 0 desactiva la caché. |
| `cotizacion_ttl_segundos` | `90` | `MERCADO_COTIZACION_TTL` | Vida de la caché de cotizaciones en memoria (dashboard, cartera y gráfico piden el mismo activo casi a la vez). 0 desactiva la caché. |
| `serie_mapa_ttl_segundos` | `120` | `MERCADO_SERIE_MAPA_TTL` | Vida de la caché de las velas de TradingView que dibujan la línea de las casillas del mapa de Paneles y el tramo sin histórico propio del gráfico de la ficha del activo. 0 desactiva la caché. |
| `orden_respaldo` | `finnhub`<br>`yahoo`<br>`tradingview`<br>`eodhd` | `MERCADO_ORDEN_RESPALDO` | Proveedores que se prueban, en este orden, cuando falla el del activo. Vacío: sin respaldo, solo el proveedor elegido. |
| `reposo_limite_segundos` | `300` | `MERCADO_REPOSO_LIMITE` | Segundos que se deja de pedir a un proveedor tras un límite de peticiones (429/cuota). 0 no lo deja en reposo. |
| `max_peticiones_paralelas` | `6` | `MERCADO_MAX_PARALELAS` | Cotizaciones que se piden a la vez. Subirlo agota antes la cuota del proveedor. |
| `snapshot_intervalo_minimo_segundos` | `60` | `MERCADO_SNAPSHOT_MIN` | Suelo del intervalo entre snapshots, por debajo de lo que pida Ajustes. |
| `snapshot_servidor` | `true` | `MERCADO_SNAPSHOT_SERVIDOR` | Hilo que guarda snapshots sin navegador abierto. Al apagarlo, el histórico vuelve a depender de que la web esté abierta. |
| `snapshot_servidor_gracia_segundos` | `120` | `MERCADO_SNAPSHOT_GRACIA` | Margen que espera ese hilo tras cada hueco horario para que, si hay una pestaña abierta, guarde ella el punto y no se pidan las cotizaciones dos veces. |

**`[proveedores]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `timeout_segundos` | `10.0` | `PROVEEDORES_TIMEOUT` | Timeout por intento de las llamadas a las APIs de mercado. |
| `timeout_conexion_segundos` | `3.0` | `PROVEEDORES_TIMEOUT_CONEXION` | Máximo para conectar con cada IP de un servidor que tiene varias: si una no contesta se pasa a la siguiente en vez de esperar el timeout entero. |
| `reintentos` | `2` | `PROVEEDORES_REINTENTOS` | Reintentos tras un fallo transitorio (timeout, 5xx, 429). |
| `backoff_inicial_segundos` | `0.4` | `PROVEEDORES_BACKOFF` | Base de la espera exponencial entre reintentos. |
| `backoff_maximo_segundos` | `4.0` | `PROVEEDORES_BACKOFF_MAX` | Techo de esa espera. |
| `max_retry_after_segundos` | `5.0` | `PROVEEDORES_MAX_RETRY_AFTER` | Tope al Retry-After del proveedor: hay un usuario esperando delante. |
| `max_respuesta_mb` | `8` | `PROVEEDORES_MAX_RESPUESTA_MB` | Tamaño máximo de una respuesta. Protege la memoria del proceso. |
| `cambio_vigencia_segundos` | `600` | `PROVEEDORES_CAMBIO_VIGENCIA` | Segundos que se reutiliza un tipo de cambio actual antes de pedirlo de nuevo. 0 lo desactiva. |
| `cambio_obsoleto_max_segundos` | `86400` | `PROVEEDORES_CAMBIO_OBSOLETO_MAX` | Antigüedad máxima del último tipo de cambio conocido que se usa si el proveedor falla. 0 lo desactiva. |
| `aviso_margen_segundos` | `900` | `PROVEEDORES_AVISO_MARGEN` | Segundos que debe llevar fallando un proveedor, sin ningún acierto, antes de avisar por Telegram. 0 avisa al primer fallo. |
| `user_agent` | `PortfolioPython/1.0` | `PROVEEDORES_USER_AGENT` | Cabecera User-Agent con la que se identifica el cliente. |

**`[actualizacion]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `comprobar_version` | `true` | `ACTUALIZACION_COMPROBAR` | Preguntar a GitHub si la versión publicada es más nueva que la instalada. |
| `repositorio` | `FranciscoFdez05/PorfolioManager` | `ACTUALIZACION_REPO` | Repositorio «usuario/nombre» del que se lee la versión publicada. |
| `rama` | `main` | `ACTUALIZACION_RAMA` | Rama del servidor. Con main se miran las releases; con otra, la propia rama. |
| `cache_minutos` | `360` | `ACTUALIZACION_CACHE_MINUTOS` | Cuánto vale la respuesta de GitHub antes de volver a preguntar. |
| `timeout_segundos` | `6.0` | `ACTUALIZACION_TIMEOUT` | Timeout de la consulta a GitHub. Hay alguien esperando a que pinte el panel. |

**`[avisos]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `alertas_intervalo_minutos` | `5` | `AVISOS_ALERTAS_MINUTOS` | Cada cuántos minutos se comprueban las alertas de precio de los activos. 0 las deja de vigilar (siguen saltando al refrescar un precio a mano). |
| `reglas_intervalo_minutos` | `5` | `AVISOS_REGLAS_MINUTOS` | Cada cuántos minutos se evalúan las reglas de alerta (caídas, subidas, rentabilidad, cartera…), muestreando el precio de los activos vigilados. 0 las deja de vigilar. |
| `espacio_minimo_mb` | `1024` | `AVISOS_ESPACIO_MINIMO_MB` | Aviso por Telegram cuando el disco de datos baja de estos MB libres. 0 lo apaga. |

**`[vigilante]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `url` | vacío | `VIGILANTE_URL` | Qué vigilar: una o varias «nombre=url» separadas por comas. Vacío = http://127.0.0.1:&lt;puerto&gt;/api/health de esta máquina. |
| `intervalo_segundos` | `30` | `VIGILANTE_INTERVALO` | Cada cuántos segundos se comprueba la aplicación. |
| `fallos_para_avisar` | `3` | `VIGILANTE_FALLOS` | Comprobaciones fallidas seguidas antes de avisar. Evita el aviso por un reinicio de un par de segundos. |
| `recordatorio_minutos` | `60` | `VIGILANTE_RECORDATORIO_MINUTOS` | Mientras siga caída, cada cuántos minutos se repite el aviso. 0 no lo repite. |

**`[wallets]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `esplora_url` | `https://mempool.space/api` | `WALLETS_ESPLORA_URL` | API Esplora para Bitcoin: mempool.space, blockstream.info/api o un nodo propio. |
| `esplora_url_respaldo` | `https://blockstream.info/api` | `WALLETS_ESPLORA_URL_RESPALDO` | Esplora que se usa si la principal no conecta o falla. Para no usar ninguna, pon la misma URL que la principal. |
| `esplora_intervalo_segundos` | `1.0` | `WALLETS_ESPLORA_INTERVALO` | Separación mínima entre dos llamadas a la misma Esplora. 0 para un nodo propio. |
| `ajenas_cada_minutos` | `360` | `WALLETS_AJENAS_CADA_MINUTOS` | Cada cuántos minutos, como poco, revisa la vigilancia las wallets ajenas. 0: en cada pasada, como las propias. |
| `solana_rpc_url` | `https://api.mainnet-beta.solana.com` | `WALLETS_SOLANA_RPC_URL` | RPC JSON de Solana. El público limita mucho las peticiones; uno propio o de pago va mejor. |
| `xrpl_rpc_url` | `https://s1.ripple.com:51234/` | `WALLETS_XRPL_RPC_URL` | RPC JSON de un servidor rippled (XRP Ledger). |
| `max_movimientos` | `200` | `WALLETS_MAX_MOVIMIENTOS` | Movimientos más recientes que se leen por wallet en cada sincronización. |
| `gap_limit` | `20` | `WALLETS_GAP_LIMIT` | Direcciones seguidas sin uso tras las que se deja de explorar una xpub (BIP 44). |
| `max_historial` | `1000` | `WALLETS_MAX_HISTORIAL` | Movimientos que se pueden cargar como mucho en el historial de una wallet (Seguimiento). |
| `max_tokens_visor` | `40` | `WALLETS_MAX_TOKENS_VISOR` | Tokens de una wallet ETH/BNB cuyo saldo se pide a Etherscan en el visor (una llamada cada uno). |
| `plazo_segundos` | `75` | `WALLETS_PLAZO_SEGUNDOS` | Tiempo máximo de una sincronización. Déjalo por debajo del timeout de gunicorn. |
| `plazo_vigilancia_segundos` | `300` | `WALLETS_PLAZO_VIGILANCIA_SEGUNDOS` | Tiempo máximo de la lectura de una wallet en la vigilancia en segundo plano. |
| `listas_tokens` | `https://tokens.uniswap.org`<br>`https://tokens.coingecko.com/uniswap/all.json`<br>`https://tokens.coingecko.com/binance-smart-chain/all.json` | `WALLETS_LISTAS_TOKENS` | Listas públicas de tokens cuyos contratos salen verificados de entrada. Vacío: ninguna. |
| `listas_tokens_horas` | `24` | `WALLETS_LISTAS_TOKENS_HORAS` | Cada cuántas horas se vuelven a descargar las listas públicas de tokens. |

**`[fiscal]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `antiaplicacion_cripto_meses` | `12` | `FISCAL_ANTIAPLICACION_CRIPTO_MESES` | Regla de los dos meses para cripto: 0 (no se aplica), 2, 12 (antes y después de la venta) o 12-posterior (solo recompras del año siguiente, art. 33.5.e). |

**`[rutas]`**

| Opción | Por defecto | Variable | Qué hace |
|---|---|---|---|
| `datos` | `data` | `PORTFOLIO_DATA_DIR` | Directorio de bases de datos, JSON de configuración y backups. |
| `logs` | `logs` | `PORTFOLIO_LOGS_DIR` | Directorio de logs. |
| `claves` | `API` | `PORTFOLIO_API_DIR` | Directorio de las claves de API cifradas. |

---

## Actualizar

```bash
./docker-update.sh
```

Hace la actualización entera y la comprueba:

1. Avisa si has editado `config.ini` (ver [Configuración](#configuración)) antes de tocar nada.
2. Trae el código de la **última release** de GitHub (sin releases, o en una rama distinta de `main`, hace `git pull`) y te enseña las novedades de la versión nueva desde el [CHANGELOG](CHANGELOG.md).
3. Descarga la imagen ya construida de esa release (`ghcr.io`, para amd64 y arm64), la deja **etiquetada con la versión** y levanta el stack. Si no puede descargarla, o has tocado el código, la construye en el servidor.
4. Espera a que `/api/health` responda. No es un «¿está arriba el contenedor?»: ese endpoint consulta la base de datos y devuelve 503 si falla.
5. Si no responde en 90 segundos, **vuelve solo a la versión anterior** y te enseña el log.

Con `--sin-pull` se salta el paso 2, para cuando ya has traído el código a mano.

Ejecútalo **con tu usuario, sin `sudo`** (lo rechaza si lo intentas): con `sudo`, el `git pull` y los datos quedarían a nombre de `root` y el siguiente arranque normal ya no podría escribir en ellos.

### Si instalaste con el `.tar.gz` de la release

Sin repositorio no hay `docker-update.sh` ni botón en Ajustes: se descomprime el paquete de la versión nueva encima de la carpeta y se repite `docker compose up -d --wait`. Va explicado en el `LEEME.md` del paquete. `config.ini` se reemplaza, así que los ajustes propios van en `.env`.

### Desde Ajustes, sin SSH

**Ajustes › Automatización › Actualizar la aplicación** hace lo mismo, con un rodeo: la aplicación no puede lanzar `docker-update.sh` —dentro del contenedor no hay Docker ni repositorio, y el script recrea el contenedor que lo estaría ejecutando, matándolo justo antes de la comprobación de arranque—. Lo que hace el botón es dejar una señal en `data/tmp/`, y un vigilante del host la recoge y ejecuta el script de verdad. Se instala una vez, con systemd o con cron: [tools/actualizador/](tools/actualizador/README.md).

Mientras ese vigilante no esté instalado, el panel lo dice en vez de dejar el botón girando: la señal se quedaría ahí sin que nadie la recogiera.

**Antes de dejar la señal, el botón hace una copia de seguridad completa** y la manda por Telegram como ZIP, con el mismo interruptor que la copia automática: «Enviar el fichero de las copias automáticas y al actualizar» en Ajustes › Avisos, apagado de fábrica. Con él apagado, o si el fichero no sale, llega solo el aviso de texto. Si la copia falla llega un aviso crítico y la actualización sigue. `./docker-update.sh` por SSH no hace esta copia.

**Antes de pulsar, el panel dice si hay algo que traer.** Lee la última release de GitHub y la compara con la versión instalada (sin releases, `python/core/version.py` de la rama):

- **Hay actualización** — el botón pasa a «Actualizar a la 2.1.4».
- **Al día** — pulsar reconstruiría la misma versión. Es legítimo (rehacer la imagen, aplicar un `.env` nuevo), pero el modal lo avisa para que nadie se coma dos minutos de reinicio creyendo que trae novedades.

Esto sí lo hace la aplicación por su cuenta: es una lectura, no una actualización, así que funciona aunque el vigilante no esté instalado. La respuesta se guarda seis horas —el panel se recarga cada cinco segundos mientras dura una actualización— y **Comprobar si hay versión nueva** salta esa caché. Se configura en `[actualizacion]`: la rama consultada tiene que ser la del checkout del servidor, o estarías comparando con una versión que la actualización no va a traer. Con `comprobar_version = false` el servidor no hace ninguna llamada saliente por esto y el panel deja de mostrar la línea.

### Si el `git pull` falla con «Permission denied»

```
fatal: Unable to create temporary file '.../.git/objects/pack/tmp_pack_XXXXXX': Permission denied
```

No es un problema de red —los objetos ya se han descargado—, sino de que algo se ejecutó con `sudo` en su día y dejó parte de `.git/` a nombre de `root`. Se arregla una vez:

```bash
sudo chown -R "$(id -un):$(id -gn)" .
```

### Empezar de cero

Para reinstalar sin arrastrar nada (un despliegue de pruebas, o una instalación que quedó con los permisos revueltos). **Se lleva por delante los datos**, así que si hay algo que conservar, cópialo antes: `.env`, `data/` y `API/`.

```bash
cd ~/dockers/PorfolioManager
docker compose down                      # para el contenedor
docker rm -f PorfolioManager 2>/dev/null # por si quedara suelto
docker image rm $(docker images -q porfoliomanager) 2>/dev/null

cd ..
sudo chown -R "$(id -un):$(id -gn)" PorfolioManager   # para poder borrarlo
rm -rf PorfolioManager

git clone https://github.com/FranciscoFdez05/PorfolioManager.git
cd PorfolioManager
./docker-setup
```

`docker-setup` vuelve a pedir usuario y contraseña, genera una `SECRET_KEY` nueva y deja el stack en marcha. A partir de ahí, las actualizaciones son `./docker-update.sh`.

> Con una `SECRET_KEY` nueva, las claves de API de un `API/` antiguo ya no se pueden descifrar: si reaprovechas ese directorio, copia también el `.env` viejo, o vuelve a introducir las claves desde Ajustes.

### Qué versión estoy corriendo

```bash
curl -s http://localhost:5080/api/health
```

```json
{ "ok": true, "estado": "ok", "version": "1.3.0" }
```

Con la sesión abierta añade el detalle: esquema de la base, portfolio activo, tamaño y tiempo en marcha.

### Volver atrás

Depende de si la versión tocaba el esquema, y el CHANGELOG lo dice en cada entrada.

**Si no lo tocaba** — basta con la imagen anterior, los datos no han cambiado:

```bash
git checkout v<versión-anterior>
PORTFOLIO_VERSION=<versión-anterior> docker compose up -d --no-build
```

**Si lo subía** — los datos ya están migrados, así que hay que restaurar también el fichero. Antes de migrar, la aplicación deja una copia identificable y **fuera de la rotación de backups**:

```
data/backups/auto/<portfolio>_pre-esquema-1-a-2_2026-08-25_193000.db
```

```bash
docker compose down
cp data/backups/auto/principal_pre-esquema-1-a-2_*.db data/portfolios/principal.db
rm -f data/portfolios/principal.db-wal data/portfolios/principal.db-shm
git checkout v<versión-anterior>
PORTFOLIO_VERSION=<versión-anterior> docker compose up -d --no-build
```

> Los `-wal` y `-shm` hay que borrarlos: un WAL de la versión nueva reaplicado sobre la base restaurada la corrompería.

### Cómo funcionan las migraciones

El esquema lleva su número en `PRAGMA user_version`. Al abrir cada fichero, `core/db.py` compara ese número con el que espera el código:

- **Igual** — no hace nada. Es el caso normal y no cuesta ni una consulta de más.
- **Menor** — guarda la copia previa y aplica los pasos que falten, en orden.
- **Mayor** (una base creada por una versión posterior, típicamente al restaurar un backup) — la abre sin tocarla y lo avisa en el log, en vez de intentar a ciegas un `ALTER TABLE` sobre un esquema que no conoce.

Las migraciones son solo hacia delante. La vuelta atrás es restaurar el fichero, que es justo para lo que está la copia previa.

---

## Claves API (opcional)

La aplicación soporta cinco proveedores de cotizaciones:

| Proveedor | Requiere clave | Archivo | Varias claves |
|---|---|---|---|
| **TradingView** | No — usa endpoints públicos | — | — |
| **Yahoo Finance** | No — usa endpoints públicos | — | — |
| **Finnhub** | Sí | `API/finnhub.key` | No |
| **EODHD** | Sí | `API/eodhd.key` | Sí |
| **Alpha Vantage** | Sí | `API/alphavantage.key` | Sí |

Para usar Finnhub, EODHD o Alpha Vantage, crea el directorio `API/` y coloca la clave en el archivo correspondiente:

```
API/
├── finnhub.key
├── eodhd.key
└── alphavantage.key
```

**TradingView** y **Yahoo Finance** no requieren ningún archivo de clave: se eligen como proveedor en la ficha de cada activo y funcionan directamente.

### Varias claves por proveedor (EODHD y Alpha Vantage)

EODHD y Alpha Vantage admiten múltiples claves para evitar cortes por límite de peticiones. Cuando una clave falla, la aplicación pasa automáticamente a la siguiente.

**Opción 1 — archivo:** una clave por línea (las líneas que empiecen por `#` se ignoran):

```
# API/alphavantage.key
CLAVE_PRINCIPAL
CLAVE_SECUNDARIA
CLAVE_TERCIARIA
```

**Opción 2 — variable de entorno** (útil en Docker):

```
FINNHUB_API_KEY=CLAVE
ALPHA_VANTAGE_API_KEYS=CLAVE1,CLAVE2,CLAVE3
EODHD_API_KEYS=CLAVE1,CLAVE2
```

> **Manda el archivo.** Si `API/<proveedor>.key` tiene claves, se usan esas; la
> variable de entorno es el respaldo para cuando no hay ninguna guardada (por
> ejemplo, un despliegue sin volumen para `API/`). El panel de Claves API dice
> siempre cuál de los dos sitios está mandando.
>
> Hasta la 1.5.0 era al revés, y esa precedencia —invisible desde la interfaz—
> se comía instalaciones enteras: `.env.example` traía
> `FINNHUB_API_KEY=tu_clave_finnhub`, así que quien copiaba el ejemplo y luego
> ponía sus claves de verdad desde Ajustes se quedaba con el proveedor en «Clave
> rechazada» para siempre, sin que nada lo insinuara. Desde la 1.6.1 mandan las
> claves que se ven en pantalla, y **los valores de ejemplo de la documentación
> se descartan** en los dos sitios: `tu_clave_...`, `CLAVE1`, `changeme` y
> similares no son claves, y su único efecto posible es romper el proveedor.

Las claves se rotan en round-robin entre peticiones, distribuyendo la carga.

Sin ningún archivo de clave la aplicación funciona igualmente; solo no obtendrá cotizaciones en tiempo real de los proveedores que lo requieren.

### Estado de los proveedores

**Ajustes › API › Estado de las APIs** enseña cómo terminó la última petición real que hizo la aplicación a cada proveedor y distingue los casos que se confunden cuando los precios dejan de actualizarse:

| Estado | Qué significa | Qué hacer |
|---|---|---|
| **Operativa** | Responde y devuelve datos. | — |
| **Sin clave** | No hay clave configurada; no se llega a llamar. | Añadirla arriba, en Claves API. |
| **Clave rechazada** | El proveedor devuelve 401. | La clave caducó, está mal copiada, o el `.env` está tapando la buena (ver arriba). |
| **Fuera del plan** | 403: la clave vale, pero el plan no cubre lo pedido. | Finnhub gratuito solo da mercado de EE. UU. y no da históricos. |
| **Cuota agotada** | 429/402, o el aviso de Alpha Vantage dentro de un 200. | Esperar al reinicio diario o añadir otra clave. |
| **No responde / Caída** | Timeout, corte de red o 5xx. | No es cosa de la instalación. |

Abrir la pantalla no llama a ningún proveedor. Solo «Comprobar ahora» los sondea, con una cotización de prueba que sí consume cuota. Un límite deja de enseñarse si nadie ha vuelto a llamar al proveedor: a los 5 minutos si era por segundo y a las 24 horas si era la cuota; la fila pasa a **Sin datos**.

Cuando falla el proveedor de un activo se prueban los de `[mercado] orden_respaldo` en `config.ini`. Alpha Vantage ya no está en esa lista por defecto: solo se le llama si un activo o token la tiene elegida, si buscas con su botón o si pulsas «Comprobar ahora».

### Cifrado en reposo

Los `API/*.key` se guardan cifrados (Fernet con clave derivada de `SECRET_KEY`) y los ficheros cifrados empiezan por `ENC1:`. La conversión es automática al arrancar: si tienes claves en texto plano de una versión anterior, se leen igual y se reescriben cifradas.

> **Importante:** las claves quedan ligadas a tu `SECRET_KEY`. Si la cambias, habrá que volver a introducirlas desde Ajustes. Lo mismo aplica a `data/auth.dat` (usuario y contraseña).

---

## Atajo de iOS — apuntar gastos desde el móvil

Añadido opcional para dar de alta un gasto o un ingreso desde el Centro de Control del iPhone, sin abrir la web. Escribe en las mismas tablas que la aplicación, así que lo apuntado desde el móvil aparece en la pestaña de Gastos o Ingresos como cualquier otra fila. La web app funciona exactamente igual con esto activado o desactivado.

Solo se aceptan peticiones desde la LAN y desde el túnel de WireGuard, firmadas con HMAC-SHA256.

### 1. Generar la clave de firma

Hay que hacerlo **en la máquina donde corre el servidor**, no en la de desarrollo: la clave se cifra con la `SECRET_KEY` de ese `.env` y se lee desde ahí.

```bash
# Con Docker (lo habitual)
docker compose exec -u appuser porfoliomanager python tools/generar_clave_movimientos.py

# Sin Docker
python tools/generar_clave_movimientos.py
```

Escribe `API/movimientos.key`, ignorado por git y cifrado con `SECRET_KEY` igual que las claves de los proveedores. Sin este paso los endpoints responden `503`.

> El `-u appuser` importa: el contenedor sirve la app como `appuser` y el fichero se crea con permisos `600`. Generado como root, gunicorn no podría leerlo hasta el siguiente reinicio (el `entrypoint.sh` hace `chown` de `API/` al arrancar).

### 2. Ajustar las redes permitidas

En `config.ini`, sección `[atajo]`:

```ini
[atajo]
activado = true
redes_permitidas = 192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12
tolerancia_segundos = 60
max_texto_firma = 8192
fichero_clave = API/movimientos.key
```

El primer rango es tu LAN; el segundo, el de WireGuard — ajústalo al `Address` de tu interfaz `wg0`. Reinicia el servidor tras generar la clave.

### 3. Averiguar la dirección del servidor

El Atajo necesita una IP y un puerto. El puerto es el de `[server] port` (5080 por defecto).

```bash
# En el servidor (Linux / Banana Pi)
ip -4 addr show | grep inet

# En el servidor (Windows)
ipconfig

# La IP del túnel de WireGuard
wg show
```

De ahí salen dos direcciones: la de la LAN (`192.168.1.X`) y la del túnel (`10.0.0.X`).

> **Recomendación:** usa la **IP de la LAN** en el Atajo también fuera de casa, con la VPN del router en modo *On-Demand* en el iPhone. Con la VPN conectada, el router ya lleva al móvil a la LAN por el túnel, así que no hay que tocar la configuración de la VPN. Así funciona un único Atajo dentro y fuera, sin cambiar la URL al salir, y con [HTTPS](#https) activo el certificado vale igual por la VPN: al entrar por IP no viaja SNI y Caddy solo puede presentar el certificado de una IP, la de la LAN. El móvil llega con la IP que le asigne la VPN (`10.x`) o con la del router (`192.168.x`), según cómo enrute; las dos entran en `redes_permitidas` de fábrica.

### 4. Comprobar la conexión desde el iPhone

Con el móvil en la misma Wi-Fi (o con WireGuard conectado), abre en Safari:

```
http://192.168.1.X:5080/api/categorias
```

| Lo que ves | Qué significa |
|---|---|
| Un JSON con `categorias` | Todo correcto, ya puedes montar el Atajo |
| `403 Origen no autorizado` | La IP del móvil no cae en `redes_permitidas` (de fábrica, cualquier red privada: 192.168.x, 10.x y 172.16-31.x) |
| `404 Recurso no encontrado` | `activado = false` en `config.ini` |
| No carga nada | Cortafuegos del servidor, IP equivocada, o WireGuard desconectado |

**Si sale `403`, la respuesta te dice con qué IP te ve el servidor** — no hay que adivinarla ni entrar por SSH:

```json
{ "ok": false, "error": "Origen no autorizado", "ip": "10.6.0.2" }
```

Añade esa IP (o su rango) a `redes_permitidas`. Más fácil: en Ajustes › Conexiones › Atajo de iOS, el paso 2 lista las IPs que el servidor ha rechazado desde que arrancó con un botón **Permitir** —o **Su red**, si tu wifi reparte más de una subred— que lo guarda al momento. Haz la prueba **dos veces, una por Wi-Fi y otra con la VPN conectada**: según si el túnel enmascara o enruta el tráfico, el móvil puede aparecer con su IP del túnel o con la del router, y así configuras los dos rangos de una vez. La misma información queda en el log:

```bash
docker logs --tail=20 PorfolioManager | grep red_local
```

Este endpoint es el que hace que el Atajo no tenga ninguna categoría escrita a mano dentro: las pide aquí cada vez que se ejecuta, así que una categoría nueva creada desde la web aparece sola en el móvil.

### 5. Montar el Atajo

**Ajustes › Conexiones › Atajo de iOS** reúne todo lo necesario: el estado de la configuración, un botón para generar la clave de firma, una prueba en seco que dice qué falta, la receta para montarlo con las URL y el token de este servidor, y un botón que descarga el atajo ya hecho. **Pero el fichero va sin firmar por Apple, y desde iOS 15 no se puede importar así**: la opción *Permitir atajos no fiables* desapareció. Solo sirve si antes lo firmas en un Mac (`shortcuts sign --mode anyone --input atajo.shortcut --output firmado.shortcut`). Sin Mac, se monta a mano: la receta de Ajustes › Conexiones › «Montarlo a mano, paso a paso» trae las URL y el token (con botón para copiarlo), que va en la cabecera `X-Atajo-Token` de **todas** las llamadas.

Para montarlo a mano, los pasos concretos, con los nombres de cada acción de la app Atajos, están en **[docs/atajo-ios.md](docs/atajo-ios.md)**. El flujo es:

```
Elegir del menú (Gasto / Ingreso)
        ↓
GET  /api/categorias        → Elegir de la lista
        ↓
Pedir concepto e importe
        ↓
Construir el JSON en una acción "Texto"
        ↓
POST /api/firmar            → devuelve firma + timestamp
        ↓
POST /api/movimiento        → cabeceras X-Signature y X-Timestamp
```

`/api/firmar` existe porque la acción nativa *Hash* de Atajos no admite HMAC con clave: la firma la calcula el servidor. De paso pone su propio reloj, así que el Atajo no tiene que calcular ningún epoch ni preocuparse por el desfase horario.

### 6. Añadirlo al Centro de Control

Centro de Control → `+` arriba a la izquierda → **Añadir un control** → busca *Atajo* → elige el tuyo. También se puede asignar al botón de Acción (Ajustes → Botón de Acción → Atajo).

### Desactivarlo

`activado = false` en `[atajo]`. Los tres endpoints pasan a responder `404` y la web app no se entera.

---

## Ventas y fiscalidad (España)

El cálculo de ganancias y pérdidas patrimoniales vive en el servidor, no en el navegador. Está partido en tres piezas porque envejecen a ritmos distintos: la aritmética de los lotes no caduca, la normativa cambia con cada reforma y "qué cuenta como adquisición" depende de cómo guarda los datos esta aplicación.

| Pieza | Qué resuelve |
|---|---|
| `core/fifo.py` | Reparto en lotes en `Decimal`, puro y determinista. Las comisiones **suman** al valor de adquisición y **restan** al de transmisión (art. 35 LIRPF). |
| `core/fiscal_es.py` | Escala de la base del ahorro por ejercicio (art. 66), regla de los dos meses o de antiaplicación (art. 33.5.f/g) y compensación del saldo negativo con arrastre a los cuatro ejercicios siguientes (art. 49.1.b). |
| `stores/ventas_fifo.py` | Línea temporal de cada activo: qué filas de la ficha, de las operaciones de cripto y de la tabla de ventas adquieren y cuáles transmiten. |
| `core/canjes.py` | Qué operaciones FIFO genera un canje de valores en cada régimen (Strategy: `RegimenNeutral`, `RegimenGravado`). Puro, como `fifo`. |
| `stores/canjes_store.py` | Validación y acceso a la tabla `canjes` (Repository). |

El FIFO recorre **toda** la historia del activo, no solo las ventas del año abierto en pantalla — que era el error de fondo del cálculo anterior en el navegador: dos ejercicios distintos consumían los mismos lotes y el coste de adquisición salía duplicado. Las minusvalías ya no se recortan a cero, y vender más de lo que hay en cartera (o apuntar la misma venta en la ficha *y* en la tabla de ventas) sale como **incidencia** en vez de tragarse en silencio.

**Escala del ahorro.** Va por ejercicio desde 2015. Desde 2025 la parte de la base que pasa de 300.000 € tributa al 30 % (Ley 7/2024); en 2023-2024 era el 28 %.

**Regla de los dos meses en cripto.** No es un criterio asentado. Las criptomonedas no son valores negociados, así que la letra f) del art. 33.5 (dos meses) no les alcanza; hay quien aplica la e) (recompra del mismo elemento dentro del año siguiente) y quien no aplica ninguna. La aplicación usa por defecto una ventana de 12 meses alrededor de la venta, y se puede cambiar con `[fiscal] antiaplicacion_cripto_meses` (`0` = no se aplica, `2`, `12` o `12-posterior`, que solo cuenta las recompras del año siguiente a la venta, como la letra e). El criterio usado sale en las advertencias del informe de la Renta. Confírmalo con tu asesor.

### Fusiones y canjes de valores

**Ficha del activo › ··· › Registrar fusión o canje** apunta a mano un canje (se listan, editan y borran en Ventas) (una empresa que absorbe a otra). El usuario elige el régimen, porque depende de datos que la aplicación no puede comprobar; que una fusión entre sociedades no residentes en la UE se acoja al especial depende de la doctrina de la DGT para cada operación.

- **Neutral** (arts. 76 a 89 LIS; art. 81 para el socio): la entrega consume por FIFO los lotes del activo entregado sin declarar nada, y cada trozo consumido entra en el activo recibido como un lote con su coste y su **fecha de adquisición original** (`Operacion.fechaAntiguedad`). `core/fifo.py` coloca esos lotes por antigüedad, delante de los adquiridos después, y la pérdida aplazada por antiaplicación que llevaban viaja con ellos. No cuentan como recompra para la regla de los dos meses. La compensación en dinero rebaja el coste heredado en proporción a los títulos entregados; si lo supera, el coste se deja a cero y sale una incidencia. Los picos son una transmisión declarable de títulos ya canjeados.
- **General**: permuta (art. 37.1.h LIRPF). La entrega se transmite por el valor de mercado de lo recibido más el efectivo, y el activo recibido gana un lote con la fecha del canje.

Como el destino depende del FIFO del origen hasta el día del canje, `stores/ventas_fifo._añadirCanjes` liquida primero el origen con lo anterior y recorre los canjes en orden cronológico (un canje encadenado ve los lotes heredados del anterior). La posición de la cartera hace lo mismo en `stores/rendimiento_activo._incorporarCanjes`, con filas de ficha marcadas con `canje`, y el resultado llega al navegador dentro del `resumen` de cada ficha. `GET /api/canjes` las sigue devolviendo resueltas en `posicion`.

Rutas: `GET/POST /api/canjes`, `PUT/DELETE /api/canjes/<id>` y `POST /api/canjes/previsualizar`, que calcula los lotes y lo que se declararía sin guardar nada. Los canjes de cada ejercicio salen en `GET /api/ventas/<año>` (`canjes`) y en el informe anual, también los neutrales, con los lotes traspasados como justificante.

### Simular una venta antes de hacerla

**Herramientas › Fiscal › Simular venta** contesta qué pagarías si vendieras hoy: coste FIFO, lotes que se consumen, regla de los dos meses y cuota. No guarda nada y no repite la aritmética — `GET /api/herramientas/simular-venta` llama a `stores/ventas_fifo.simularVenta()`, el mismo motor que liquida la tabla de ventas.

La cuota que devuelve es **incremental**: liquida el ejercicio con la venta y sin ella, y resta. Aplicar un tipo fijo a la ganancia daría otro número, porque la escala es progresiva y el saldo puede compensarse con pérdidas de ejercicios anteriores.

### Compensar pérdidas

**Herramientas › Fiscal › Compensar pérdidas** simula vender, al último precio guardado, cada posición que está en pérdidas, primero una a una y luego todas juntas. Para cada una da la cuota del ahorro que te ahorrarías este año, la parte de la pérdida que pasaría a los cuatro ejercicios siguientes y la primera fecha en que podrías recomprar sin que la regla de los dos meses bloquee la pérdida (en cripto, la ventana de `[fiscal] antiaplicacion_cripto_meses`). No guarda nada. `GET /api/herramientas/compensacion?fecha=dd-mm-aaaa` (por defecto, hoy) llama a `stores/ventas_fifo.simularVariasVentas()`, que hace el FIFO de cada activo una sola vez y solo rehace el del activo que se vende.

Las posiciones sin cotización guardada, o con una incidencia de FIFO (venden más de lo que hay, o les falta un tipo de cambio), salen aparte como «sin evaluar».

### Previsión del IRPF del ahorro

**Herramientas › Fiscal › IRPF del ahorro** suma las ganancias y pérdidas de la pantalla de Ventas, los dividendos (bruto = total cobrado + impuestos anotados) y los intereses de las cuentas remuneradas de un ejercicio, y los integra según el art. 49 LIRPF: compensación cruzada de hasta el 25 % entre rendimientos del capital y ganancias patrimoniales, y luego los saldos negativos de los cuatro ejercicios anteriores. Resta las retenciones anotadas, o las que escribas a mano. `GET /api/herramientas/irpf-ahorro?anio=2026&retenciones=` llama a `stores/herramientas_fiscal.previsionIrpfAhorro()`.

Esa compensación cruzada está en `core/fiscal_es.integrarBaseAhorro()` y **solo la usa esta herramienta**: la pantalla de Ventas y el informe de la Renta siguen sin ella. Los dividendos en divisa se pasan a euros con el tipo de la caché para su fecha; si falta, ese dividendo queda fuera y se avisa (no se descarga nada). No incluye staking, renta fija ni bonos.

### Doble imposición internacional

**Herramientas › Fiscal › Doble imposición** es una calculadora a mano, porque los dividendos guardados no distinguen la retención extranjera de la española y no hay una tabla de convenios por país. Con el bruto, la retención en origen, el límite del convenio y tu tipo del ahorro, aplica el art. 80 LIRPF: se deduce lo menor entre lo retenido fuera (como mucho, el límite del convenio) y lo que España cobraría por esa renta. Lo retenido por encima del convenio se reclama al otro país; lo que supera tu tipo español se pierde.

### Equivalencias entre divisas y activos

**Herramientas › Mercado › Equivalencias** es una lista de divisas fiat y tickers de TradingView (acciones, ETF, cripto, metales, índices...). Se añaden desde la pestaña **Mi cartera** (uno a uno o «Añadir toda la cartera»; el ticker es el de `buildTVSymbol`, el mismo que abre el gráfico de cada activo, y los que no tienen ningún símbolo de mercado se quedan fuera en vez de adivinarlo por el nombre), con el buscador de tickers o con el desplegable de divisas, y al escribir la cantidad en cualquier fila las demás pasan a su equivalente: 10 EUR son 10,97 USD, 0,00019 BTC, 0,0031 onzas de oro... A la derecha, el rendimiento en % de todos en el mismo gráfico (1 día a 5 años) y, del que se pulse, sus estadísticas y su variación por periodo, como en el comparador de divisas.

Todo se expresa en la **moneda base** de Ajustes, así que el rendimiento de un activo que cotiza en otra divisa incluye el tipo de cambio. `GET /api/herramientas/equivalencias?divisas=USD,GBP&tickers=BITSTAMP:BTCUSD&referencia=EUR&rango=1M` (`stores/equivalencias.py`) no pide nada que no pidan ya otras pantallas: las velas salen de `series_tradingview.velasDelGrafico`, que dice en qué divisa cotiza cada ticker, y el cambio de esa divisa a la de referencia, de `divisas_historico.historicoPar` (el del comparador). Ninguna divisa ni bolsa está fijada en el código: si TradingView no da la divisa de un ticker o no hay cambio para ella, esa fila sale como «Sin cotización» y las demás siguen. Como mucho 25 elementos por lista. Se pueden tener **varias listas** (hasta 20), cada una con su nombre, sus elementos y sus cantidades, y se cambia de una a otra con el desplegable de arriba. Dentro de él, «+ Nueva lista» crea una vacía y la deja lista para nombrarla; el lápiz de al lado renombra la activa y la papelera la borra tras confirmar (la última no se puede borrar, solo vaciar). Las listas, las cantidades y el periodo se guardan en el navegador (`localStorage`, clave `hEqLista`), no en la base de datos: cada dispositivo tiene las suyas. Quien venía de la versión con una sola lista la encuentra convertida en «Mi lista».

### Informe de la Renta

Cada ejercicio se descarga desde la pantalla de Ventas en dos formatos del mismo cálculo:

| Formato | Ruta | Para qué |
|---|---|---|
| CSV | `/api/ventas/<año>/informe.csv` | Abrirlo en una hoja de cálculo y contrastarlo con la información fiscal que remite el bróker |
| HTML imprimible | `/api/ventas/<año>/informe.html` | *Imprimir → Guardar como PDF*, sin meter una dependencia de generación de PDF en la imagen Docker |

El informe nombra los **conceptos** ("saldo neto de ganancias y pérdidas patrimoniales a integrar en la base del ahorro"), no números de casilla: la numeración del modelo 100 cambia de un ejercicio a otro, y una casilla equivocada en un documento que se va a copiar a Renta Web es peor que no dar ninguna.

> **Fuera de alcance, y advertido dentro del propio informe:** compensación con rendimientos del capital mobiliario (el 25 % del art. 49.1), exención por reinversión y coeficientes de abatimiento de la DT 9ª.

---

## Rentabilidad, riesgo y comparación con índices

En la pestaña de **Métricas**, calculadas por el servidor (`core/rentabilidad.py`) sobre el histórico de snapshots:

| Medida | Qué cuenta |
|---|---|
| **TWR** (acumulada y anualizada) | Encadena el rendimiento de cada subperiodo quitándole el flujo: mide *la cartera*, sin que las aportaciones la distorsionen. Es la cifra comparable contra un índice. |
| **XIRR** | La TIR de los flujos reales con sus fechas: mide *tu dinero*. Si aportaste fuerte justo antes de una subida, la XIRR sube y la TWR no. |
| **Máximo drawdown** y **volatilidad** | Se calculan sobre el índice TWR, no sobre el valor en euros: una retirada de 5.000 € hunde el valor sin que se haya perdido nada, y saldría como una caída del 30 % que nunca existió. |

Hacen falta varios días de histórico para que salgan; hasta entonces la tarjeta lo avisa. La respuesta incluye además la **cobertura** del año, para saber con cuántos huecos se está midiendo. El endpoint es `/api/portfolio/rentabilidad`, y acepta `value`/`invested` para clavar el último punto con lo que hay en pantalla: los snapshots se guardan cada pocos minutos y sin eso las KPIs no cuadrarían con las de arriba.

**Comparación con un índice** — el gráfico de evolución superpone una serie de referencia a elegir: S&P 500, MSCI World, Nasdaq 100, Euro Stoxx 50, IBEX 35 o Bitcoin. Se compara contra el índice TWR de la cartera, no contra su valor en euros: la línea del portfolio no debe subir solo porque se haya aportado. Los cierres se piden a **Yahoo Finance** (de los proveedores conectados, el que da series largas sin clave) y se guardan en la tabla `benchmark_prices`, porque el pasado no cambia y sin caché cada visita a Métricas volvería a bajar años de cotizaciones.

**Resumen anual de activos** — página propia en **Planificación › Resumen anual** (va con el módulo Planes; antes era una sección de Métricas). Agrupa las compras por su año de adquisición y enseña:

- **Todos los años**: invertido, lo que sigue en cartera (con el % vendido), coste vendido, número de compras, valor actual y rendimiento latente, y dos gráficos con el coste y el valor de lo que queda de cada año y su rendimiento.
- **Año elegido**: los mismos KPIs del año más el peso de lo que queda de ese año en el coste de toda la cartera, el reparto por tipo de activo (valor actual), los tres mejores y peores activos del año por rendimiento y la tabla por activo con compras (lotes abiertos), invertido, precio medio de compra, precio actual, % y coste vendido, coste en cartera, valor actual, peso en el año, rendimiento en € y % y una fila de total.
- **Días y velas extremos**: los cinco días que más se ganó y más se perdió (cierre contra el cierre anterior) y las cinco velas diarias con más subida y más bajada (del primer al último snapshot del día, con máximo y mínimo), del año elegido o de todo el histórico, ordenados por € o por %.

Lo calcula el servidor. Las compras salen de `stores/compras_anuales.py` (`GET /api/metricas/compras-anuales`) con el mismo FIFO de posición que la ficha del activo (`rendimiento_activo.comprasPorAnio`), así que la suma de todos los años cuadra con el invertido bruto de la cartera. Los días y velas salen de `core/dias_extremos.py` (`GET /api/portfolio/dias-extremos`) sobre el histórico de snapshots. Notas:

- El coste es el bruto del lote (comisiones incluidas): el rendimiento de cada año ya va neto de ellas. El precio medio es el coste de todo lo comprado ese año entre las participaciones compradas.
- Lo vendido solo aparece como % y coste vendido; su ganancia o pérdida está en Ventas.
- Lo que el FIFO descuenta por comisiones (la comisión en cripto de una venta y la de red de una transferencia enviada o entre wallets) va en la columna **Comisiones** y no cuenta como vendido. `stores/eventos_posicion.py` emite esas comisiones como eventos aparte (`esComision`), lo que no cambia los lotes vivos.
- Los títulos recibidos en un canje neutral cuentan en el año de los entregados.
- Los importes en otra divisa se pasan a euros con el cambio de hoy; si falta, se suman sin convertir y la página lo avisa.
- En días y velas se quita el dinero que entró o salió: una compra no cuenta como ganancia. El porcentaje es sobre el valor al empezar. En cada tramo entre snapshots se usa, entre el flujo guardado y el cambio del invertido, el que mejor explica el cambio de valor; si hubo que estimarlo y aun así queda más de un 5 % sin explicar, el tramo se toma como un salto de datos y no cuenta (`core/dias_extremos.py`, `UMBRAL_SALTO_ESTIMADO`). Las filas con algún tramo estimado salen con `*`; un tramo que cubre varios días por falta de snapshots indica cuántos.
- Al pulsar una fila se abre el gráfico de velas diarias, con un mes a cada lado. La vela elegida tiene sus valores reales y las demás se desplazan lo que entró o salió entre ellas y ese día (`flujoPrevio` de cada vela), para que las compras y ventas no dibujen escalones.

**Wrapped del año** — popup del menú **···** (`js/core/wrapped.js`). La fecha de salida (20 de diciembre, `WR_DIA_SALIDA`) la aplica el navegador; el servidor devuelve todos los años con datos.

- Inversiones: `GET /api/portfolio/wrapped` (años) y `GET /api/portfolio/wrapped/<año>`, en `stores/wrapped_inversiones.py`. Resultado = latente al acabar − latente al empezar + realizado en el año (FIFO de Ventas, sin antiaplicación); el % es sobre el valor inicial más lo comprado. Se calcula al vuelo desde `asset_snapshots`; `POST /api/snapshots/purge` guarda antes los años cerrados afectados en `wrapped_anual`.
- Dinero: `js/finanzas/wrapped-dinero.js`, en el navegador, con `/api/gastos/todos` y `/api/ingresos/todos`.

**Estacionales** — página en **Planificación › Estacionales** (módulo Planes) con el resultado de tu dinero por años y meses, con las posiciones reales de cada día, para todo, unos tipos o los activos elegidos. Se calcula entero en el navegador; no hay ruta nueva en el servidor:

- Datos: `GET /api/activos` y, por activo, `GET /api/activos/<id>/grafico?rango=TODO&tv=<ticker>` (la serie del gráfico de la ficha: valor de la posición y precio en euros de cada día, de las velas de TradingView o de los snapshots, y las operaciones con `precioEur`). Cuatro peticiones a la vez como mucho y media hora de caché en la página; se piden al entrar, y elegir activos o unidad solo recalcula. Entran los activos que alguna vez tuvieron cantidad, vendidos incluidos.
- Posición por día (`estPosicionPorDia` en `js/cartera/estacionales-calculo.js`): cantidad = valor / precio. El precio va al día de sesión (`estDiaSesion`: el feed fecha la vela en la apertura UTC, con oro y divisas a las 21:00-23:00 de la víspera; se suman 4 h). La cantidad va a la fecha local del instante, que es la que usa el servidor (`date.fromtimestamp`), y se le suman las operaciones posteriores a esa fecha que aún no recoge (la vela del oro del viernes lleva la cantidad del jueves).
- Resultado diario (`estDiarioDinero`): cantidad de ayer × (precio de hoy − precio de ayer) + Σ cantidad con signo × (cierre − precio de la operación). El capital del día es el valor al cierre anterior de todo lo que se tenía (también lo de mercados cerrados ese día) más lo comprado ese día. En euros se suma; en % se encadena resultado / capital de cada día (rentabilidad ponderada en el tiempo).
- Años y meses (`estSeriesAnuales`, `estTablaMensual`, `estTotales`): acumulados desde el 1 de enero; un mes sin ningún día con dinero queda vacío. Un año cuyo primer día con dinero cae pasada la primera semana se marca con `*`. La media anual y la columna Año cuentan los años cerrados (todos menos el año en curso).
- Selección por tipo (`estAlternarTipo`): con todo elegido, un tipo deja solo ese tipo; si no, lo añade o, si estaba entero, lo quita; quitar el último vuelve a todo.
- Orden y comparativa: los activos siguen el orden de la Vista general (`order` de `/api/activos`, el del sidebar). La comparativa lleva una fila con lo elegido y una por activo, sin filas por tipo.
- No incluye comisiones ni dividendos; lo recibido sin compra (staking, transferencias) sube la cantidad sin contar como ganancia.
- Preferencias en `chartViewPrefs`: `estacionalesSeleccion` (`*` = todos, o ids separados por comas), `estacionalesModo` (`eur`/`pct`), `estacionalesEscala`, `estacionalesAniosElegidos` (`*` o sin guardar = todos los años; aparte de los años de la ficha) y `estacionalesPlegados` (bloques cerrados: `grafico`, `tabla`, `comparativa`). Los bloques son `<details>` nativos; al reabrir el del gráfico se llama a `resize()` de Chart.js. Los botones de año y de tipo anulan el tope de 560 px con scroll de `.metricasPage .mToggleGroup`; la caja de años mide lo que sus botones y crece con cada año hasta el ancho de la tarjeta, donde baja de fila.

**Flujo incoherente al guardar un snapshot** — `stores/flujos_snapshot.flujoCoherente` guarda el flujo vacío (NULL, «no fiable») cuando deja sin explicar más de un 5 % del valor anterior y el cambio del invertido lo explica mejor. Pasa con un total de caja que no corresponde al tramo, por ejemplo tras una restauración: había un flujo de 0 € en un tramo con 1.604 € comprados. Una venta con mucha plusvalía no cae ahí, porque lo cobrado explica el cambio de valor. Con el flujo vacío, TWR y XIRR usan para ese tramo el cambio del invertido, como en los snapshots anteriores a que existiera el flujo.

---

## Efecto activo y efecto divisa

Un activo comprado en dólares mostraba un único número de rendimiento en euros, y ese número mezclaba dos cosas que no tienen nada que ver: lo que hizo el activo y lo que hizo el dólar. La ficha del activo ahora lo separa:

```
resultado total = V₁·r₁ − V₀·r₀
efecto activo   = (V₁ − V₀)·r₀     ← el activo, al tipo de cambio del día de la compra
efecto divisa   = V₁·(r₁ − r₀)     ← la divisa, sobre la posición que hay hoy
```

Los dos suman exactamente el total, así que el desglose no contradice a la cifra que ya se venía mostrando. En los activos en euros la línea no aparece: no hay nada que separar.

**Tipos de cambio históricos.** Hace falta el cambio **del día de cada operación**, y ese dato no estaba en ninguna parte: las operaciones guardan importe y divisa, pero el tipo al que se cruzaron se perdía. Se reconstruye pidiendo series diarias a Yahoo Finance (`USDEUR=X`) y se cachea en la tabla `fx_rates` de cada portfolio — en SQLite y no en memoria, para que un reinicio no signifique volver a gastar la cuota. Un tipo de una fecha pasada no cambia nunca, así que no caduca.

En **Ajustes › Datos › Tipos de cambio históricos** se ve cuántas operaciones están pendientes de tipo y se rellenan por tandas (una cartera con años de historia son cientos de peticiones; pedirlas de una vez acabaría en timeout). Para los sábados, domingos y festivos —cuando el mercado de divisas cierra— se usa el último cierre anterior y se anota cuál se usó: decirlo es preferible a interpolar un tipo que nunca existió.

---

## Histórico del portfolio

Los puntos de evolución los programaba un `setInterval` del navegador: una semana sin abrir la web era una semana sin histórico, y desde que la rentabilidad anual se calcula con Modified Dietz sobre esos puntos, cada hueco degrada la métrica.

Ahora hay un **hilo en el servidor** (`admin/snapshot_scheduler.py`) que hace el mismo trabajo, con el mismo intervalo de Ajustes y contra la misma función de escritura, de modo que los dos caminos no pueden divergir. Valora la cartera sin navegador de por medio (`stores/valoracion.py`) reutilizando el FIFO del servidor para la posición viva y el mismo despacho de cotizaciones que `/api/market/quote` (`stores/market_data.py`).

No se duplican puntos: el hueco horario lo reclama quien llegue primero, y el servidor espera un margen de gracia por si hay una pestaña abierta que ya tiene los precios en pantalla, para no pedir las cotizaciones dos veces.

```ini
[mercado]
snapshot_servidor = true                  ; env MERCADO_SNAPSHOT_SERVIDOR
snapshot_servidor_gracia_segundos = 120   ; env MERCADO_SNAPSHOT_GRACIA
snapshot_intervalo_minimo_segundos = 60   ; suelo, el intervalo real se elige en Ajustes
```

El intervalo y el alcance (solo el portfolio activo o todos) se eligen en **Ajustes › Automatización › Evolución del portfolio**. Con `snapshot_servidor = false` el histórico vuelve a depender del navegador.

---

## Telegram: avisos, alertas de precio y comandos

Un bot de Telegram (lo creas con [@BotFather](https://t.me/BotFather) y pegas el token y tu ID de chat en **Ajustes › Conexiones › Telegram**; el token se guarda cifrado en `API/telegram.key`) hace de canal del servidor hacia el móvil. Antes de nada, abre el chat con el bot y pulsa **Iniciar**: un bot no puede escribirle primero a nadie.

**Qué avisa.** Cada tipo se activa o se apaga por separado en **Ajustes › Avisos**:

| Tipo | Avisa de |
|---|---|
| Proveedores | cuota agotada de un proveedor de cotizaciones, o sin respuesta o fallo mantenidos durante `[proveedores] aviso_margen_segundos` sin ninguna cotización buena (15 min de fábrica; el mismo problema no se repite en 30 min), cuando vuelve a responder, y un activo que lleva más de 6 h valorado con un valor de reserva |
| Copias de seguridad | copia manual o automática creada (nombre, tamaño, cuántas hay), copia o restauración fallida, copia restaurada o eliminada |
| Enviar el fichero de las copias automáticas y al actualizar | cada copia automática, y la que se hace al pulsar Actualizar, llega como ZIP, con las claves de API si se incluyen en las copias; si supera los 50 MB de Telegram solo llega un aviso (desactivado de fábrica). Las demás copias manuales no se envían |
| Alertas de precio | un activo llega al precio fijado o se mueve en el día el % pedido; cada alerta salta una vez |
| Caídas y subidas bruscas | un activo cae o sube el % fijado dentro de la ventana elegida (15 min, 1 h, 4 h o 24 h), medido desde el máximo o el mínimo de la ventana; no repite aviso del mismo activo hasta pasado el enfriamiento |
| Rentabilidad y precio medio | tu posición gana o pierde el % o los euros fijados, o su precio se aleja de tu precio medio el % pedido; avisa al cruzar el umbral y no repite hasta volver a cruzarlo |
| Valor y peso de la cartera | el valor total baja o sube del importe fijado, cae el % pedido en una ventana, o un activo supera el % de la cartera fijado |
| Movimientos en las wallets | movimientos nuevos, saldo fuera de los límites, wallet que despierta o actividad sospechosa de las wallets con su interruptor encendido en Cripto › Seguimiento; monedas de Satoshi gastadas, si está activada esa vigilancia |
| Seguridad | una IP agota los intentos de login, cambio de contraseña o de usuario, verificación en dos pasos activada, desactivada o usada la frase de recuperación |
| Estado del servidor | servidor iniciado, base de datos dañada al arrancar (reparada o restaurada), disco casi lleno, más de una hora sin guardar snapshots por falta de precios o tipos de cambio. El aviso de aplicación caída lo manda el vigilante y no depende de este interruptor |
| Versión nueva | hay una versión publicada más nueva que la instalada (una vez por versión) |
| Inicio de sesión | cada login correcto, con o sin verificación en dos pasos, con la IP de origen (desactivado de fábrica) |
| Resumen diario | valor, invertido, resultado, variación a 24 h y posiciones de cada cartera, más sus alertas activas, a la hora elegida (desactivado de fábrica) |

**Cómo se distinguen.** Cada aviso llega con una imagen de cabecera que indica su tipo y su gravedad (correcto, información, atención o crítico), y el texto debajo. Si la imagen no se puede enviar, el aviso sale igualmente como texto. Los códigos de verificación, las respuestas a comandos y el fichero de cada copia no llevan cabecera. Las imágenes están en `python/core/datos/avisos/` y se generan con `python tools/generar_imagenes_avisos.py`, que requiere Playwright con Chromium solo para ese paso.

**Alertas de precio.** Pestaña *Alertas* en la ficha de cada activo: precio igual o superior a X, igual o inferior a X, o variación del día de ±N %. El servidor las comprueba cada `[avisos] alertas_intervalo_minutos` aunque la web esté cerrada, pidiendo solo la cotización de los activos que tienen alguna alerta activa. Cada alerta salta **una vez** y queda marcada hasta que la reactives.

**Menú Alertas.** **Planificación › Alertas** reúne todas las alertas de la cartera en una lista filtrable por tipo y por activo, con un formulario que pide solo los campos del tipo elegido; al lado, una columna avisa si el bot de Telegram no está configurado, está silenciado o tiene apagada alguna categoría de alertas en Ajustes › Avisos (con un botón que lleva allí), y enseña los cinco últimos avisos y qué vigila cada familia. La pestaña *Alertas* de la ficha de cada activo usa el mismo formulario con el activo ya fijado y enseña sus alertas junto a las generales que también lo vigilan. **Planificación › Últimos avisos** lista lo que ha saltado. Además de las de precio hay estos tipos, que no se desactivan al saltar:

| Tipo | Avisa cuando | Sobre |
|---|---|---|
| Caída / subida brusca | cae (o sube) un X % en menos de 15 min, 1 h, 4 h o 24 h, medido desde el máximo (o el mínimo) de la ventana | un activo, o todos los que tienen posición |
| Rentabilidad de la posición | la ganancia o la pérdida, con comisiones, llega a X % o a X € | un activo con posición, o todos |
| Precio frente a tu precio medio | el precio queda un X % por debajo (o por encima) del precio medio de compra, sin comisiones | un activo con posición, o todos |
| Sin cotización | un activo lleva más de 1, 3, 6, 12 o 24 h sin poder cotizarse | un activo, o todos (categoría «Proveedores» de Telegram) |
| Valor total de la cartera | el valor en euros baja o sube de X € | la cartera |
| Caída de la cartera | el valor cae un X % en menos de 1, 4 o 24 h | la cartera |
| Peso de un activo | un activo supera el X % del valor de la cartera | un activo, o cualquiera |

Las de movimiento (caídas y subidas) vuelven a medir desde el último aviso; las demás avisan al **entrar** en la condición y no repiten hasta que salen de ella y vuelven a entrar. En todas, el enfriamiento (15 min a 24 h) es el tiempo mínimo entre dos avisos de lo mismo. Cada `[avisos] reglas_intervalo_minutos` el servidor pide la cotización de los activos vigilados y guarda una muestra (tabla `muestras_precio`, que se purga sola pasadas 24 h); las reglas de cartera valoran además la cartera entera y guardan su valor en `muestras_cartera`. Una valoración incompleta (sin un tipo de cambio o con mucho valor de reserva) no se usa. Coste: una cotización por activo vigilado en cada pasada, más la valoración de la cartera si hay reglas de cartera; con muchos activos y un proveedor de cuota baja, sube el intervalo. Las ventanas cortas necesitan pasadas frecuentes: con un intervalo de 10 min, una ventana de 15 min solo ve dos precios.

**Comandos.** Escríbeselos al bot (solo contesta al chat guardado en Ajustes; a cualquier otro lo ignora sin responder):

| Comando | Qué hace |
|---|---|
| `/status` (o `/estado`) | versión, base de datos, disco, última copia, hilos de fondo |
| `/cartera` · `/activos` · `/precio btc` | valor de la cartera, cotizaciones |
| `/alertas` | ver las alertas activas (se crean y borran desde la web) |
| `/backup` · `/backups` | hacer una copia ahora, ver las últimas |
| `/proveedores` | llamadas de hoy a cada proveedor |
| `/ping` | comprobar que el bot responde |
| `/comandos` (o `/ayuda`) | lista de comandos disponibles |

### Aviso si la aplicación no responde

La aplicación no puede avisar de que está caída, así que lo hace un proceso aparte: `python/vigilante.py`. Pregunta a `/api/health` cada `[vigilante] intervalo_segundos` y avisa tras `fallos_para_avisar` comprobaciones fallidas seguidas (distingue «no responde» de «responde pero degradado»), recuerda cada `recordatorio_minutos` mientras siga mal y cuenta cuánto duró cuando vuelve.

- **Docker:** ya va incluido como el servicio `vigilante` de `docker-compose.yml`. Pregunta por Caddy —la misma puerta por la que entra el navegador—, así que también se entera de que el proxy se ha caído.
- **Sin Docker:** lánzalo junto al servidor con `python python/vigilante.py` (otra terminal, o una tarea programada al iniciar el sistema / un servicio de systemd). Lee `.env` para poder descifrar el token.

```ini
[avisos]
alertas_intervalo_minutos = 5      ; env AVISOS_ALERTAS_MINUTOS · 0 no las vigila
reglas_intervalo_minutos = 5       ; env AVISOS_REGLAS_MINUTOS · pasada de las reglas de alerta · 0 no las vigila
espacio_minimo_mb = 1024           ; env AVISOS_ESPACIO_MINIMO_MB · aviso de disco casi lleno

[vigilante]
url =                              ; env VIGILANTE_URL · vacío = 127.0.0.1:<puerto>/api/health · admite latido:<fichero>
intervalo_segundos = 30            ; env VIGILANTE_INTERVALO
fallos_para_avisar = 3             ; env VIGILANTE_FALLOS
recordatorio_minutos = 60          ; env VIGILANTE_RECORDATORIO_MINUTOS · 0 no repite
```

Los avisos se activan o apagan por tipo en Ajustes › Avisos.

---

## Base de datos y backups

- **BD activa:** `data/portfolios/<id>.db` (una por portfolio; `data/portfolio.db` es solo el fichero heredado de versiones anteriores)
- **Backups:** `data/backups/` — ZIP con todos los portfolios, ajustes y preferencias. Los del botón se llaman `backup_<fecha>.zip`; los de la frecuencia de **Auto-backup** llevan `_auto` y salen en la misma lista de Ajustes, desde donde se restauran. **Límite de backups** rota unos y otros
- **Réplica fuera del disco de datos:** con `PORTFOLIO_HOST_REPLICA_DIR` en `.env` (Docker) o `[backups] replica_dir` en `config.ini` (sin Docker), cada copia automática se copia también a esa carpeta, pensada para otro disco o un NAS. La réplica se verifica al escribirla (ZIP íntegro e `integrity_check` de cada portfolio) y rota sola según `[backups] replica_max_copias` (30 por defecto). Si falla, la copia local sigue valiendo y llega un aviso por Telegram; si la carpeta está en el mismo disco que los datos, lo avisa el log
- **Copias previas a una migración de esquema:** `data/backups/auto/` — exentas de rotación (ver más abajo). Ahí quedan también los `.db` diarios que hacía el auto-backup hasta la 2.1.0; siguen valiendo como último recurso si la BD activa aparece dañada
- **Qué lleva una copia:** la base de datos y las preferencias de cada portfolio (paneles, métricas del panel superior, módulos y la Watchlist), los ajustes generales y, cifradas, las wallets de Cripto › Seguimiento, la libreta y el catálogo. Las claves de API solo entran con «Incluir las claves de API en las copias»; la «Contraseña de las copias» de Ajustes › Datos las protege, junto con las wallets, para poder abrirlas en otro servidor. Se quedan fuera las preferencias de vista del navegador (filtros, orden de tablas, tema)
- **Qué comprueba restaurar:** cada base se valida antes de escribirla y, ya escrita, se compara tabla a tabla con la copia. Los perfiles y preferencias que no estaban en la copia se mueven a `data/deleted/`. Lo que no se ha podido recuperar sale en el aviso de «restauración parcial»
- **Importar un ZIP de export:** los datos y la configuración van a la cartera de destino, sea cual sea su id. Importarlo como cartera nueva también se lleva su configuración
- **Copias previas a una restauración:** `data/pre_restore/<fecha>/` — se crean solas antes de sobrescribir nada, por si restauras el backup equivocado
- **Temporales y bloqueos:** `data/tmp/` — copias a medio hacer y los ficheros con los que los dos workers de gunicorn se coordinan. Se puede vaciar con el servidor parado; no contiene nada que se necesite conservar

Al arrancar se verifica la integridad de la BD activa (`integrity_check` + `foreign_key_check`). Si falla, se intenta reparar y, si no es posible, se restaura desde el backup automático válido más reciente. La copia automática que toque ese día se hace justo después, en segundo plano, para no retrasar el arranque. Solo se hace antes de empezar a atender si la BD activa tiene pendiente una migración de esquema.

El esquema se actualiza solo. Lleva su número en `PRAGMA user_version`, y antes de subirlo se guarda una copia identificable y **exenta de la rotación** — `data/backups/auto/<portfolio>_pre-esquema-N-a-M_*.db` — que es el punto de retorno si una actualización sale mal. El detalle está en [Actualizar](#actualizar).

Dentro de la BD del portfolio hay dos tablas que son **caché y no datos del usuario** — `fx_rates` (tipos de cambio históricos) y `benchmark_prices` (cierres de los índices). Se pueden borrar sin perder nada: se vuelven a bajar, a costa de gastar cuota del proveedor. Los `portfolio_snapshots`, en cambio, no se reconstruyen, así que el purgado desde Ajustes vuelca antes una copia en JSON a `data/pre_restore/`.

### Esquema de la base (versión 44)

Cada portfolio es un fichero SQLite con **57 tablas**, en el esquema 44 (`ESQUEMA_VERSION` en `core/db.py`). Los diagramas muestran solo las claves y las columnas que enlazan tablas; el resto de columnas está en `_SCHEMA` y en los pasos `@_migracion(N)` del mismo fichero.

- **Línea continua** — clave foránea real con `ON DELETE CASCADE`: borrar el padre se lleva las filas hijas.
- **Línea discontinua** — referencia por convención, sin clave foránea. Es a propósito: tablas como `operaciones` se reescriben enteras en cada guardado (DELETE + INSERT) y una cascada vaciaría lo que cuelga de ellas. Un identificador que ya no existe se ignora al leer.

Cómo se guardan los números:

- **Importes en euros** — en céntimos enteros, en columnas `INTEGER` con sufijo `_cent` (`cantidad_cent`, `total_cent`…). La columna de texto del mismo nombre sin sufijo guarda solo lo que no cabe en céntimos exactos: otra divisa, más de dos decimales o un texto ilegible. Si `_cent` es nulo, el importe es ese texto (ver `core/centimos.py`).
- **Precios, cantidades y tipos de cambio** — como `TEXT`, y se calculan en `Decimal` (ver `core/dinero.py`).
- **Snapshots y cierres de índices** — como `REAL`.

#### Inversión: activos, planes y cripto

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
        TEXT fx_rate "tipo de cambio del día"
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
        TEXT asset_id FK "NULL = toda la cartera"
        TEXT valor
    }
    alertas_reglas_avisos {
        INTEGER regla_id PK,FK
        TEXT clave PK "activo o *cartera*"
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

    activos ||--o{ activo_rows : "compras y ventas"
    activos ||--o{ activo_operation_rows : "órdenes"
    activos ||--o{ activo_conversion_rows : "conversiones"
    activos ||--o{ alertas_precio : "alertas"
    activos |o--o{ alertas_reglas : "reglas"
    alertas_reglas ||--o{ alertas_reglas_avisos : "último aviso"
    activos ||--o{ muestras_precio : "muestras"
    activos ||--o{ planes_inversion : "plan en la ficha"
    activos ||--o{ planes_cartera_activos : "incluido en"
    planes_cartera ||--o{ planes_cartera_activos : "agrupa"
    planes_cartera ||--o{ planes_cartera_operaciones : "agrupa"
    operaciones ||..o{ planes_cartera_operaciones : "operacion_id"
    activos ||..o{ operaciones : "asset_id"
    activos ||..o{ ventas : "asset_id"
    ventas_years ||..o{ ventas : "year"
    activos ||--o{ canjes : "origen / destino"
    activos ||..o{ asset_snapshots : "asset_id"
    activos |o..o{ asset_price_snapshots : "asset_id"
    activos ||..o{ transacciones : "asset_id"
    staking_criptos ||--o{ staking_rows : "recompensas"
    earn_criptos ||--o{ earn_rows : "rendimientos"
    stablecoins_catalog ||..o| stablecoins_enabled : "activada"
    stablecoins_catalog ||..o{ stablecoins_rows : "stablecoin_symbol"
```

#### Dinero: cuentas, gastos, ingresos y deudas

```mermaid
erDiagram
    cuentas {
        TEXT id PK
        TEXT tipo "banco | ahorro | exchange | broker"
        INTEGER dividendos "1 = cobra los dividendos"
        INTEGER ahorro "1 = sale en Cuenta de ahorro"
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
        TEXT cuentas_cobro "JSON por mes"
        TEXT financiacion_id "deuda que genera la fila"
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
        TEXT cuentas_cobro "JSON por mes"
        TEXT pagas_extra "JSON: nombre, mes, importe"
    }
    dividendos {
        INTEGER id PK
        TEXT instrumento
        TEXT cuenta
    }

    cuentas ||--o| cuenta_remunerada_vinculo : "una por lado"
    cuentas_remuneradas ||--o| cuenta_remunerada_vinculo : "una por lado"
    cuentas_remuneradas ||--o{ intereses_v2 : "intereses"
    cuentas ||..o{ transferencias : "origen / destino"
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

Los pagos de las deudas son filas de `mensualidades` que genera el servidor (`stores/deudas_mensualidades.py`). Su `financiacion_id` es el id de la compra financiada, o el de la hipoteca o el microcrédito con el prefijo `hipoteca:` o `microcredito:`. En las mensualidades escritas a mano está vacío.

En las columnas `cuenta` de gastos, ingresos y mensualidades, vacío significa la cuenta bancaria: es lo que eran todas antes del esquema 11. En `dividendos`, vacío significa la cuenta marcada con `cuentas.dividendos`.

#### Tablas sueltas

No enlazan con ninguna otra.

| Ámbito | Tablas |
|---|---|
| Otras inversiones | `renta_fija`, `bonos`, `private_market`, `trading` |
| Intereses y dividendos | `intereses` (la de antes de las cuentas remuneradas), `dividendo_calendar` |
| Catálogos | `gastos_tipos`, `ingresos_tipos` |
| Histórico | `portfolio_snapshots`, `snapshot_flujo_base` (total de caja del último flujo calculado), `snapshot_jobs` (reserva del hueco horario entre workers), `wrapped_anual` (wrapped de los años cerrados cuyo histórico se purgó) |
| Alertas | `muestras_cartera` (valor reciente de la cartera, para las reglas de caída) |
| Caché, se puede borrar | `fx_rates`, `benchmark_prices` |
| Control | `settings`, `revisiones_anuales` (contador por año que evita pisar un guardado más reciente) |

Si un cambio sube `ESQUEMA_VERSION`, este apartado se actualiza en la misma versión.

### Qué lleva el ZIP de «Exportar como ZIP»

| Fichero | Qué es |
|---|---|
| `portfolio-export-<fecha>.json` | Volcado de todas las tablas del portfolio activo |
| `portfolio-<fecha>.db` | La base de datos, copiada en caliente sin páginas a medias |
| `ajustes.json` y `prefs_<portfolio>.json` | Ajustes del servidor y preferencias del portfolio |
| `ui.json` | Preferencias de la interfaz: orden de las tarjetas de Ajustes, orden de cada tabla y modos de visualización |
| `claves-api.json` | Las claves de los proveedores y la del Atajo. **Solo si marcas la casilla** |

`ui.json` lo manda el navegador al pulsar el botón, porque esas preferencias viven en su `localStorage` y el servidor no las ve. Al importar se vuelven a escribir en el navegador que hace la importación.

> **La casilla de las claves convierte el archivo en un secreto.** Van sin cifrar, y a propósito: guardadas con la `SECRET_KEY` solo se podrían restaurar en un servidor que la conservara —y entonces no se habían perdido—. Al importarlas se vuelven a cifrar con la clave de la instalación de destino, que es lo que hace que la copia sirva después de reinstalar de cero. Guarda ese ZIP como guardarías una contraseña.

Backup manual rápido (con el servidor parado):

```bash
cp data/portfolios/principal.db data/portfolios/principal.db.bak
```

### Si algo no se guarda

Los mensajes de error de guardado dicen la causa (permisos del volumen, disco
lleno, sistema de ficheros de solo lectura, base de datos bloqueada). Para ver
el estado completo, con la sesión iniciada:

```
http://<servidor>:<puerto>/api/health
```

El bloque `almacenamiento` lista **la ruta que la aplicación ha resuelto dentro
del contenedor** para cada directorio y si puede escribir en ella, y `proceso`
el uid/gid con el que corre. Con Docker, casi todos los "no me guarda" se ven
ahí: o la ruta no es la que se creía tener montada, o el usuario del contenedor
no puede escribir en ella ([permisos de los volúmenes](#permisos-de-los-volúmenes-linux)).

Lo mismo queda registrado al arrancar; en el contenedor:

```bash
docker compose logs | grep "\[rutas\]"
```

---

## Seguridad

Todo lo que decide si una petición entra o no está recogido en `core/seguridad_app.py`, montado sobre Flask con `instalar(app)`. Estaba suelto en `server.py` como una sucesión de `@app.before_request`, y eso lo dejaba **fuera del alcance de los tests**: importar `server` escribe sobre los datos reales, así que la suite tiene prohibido importarlo y los cinco controles que filtran cada petición eran justo lo único que nadie comprobaba.

El orden de registro importa:

1. **CSRF** — barato, y rechaza antes de tocar nada (`403`).
2. **Tope de cuerpo** — corta los cuerpos enormes antes de leerlos (`413`). `[server] max_cuerpo_mb`, con un tope aparte para importaciones y restauraciones.
3. **Límite de escrituras** — cuenta solo lo que va a llegar a la vista (`429` con `Retry-After`).
4. **Sesión** — el último, para que un `401` no revele si el endpoint existía o si el token era válido.
5. **Cabeceras de respuesta** — `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (cámara, micrófono, geolocalización y pagos cerrados), CSP y, solo detrás de [un proxy HTTPS propio](#si-ya-tienes-tu-propio-proxy-delante), `Strict-Transport-Security`.

### HTTPS

La aplicación habla HTTP y no termina TLS ella misma. Sin nada delante, el `POST /login` lleva la contraseña en el cuerpo y la respuesta devuelve la cookie de sesión, las dos cosas en texto plano: quien comparta la wifi, el switch o el punto de acceso puede leerlas y entrar. No es un riesgo teórico, es leer un paquete.

**Se activa desde la propia aplicación: Ajustes › Seguridad › HTTPS.** No hay que reiniciar nada ni tocar ningún fichero. El HTTPS va en **su propio puerto** (5443 de fábrica): `https://192.168.1.50:5443`. El de siempre, `http://192.168.1.50:5080`, **sigue funcionando en claro**, así que un certificado que deja de valer no deja a nadie fuera.

1. **Repasa la lista de nombres.** Llega rellena con la dirección por la que has entrado y con la IP del servidor en la red local: esa la calcula `docker-up.sh` en el host y se la pasa al contenedor, porque desde dentro solo se ve la red de Compose. Añade cualquier otra con la que entres —otro nombre DNS, la IP del túnel—, porque **el certificado solo vale para las que estén escritas**.
2. **Pulsa *Emitir el certificado*.** Se emite, y **no cambia nada todavía**: sigues entrando por la misma dirección y en claro. Lo único que pasa es que a partir de ahí la CA existe y se puede descargar.
3. **Instálalo en cada aparato desde el que entres**, con las instrucciones que trae el propio panel para iOS, Android, Windows, macOS y Firefox. Este paso va **antes** de encender el HTTPS a propósito, y es el orden lo que arregla la trampa: con el TLS ya puesto, un aparato sin la CA se encuentra el aviso del navegador justo delante de la página desde la que tendría que descargarla.
4. **Compruébalo, con el HTTPS todavía apagado.** Son dos preguntas distintas y hay un botón para cada una:
   - ***Probar desde el servidor*** abre una conexión TLS por cada nombre declarado y valida el certificado contra esa misma CA: dice cuál no está cubierto y cuántos días le quedan al que caduca antes.
   - ***Comprobar en este aparato*** lo hace el propio panel: le pide al navegador que tienes delante `https://<tu-servidor>:5443`, el puerto del HTTPS, que antes de activarlo sirve solo una página fija con **ese mismo certificado**. Si el navegador la valida, la CA está bien instalada aquí y el HTTPS va a funcionar; si no se fía, la petición falla y el panel lo dice, con el HTTPS todavía apagado. Repítelo desde cada aparato: abre el panel en el móvil y púlsalo allí.
5. **Y entonces sí, *Activar HTTPS*.** El botón se habilita cuando la comprobación de este aparato ha salido bien —si no ha podido hacerse, hay una casilla para confirmarlo a mano—. Se abre el HTTPS en su puerto y la página se recarga sola en `https://IP:5443`.

El paso 4 existe porque **instalar un certificado parece que ha ido bien aunque no haya ido**. Windows dice «La importación se completó correctamente» aunque lo hayas dejado en el almacén *Personal*, que no sirve para confiar en nada; iOS lo instala pero no se fía hasta que activas el interruptor de Ajustes de confianza; y Firefox ni mira el almacén del sistema. Sin comprobarlo, todo eso se descubre al encender el HTTPS, o sea desde el otro lado del aviso.

Emitir y encender eran la misma pulsación, y en ese orden no puede salir bien: cuando volvía la respuesta, el puerto ya solo hablaba TLS con un certificado que ningún aparato reconocía, así que el navegador cortaba y dejaba fuera **antes** de haber podido descargar lo que habría dejado entrar. Para no tocar el puerto por el que estás entrando, el certificado se emite en el puerto del HTTPS (5443 por defecto), que hasta activarlo solo sirve la página de comprobación.

#### Cómo está montado, y por qué así

Quien termina el TLS es un **Caddy** que va siempre en el stack, delante de la aplicación. Es él quien publica el puerto; la aplicación ya no lo publica y solo se llega a ella a través del proxy.

Eso último importa: si el puerto de la aplicación siguiera abierto en la LAN, bastaría con escribirlo en la barra para saltarse el TLS, y tener el proxy delante no serviría de nada.

Activar el HTTPS es la aplicación mandándole a Caddy una configuración nueva por su **API de admin**, que vive en la red interna de Compose y no se publica al host. Son dos configuraciones, una por pulsación:

```
1. Emitir  ──POST :2019/load──> Caddy ─┬─ el puerto de siempre sigue en claro
                                       └─ emite el certificado en un puerto interno,
                                          y con él crea la CA que vas a instalar

2. Activar ──POST :2019/load──> Caddy ─┬─ abre el HTTPS en su puerto (5443)
                                       ├─ con el mismo certificado, ya instalado
                                       └─ el puerto de siempre sigue en claro
```

#### La comprobación, en el mismo puerto del HTTPS

No hay un puerto aparte para comprobar el certificado: se usa el del HTTPS (5443 por defecto).

- **Antes de activar**, ese puerto sirve **una página fija** con el certificado ya emitido, y **no hace `reverse_proxy` a nada**: no es una entrada a la aplicación, no lleva sesión y lo único que contesta es que el certificado funciona.
- **Con el HTTPS activado**, ese mismo puerto sirve la aplicación, y un aparato nuevo se comprueba contra ella. Como el puerto principal sigue en claro, comprobar no arriesga la entrada.

El panel lo pide con `fetch` en modo `no-cors`: la respuesta llega opaca, pero solo llega si el navegador ha aceptado el certificado, que es lo único que se quiere saber. Está publicado porque esa pregunta —*¿se fía este móvil de la CA que acabo de instalar?*— solo la puede contestar el aparato que la hace.

#### Certificados existentes y aparatos conectados

Al final del panel de HTTPS hay dos listas:

- **Certificados que hay ahora mismo** (`GET /api/tls/certificados`). Muestra la raíz y la intermedia de la CA interna, que se piden por la API de admin de Caddy, y el certificado que el proxy entrega para cada nombre de la lista. Este último se obtiene con un handshake por nombre, validado contra esa misma CA, y los nombres que reciben el mismo certificado salen agrupados. De cada certificado se ve quién lo emite, qué nombres cubre, la fecha de emisión, la de caducidad y la huella SHA-256, que es la misma que enseñan iOS, macOS y Windows al instalar el perfil. Antes de activar el HTTPS se mira el puerto de comprobación, igual que en «Probar desde el servidor». Esta lista no se carga al abrir la página; se pide con el botón.
- **Aparatos que entran por HTTPS** (`GET /api/tls/aparatos`; `DELETE` la vacía). Cada aparato (pareja de IP y navegador) que ha abierto una conexión cifrada con el servidor, con la versión de TLS, el ALPN, el cifrado y el nombre (SNI) por el que llegó, y la primera y la última vez que se vio. Un punto verde indica que ese aparato ha iniciado sesión. Vaciar la lista no cierra ninguna sesión.

Los datos del handshake los añade Caddy solo en el sitio cifrado, con las cabeceras `X-Tls-Version`, `X-Tls-Cipher`, `X-Tls-Server-Name` y `X-Tls-Proto`. `header_up` sustituye las que mande el cliente con el mismo nombre. La aplicación solo apunta peticiones que llegan cifradas y con un proxy declarado (`PROXY_FIX_HOPS` / `[server] proxy_saltos` > 0). Sin proxy delante esas cabeceras las podría inventar cualquiera, así que no se registra nada. Con el HTTPS impuesto por `.env` el proxy no es este Caddy: los aparatos se apuntan igual, pero sin datos del handshake.

La lista se guarda en `data/tls/aparatos.json`, con un máximo de 200 aparatos; al pasarlo se olvidan los que llevan más tiempo sin aparecer. Cada aparato se vuelve a escribir como mucho cada 5 minutos, salvo cuando inicia sesión. Si `aparatos.json` se corrompe, se empieza una lista nueva y la aplicación sigue funcionando.

#### Cerrar la sesión de un aparato y bloquear su IP

Cada fila de la lista de aparatos tiene dos acciones (`POST /api/tls/gestion`):

- **Cerrar sesión** revoca en el servidor las últimas sesiones de ese aparato (se guardan las 5 últimas por aparato). Tendrá que volver a iniciar sesión y los demás aparatos siguen dentro. La sesión desde la que lo pides no se puede cerrar así: para eso está «Cerrar sesión».
- **Bloquear IP** hace que la aplicación responda `403` a todo lo que llegue de esa dirección: el login, la API y las páginas, tanto por el puerto HTTPS como por el de `http://`. También cierra las sesiones apuntadas de esa IP, para que no vuelvan a valer al desbloquearla. Las IPs bloqueadas salen debajo de la lista, cada una con su botón **Desbloquear**.

Antes de cada acción se comprueba lo siguiente:

1. **Que no te deje fuera.** No se puede bloquear la IP desde la que estás entrando ni las de loopback (`127.0.0.1`, `::1`), que son las del healthcheck del contenedor y las del acceso de emergencia desde el propio servidor. `/api/health` no se bloquea nunca. Esto se comprueba antes de pedir la contraseña, para no gastar un intento en algo que se iba a rechazar igualmente.
2. **La contraseña actual.** Un fallo cuenta en el mismo contador por IP que el login: al agotar los intentos, la IP queda bloqueada para el login y para esto.
3. **Con la verificación en dos pasos activa, además el código** que se envía por Telegram (`POST /api/tls/gestion/codigo`) **o la frase de recuperación.** Los fallos cuentan también para el tope global de la 2FA.
4. **Aviso.** Cada acción hecha se apunta en el log y se avisa por Telegram (categoría «Seguridad y acceso») con la IP desde la que se pidió.

Las IPs bloqueadas se guardan en `data/tls/bloqueados.json`, con un máximo de 100. Se bloquea la IP tal y como la ve la aplicación detrás de Caddy (la de `X-Forwarded-For`, según `PROXY_FIX_HOPS`). Si varios aparatos salen por la misma IP (una VPN, el router de otra red), bloquearla los deja fuera a todos.

**Si te quedas fuera**, borra `data/tls/bloqueados.json` en el servidor, o quita tu IP de ese fichero. Surte efecto en la siguiente petición, sin reiniciar nada. Si el fichero se corrompe, no se bloquea a nadie hasta arreglarlo y se avisa en el log.

#### Dos puertos: HTTP siempre, HTTPS aparte

Con el HTTPS activo, el puerto principal (`PORT`, 5080 de fábrica) **sigue sirviendo en claro** y el HTTPS va en **su propio puerto** (`CADDY_HTTPS_PORT`, 5443 de fábrica). Si el certificado deja de valer —se pierde el volumen de Caddy y con él la CA, o un aparato deja de fiarse—, por `http://<ip>:5080` se sigue entrando como siempre para arreglarlo o desactivar el HTTPS.

- **El puerto del HTTPS se elige** en Ajustes › Seguridad › HTTPS › «Puerto del HTTPS». Se guarda en `data/tls/estado.json`, y **lo publica `./docker-update.sh`** la próxima vez que se ejecute: Docker solo abre puertos al crear el contenedor, y recrearlo desde la aplicación exigiría el socket de Docker. Hasta entonces el panel dice que el cambio está pendiente y sigue valiendo el publicado. Lo elegido en el panel gana a `CADDY_HTTPS_PORT` del `.env`. **Con el HTTPS activo no se puede cambiar**, ni tampoco la lista de nombres: el certificado, los aparatos y el Atajo ya apuntan a esa dirección; para cambiarlos, desactívalo antes. No puede ser el principal ni el de comprobación.
- **Probar el puerto** abre TLS contra Caddy por ese puerto desde el servidor, valida el certificado con la CA (presentándose como `localhost`, que va siempre en él) y pide `/api/health`: dice si escucha y lleva a la aplicación, si está cerrado (lo esperado con el HTTPS apagado) o si escucha otra cosa. Que Docker lo publique en el host solo se ve desde fuera: para eso está el enlace «Abrir en una pestaña».
- **Por el puerto en claro la contraseña y la cookie viajan sin cifrar.** Para el día a día, entra por `https://`.
- **Son dos sesiones.** Con el HTTPS activo, las cookies del puerto en claro llevan el sufijo `_http` y no van `Secure`; las del HTTPS sí van `Secure` y no viajan nunca en claro. Sin nombre propio no se podría iniciar sesión por HTTP en un navegador que hubiera entrado antes por HTTPS: Chromium no deja que un origen en claro pise una cookie `Secure`.
- **Sin HSTS.** La cabecera vale para el host entero, sin mirar el puerto: entrando por nombre, el navegador convertiría el `http://` del puerto principal en `https://` y lo dejaría inservible. Solo se manda con `HTTPS_ENABLED` (proxy propio), donde no hay puerto en claro.
- **El Atajo de iOS** apunta siempre al puerto del HTTPS cuando está activo, aunque lo descargues viendo el panel por el principal.

Qué petición llega cifrada lo dice `X-Forwarded-Proto`, que fija Caddy en cada petición (necesita `PROXY_FIX_HOPS` ≥ 1, el valor de fábrica en Docker).

La alternativa —arrancar Caddy bajo demanda desde la aplicación— exigiría montarle el socket de Docker, y eso convierte cualquier fallo de la aplicación en root sobre el host: un agujero bastante peor que el que veníamos a tapar. Reconfigurar un proxy que ya está en marcha no necesita ningún privilegio. Y meter el TLS dentro de gunicorn tampoco valía: lee el certificado al arrancar, así que activarlo desde la interfaz obligaría a reiniciar el contenedor en mitad de la petición que lo activa.

#### Firma, o red de confianza

Los endpoints del Atajo tienen dos barreras: **de dónde llega** la petición y
**quién la firma**. La segunda se puede quitar desde Ajustes › Conexiones, y conviene
saber qué significa antes de hacerlo.

Con la firma exigida (lo de fábrica), cada petición lleva un HMAC-SHA256 sobre
el cuerpo y la marca de tiempo, calculado con una clave que solo tienen el
servidor y quien la escriba en el Atajo. Llegar desde la wifi de casa no basta:
hay que probar quién eres.

Sin ella, la red de origen es la única barrera. Cualquiera que alcance el puerto
desde uno de los rangos permitidos puede apuntar movimientos en tu base de
datos. En una wifi doméstica eso es «quien esté en tu wifi»; con un rango ancho
ahí, bastante más.

**Cuándo tiene sentido quitarla:** cuando la alternativa real no es «con firma o
sin firma», sino «con firma o sin Atajo». Si `API/movimientos.key` se ha perdido
—una reinstalación, un backup que no la llevaba— el Atajo responde 503 y no
puede enviar nada. Quitar la firma lo devuelve al aire mientras rehaces la
clave, que es un botón en ese mismo panel.

El filtro de red no se puede quitar, y sigue siendo *fail-closed*: sin rangos
válidos se rechaza todo. Los rangos se escriben ahora en el propio panel (en
notación CIDR: `192.168.1.0/24`, o `192.168.1.100/32` para una IP suelta) y se
guardan en `data/atajo/acceso.json`; lo que se escriba ahí **sustituye** a
`[atajo] redes_permitidas` de `config.ini`, y dejarlo vacío vuelve a él. De
fábrica ese valor cubre las tres redes privadas enteras (192.168.x, 10.x y
172.16-31.x), así que una wifi con varias subredes no deja al móvil fuera sin
haber tocado nada. El panel es una lista de cuatro pasos —clave, redes,
instalar, comprobar— con el estado de cada uno; el paso 2 lista las IPs que el
filtro ha rechazado desde que arrancó el servidor, con un botón que permite
cada una —o su subred— al momento: es lo que hay que mirar si el Atajo dice
«Origen no autorizado».

Con la firma desactivada, el arranque lo deja escrito en el log, igual que el
aviso de HTTPS apagado. Si un día no recuerdas cómo quedó, ahí está.

#### Los nombres del certificado

El certificado **solo vale para los nombres que declares**. Si entras por una IP o un nombre que no esté en la lista, el navegador avisará aunque tengas la CA instalada, porque lo que no cuadra es el nombre. Mete la IP del servidor y cualquier nombre que uses.

**Por IP, solo vale una.** Quien entra por IP no manda SNI, y Caddy, dentro de Docker, no ve por cuál de las IPs del servidor ha llegado: presenta siempre el certificado de la IP de la LAN (la que detecta `docker-up.sh`; si no está en la lista, la primera IP). Por eso una segunda IP no sirve como otra entrada: desde la VPN del router, entra a la misma IP de la LAN, que el router ya enruta por el túnel (ver [Atajo de iOS › Averiguar la dirección del servidor](#3-averiguar-la-dirección-del-servidor)). El panel avisa si la lista lleva más de una IP. Los nombres de host (`portfolio.casa`, o el que reparta el router) sí mandan SNI y cada uno tiene su certificado.

`localhost` y `127.0.0.1` se añaden siempre, los escribas o no: por ahí entran el healthcheck del propio proxy, el de la aplicación y la comprobación de `docker-update.sh`. Si el certificado no los cubriera, Caddy rechazaría esas conexiones: Docker daría el proxy por enfermo y una actualización se daría por fallida y volvería atrás sola.

#### Instalar el certificado en iPhone o iPad

Son dos partes: instalar el perfil y, aparte, decirle a iOS que se fíe de él. La segunda es la que se olvida.

1. **Descárgalo con Safari** (no con Chrome): entra por `http://<ip>:5080`, Ajustes › Seguridad › HTTPS › **Descargar certificado**, y **Permitir** cuando pregunte por el perfil de configuración.
2. **Instálalo**: en la app Ajustes sale arriba **Perfil descargado** › **Instalar** (pide el código del iPhone) › **Instalar**. Si no aparece, está en Ajustes › General › VPN y gestión de dispositivos.
3. **Activa la confianza**: Ajustes › General › Información › baja del todo › **Ajustes de confianza de certificados**, activa **Caddy Local Authority** y confirma con «Continuar».
4. **Compruébalo en Safari** abriendo `https://<ip>:5443`: tiene que cargar sin «Esta conexión no es privada». Después cierra la app Atajos del todo y vuelve a lanzar el Atajo.

Si sigue fallando: la hora del iPhone tiene que ser automática (Caddy emite certificados de horas, y una hora mal puesta los da por caducados), y no puede quedar un perfil de otro servidor: todas las CA de Caddy se llaman igual («Caddy Local Authority – 2026 ECC Root»), pero cada servidor tiene la suya.

#### Qué pasa si algo sale mal

| Situación | Qué ocurre |
|---|---|
| Caddy rechaza la configuración | No se guarda nada y sigues conectado como estabas. El estado solo se escribe **después** de que el proxy la acepte: al revés, un estado diciendo «HTTPS activo» sobre un proxy en claro haría que las cookies salieran con `Secure`, el navegador las descartaría y no se podría iniciar sesión. |
| Se recrea el contenedor del proxy | Caddy arranca con `--resume` y recupera la última configuración cargada. Y por si acaso, la aplicación reaplica el estado guardado al arrancar, con reintentos mientras el proxy termina de levantar. |
| Entras por una dirección que el certificado no cubre | No se llega a activar: el panel lo avisa mientras escribes y el servidor devuelve un 400 diciendo qué nombre falta. Es la única forma de quedarse fuera, así que no se acepta. |
| «Este aparato no acepta el certificado» | Es el resultado que evita el disgusto: con el HTTPS apagado, el navegador ya ha dicho que no. O la CA no está instalada ahí —en Windows tiene que quedar en «Entidades de certificación raíz de confianza», no en «Personal»—, o no se llega al puerto del HTTPS (5443). El enlace que sale al lado abre la página a mano y el navegador dice cuál de las dos es. |
| Instalas el certificado y sigue sin funcionar | Casi siempre está instalado donde no vale. En Windows, el asistente propone el almacén de la pestaña desde la que lo abriste y dice «importación completada» igualmente: tiene que quedar en **Entidades de certificación raíz de confianza**, no en *Personal*; lo más fiable es instalarlo con `certutil -user -addstore Root "$env:USERPROFILE\Downloads\PorfolioManager-CA.crt"` desde PowerShell, sin administrador. En Vivaldi, Chrome, Edge y Brave, además, **hay que cerrar el navegador del todo y volver a abrirlo**: no ven una CA nueva hasta reiniciarse. En iOS falta el interruptor de Ajustes › General › Información › Ajustes de confianza. En Firefox, su propio almacén. *Comprobar en este aparato* lo distingue en un clic y con el HTTPS todavía apagado. |
| Un aparato sigue avisando del certificado | *Probar desde el servidor* lo distingue: si dice que ese nombre **no está cubierto**, hay que añadirlo a la lista y volver a activar; si dice que está bien, lo que falta es instalar la CA **en ese aparato**. |
| Activas sin haber instalado la CA | El navegador avisa en ese aparato y, hasta que te saltes el aviso, no puedes ni llegar al panel a descargarla. Por eso emitir e instalar van antes: el botón de activar no se habilita hasta que la comprobación sale bien o confirmas que ya está instalada. Si aun así pasa, salta el aviso una vez, descarga el certificado desde Ajustes e instálalo. |
| `data/tls/estado.json` ilegible | Se lee como «HTTPS desactivado», que es el estado que siempre funciona. |
| El Atajo dice «No se ha podido establecer conexión con el servidor» | La URL no apunta a un puerto que escuche: revisa que sea `https://` y el puerto del HTTPS (5443), sin erratas, en **todas** las acciones «Obtener contenido de». Lo más fácil es volver a descargar el Atajo desde Ajustes › Conexiones. |
| El Atajo se salta la base de datos y pasa directo a «¿Gasto o ingreso?» | «Seleccionar en» recibió una lista vacía: el servidor contestó con un error en vez de la lista, y un Atajo hecho a mano no lo comprueba. Casi siempre falta la cabecera `X-Atajo-Token` (al duplicar un Atajo o cambiarle la URL se puede perder): tiene que ir en **todas** las acciones «Obtener contenido de». Para verlo, añade «Vista rápida» tras la primera llamada. El Atajo descargado de Ajustes › Conexiones no se salta nada: se para y enseña el error. Con una sola base de datos también se salta la pregunta, y eso es normal: iOS la elige sola. |
| El Atajo dice «El certificado de este servidor no es válido» | Ya llega, pero el iPhone no se fía de la CA: falta el interruptor de Ajustes › General › Información › Ajustes de confianza de certificados, o el perfil es de otro servidor. Ver [Instalar el certificado en iPhone o iPad](#instalar-el-certificado-en-iphone-o-ipad). |
| El certificado deja de valer con el HTTPS puesto | Entra por el puerto de siempre, `http://<ip>:5080`, que sigue en claro; inicia sesión y desactiva el HTTPS o vuelve a emitir. |
| Cambias el puerto del HTTPS y no abre | Docker todavía publica el anterior: ejecuta `./docker-update.sh` en el servidor. Hasta entonces el panel lo marca como pendiente. |
| Quieres volver a HTTP | *Desactivar* en el mismo panel. A mano: borra `data/tls/estado.json` y reinicia. |

#### Si ya tienes tu propio proxy delante

Si el stack entero va detrás de un Nginx, un Traefik o un túnel de Cloudflare que ya hace TLS, el interruptor de Ajustes sobra: díselo en `.env` y la aplicación no tocará nada.

```bash
HTTPS_ENABLED=true
PROXY_FIX_HOPS=2   # tu proxy + el Caddy del stack
```

**Por qué `PROXY_FIX_HOPS` no es opcional.** Con un proxy delante, la conexión que ve Gunicorn sale siempre de él, así que `request.remote_addr` valdría la IP del proxy en *todas* las peticiones. Y de esa IP dependen tres cosas: el límite de escrituras, el bloqueo tras N intentos fallidos de login y el filtro de red del Atajo de iOS. Sin `ProxyFix` no es que el log quede feo — es que un solo atacante agota el cubo de todo el mundo y **el bloqueo por intentos fallidos deja fuera a cualquiera que llegue por el mismo proxy**. En Docker lo fija `docker-compose.yml` a 1, que son los proxies que trae el stack.

El número de saltos se declara, no se adivina: `ProxyFix` toma el elemento *n*-ésimo por la derecha de `X-Forwarded-For`, así que declarar más proxies de los que hay deja que el cliente prefije la cabecera y elija con qué IP se le cuenta.

**Esto no convierte la aplicación en algo que exponer a internet.** Sigue sin haber aislamiento entre usuarios, y la [verificación en dos pasos](#verificación-en-dos-pasos) es opcional; lo que resuelve el HTTPS es que la contraseña y la sesión dejen de ir en claro por tu propia red. Para llegar desde fuera, VPN (ver [SECURITY.md](SECURITY.md)).

### Verificación en dos pasos

Opcional, y solo se puede activar con el bot de [Telegram](#telegram-avisos-alertas-de-precio-y-comandos) configurado. Con ella, usuario y contraseña ya no bastan: el servidor manda un código de 6 dígitos al chat del bot y la sesión no se abre hasta escribirlo en `/login/2fa`.

**Activarla.** Ajustes › Cuenta › Verificación en dos pasos: contraseña actual y largo de la frase de recuperación (6, 12 o 24 palabras). Llega un código por Telegram y se enseña la frase **una sola vez**; para terminar hay que escribir las dos cosas. Así se comprueba que el bot funciona y que la frase está apuntada antes de exigirla.

**La frase de recuperación** son palabras al azar de la lista [BIP39 en español](https://github.com/bitcoin/bips/blob/master/bip-0039/spanish.txt) (`python/core/datos/bip39_es.txt`, 2048 palabras, 11 bits cada una). Se compara sin tildes, mayúsculas ni espacios de más. Sirve **una vez**: al entrar con ella la verificación se desactiva, llega un aviso por Telegram y hay que volver a activarla (con una frase nueva) cuando el bot vuelva a funcionar.

**Desactivarla.** Desde la misma sección, con la contraseña actual más un código («Enviar código») o la frase. Con la verificación activa no se puede quitar el bot de Ajustes › Conexiones › Telegram, y cambiar el token o el ID de chat pide lo mismo que desactivarla: la contraseña más un código enviado al chat **actual** o la frase (la salida cuando el bot actual ya no funciona). El chat anterior recibe un aviso antes del cambio. Guardar sin cambiar nada (lo que hace «Enviar prueba») no pide nada.

**Qué la protege.** El código caduca (`[seguridad] codigo_2fa_minutos`, 5 de serie), admite pocos intentos por envío (`intentos_codigo_2fa`, 5) y cada fallo, de código o de frase, cuenta para el mismo bloqueo por IP que la contraseña. Una contraseña correcta no borra esos fallos mientras falte el segundo paso. Los reenvíos esperan `reenvio_2fa_segundos` (60) y tienen tope. Desde que se acierta la contraseña hay `segundo_paso_minutos` (15) para completar el segundo paso, también con la frase, que además solo vale mientras el código de ese login siga vivo; si la contraseña o el usuario cambian entretanto, hay que volver a empezar. Por encima del bloqueo por IP hay un tope global: `fallos_2fa_por_hora` (20) fallos de código o frase en una hora, desde cualquier IP, suspenden el segundo paso del login durante una hora y avisan por Telegram. Solo puede provocarlo quien ya conoce la contraseña. El código pendiente se guarda en `data/tmp`, nunca en la cookie, que va firmada pero no cifrada.

**Si te quedas fuera** (sin Telegram y sin la frase): borra `data/dos_factores.dat` en el servidor. Eso desactiva la verificación y se entra solo con la contraseña. El fichero va cifrado con la `SECRET_KEY`; si cambia, se trata como desactivada y queda anotado en el log.

Los chats con bots de Telegram no van cifrados de extremo a extremo. Para un código que caduca en minutos basta, pero protege menos que una app TOTP.

### Límite de peticiones de escritura

El login ya tenía bloqueo por intentos fallidos, pero era el único freno: una sesión válida podía lanzar miles de `POST` contra `/api/restore` o `/api/backup`, y cada uno abre conexiones, copia ficheros `.db` y hace checkpoint del WAL. Es un contador, no un antifraude — solo pretende que un bucle accidental no tumbe el servidor. La ventana es deslizante (un contador por intervalo fijo dejaría pasar el doble a caballo entre dos intervalos) y vive en memoria del proceso, así que con varios workers de Gunicorn el tope efectivo se multiplica por ese número; se ha preferido eso a añadir Redis a un despliegue que hoy es una aplicación y un fichero SQLite.

```ini
[seguridad]
escrituras_por_minuto = 120         ; 0 desactiva el límite
escrituras_pesadas_por_hora = 30    ; backup, restauración e importación
```

### Content-Security-Policy

`core/csp.py`, activable con `[seguridad] csp_activada` y probable sin levantar el servidor:

- **`script-src` cerrado a `'self'` y con nonce, no `'unsafe-inline'`.** `index.html` lleva un único script en línea (el que aplica el tema guardado antes de pintar, para que no haya destello blanco al cargar); con `'unsafe-inline'` la directiva no protegería de nada. **No hay ningún origen externo**: Chart.js se sirve desde `js/vendor/`, así que `csp_origenes_scripts` viene vacío. Ese ajuste sigue existiendo por si añades una librería externa a conciencia, pero vaciarlo es lo que hace que un HTML inyectado no pueda traerse código de fuera — y de paso, que la aplicación funcione sin internet.
- **`style-src` sí admite `'unsafe-inline'`**: el HTML usa atributos `style=` y varios módulos posicionan tooltips con `el.style.…`. El riesgo que cubre quitarlo (exfiltración por CSS) es mucho menor que el de un script.
- **`connect-src 'self'`**: todas las llamadas a proveedores las hace el servidor. Si el frontend llamara alguna vez directamente a una API externa, esta directiva lo delataría.
- **`frame-src` con `www.tradingview.com`**: la única excepción a `default-src 'self'`. El modal de gráfico de un activo incrusta el widget de TradingView; sin la directiva el navegador bloquea el iframe y pinta su propia página de error, que no menciona la CSP.

---

## Stack

| Capa | Tecnología |
|---|---|
| Backend | Python 3.11+ · Flask · Gunicorn |
| Base de datos | SQLite 3 (WAL), esquema versionado |
| Frontend | HTML + CSS + JavaScript, sin frameworks ni empaquetado |
| Gráficos | Chart.js, servido en local desde `js/vendor/` |
| Despliegue | Docker · Docker Compose |
| Calidad | pytest · coverage · ruff · vitest · eslint · prettier |

---

## Desarrollo

**Backend**

```bash
pip install --require-hashes -r requirements-dev.txt   # producción + herramientas, versiones exactas y hashes
# requirements-dev.txt se genera desde requirements-dev.in con pip-compile --generate-hashes

pytest                      # suite completa
pytest -m "not network"     # lo que corre en CI
pytest --cov --cov-report=term-missing   # cobertura por módulo
ruff check .                # lint
ruff check . --fix          # correcciones automáticas
```

**Dependencias de producción.** Se declaran en `requirements.in` (lo que se usa
directamente, con sus mínimos) y se instalan desde `requirements.txt`, que se
genera a partir de él con versiones exactas y hashes. Dependabot actualiza los
dos a la vez. Para añadir o subir una a mano:

```bash
pip install pip-tools
pip-compile --generate-hashes --strip-extras --no-emit-index-url \
            --output-file=requirements.txt requirements.in      # añade --upgrade-package <nombre> para subir una
```

**Frontend** — no hay empaquetado: `js/` se sirve tal cual con etiquetas `<script>`, así que `package.json` solo trae linter, formateador y las pruebas.

```bash
npm ci

npm run lint          # eslint sobre js/
npm run lint:fix
npm run format        # prettier sobre js/ y css/
npm run format:check
npm test              # vitest, todas las pruebas de tests-js/
npm run test:watch
npm run test:coverage
```

Las pruebas del frontend viven en `tests-js/` y corren sobre jsdom. Los módulos no exportan nada —declaran funciones en el ámbito global de la página—, así que `tests-js/cargar.js` reproduce lo que hace el navegador con una etiqueta `<script>` y evalúa el fuente en el contexto global. La alternativa era reescribirlos a módulos ESM para poder importarlos, pero entonces las pruebas no estarían ejercitando el código que se sirve.

El linter no es cosmético aquí: la página carga más de 140 scripts propios en un solo ámbito global, y sin él un nombre mal escrito o una variable que ya no existe solo se ve cuando el usuario abre esa pantalla. La configuración (`eslint.config.js`) tiene en cuenta que los módulos comparten el ámbito global de la página, que es lo que hace útil a `no-undef`.

La configuración de pytest, ruff y coverage está en `pyproject.toml`. Los tests **nunca tocan `data/`**: usan una BD temporal vía `setActiveDbPath()` y no importan `server`, porque ese módulo inicializa los portfolios reales al importarse. Para probar la capa HTTP, `tests/conftest.py` ofrece `crearApp` y `clienteAutenticado`, que montan una app mínima con los blueprints que interesen y la capa de `core/seguridad_app.py` encima — así se puede comprobar de verdad que un `POST` sin token CSRF recibe `403` o que `/api/restore` exige sesión.

El umbral de cobertura (`fail_under = 60`) **no es una meta, es un trinquete**: sirve para que un PR no baje la cobertura sin que nadie se dé cuenta, y sube cuando sube ella. Ese número es del proyecto entero y mezcla un cliente HTTP con el cálculo de la declaración de la renta, así que hay un segundo umbral, del 90 %, solo para los módulos donde un error no da un fallo sino una cifra equivocada: `fifo`, `fiscal_es`, `informe_renta`, `pnl_divisa`, `rentabilidad` y `dinero`.

Dos pruebas merecen mención porque no comprueban comportamiento sino invariantes, y son las que sostienen decisiones que de otro modo se pierden:

- `tests/test_frontera_dinero.py` recorre el AST para exigir que los módulos de importes no llamen a `float()` fuera de la serialización. El dinero se calcula en `Decimal` de principio a fin y esta prueba es lo que impide que vuelva a colarse.
- `tests-js/globales.test.js` comprueba que ningún nombre se declare en dos ficheros de `js/` —todos los scripts comparten un solo ámbito y el último cargado machaca al anterior— y que `csrf.js` y `api.js` sigan cargándose antes que el resto.

**Rendimiento:** `perf/` tiene scripts reproducibles para medir la carga de la interfaz (Playwright), la latencia de cada endpoint, una prueba de carga HTTP, los planes de consulta, el arranque y Docker, siempre sobre una copia aislada de `data/`. Cómo se usan, en `perf/README.md`; la última auditoría, en `perf/report.md`. Un cambio que se haga por rendimiento debería llevar su medición antes y después.

### Integración continua

`.github/workflows/ci.yml` corre cuatro trabajos:

| Trabajo | Qué hace |
|---|---|
| `test` | ruff + pytest con cobertura en Python 3.11/3.12/3.13, umbral aparte para los módulos de cálculo, y publica `coverage.xml` como artefacto |
| `frontend` | `npm ci` + eslint + prettier + vitest, los tres bloqueantes |
| `auditoria` | `pip-audit` sobre las dependencias de producción y de desarrollo, en modo informativo: un aviso publicado hoy no debe bloquear un PR que no lo introdujo |
| `docker` | construye la imagen, comprueba que no lleva secretos ni datos, la arranca con volúmenes del host, e instala y levanta el paquete de la release con Caddy y el worker |

`.github/dependabot.yml` abre los PR de actualización (pip, npm, GitHub Actions y Docker), agrupando los cambios menores y de parche en uno solo por semana y dejando los mayores sueltos, que esos sí hay que leerlos.

### Publicar una versión

La versión vive en **`python/core/version.py`** y de ahí la lee `/api/health`. `pyproject.toml`, `package.json` y el CHANGELOG tienen que decir lo mismo; `tests/test_version.py` falla si alguno se queda atrás, que es el olvido típico porque no rompe nada al ejecutar.

En un solo commit:

1. Subir `__version__` en `python/core/version.py`, `pyproject.toml`, `package.json` y la insignia de los dos README.
2. Añadir la sección al `CHANGELOG.md`, encabezando el fichero, con su línea **«Esquema de base de datos:»** — es lo que le dice a quien actualiza si podrá deshacerlo volviendo a la imagen anterior o tendrá que restaurar el fichero.
3. Si el cambio toca el esquema, subir `ESQUEMA_VERSION` en `core/db.py` y registrar el paso con `@_migracion(N)`. Los pasos han de ser idempotentes: una base puede tener aplicada parte de uno posterior, porque antes de existir el contador todos se ejecutaban en cada arranque.

Después:

```bash
pytest -m "not network" && npm test
version=$(sed -n 's/^__version__ = "\(.*\)"/\1/p' python/core/version.py)
git push
# con la CI de main en verde:
git tag -a "v$version" -m "$version"
git push origin "v$version"
```

La etiqueta lleva la `v` delante: sin ella el workflow no arranca. También se puede crear desde la web, en *Releases › Draft a new release*, marcando **Set as a pre-release**: el workflow la completa y la deja en borrador al terminar.

Si la publicación falla, se ejecuta el `release.yml` del commit de la etiqueta: para que coja una corrección hay que mover la etiqueta al commit nuevo, y solo mientras esa versión no se haya publicado. Un `denied` al subir la imagen que siga tras los tres intentos se mira en *Package settings › Manage Actions access*: el repositorio necesita el rol Write.

Subir la etiqueta lo prepara todo menos el último paso. `.github/workflows/release.yml` comprueba que coincide con el código, pasa el CI entero, construye la imagen para amd64 y arm64, la sube a `ghcr.io/franciscofdez05/porfoliomanager` y, solo si todo ha ido bien, crea la release **en borrador** con las notas del CHANGELOG, `porfoliomanager-docker-<versión>.tar.gz` (el paquete para instalar sin clonar que genera `tools/paquete_docker.sh`) y `SHA256SUMS`. No hay que adjuntar nada a mano. Mientras sea un borrador, los servidores no ven la versión nueva. Se revisa y se publica:

```bash
gh release edit "v$version" --draft=false --latest
```

Al publicarla, `.github/workflows/latest.yml` mueve la etiqueta `latest` de la imagen a esa versión. Hasta entonces sigue en la anterior.

La **primera vez**, GitHub crea el paquete como privado: hay que hacerlo público en *Packages › porfoliomanager › Package settings › Change visibility*. Mientras sea privado, `docker-update.sh` no puede descargarlo y construye la imagen en el servidor.

La versión se lee del código en vez de escribirla a mano: es la misma línea que usa `docker-update.sh` para saber de dónde a dónde actualiza, y así la etiqueta no puede decir una cosa y el código otra.

La etiqueta importa: es lo que permite a quien tenga esa versión desplegada volver a ella con `git checkout v<versión>`.

### Qué número subir

| | Cuándo |
|---|---|
| **MAYOR** | La actualización pide intervención manual: mover ficheros, reconfigurar, o una migración que no se deshace restaurando el backup previo |
| **MENOR** | Funcionalidad nueva. Puede subir el esquema; la migración se aplica sola |
| **PARCHE** | Correcciones. No toca el esquema |

### Estructura del proyecto

```
python/              raíz de importación
  server.py          crea la app Flask, registra las rutas y sirve los estáticos
  vigilante.py       proceso aparte que avisa si la aplicación no responde
  core/              infraestructura, seguridad, cálculo puro y servicios de wallets
  stores/            acceso a datos y saneado, un módulo por dominio
  routes/            un blueprint por área de la API
  providers/         clientes de cotizaciones, noticias y blockchains
  admin/             portfolios, copias, planificadores, Telegram y worker

index.html           armazón: menú, Ajustes, modales y orden de los scripts
html/                fragmento de cada pantalla: cartera, finanzas, cripto,
                     analisis y sesion (login, alta y segundo paso)
js/                  las carpetas de html/ salvo sesion, más core, ajustes,
                     locales (es, en) y vendor
css/                 variables, base, components y responsive
  components/        piezas compartidas
  pages/             una hoja por pantalla
  themes/            una paleta por tema
img/                 logo, iconos y capturas de la guía de herramientas
assets/              capturas de los README

tests/               pruebas del backend (pytest)
tests-js/            pruebas del frontend (vitest)
perf/                mediciones de rendimiento
tools/               utilidades, paquete de la release y actualizador del host
docs/                guías de uso y mapa del código
config.ini           valores de fábrica de todos los ajustes
data/ logs/ API/     datos, registros y claves de la instalación, fuera de git
```

El mapa detallado, con los flujos principales y dónde tocar para cada cambio, está en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

`python/` es la raíz de importación (`gunicorn --chdir python server:app`), así que los paquetes se importan como `from core.db import …`, `from stores.gastos_store import …`.

**Rutas del sistema de ficheros:** todas salen de `core/paths.py` (`BASE_DIR`, `DATA_DIR`, `API_DIR`, `HTML_DIR`…). Ningún módulo debe recalcular la raíz con `Path(__file__).parent.parent`: esa cuenta depende de la profundidad del fichero y se rompe al mover nada de sitio.

**Fragmentos HTML:** `loadPage()` resuelve la carpeta con el mapa `_PAGE_DIRS` de `js/core/app-core.js`. Al añadir una página nueva dentro de una subcarpeta hay que registrarla ahí; si no aparece en el mapa se busca en la raíz de `html/`.

### Rutas de la API

La API es interna: la usa la propia web, puede cambiar entre versiones y exige sesión y, para escribir, la cabecera CSRF. `/api/health` responde sin sesión, y los endpoints del Atajo usan su [propia autenticación](#firma-o-red-de-confianza). Cada fila es un fichero de `python/routes/`.

| Fichero | Área | Rutas |
|---|---|---|
| `activos` | Activos, tipos de cambio y compras anuales | `/api/activos` GET POST<br>`/api/activos/rendimiento-batch` GET<br>`/api/activos/reorder` POST<br>`/api/activos/<assetId>` DELETE GET POST<br>`/api/activos/<assetId>/resumen` POST<br>`/api/activos/<assetId>/grafico` GET<br>`/api/activos-serie-dia` GET<br>`/api/activos-lote` GET<br>`/api/activos/<assetId>/refresh-market-data` POST<br>`/api/activos/<assetId>/currency` POST<br>`/api/fx/pendientes` GET<br>`/api/fx/rellenar` POST<br>`/api/metricas/inversiones` GET<br>`/api/metricas/compras-anuales` GET |
| `actualizacion` | Actualizar la aplicación | `/api/actualizacion` GET POST |
| `ajustes` | Ajustes, claves, Telegram, exportar e importar | `/api/settings` GET POST<br>`/api/settings/seguimiento/migrar` POST<br>`/api/settings/apikeys` GET<br>`/api/settings/apikey/ver` POST<br>`/api/settings/apikey` DELETE POST<br>`/api/stats/api-calls` GET<br>`/api/stats/api-estado` GET<br>`/api/settings/apis-pausadas` POST<br>`/api/settings/bnb-proveedor` POST<br>`/api/settings/telegram` DELETE GET POST<br>`/api/settings/telegram/avisos` POST<br>`/api/settings/telegram/prueba` POST<br>`/api/export/json` GET<br>`/api/export/zip` GET POST<br>`/api/import/json` POST<br>`/api/import/zip` POST |
| `alertas` | Alertas de precio | `/api/alertas` GET POST<br>`/api/alertas/<int:alertaId>/estado` POST<br>`/api/alertas/<int:alertaId>` DELETE |
| `alertas_reglas` | Reglas de alerta | `/api/alertas/activos` GET<br>`/api/alertas-reglas` GET POST<br>`/api/alertas-reglas/<int:reglaId>/estado` POST<br>`/api/alertas-reglas/<int:reglaId>` DELETE |
| `atajo` | Panel del Atajo de iOS | `/api/atajo` GET<br>`/api/atajo/acceso` POST<br>`/api/atajo/clave` POST<br>`/api/atajo/token` POST<br>`/api/atajo/prueba` POST<br>`/api/atajo/descargar` GET |
| `auth` | Acceso, credenciales y segundo paso | `/login` GET POST<br>`/setup` GET POST<br>`/login/2fa` GET POST<br>`/logout` GET POST<br>`/api/settings/credentials/username` POST<br>`/api/settings/credentials/password` POST<br>`/api/settings/2fa` GET<br>`/api/settings/2fa/activar/iniciar` POST<br>`/api/settings/2fa/activar/confirmar` POST<br>`/api/settings/2fa/codigo` POST<br>`/api/settings/2fa/desactivar` POST<br>`/api/settings/telegram/codigo` POST |
| `backup` | Copias y restauración | `/api/backup` POST<br>`/api/backups` GET<br>`/api/restore` POST<br>`/api/backup/contrasena` DELETE POST<br>`/api/backup/contrasena/ver` POST<br>`/api/backups/<filename>` DELETE |
| `canjes` | Fusiones y canjes | `/api/canjes` GET POST<br>`/api/canjes/<canjeId>` DELETE PUT<br>`/api/canjes/previsualizar` POST |
| `carteras_conocidas` | Catálogo de carteras conocidas | `/api/wallets/catalogo` GET<br>`/api/wallets/catalogo/guardar` POST<br>`/api/wallets/catalogo/eliminar` POST<br>`/api/wallets/catalogo/restaurar` POST |
| `categorias` | Categorías de gastos e ingresos | `/api/categorias/resumen` GET<br>`/api/categorias/renombrar` POST<br>`/api/categorias/eliminar` POST |
| `cuenta_ahorro` | Cuenta de ahorro | `/api/cuenta-ahorro` GET |
| `cuentas` | Cuentas y transferencias | `/api/cuentas` GET POST<br>`/api/cuentas/historico` GET<br>`/api/cuentas/gastos-categorias` GET<br>`/api/cuentas/<cuentaId>/movimientos` GET<br>`/api/cuentas/saldos-mes` GET<br>`/api/cuentas/reiniciar` POST<br>`/api/cuentas/orden` PUT<br>`/api/cuentas/<cuentaId>` DELETE PUT<br>`/api/transferencias` GET POST<br>`/api/transferencias/<int:transferenciaId>` DELETE PUT |
| `exportar` | Exportar a CSV | `/api/exportar/<modulo>.csv` GET |
| `financiaciones` | Compras financiadas | `/api/financiaciones` GET POST |
| `gastos` | Gastos y mensualidades | `/api/gastos` GET POST<br>`/api/gastos-tipos` GET POST<br>`/api/gastos/todos` GET<br>`/api/gastos/<year>` DELETE GET POST |
| `herramientas` | Herramientas | `/api/herramientas-extra` GET<br>`/api/herramientas/documentacion` GET<br>`/api/herramientas-propias` GET POST<br>`/api/herramientas-propias/<identificador>` DELETE PUT<br>`/api/herramientas/simular-venta` GET<br>`/api/herramientas/compensacion` GET<br>`/api/herramientas/irpf-ahorro` GET<br>`/api/herramientas/capitalizacion` GET<br>`/api/herramientas/equivalencias` GET |
| `hipotecas` | Hipotecas | `/api/hipotecas` GET POST<br>`/api/hipotecas/<hipotecaId>/simulacion` POST |
| `ingresos` | Ingresos y recurrentes | `/api/ingresos` GET POST<br>`/api/ingresos-tipos` GET POST<br>`/api/ingresos/todos` GET<br>`/api/ingresos/<year>` DELETE GET POST |
| `ingresos_pasivos` | Ingresos pasivos | `/api/dividendos/resumen` GET |
| `market` | Mercado, divisas y noticias | `/api/exchange-rate` GET<br>`/api/divisas` GET<br>`/api/divisas/historico` GET<br>`/api/divisas/cambio` GET<br>`/api/finnhub/search` GET<br>`/api/market/search` GET<br>`/api/historical-changes` GET<br>`/api/market/benchmarks` GET<br>`/api/market/benchmark` GET<br>`/api/historical-changes/invalidate` POST<br>`/api/eodhd/search` GET<br>`/api/yahoo/search` GET<br>`/api/alphavantage/search` GET<br>`/api/tradingview/search` GET<br>`/api/tradingview/stats` GET<br>`/api/market/fundamentales` GET<br>`/api/market/ficha` GET<br>`/api/market/noticias` GET<br>`/api/market/macro` GET<br>`/api/market/noticia` GET<br>`/api/market/quote` GET<br>`/api/market/series` GET<br>`/api/market/velas` GET<br>`/api/market/historico` GET |
| `market_pulse` | Sentimiento del mercado | `/api/market/pulse` GET<br>`/api/market/pulse/universe` GET |
| `microcreditos` | Microcréditos | `/api/microcreditos` GET POST |
| `movimientos` | Atajo de iOS | `/api/movimiento` POST<br>`/api/portfolios-lista` GET<br>`/api/cuentas-lista` GET<br>`/api/categorias` GET<br>`/api/preparar` POST<br>`/api/firmar` POST |
| `operaciones` | Operaciones y stablecoins | `/api/operaciones` GET POST<br>`/api/stablecoins` GET POST |
| `patrimonio` | Patrimonio neto | `/api/patrimonio` GET |
| `planes` | Planes de precio de un activo | `/api/planes` GET POST |
| `planes_cartera` | Planes de inversión | `/api/planes-cartera` GET POST |
| `portfolios` | Portfolios | `/api/portfolios` GET POST<br>`/api/portfolios/switch` POST<br>`/api/portfolios/<pid>` DELETE<br>`/api/portfolios/<pid>/rename` POST<br>`/api/portfolios/<pid>/export` GET<br>`/api/portfolios/import` POST<br>`/api/portfolios/all-assets` GET<br>`/api/portfolios/<pid>/activo/<assetId>` GET |
| `registro_interno` | Registro interno | `/api/registro/estado` GET<br>`/api/registro/<proceso>` GET<br>`/api/registro/cliente` POST |
| `registros` | Intereses, dividendos, transacciones, renta fija, bonos, mercado privado, staking y earn | `/api/intereses` GET POST<br>`/api/intereses/reset` POST<br>`/api/dividendos` GET POST<br>`/api/dividendos/reset` POST<br>`/api/dividendos/calendar` GET POST<br>`/api/transacciones` GET POST<br>`/api/bonos` GET POST<br>`/api/rentafija` GET POST<br>`/api/privatemarket` GET POST<br>`/api/staking` GET POST<br>`/api/earn` GET POST |
| `salud` | Estado del servidor | `/api/health` GET |
| `satoshi` | Monedas de Satoshi | `/api/wallets/satoshi` GET<br>`/api/wallets/satoshi/ajustes` POST<br>`/api/wallets/satoshi/revisar` POST |
| `snapshots` | Histórico, rentabilidad y wrapped | `/api/portfolio/snapshot` POST<br>`/api/portfolio/history` GET<br>`/api/portfolio/history/by-type` GET<br>`/api/portfolio/rentabilidad` GET<br>`/api/portfolio/dias-extremos` GET<br>`/api/portfolio/wrapped` GET<br>`/api/portfolio/wrapped/<int:anio>` GET<br>`/api/snapshots/purge` POST |
| `tls` | HTTPS y aparatos | `/api/tls` GET POST<br>`/api/tls/preparar` POST<br>`/api/tls/comprobacion` POST<br>`/api/tls/prueba` GET<br>`/api/tls/puerto` POST<br>`/api/tls/puerto/prueba` GET<br>`/api/tls/certificados` GET<br>`/api/tls/aparatos` DELETE GET<br>`/api/tls/gestion/codigo` POST<br>`/api/tls/gestion` POST<br>`/api/tls/ca.crt` GET |
| `trading` | Diario de trading | `/api/trading` GET POST |
| `ventas` | Ventas e informe de la Renta | `/api/ventas` GET POST<br>`/api/ventas/<year>` DELETE GET POST<br>`/api/ventas/<year>/informe.csv` GET<br>`/api/ventas/<year>/informe.html` GET |
| `wallets` | Wallets y seguimientos | `/api/wallets` GET POST<br>`/api/wallets/validar-propias` POST<br>`/api/wallets/<walletId>/ajustes` POST<br>`/api/wallets/seguimientos/renombrar` POST<br>`/api/wallets/seguimientos/avisos` POST<br>`/api/wallets/seguimientos/ver-completas` POST<br>`/api/wallets/<walletId>` DELETE<br>`/api/wallets/seguimientos/eliminar` POST<br>`/api/wallets/<walletId>/actualizar` POST<br>`/api/wallets/<walletId>/movimientos` GET<br>`/api/wallets/seguimientos/lecturas` GET<br>`/api/wallets/<walletId>/movimientos/marcar` POST<br>`/api/wallets/<walletId>/utxos` GET<br>`/api/wallets/<walletId>/tokens` GET<br>`/api/wallets/<walletId>/sincronizar` POST<br>`/api/wallets/transacciones/completar-comisiones` POST<br>`/api/wallets/transacciones/corregir-comisiones-exchange` POST<br>`/api/wallets/tokens/verificar` POST<br>`/api/wallets/tokens/olvidar` POST<br>`/api/wallets/tokens/marcar` POST<br>`/api/wallets/tokens/desmarcar` POST<br>`/api/wallets/tokens/sospechoso` POST<br>`/api/wallets/tokens/precio` POST<br>`/api/wallets/tokens/precio/quitar` POST<br>`/api/wallets/watchlist` GET<br>`/api/wallets/direcciones/guardar` POST<br>`/api/wallets/direcciones/olvidar` POST<br>`/api/wallets/direcciones/vincular` POST<br>`/api/wallets/<walletId>/seguimiento` POST<br>`/api/wallets/<walletId>/a-libreta` POST<br>`/api/wallets/direcciones/ver-completas` POST<br>`/api/wallets/direcciones/saldo` POST<br>`/api/wallets/vigilancia` POST<br>`/api/wallets/etherscan` POST |

### Piezas transversales del backend

| Módulo | Responsabilidad |
|---|---|
| `core/errors.py` | Excepciones de negocio (`ValidationError`, `NotFoundError`, `ConflictError`, `UpstreamError`) y manejadores globales. Todo lo que cuelga de `/api/` responde JSON `{ok:false, error, requestId}`, incluso ante un fallo no previsto, y el detalle interno solo va al log. |
| `core/validation.py` | Normalización de la entrada de las rutas (`asText`, `asNumber`, `asYear`, `asRows`, `oneOf`…) con límites de longitud y de número de filas. |
| `core/paths.py` | Única fuente de verdad de las rutas del proyecto, y comprobación de que se puede escribir en cada directorio de datos (lo que publica `/api/health` y se registra al arrancar). |
| `core/escritura.py` | Temporales con nombre único y escritura atómica (tmp → fsync → rename). Cada módulo se lo montaba por su cuenta con un nombre fijo, que con los dos workers de gunicorn dejaba de ser único; y varios de esos temporales eran `.db` dentro de `data/portfolios/`, donde el proyecto busca los portfolios con `glob("*.db")`. |
| `core/bloqueo.py` | Exclusión mutua **entre procesos** (`fcntl` en Linux, `msvcrt` en Windows) para lo que no puede hacerse dos veces a la vez: migrar el esquema y la copia automática diaria. Un `threading.Lock` solo protege de los hilos del mismo worker. |
| `core/config_ini.py` | Lectura de `config.ini` con caché por mtime y prioridad entorno → fichero → defecto. Los ajustes viven en el `.ini`, no como constantes repartidas por el código. |
| `core/red_local.py` + `core/firma_hmac.py` | Autenticación de los endpoints que no pueden usar la sesión de la web app (el Atajo de iOS): filtro de IP por CIDR y firma HMAC-SHA256 sobre timestamp + cuerpo crudo. Se configuran en `[atajo]` de `config.ini`. Ver [docs/atajo-ios.md](docs/atajo-ios.md). |
| `core/seguridad_app.py` | CSRF, sesión, tope de cuerpo, límite de escrituras y cabeceras de respuesta, montados con `instalar(app)` sobre cualquier Flask — también sobre la app mínima que construyen los tests. Ver [Seguridad](#seguridad). |
| `core/csp.py` + `core/rate_limit.py` | Content-Security-Policy con nonce y ventana deslizante de escrituras por IP. Aparte de `seguridad_app` para poder afirmar en un test qué contienen exactamente. |
| `core/estaticos.py` | Versión automática en las URLs de los JS/CSS propios: `index.html` sale con un `?v=` sacado de la fecha y el tamaño de cada fichero, y la URL con la versión vigente se sirve `immutable` un año. La plantilla versionada se guarda en memoria y un hilo la rehace si en el último segundo ha cambiado `index.html` o alguno de esos ficheros. Una URL con un `v` que ya no es el actual se sirve con `no-cache`, así que nunca sale un fichero viejo. Las de `js/vendor/` llevan su `?v=` a mano y no se tocan. |
| `stores/historico_tipos.py` | Agregado de `asset_snapshots` por fecha y tipo de activo para `/api/portfolio/history/by-type`, en caché por proceso. Se amplía con las filas nuevas y se recalcula entero si cambia otra cosa (purga, tipo o borrado de un activo, restauración o cambio de portfolio). |
| `core/fifo.py` + `core/fiscal_es.py` + `core/informe_renta.py` | Aritmética de lotes, normativa española y salidas CSV/HTML del ejercicio. La aritmética no caduca y la normativa cambia con cada reforma: por eso están separadas. Ver [Ventas y fiscalidad](#ventas-y-fiscalidad-españa). |
| `stores/resumen_activo.py` | Las cifras de la posición que pintan todas las pantallas (participaciones, invertido, comisiones, precio medio, rendimiento, reparto por origen). Es el único sitio donde se calculan: viajan en `resumen` dentro de la ficha (`GET /api/activos/<id>`, `/api/activos-lote`, `/api/portfolios/<pid>/activo/<id>`) y `buildOverviewRow` solo las lee. Con una ficha a medio editar, `POST /api/activos/<id>/resumen` hace la cuenta con las filas del cuerpo sin guardar nada. Si falta un tipo de cambio lo dice en `sinCambio`, y la interfaz no enseña cifras que mezclarían divisas. Lo fija `tests/test_resumen_golden.py`. |
| `core/posicion.py` + `stores/eventos_posicion.py` + `stores/rendimiento_activo.py` | Posición de cartera: participaciones vivas, coste e invertido de cada activo (tabla principal, ficha, gráficos, valoración, resumen anual). `eventos_posicion` convierte cada fuente (ficha, operaciones, ventas, transacciones, conversiones, canjes) en eventos; `core/posicion` los ordena y los aplica a los lotes, puro como `core/fifo`; `rendimiento_activo` es la fachada que usan rutas y stores, con las cachés y los totales. Todas sus funciones reciben una `Posicion` (`Posicion.deActivo`); `admiteListas` mantiene la firma antigua, de listas sueltas, solo para los tests. Dentro de un día sigue la regla del FIFO fiscal (entradas antes que salidas), pero **no es el FIFO fiscal**: una venta mayor que lo disponible se lleva lo que hay en vez de quedarse en incidencia (`tests/test_posicion_contrato_fiscal.py`). Ese hueco no se calla: `rendimiento_activo.salidasSinExistencias` lo lista, `GET /api/activos/rendimiento-batch` lo devuelve en `salidasSinExistencias` y la Cartera pone un «!» junto a la Cantidad de la ficha y al nombre en la Vista general. El `orden` de los eventos sale de cómo se encadenan las fuentes en `construirEventos`; cambiarlo mueve cifras, y `tests/test_posicion_caracterizacion.py` lo detecta. |
| `core/rentabilidad.py` + `core/pnl_divisa.py` | TWR, XIRR, drawdown y volatilidad sobre los snapshots; y el reparto del resultado entre efecto activo y efecto divisa. Módulos puros: reciben listas y devuelven números, sin Flask ni SQLite. |
| `stores/market_data.py` | Punto único de despacho de cotizaciones por proveedor. El `if provider ==` vivía dentro de `/api/market/quote`, así que añadir un proveedor arreglaba la pantalla y dejaba el histórico valorando con precios viejos. |
| `providers/` | Capa común de los clientes de cotizaciones: `http.py` (reintentos con backoff, `Retry-After`, tope de tamaño de respuesta, JSON malformado tratado como error de red) y `text.py` (formato numérico y normalización de símbolos). |

Cada respuesta lleva la cabecera `X-Request-Id`; ese mismo identificador aparece en el log y en el cuerpo del error, así que un fallo reportado por el usuario se localiza buscando esa cadena en `logs/`.

### Piezas transversales del frontend

| Fichero | Responsabilidad |
|---|---|
| `js/core/csrf.js` | Envuelve `fetch` para adjuntar la cabecera CSRF. Debe cargarse el primero. |
| `js/core/zoom.js` | En pantallas grandes `css/responsive.css` amplía la interfaz con `zoom` en `<html>` (`--ui-zoom`). Con el zoom estándar, `getBoundingClientRect`, las coordenadas del ratón e `innerWidth` vienen en px de pantalla y el resto en px de la página; este fichero las devuelve todas en px de la página para que menús y popups no se descoloquen. Va justo después de `csrf.js`. Por lo mismo, **en CSS no se usan `vh`/`vw` a pelo** sino `calc(N * var(--vh))` / `var(--vw)` (`css/variables.css`), que descuentan el zoom. |
| `js/core/tablas.js` | Reparte por igual el hueco entre columnas en todas las tablas (anchos en un `<colgroup>`). Si no caben, prueba con las cabeceras partidas en líneas; si tampoco, deja la tabla como la pinta su CSS. En las tablas que gestiona se ignoran los `width`/`min-width` de celda. |
| `js/core/api.js` | `Api.get/post/put/del`: timeout, reintento de las lecturas, mensaje de error real del servidor y redirección al login cuando caduca la sesión (esto último se aplica también a las llamadas a `fetch` sin migrar). |
| `js/core/dom.js` | `escapeHtml`, constructores de nodos (`el`, `setText`, `clearNode`) y avisos no bloqueantes (`showToast`, `showError`). |
| `js/core/tooltips.js` | Sustituye el `title` nativo del navegador por un tooltip con el estilo de la app (`.appTooltip`). |
| `js/core/informes.js` | Informes en PDF del portfolio y de finanzas: se maquetan en HTML con gráficos SVG, `html2canvas-pro` los pasa a imagen y `jsPDF` los reparte en hojas A4 (sin partir filas ni dejar títulos solos al pie) y los descarga. Las dos librerías están en `js/vendor/`. Las cifras salen de las mismas funciones que la Vista general y Métricas. |

---

## Licencia

GPL-3.0. Consulta el archivo [LICENSE](LICENSE). Las licencias de los componentes de terceros que se distribuyen con la aplicación están en [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).
