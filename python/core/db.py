import functools
import logging
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path

from core import centimos, paths, settings
from core.bloqueo import exclusivo
from core.paths import LEGACY_DB

log = logging.getLogger(__name__)

# Punto de partida antes de que portfolios_manager fije la BD activa al arrancar.
_DB_PATH = LEGACY_DB
_local = threading.local()
_resetGeneration = 0
_initializedPaths: set = set()  # DB paths that have already had schema + migration applied
_initLock = threading.Lock()


# Quién sabe cuál es el portfolio activo de verdad. La global de arriba es solo
# la copia de ESTE proceso: con varios workers de gunicorn, cambiar de portfolio
# actualizaba el proceso que atendía la petición y los demás seguían leyendo y
# escribiendo en el anterior. portfolios_manager registra aquí una función que
# compara la firma de portfolios.json y, si otro proceso la ha cambiado, devuelve
# la ruta nueva. Sin resolutor (los tests que fijan su propia BD) no cambia nada.
_resolutorActivo = None


def registrarResolutorActivo(funcion) -> None:
    global _resolutorActivo
    _resolutorActivo = funcion


def setActiveDbPath(path) -> None:
    global _DB_PATH
    _DB_PATH = Path(path)
    invalidateAllConnections()


def getActiveDbPath() -> Path:
    """BD activa para el hilo actual: la global, salvo que haya un override."""
    override = getattr(_local, "overridePath", None)
    if override is not None:
        return override

    if _resolutorActivo is not None:
        nueva = _resolutorActivo(_DB_PATH)
        if nueva is not None and Path(nueva) != _DB_PATH:
            log.info("[db] Otro proceso cambió el portfolio activo: %s -> %s", _DB_PATH.stem, Path(nueva).stem)
            setActiveDbPath(nueva)

    return _DB_PATH


@contextmanager
def useDbPath(path):
    """Apunta las llamadas a getDb() de ESTE hilo a otra BD.

    setActiveDbPath() cambia la global del proceso, así que un hilo de fondo
    que recorra varios portfolios le cambiaría la base de datos por debajo a la
    sesión web abierta. openDbAt() tampoco sirve aquí: devuelve una conexión
    suelta, y los módulos de dominio (stores, ventas_fifo…) llaman a getDb()
    por su cuenta. Este override es thread-local, así que solo afecta al hilo
    que lo abre, y al salir se restaura lo que hubiera.
    """
    previo = getattr(_local, "overridePath", None)
    _local.overridePath = Path(path)
    resetDb()
    try:
        yield getDb()
    finally:
        resetDb()
        _local.overridePath = previo

_SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS activos (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL DEFAULT '',
    symbol          TEXT NOT NULL DEFAULT '',
    market_provider TEXT NOT NULL DEFAULT 'finnhub',
    market_symbol   TEXT NOT NULL DEFAULT '',
    finnhub_symbol  TEXT NOT NULL DEFAULT '',
    type            TEXT NOT NULL DEFAULT '',
    sort_order      INTEGER NOT NULL DEFAULT 0,
    price           TEXT NOT NULL DEFAULT '0,00',
    currency        TEXT NOT NULL DEFAULT 'EUR',
    change          TEXT NOT NULL DEFAULT '+0,00%',
    status          TEXT NOT NULL DEFAULT 'Mercado abierto',
    last_updated    TEXT NOT NULL DEFAULT '',
    color           TEXT NOT NULL DEFAULT '',
    tv_symbol       TEXT NOT NULL DEFAULT '',
    convert_currency TEXT NOT NULL DEFAULT '',
    -- Coste anual (TER) del fondo, en %. Es del activo y no de cada compra.
    coste_anual     TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS activo_rows (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id               TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    fecha_operacion        TEXT NOT NULL DEFAULT '',
    tipo_operacion         TEXT NOT NULL DEFAULT 'Compra',
    exchange               TEXT NOT NULL DEFAULT '',
    currency               TEXT NOT NULL DEFAULT 'EUR',
    participaciones        TEXT NOT NULL DEFAULT '',
    precio_participacion   TEXT NOT NULL DEFAULT '',
    capital_invertido_bruto TEXT NOT NULL DEFAULT '',
    capital_invertido_bruto_cent INTEGER,
    coste_anual            TEXT NOT NULL DEFAULT '',
    comisiones             TEXT NOT NULL DEFAULT '',
    comisiones_cent INTEGER,
    comisiones_fiat        TEXT NOT NULL DEFAULT '',
    comisiones_fiat_cent INTEGER,
    comisiones_cripto      TEXT NOT NULL DEFAULT '',
    comisiones_satoshis    TEXT NOT NULL DEFAULT '',
    -- Tipo de cambio de `currency` a EUR EN LA FECHA DE LA OPERACIÓN, no hoy.
    -- Sin él, el resultado de un activo en dólares mezcla en un solo número el
    -- movimiento del activo y el del euro/dólar, y no hay forma de separarlos a
    -- posteriori: el tipo de aquel día ya no se puede deducir de los datos.
    -- Vacío significa "no se conoce"; el consumidor decide si cae al tipo
    -- actual o si lo marca como incompleto.
    fx_rate                TEXT NOT NULL DEFAULT '',
    -- Fecha a la que corresponde `fx_rate`. Puede no coincidir con
    -- `fecha_operacion`: los mercados de divisas cierran los fines de semana y
    -- se usa la última sesión disponible.
    fx_fecha               TEXT NOT NULL DEFAULT '',
    -- De dónde salió: 'manual', el nombre del proveedor, o 'actual' si se
    -- rellenó con el tipo de hoy por no haber histórico.
    fx_origen              TEXT NOT NULL DEFAULT ''
);

-- Tipos de cambio históricos ya consultados. Se cachean en la base del
-- portfolio y no en memoria porque el backfill de un histórico de años pide
-- cientos de fechas y los proveedores gratuitos limitan las llamadas por día:
-- sin caché persistente, cada reinicio volvería a gastarlas.
CREATE TABLE IF NOT EXISTS fx_rates (
    par         TEXT NOT NULL,          -- 'USD/EUR'
    fecha       TEXT NOT NULL,          -- 'YYYY-MM-DD', la de la sesión usada
    rate        TEXT NOT NULL DEFAULT '',
    origen      TEXT NOT NULL DEFAULT '',
    obtenido_en TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (par, fecha)
);

CREATE TABLE IF NOT EXISTS activo_operation_rows (
    id               TEXT NOT NULL,
    asset_id         TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    activo           TEXT NOT NULL DEFAULT '',
    fecha_apertura   TEXT NOT NULL DEFAULT '',
    par              TEXT NOT NULL DEFAULT '',
    stablecoin_symbol TEXT NOT NULL DEFAULT '',
    orden            TEXT NOT NULL DEFAULT 'Compra',
    precio_orden     TEXT NOT NULL DEFAULT '',
    precio_currency  TEXT NOT NULL DEFAULT 'EUR',
    cantidad         TEXT NOT NULL DEFAULT '',
    comisiones_cripto TEXT NOT NULL DEFAULT '',
    comisiones_fiat  TEXT NOT NULL DEFAULT '',
    comisiones_fiat_cent INTEGER,
    total            TEXT NOT NULL DEFAULT '',
    total_cent INTEGER,
    currency         TEXT NOT NULL DEFAULT 'EUR',
    estado           TEXT NOT NULL DEFAULT 'Activo',
    fecha_cierre     TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (id, asset_id)
);

CREATE TABLE IF NOT EXISTS activo_conversion_rows (
    id       TEXT NOT NULL,
    asset_id TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    fecha    TEXT NOT NULL DEFAULT '',
    par      TEXT NOT NULL DEFAULT '',
    tipo     TEXT NOT NULL DEFAULT '',
    cantidad TEXT NOT NULL DEFAULT '',
    cantidad_contraparte TEXT NOT NULL DEFAULT '',
    comision TEXT NOT NULL DEFAULT '',
    comision_cent INTEGER,
    comision_moneda TEXT NOT NULL DEFAULT '',
    valor_eur TEXT NOT NULL DEFAULT '',
    valor_eur_cent INTEGER,
    PRIMARY KEY (id, asset_id)
);

CREATE TABLE IF NOT EXISTS operaciones (
    id               TEXT PRIMARY KEY,
    asset_id         TEXT NOT NULL DEFAULT '',
    activo           TEXT NOT NULL DEFAULT '',
    fecha_apertura   TEXT NOT NULL DEFAULT '',
    par              TEXT NOT NULL DEFAULT '',
    stablecoin_symbol TEXT NOT NULL DEFAULT '',
    orden            TEXT NOT NULL DEFAULT 'Compra',
    precio_orden     TEXT NOT NULL DEFAULT '',
    precio_currency  TEXT NOT NULL DEFAULT 'EUR',
    cantidad         TEXT NOT NULL DEFAULT '',
    comisiones_cripto TEXT NOT NULL DEFAULT '',
    comisiones_fiat  TEXT NOT NULL DEFAULT '',
    comisiones_fiat_cent INTEGER,
    total            TEXT NOT NULL DEFAULT '',
    total_cent INTEGER,
    currency         TEXT NOT NULL DEFAULT 'EUR',
    estado           TEXT NOT NULL DEFAULT 'Activo',
    fecha_cierre     TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS intereses (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha     TEXT NOT NULL DEFAULT '',
    acumulado TEXT NOT NULL DEFAULT '',
    impuestos TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS cuentas_remuneradas (
    id         TEXT PRIMARY KEY,
    nombre     TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS intereses_v2 (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    cuenta_id TEXT NOT NULL REFERENCES cuentas_remuneradas(id) ON DELETE CASCADE,
    fecha     TEXT NOT NULL DEFAULT '',
    acumulado TEXT NOT NULL DEFAULT '',
    acumulado_cent INTEGER,
    impuestos TEXT NOT NULL DEFAULT '',
    impuestos_cent INTEGER
);

CREATE TABLE IF NOT EXISTS dividendos (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha            TEXT NOT NULL DEFAULT '',
    instrumento      TEXT NOT NULL DEFAULT '',
    acciones         TEXT NOT NULL DEFAULT '',
    dividendo_accion TEXT NOT NULL DEFAULT '',
    impuestos        TEXT NOT NULL DEFAULT '',
    impuestos_cent INTEGER,
    total            TEXT NOT NULL DEFAULT '',
    total_cent INTEGER
);

CREATE TABLE IF NOT EXISTS transacciones (
    id               TEXT PRIMARY KEY,
    asset_id         TEXT NOT NULL DEFAULT '',
    asset_name       TEXT NOT NULL DEFAULT '',
    fecha_operacion  TEXT NOT NULL DEFAULT '',
    total            TEXT NOT NULL DEFAULT '',
    comision_red     TEXT NOT NULL DEFAULT '',
    wallet_tipo      TEXT NOT NULL DEFAULT 'entre_wallet',
    wallet_desde     TEXT NOT NULL DEFAULT '',
    wallet_destino   TEXT NOT NULL DEFAULT '',
    hash_transaccion TEXT NOT NULL DEFAULT '',
    nota             TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS stablecoins_catalog (
    symbol         TEXT PRIMARY KEY,
    market_symbol  TEXT NOT NULL DEFAULT '',
    display_symbol TEXT NOT NULL DEFAULT '',
    description    TEXT NOT NULL DEFAULT '',
    provider       TEXT NOT NULL DEFAULT 'FINNHUB'
);

CREATE TABLE IF NOT EXISTS stablecoins_enabled (
    symbol TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS stablecoins_rows (
    id               TEXT PRIMARY KEY,
    stablecoin_symbol TEXT NOT NULL DEFAULT '',
    fecha            TEXT NOT NULL DEFAULT '',
    tipo             TEXT NOT NULL DEFAULT 'Compra',
    cantidad         TEXT NOT NULL DEFAULT '',
    precio           TEXT NOT NULL DEFAULT '',
    total            TEXT NOT NULL DEFAULT '',
    total_cent INTEGER,
    comisiones       TEXT NOT NULL DEFAULT '',
    comisiones_cent INTEGER,
    currency         TEXT NOT NULL DEFAULT 'USD',
    nota             TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS gastos_tipos (
    label TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS gastos_years (
    year TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS gastos_rows (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    year     TEXT NOT NULL,
    month    TEXT NOT NULL,
    fecha    TEXT NOT NULL DEFAULT '',
    nombre   TEXT NOT NULL DEFAULT '',
    tipo     TEXT NOT NULL DEFAULT '',
    -- Importe en céntimos enteros (ver core/centimos.py). `cantidad` solo guarda
    -- lo que no se pudo convertir a céntimos exactos.
    cantidad TEXT NOT NULL DEFAULT '',
    cantidad_cent INTEGER,
    nota     TEXT NOT NULL DEFAULT '',
    cuenta   TEXT NOT NULL DEFAULT ''
);

-- Cuentas de dinero: la bancaria de Gastos e Ingresos, las de ahorro, los
-- exchanges y los brokers. `tipo`: banco | ahorro | exchange | broker. El
-- movimiento entre dos cuentas es una transferencia y no cuenta como gasto.
CREATE TABLE IF NOT EXISTS cuentas (
    id            TEXT PRIMARY KEY,
    nombre        TEXT NOT NULL,
    tipo          TEXT NOT NULL DEFAULT 'banco',
    saldo_inicial TEXT NOT NULL DEFAULT '',
    saldo_inicial_cent INTEGER,
    sort_order    INTEGER NOT NULL DEFAULT 0,
    -- 1 en la cuenta donde se cobran los dividendos (como mucho una).
    dividendos    INTEGER NOT NULL DEFAULT 0,
    -- 1 si sale en la ventana Cuenta de ahorro. Es un papel de la cuenta, no
    -- su tipo: cualquier cuenta existente puede ser también de ahorro.
    ahorro        INTEGER NOT NULL DEFAULT 0,
    -- Etiquetas además del tipo (JSON con ids de tipo, p. ej. ["broker"]): una
    -- cuenta puede ser banco y broker a la vez. El tipo sigue siendo la principal.
    etiquetas     TEXT NOT NULL DEFAULT '',
    -- Día (aaaa-mm-dd) desde el que se lleva la cuenta: el saldo inicial es el
    -- de ese día y lo anterior no cuenta. Vacío = toda la historia.
    inicio        TEXT NOT NULL DEFAULT ''
);

-- Qué cuenta remunerada va con qué cuenta de dinero. Una por cada lado: la
-- clave primaria impide que una remunerada esté en dos cuentas y el UNIQUE, que
-- una cuenta tenga dos. Borrar cualquiera de las dos deshace el vínculo.
CREATE TABLE IF NOT EXISTS cuenta_remunerada_vinculo (
    remunerada_id TEXT PRIMARY KEY REFERENCES cuentas_remuneradas(id) ON DELETE CASCADE,
    cuenta_id     TEXT NOT NULL UNIQUE REFERENCES cuentas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transferencias (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha    TEXT NOT NULL DEFAULT '',
    origen   TEXT NOT NULL DEFAULT '',
    destino  TEXT NOT NULL DEFAULT '',
    cantidad TEXT NOT NULL DEFAULT '',
    cantidad_cent INTEGER,
    concepto TEXT NOT NULL DEFAULT '',
    nota     TEXT NOT NULL DEFAULT '',
    comision TEXT NOT NULL DEFAULT '',
    comision_cent INTEGER
);

CREATE TABLE IF NOT EXISTS mensualidades (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    year        TEXT NOT NULL,
    nombre      TEXT NOT NULL,
    enero       TEXT NOT NULL DEFAULT '',
    enero_cent INTEGER,
    febrero     TEXT NOT NULL DEFAULT '',
    febrero_cent INTEGER,
    marzo       TEXT NOT NULL DEFAULT '',
    marzo_cent INTEGER,
    abril       TEXT NOT NULL DEFAULT '',
    abril_cent INTEGER,
    mayo        TEXT NOT NULL DEFAULT '',
    mayo_cent INTEGER,
    junio       TEXT NOT NULL DEFAULT '',
    junio_cent INTEGER,
    julio       TEXT NOT NULL DEFAULT '',
    julio_cent INTEGER,
    agosto      TEXT NOT NULL DEFAULT '',
    agosto_cent INTEGER,
    septiembre  TEXT NOT NULL DEFAULT '',
    septiembre_cent INTEGER,
    octubre     TEXT NOT NULL DEFAULT '',
    octubre_cent INTEGER,
    noviembre   TEXT NOT NULL DEFAULT '',
    noviembre_cent INTEGER,
    diciembre   TEXT NOT NULL DEFAULT '',
    diciembre_cent INTEGER,
    categoria   TEXT NOT NULL DEFAULT '',
    importe     TEXT NOT NULL DEFAULT '',
    importe_cent INTEGER,
    frecuencia  TEXT NOT NULL DEFAULT 'mensual',
    dia_cobro   TEXT NOT NULL DEFAULT '',
    dias_cobro  TEXT NOT NULL DEFAULT '',
    mes_inicio  TEXT NOT NULL DEFAULT 'enero',
    activa      INTEGER NOT NULL DEFAULT 1,
    nota        TEXT NOT NULL DEFAULT '',
    cuenta      TEXT NOT NULL DEFAULT '',
    cuentas_cobro TEXT NOT NULL DEFAULT '',
    UNIQUE(year, nombre)
);

CREATE TABLE IF NOT EXISTS ingresos_tipos (
    label TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS ingresos_rows (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    year     TEXT NOT NULL,
    month    TEXT NOT NULL,
    fecha    TEXT NOT NULL DEFAULT '',
    nombre   TEXT NOT NULL DEFAULT '',
    tipo     TEXT NOT NULL DEFAULT '',
    -- Importe en céntimos enteros (ver core/centimos.py). `cantidad` solo guarda
    -- lo que no se pudo convertir a céntimos exactos.
    cantidad TEXT NOT NULL DEFAULT '',
    cantidad_cent INTEGER,
    nota     TEXT NOT NULL DEFAULT '',
    cuenta   TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ingresos_recurrentes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    year        TEXT NOT NULL,
    nombre      TEXT NOT NULL,
    enero       TEXT NOT NULL DEFAULT '',
    enero_cent INTEGER,
    febrero     TEXT NOT NULL DEFAULT '',
    febrero_cent INTEGER,
    marzo       TEXT NOT NULL DEFAULT '',
    marzo_cent INTEGER,
    abril       TEXT NOT NULL DEFAULT '',
    abril_cent INTEGER,
    mayo        TEXT NOT NULL DEFAULT '',
    mayo_cent INTEGER,
    junio       TEXT NOT NULL DEFAULT '',
    junio_cent INTEGER,
    julio       TEXT NOT NULL DEFAULT '',
    julio_cent INTEGER,
    agosto      TEXT NOT NULL DEFAULT '',
    agosto_cent INTEGER,
    septiembre  TEXT NOT NULL DEFAULT '',
    septiembre_cent INTEGER,
    octubre     TEXT NOT NULL DEFAULT '',
    octubre_cent INTEGER,
    noviembre   TEXT NOT NULL DEFAULT '',
    noviembre_cent INTEGER,
    diciembre   TEXT NOT NULL DEFAULT '',
    diciembre_cent INTEGER,
    categoria   TEXT NOT NULL DEFAULT '',
    importe     TEXT NOT NULL DEFAULT '',
    importe_cent INTEGER,
    frecuencia  TEXT NOT NULL DEFAULT 'mensual',
    dia_cobro   TEXT NOT NULL DEFAULT '',
    mes_inicio  TEXT NOT NULL DEFAULT 'enero',
    activa      INTEGER NOT NULL DEFAULT 1,
    nota        TEXT NOT NULL DEFAULT '',
    cuenta      TEXT NOT NULL DEFAULT '',
    cuentas_cobro TEXT NOT NULL DEFAULT '',
    pagas_extra TEXT NOT NULL DEFAULT '',
    UNIQUE(year, nombre)
);

CREATE INDEX IF NOT EXISTS idx_ingresos_rows_year_month ON ingresos_rows(year, month);
CREATE INDEX IF NOT EXISTS idx_ingresos_recurrentes_year ON ingresos_recurrentes(year);

CREATE TABLE IF NOT EXISTS ventas_years (
    year TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS ventas (
    id             TEXT NOT NULL,
    year           TEXT NOT NULL,
    fecha          TEXT NOT NULL DEFAULT '',
    asset_id       TEXT NOT NULL DEFAULT '',
    activo         TEXT NOT NULL DEFAULT '',
    cantidad       TEXT NOT NULL DEFAULT '',
    valor_compra   TEXT NOT NULL DEFAULT '',
    valor_venta    TEXT NOT NULL DEFAULT '',
    valor_venta_cent INTEGER,
    comision_venta TEXT NOT NULL DEFAULT '',
    comision_venta_cent INTEGER,
    dinero_declarar TEXT NOT NULL DEFAULT '',
    tramo1         TEXT NOT NULL DEFAULT '',
    tramo2         TEXT NOT NULL DEFAULT '',
    tramo3         TEXT NOT NULL DEFAULT '',
    tramo4         TEXT NOT NULL DEFAULT '',
    tramo5         TEXT NOT NULL DEFAULT '',
    total_pagar    TEXT NOT NULL DEFAULT '',
    bruto          TEXT NOT NULL DEFAULT '',
    neto           TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (id, year)
);

CREATE TABLE IF NOT EXISTS canjes (
    id                 TEXT PRIMARY KEY,
    fecha              TEXT NOT NULL DEFAULT '',
    activo_origen      TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    activo_destino     TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    cantidad_entregada TEXT NOT NULL DEFAULT '',
    cantidad_recibida  TEXT NOT NULL DEFAULT '',
    regimen            TEXT NOT NULL DEFAULT 'neutral',
    valor_mercado      TEXT NOT NULL DEFAULT '',
    compensacion       TEXT NOT NULL DEFAULT '',
    picos_cantidad     TEXT NOT NULL DEFAULT '',
    picos_importe      TEXT NOT NULL DEFAULT '',
    moneda             TEXT NOT NULL DEFAULT 'EUR',
    fx_rate            TEXT NOT NULL DEFAULT '',
    nota               TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_activo_rows_asset_id ON activo_rows(asset_id);
CREATE INDEX IF NOT EXISTS idx_activo_operation_rows_asset_id ON activo_operation_rows(asset_id);
CREATE INDEX IF NOT EXISTS idx_activo_conversion_rows_asset_id ON activo_conversion_rows(asset_id);
CREATE INDEX IF NOT EXISTS idx_gastos_rows_year_month ON gastos_rows(year, month);
CREATE INDEX IF NOT EXISTS idx_mensualidades_year ON mensualidades(year);
CREATE INDEX IF NOT EXISTS idx_ventas_year ON ventas(year);

CREATE TABLE IF NOT EXISTS dividendo_calendar (
    month      TEXT NOT NULL,
    asset_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (month, asset_name)
);

CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS renta_fija (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha             TEXT NOT NULL DEFAULT '',
    tipo              TEXT NOT NULL DEFAULT 'bancario',
    currency          TEXT NOT NULL DEFAULT 'EUR',
    instrumento       TEXT NOT NULL DEFAULT '',
    rentabilidad      TEXT NOT NULL DEFAULT '',
    vencimiento       TEXT NOT NULL DEFAULT '',
    invertido         TEXT NOT NULL DEFAULT '',
    invertido_cent INTEGER,
    interes_acumulado TEXT NOT NULL DEFAULT '',
    interes_acumulado_cent INTEGER,
    impuestos         TEXT NOT NULL DEFAULT '',
    impuestos_cent INTEGER
);

CREATE TABLE IF NOT EXISTS bonos (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha             TEXT NOT NULL DEFAULT '',
    tipo              TEXT NOT NULL DEFAULT 'gubernamental',
    currency          TEXT NOT NULL DEFAULT 'EUR',
    instrumento       TEXT NOT NULL DEFAULT '',
    cupon             TEXT NOT NULL DEFAULT '',
    vencimiento       TEXT NOT NULL DEFAULT '',
    invertido         TEXT NOT NULL DEFAULT '',
    invertido_cent INTEGER,
    interes_acumulado TEXT NOT NULL DEFAULT '',
    interes_acumulado_cent INTEGER,
    impuestos         TEXT NOT NULL DEFAULT '',
    impuestos_cent INTEGER,
    nota              TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS hipotecas (
    id               TEXT PRIMARY KEY,
    alias            TEXT NOT NULL DEFAULT '',
    tipo             TEXT NOT NULL DEFAULT 'fija',
    capital          TEXT NOT NULL DEFAULT '0',
    capital_cent INTEGER,
    fecha_inicio     TEXT NOT NULL DEFAULT '',
    plazo_meses      INTEGER NOT NULL DEFAULT 0,
    tin              TEXT NOT NULL DEFAULT '0',
    diferencial      TEXT NOT NULL DEFAULT '0',
    revision_meses   INTEGER NOT NULL DEFAULT 12,
    euribor          TEXT NOT NULL DEFAULT '[]',
    amortizaciones   TEXT NOT NULL DEFAULT '[]',
    nota             TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS financiaciones (
    id               TEXT PRIMARY KEY,
    articulo         TEXT NOT NULL DEFAULT '',
    precio           TEXT NOT NULL DEFAULT '0',
    precio_cent INTEGER,
    entrada          TEXT NOT NULL DEFAULT '0',
    entrada_cent INTEGER,
    cuotas           INTEGER NOT NULL DEFAULT 0,
    tin              TEXT NOT NULL DEFAULT '0',
    fecha_inicio     TEXT NOT NULL DEFAULT '',
    nota             TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS microcreditos (
    id                TEXT PRIMARY KEY,
    nombre            TEXT NOT NULL DEFAULT '',
    modo              TEXT NOT NULL DEFAULT 'unico',
    importe           TEXT NOT NULL DEFAULT '0',
    importe_cent INTEGER,
    comision          TEXT NOT NULL DEFAULT '0',
    comision_cent INTEGER,
    fecha_inicio      TEXT NOT NULL DEFAULT '',
    fecha_vencimiento TEXT NOT NULL DEFAULT '',
    devuelto          INTEGER NOT NULL DEFAULT 0,
    fecha_devolucion  TEXT NOT NULL DEFAULT '',
    cuotas            INTEGER NOT NULL DEFAULT 0,
    tin               TEXT NOT NULL DEFAULT '0',
    nota              TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS trading (
    id               TEXT PRIMARY KEY,
    fecha            TEXT NOT NULL DEFAULT '',
    tipo             TEXT NOT NULL DEFAULT 'SCALP',
    moneda           TEXT NOT NULL DEFAULT '',
    direccion        TEXT NOT NULL DEFAULT 'LONG',
    resultado        TEXT NOT NULL DEFAULT 'PROFIT',
    capital          TEXT NOT NULL DEFAULT '',
    capital_cent INTEGER,
    capital_currency TEXT NOT NULL DEFAULT 'EUR',
    roi              TEXT NOT NULL DEFAULT '',
    ganancia         TEXT NOT NULL DEFAULT '',
    ganancia_cent INTEGER,
    ganancia_neta    TEXT NOT NULL DEFAULT '',
    ganancia_neta_cent INTEGER
);

CREATE TABLE IF NOT EXISTS staking_criptos (
    id         TEXT PRIMARY KEY,
    nombre     TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS staking_rows (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    cripto_id TEXT NOT NULL REFERENCES staking_criptos(id) ON DELETE CASCADE,
    fecha     TEXT NOT NULL DEFAULT '',
    cantidad  TEXT NOT NULL DEFAULT '',
    precio    TEXT NOT NULL DEFAULT '',
    nota      TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS earn_criptos (
    id         TEXT PRIMARY KEY,
    nombre     TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS earn_rows (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    cripto_id  TEXT NOT NULL REFERENCES earn_criptos(id) ON DELETE CASCADE,
    fecha      TEXT NOT NULL DEFAULT '',
    plataforma TEXT NOT NULL DEFAULT '',
    cantidad   TEXT NOT NULL DEFAULT '',
    precio     TEXT NOT NULL DEFAULT '',
    nota       TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS private_market (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha        TEXT NOT NULL DEFAULT '',
    tipo         TEXT NOT NULL DEFAULT 'pe',
    nombre       TEXT NOT NULL DEFAULT '',
    gestor       TEXT NOT NULL DEFAULT '',
    vintage      TEXT NOT NULL DEFAULT '',
    currency     TEXT NOT NULL DEFAULT 'EUR',
    comprometido TEXT NOT NULL DEFAULT '',
    comprometido_cent INTEGER,
    llamado      TEXT NOT NULL DEFAULT '',
    llamado_cent INTEGER,
    distribuido  TEXT NOT NULL DEFAULT '',
    distribuido_cent INTEGER,
    valor_actual TEXT NOT NULL DEFAULT '',
    valor_actual_cent INTEGER,
    nota         TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS portfolio_snapshots (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    ts             INTEGER NOT NULL,
    total_value    REAL NOT NULL DEFAULT 0,
    total_invested REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_portfolio_snapshots_ts ON portfolio_snapshots(ts);

CREATE TABLE IF NOT EXISTS asset_snapshots (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    ts        INTEGER NOT NULL,
    asset_id  TEXT NOT NULL,
    price_eur REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_asset_snapshots_ts ON asset_snapshots(ts);
CREATE INDEX IF NOT EXISTS idx_asset_snapshots_asset_id_ts ON asset_snapshots(asset_id, ts);

-- Precio por participación en euros de lo que se sigue sin tenerlo en cartera
-- (activos sin posición y entradas propias de Seguimiento, con id `wl:<segId>`).
-- `asset_snapshots` guarda el valor de la posición y no sirve para ellos. Solo
-- alimenta los minigráficos del día de Paneles, así que se guarda en una tabla
-- aparte —no entra en totales ni en rentabilidades— y solo se conservan los
-- últimos días (`routes.snapshots._RETENCION_PRECIOS`). Va en el esquema base y
-- no en una migración porque es una tabla nueva y vacía: el CREATE IF NOT EXISTS
-- basta para las bases que ya existen.
CREATE TABLE IF NOT EXISTS asset_price_snapshots (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    ts        INTEGER NOT NULL,
    asset_id  TEXT NOT NULL,
    price_eur REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_asset_price_snapshots_ts ON asset_price_snapshots(ts);

-- Wrapped de inversiones de los años cerrados cuyo histórico se ha purgado
-- (stores/wrapped_inversiones.py): mientras hay snapshots se calcula al vuelo.
CREATE TABLE IF NOT EXISTS wrapped_anual (
    anio  INTEGER PRIMARY KEY,
    datos TEXT NOT NULL
);

-- Reserva del hueco horario que va a rellenar el scheduler del servidor. Con
-- varios workers de gunicorn cada uno arranca su propio hilo: sin esta tabla
-- todos pedirían cotizaciones a los proveedores para el mismo bucket y solo
-- una de las respuestas acabaría guardándose.
CREATE TABLE IF NOT EXISTS snapshot_jobs (
    bucket INTEGER PRIMARY KEY,
    ts     INTEGER NOT NULL
);

-- Cierres diarios de los índices con los que se compara la cartera. Se cachean
-- porque el histórico pasado no cambia nunca: sin esto, cada visita a Métricas
-- volvería a bajar años de cotizaciones a Yahoo.
CREATE TABLE IF NOT EXISTS benchmark_prices (
    symbol TEXT NOT NULL,
    dia    TEXT NOT NULL,
    ts     INTEGER NOT NULL,
    close  REAL NOT NULL,
    PRIMARY KEY (symbol, dia)
);
CREATE INDEX IF NOT EXISTS idx_benchmark_prices_symbol_ts ON benchmark_prices(symbol, ts);

-- Planes de inversión: la decisión escrita ANTES de comprar (a qué precio
-- entrar, dónde recoger el beneficio, con cuánto capital). No es una operación
-- —no toca ni el rendimiento ni la fiscalidad— y tampoco es una operativa de
-- trading: no hay dirección corta ni stop, porque lo que se planifica aquí es
-- una compra a plazo, no una entrada apalancada.
-- Todo plan cuelga de un activo de la cartera: se consulta desde su ficha, así
-- que un plan sin activo no tendría dónde verse, y borrar el activo se lleva
-- por delante lo que se pensaba hacer con él.
CREATE TABLE IF NOT EXISTS planes_inversion (
    id              TEXT PRIMARY KEY,
    asset_id        TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    nombre          TEXT NOT NULL DEFAULT '',
    symbol          TEXT NOT NULL DEFAULT '',
    ticker          TEXT NOT NULL DEFAULT '',
    market_provider TEXT NOT NULL DEFAULT '',
    tv_symbol       TEXT NOT NULL DEFAULT '',
    currency        TEXT NOT NULL DEFAULT 'EUR',
    precio_entrada  TEXT NOT NULL DEFAULT '',
    precio_salida   TEXT NOT NULL DEFAULT '',
    capital         TEXT NOT NULL DEFAULT '',
    horizonte       TEXT NOT NULL DEFAULT 'Medio',
    estado          TEXT NOT NULL DEFAULT 'Pendiente',
    fecha_objetivo  TEXT NOT NULL DEFAULT '',
    notas           TEXT NOT NULL DEFAULT '',
    sort_order      INTEGER NOT NULL DEFAULT 0
);

-- Planes de inversión de la cartera: un nombre y, debajo, los activos que se
-- piensa comprar y con qué operaciones. A diferencia de `planes_inversion`
-- (una nota de precio dentro de la ficha de un activo), aquí el plan agrupa
-- varios activos y cada línea es una operación REAL de la tabla `operaciones`:
-- una abierta que se vincula, o una nueva que se crea desde el plan. Así lo que
-- está "realizado" no se marca a mano, sale del estado de la operación.
--
-- `operacion_id` no lleva clave foránea a propósito: `operaciones` se reescribe
-- entera en cada guardado (DELETE + INSERT) y un ON DELETE CASCADE vaciaría el
-- plan cada vez que se toca la tabla de operaciones. Un identificador que ya
-- no exista se ignora al pintar y se limpia en el siguiente guardado.
CREATE TABLE IF NOT EXISTS planes_cartera (
    id         TEXT PRIMARY KEY,
    nombre     TEXT NOT NULL DEFAULT '',
    archivado  INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS planes_cartera_activos (
    plan_id    TEXT NOT NULL REFERENCES planes_cartera(id) ON DELETE CASCADE,
    asset_id   TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (plan_id, asset_id)
);

CREATE TABLE IF NOT EXISTS planes_cartera_operaciones (
    plan_id      TEXT NOT NULL REFERENCES planes_cartera(id) ON DELETE CASCADE,
    asset_id     TEXT NOT NULL,
    operacion_id TEXT NOT NULL,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (plan_id, operacion_id)
);

-- Alertas de precio de un activo. Una alerta es «avísame cuando este activo
-- llegue a X»: `condicion` puede ser sube_a (precio >= valor), baja_a
-- (precio <= valor) o var_dia (variación del día, en valor absoluto, >= valor %).
-- `valor` es TEXT como el resto de importes (ver core.dinero) y se guarda con
-- punto decimal. Salta una sola vez: `disparada_ts` queda con la hora y no se
-- vuelve a evaluar hasta que el usuario la reactiva, para que un precio que
-- oscila alrededor del umbral no mande un mensaje por cada cruce.
CREATE TABLE IF NOT EXISTS alertas_precio (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id       TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    condicion      TEXT NOT NULL,
    valor          TEXT NOT NULL,
    nota           TEXT NOT NULL DEFAULT '',
    activa         INTEGER NOT NULL DEFAULT 1,
    creada_ts      INTEGER NOT NULL DEFAULT 0,
    disparada_ts   INTEGER,
    precio_disparo TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_alertas_precio_activo ON alertas_precio(asset_id, activa);

-- Reglas de alerta que vigila el servidor (ver stores/reglas_alerta_store.py):
-- caída o subida brusca, rentabilidad de la posición, precio frente al precio
-- medio, sin cotización, valor y caída de la cartera y peso de un activo.
-- `asset_id` NULL en un tipo por activo vale para todos los activos con
-- posición viva; en un tipo de cartera siempre es NULL. `valor` es TEXT como
-- el resto de importes (ver core.dinero). A diferencia de alertas_precio no se
-- desactivan al saltar: `enfriamiento_min` es lo que tarda en poder avisar
-- otra vez de lo mismo.
CREATE TABLE IF NOT EXISTS alertas_reglas (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo             TEXT NOT NULL,
    asset_id         TEXT REFERENCES activos(id) ON DELETE CASCADE,
    sentido          TEXT NOT NULL DEFAULT '',
    unidad           TEXT NOT NULL DEFAULT '',
    valor            TEXT NOT NULL DEFAULT '',
    ventana_min      INTEGER NOT NULL DEFAULT 0,
    enfriamiento_min INTEGER NOT NULL,
    nota             TEXT NOT NULL DEFAULT '',
    activa           INTEGER NOT NULL DEFAULT 1,
    creada_ts        INTEGER NOT NULL DEFAULT 0
);

-- Último aviso de cada regla para cada activo (`clave` = id del activo, o
-- '*cartera*' en las de cartera). Es lo que cuenta el enfriamiento, lo que se
-- reclama para que dos workers no avisen dos veces y, con `dentro`, lo que
-- impide repetir una alerta de nivel mientras la condición siga cumpliéndose.
CREATE TABLE IF NOT EXISTS alertas_reglas_avisos (
    regla_id   INTEGER NOT NULL REFERENCES alertas_reglas(id) ON DELETE CASCADE,
    clave      TEXT NOT NULL,
    avisada_ts INTEGER NOT NULL DEFAULT 0,
    dentro     INTEGER NOT NULL DEFAULT 0,
    valor      TEXT NOT NULL DEFAULT '',
    detalle    TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (regla_id, clave)
);

-- Precios muestreados por el hilo de avisos para medir caídas y subidas en una
-- ventana. Solo se guardan mientras hay alguna regla activa y se purgan al
-- salir de la ventana más larga permitida.
CREATE TABLE IF NOT EXISTS muestras_precio (
    asset_id TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
    ts       INTEGER NOT NULL,
    precio   TEXT NOT NULL,
    PRIMARY KEY (asset_id, ts)
) WITHOUT ROWID;

-- Valor total de la cartera en euros, muestreado igual que muestras_precio,
-- para las reglas de caída de la cartera.
CREATE TABLE IF NOT EXISTS muestras_cartera (
    ts    INTEGER PRIMARY KEY,
    valor TEXT NOT NULL
);

"""


# ── Versión del esquema ───────────────────────────────────────────────────────
# Se guarda en `PRAGMA user_version` de cada fichero .db. Antes no se guardaba
# en ninguna parte, y eso tenía dos consecuencias:
#
#   * Cada apertura de cada base pagaba la introspección completa —unas treinta
#     consultas `PRAGMA table_info` más los `CREATE TABLE IF NOT EXISTS`— solo
#     para descubrir que no había nada que migrar. Con varios portfolios y un
#     hilo de snapshots que los recorre todos, eso se repite constantemente.
#   * No había forma de saber en qué esquema estaba un fichero. Al restaurar un
#     backup antiguo, o al abrir uno creado por una versión posterior, el código
#     lo intentaba a ciegas: en el primer caso funcionaba por casualidad (los
#     pasos son idempotentes) y en el segundo podía fallar con un error del
#     motor en vez de con un mensaje que se entienda.
#
# Para añadir un paso: escribe una función nueva decorada con @_migracion(N+1)
# y sube ESQUEMA_VERSION. Los pasos deben seguir siendo idempotentes: una base
# en la versión 0 puede tener ya aplicada parte de un paso posterior, porque
# antes de existir este contador todos se ejecutaban en cada arranque.
ESQUEMA_VERSION = 44

_MIGRACIONES: list = []  # [(version, funcion)], ordenadas al aplicarse


def _migracion(version: int):
    """Registra una función como el paso que lleva el esquema a `version`."""
    def registrar(funcion):
        _MIGRACIONES.append((version, funcion))
        return funcion
    return registrar


# Segundos que un proceso espera a que otro termine de migrar antes de
# rendirse. Generoso a propósito: una migración que reconstruye tablas sobre una
# base grande tarda, y rendirse antes de tiempo devuelve justo el problema que
# este bloqueo evita.
_ESPERA_BLOQUEO_ESQUEMA = 120


def _bloqueoEsquema(ruta) -> Path:
    """Fichero de bloqueo de la migración de `ruta`, común a todos los procesos."""
    return paths.TMP_DIR / f"esquema-{Path(ruta).stem}.lock"


def _aplicarEsquema(conn, ruta) -> None:
    """Crea el esquema y aplica las migraciones pendientes, una sola vez.

    `_initLock` protege de los otros hilos del proceso. Esto protege de los
    otros **procesos**: gunicorn levanta dos workers que importan server.py a la
    vez y abren la misma base, así que los dos llegaban aquí a la vez. Los pasos
    de migración son idempotentes uno a uno, pero no reentrantes: el paso 3
    reconstruye tablas (RENAME + CREATE + INSERT + DROP) y dos procesos
    haciéndolo a la vez dejan el esquema a medias.

    Si no se consigue el bloqueo se lanza `BloqueoOcupado` en vez de migrar
    igualmente: el worker muere, gunicorn lo levanta de nuevo y para entonces el
    otro ya habrá terminado. Un arranque ruidoso es mejor que dos ALTER TABLE
    simultáneos sobre los datos del usuario.
    """
    with exclusivo(_bloqueoEsquema(ruta), espera=_ESPERA_BLOQUEO_ESQUEMA):
        conn.executescript(_SCHEMA)
        _migrate(conn, ruta)
        conn.commit()


class _ConexionDeMigracion:
    """La conexión tal cual, salvo `executescript`, que no confirma nada.

    `sqlite3.Connection.executescript` emite un COMMIT antes de ejecutar: dentro
    de un paso de migración, eso partía el paso en trozos confirmados por
    separado. Un corte entre el RENAME y el INSERT del paso 3 dejaba los planes
    en `planes_inversion_viejo` y, al arrancar de nuevo, una tabla nueva vacía
    con el paso ya dado por hecho. Aquí el script se ejecuta sentencia a
    sentencia con `execute`, dentro de la transacción del paso.
    """

    def __init__(self, conn):
        self._conn = conn

    def __getattr__(self, nombre):
        return getattr(self._conn, nombre)

    def executescript(self, script):
        pendiente = ""
        for trozo in script.split(";"):
            pendiente += trozo + ";"
            # complete_statement distingue el «;» que cierra la sentencia de los
            # que hay dentro de un CREATE TRIGGER … BEGIN …; END.
            if sqlite3.complete_statement(pendiente):
                if pendiente.strip(" \t\r\n;"):
                    self._conn.execute(pendiente)
                pendiente = ""
        if pendiente.strip(" \t\r\n;"):
            self._conn.execute(pendiente)


def _migrate(conn, ruta=None):
    """Lleva `conn` hasta ESQUEMA_VERSION aplicando los pasos que le falten.

    Cada paso va en su propia transacción junto con el `user_version` al que
    lleva: o se aplica entero y queda anotado, o no se aplica y el siguiente
    arranque lo repite desde el principio.
    """
    version = conn.execute("PRAGMA user_version").fetchone()[0]

    if version == ESQUEMA_VERSION:
        return

    if version > ESQUEMA_VERSION:
        # Caso real: restaurar en esta versión un backup hecho con una
        # posterior. No se toca nada —un ALTER TABLE a ciegas sobre un esquema
        # que no se conoce es peor que no hacer nada— pero se avisa, porque el
        # síntoma sin este mensaje sería "falta una columna" en una consulta
        # cualquiera, muy lejos de la causa.
        log.warning(
            "La base de datos %s declara el esquema %s y este código conoce hasta el %s. "
            "Se abre tal cual: actualiza la aplicación si algo falla.",
            Path(ruta).name if ruta else getActiveDbPath().name, version, ESQUEMA_VERSION,
        )
        return

    # La copia es de la base que se migra, no de la activa: el Atajo y el
    # listado de todas las carteras abren y migran bases que no son la activa,
    # y antes se quedaban sin punto de retorno (y la activa acumulaba copias).
    _copiaAntesDeMigrar(ruta or getActiveDbPath(), version, ESQUEMA_VERSION)

    if conn.in_transaction:
        conn.commit()
    migrable = _ConexionDeMigracion(conn)
    anterior = version
    for numero, paso in sorted(_MIGRACIONES):
        if numero > version:
            # De cada paso al siguiente: antes decía «de 0 al 1… de 0 al 12»,
            # como si cada migración partiera de la versión inicial.
            log.info("Migrando el esquema de %s al %s", anterior, numero)
            conn.execute("BEGIN IMMEDIATE")
            try:
                paso(migrable)
                # Interpolado y no parametrizado porque PRAGMA no admite
                # parámetros; el valor es un entero del propio módulo.
                conn.execute(f"PRAGMA user_version = {int(numero)}")
                conn.commit()
            except BaseException:
                conn.rollback()
                raise
            anterior = numero

    # Por si la versión declarada está por delante del último paso registrado.
    conn.execute(f"PRAGMA user_version = {int(ESQUEMA_VERSION)}")


def _copiaAntesDeMigrar(ruta, desde: int, hasta: int) -> None:
    """Punto de retorno identificable antes de tocar el esquema.

    Una migración aplica ALTER TABLE y DROP COLUMN, y no hay paso inverso: si
    algo sale mal, la única vuelta atrás es restaurar el fichero anterior. El
    backup diario del arranque ya existe, pero se llama por fecha y lo acaba
    borrando la rotación; este lleva el salto en el nombre y no rota.

    El import es local a propósito: `admin` está por encima de `core` en el
    orden de dependencias del proyecto, y hacerlo arriba crearía un ciclo.

    Si la copia falla no se aborta el arranque. La aplicación está construida
    para levantarse sola —verifica, repara y restaura la base al arrancar— y
    dejarla caída por un disco lleno sería peor que seguir. Pero se registra
    como error, no como aviso: es la diferencia entre poder deshacer esta
    actualización y no poder.
    """
    try:
        from admin.backup_manager import backupPrevioAMigracion

        destino = backupPrevioAMigracion(Path(ruta), desde, hasta)
        if destino is not None:
            log.info("Copia previa a la migración: %s", destino.name)
    except Exception as error:
        log.error(
            "No se pudo crear la copia previa a la migración del esquema %s->%s: %s. "
            "Se migra igualmente, pero esta actualización no se podrá deshacer "
            "restaurando el fichero anterior.",
            desde, hasta, error,
        )


@_migracion(1)
def _esquema1(conn):
    """Estado del esquema anterior al contador de versión.

    Es el cuerpo que se ejecutaba en cada arranque. Se conserva entero y en
    orden: una base creada hace meses puede estar en cualquier punto intermedio
    de esta secuencia, así que cada bloque comprueba por su cuenta si le toca.
    """
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS trading (
            id               TEXT PRIMARY KEY,
            fecha            TEXT NOT NULL DEFAULT '',
            tipo             TEXT NOT NULL DEFAULT 'SCALP',
            moneda           TEXT NOT NULL DEFAULT '',
            direccion        TEXT NOT NULL DEFAULT 'LONG',
            resultado        TEXT NOT NULL DEFAULT 'PROFIT',
            capital          TEXT NOT NULL DEFAULT '',
            capital_currency TEXT NOT NULL DEFAULT 'EUR',
            roi              TEXT NOT NULL DEFAULT '',
            ganancia         TEXT NOT NULL DEFAULT ''
        );
    """)
    tradingCols = {row[1] for row in conn.execute("PRAGMA table_info(trading)")}
    if "capital" not in tradingCols:
        conn.execute("ALTER TABLE trading ADD COLUMN capital TEXT NOT NULL DEFAULT ''")
    if "capital_currency" not in tradingCols:
        conn.execute("ALTER TABLE trading ADD COLUMN capital_currency TEXT NOT NULL DEFAULT 'EUR'")
    if "ganancia_neta" not in tradingCols:
        conn.execute("ALTER TABLE trading ADD COLUMN ganancia_neta TEXT NOT NULL DEFAULT ''")

    activosCols = {row[1] for row in conn.execute("PRAGMA table_info(activos)")}
    if "color" not in activosCols:
        conn.execute("ALTER TABLE activos ADD COLUMN color TEXT NOT NULL DEFAULT ''")
    if "tv_symbol" not in activosCols:
        conn.execute("ALTER TABLE activos ADD COLUMN tv_symbol TEXT NOT NULL DEFAULT ''")
    if "hidden" not in activosCols:
        conn.execute("ALTER TABLE activos ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0")

    assetSnapCols = {row[1] for row in conn.execute("PRAGMA table_info(asset_snapshots)")}
    if "cost_eur" not in assetSnapCols:
        conn.execute("ALTER TABLE asset_snapshots ADD COLUMN cost_eur REAL NOT NULL DEFAULT 0")

    bonosCols = {row[1] for row in conn.execute("PRAGMA table_info(bonos)")}
    if "currency" not in bonosCols:
        conn.execute("ALTER TABLE bonos ADD COLUMN currency TEXT NOT NULL DEFAULT 'EUR'")

    rfCols = {row[1] for row in conn.execute("PRAGMA table_info(renta_fija)")}
    if "currency" not in rfCols:
        conn.execute("ALTER TABLE renta_fija ADD COLUMN currency TEXT NOT NULL DEFAULT 'EUR'")

    for table in ("operaciones", "activo_operation_rows"):
        operationCols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        if "comisiones_fiat" not in operationCols:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN comisiones_fiat TEXT NOT NULL DEFAULT ''")

    # Tipo de cambio por operación. Va en las tres tablas que registran un
    # importe en una divisa concreta y en una fecha concreta: las compras y
    # ventas de la ficha, las operaciones de cripto y las ventas fiscales. Con
    # una sola de ellas el desglose entre efecto activo y efecto divisa saldría
    # a medias, que es peor que no darlo.
    for table in ("activo_rows", "activo_operation_rows", "operaciones", "ventas"):
        cols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        if not cols:
            continue  # la tabla aún no existe en esta BD
        for columna in ("fx_rate", "fx_fecha", "fx_origen"):
            if columna not in cols:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {columna} TEXT NOT NULL DEFAULT ''")

    conn.executescript("""
        CREATE TABLE IF NOT EXISTS fx_rates (
            par         TEXT NOT NULL,
            fecha       TEXT NOT NULL,
            rate        TEXT NOT NULL DEFAULT '',
            origen      TEXT NOT NULL DEFAULT '',
            obtenido_en TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (par, fecha)
        );
    """)

    scRowsCols = {row[1] for row in conn.execute("PRAGMA table_info(stablecoins_rows)")}
    if "comisiones" not in scRowsCols:
        conn.execute("ALTER TABLE stablecoins_rows ADD COLUMN comisiones TEXT NOT NULL DEFAULT ''")

    # Mensualidades (gastos) e ingresos recurrentes comparten los mismos campos.
    _RECURRENTE_COLS = (
        ("categoria",  "TEXT NOT NULL DEFAULT ''"),
        ("importe",    "TEXT NOT NULL DEFAULT ''"),
        ("frecuencia", "TEXT NOT NULL DEFAULT 'mensual'"),
        ("dia_cobro",  "TEXT NOT NULL DEFAULT ''"),
        ("mes_inicio", "TEXT NOT NULL DEFAULT 'enero'"),
        ("activa",     "INTEGER NOT NULL DEFAULT 1"),
        ("nota",       "TEXT NOT NULL DEFAULT ''"),
    )
    for table in ("mensualidades", "ingresos_recurrentes"):
        existingCols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        for column, definition in _RECURRENTE_COLS:
            if column not in existingCols:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")

    # Los gastos de la venta minoran el valor de transmisión (art. 35.2 LIRPF);
    # sin esta columna la ganancia declarada salía inflada.
    ventasCols = {row[1] for row in conn.execute("PRAGMA table_info(ventas)")}
    if "comision_venta" not in ventasCols:
        conn.execute("ALTER TABLE ventas ADD COLUMN comision_venta TEXT NOT NULL DEFAULT ''")

    divCols = {row[1] for row in conn.execute("PRAGMA table_info(dividendos)")}
    if "moneda_dividendo" not in divCols:
        conn.execute("ALTER TABLE dividendos ADD COLUMN moneda_dividendo TEXT NOT NULL DEFAULT 'USD'")
    if "moneda_total" not in divCols:
        conn.execute("ALTER TABLE dividendos ADD COLUMN moneda_total TEXT NOT NULL DEFAULT 'EUR'")
    # Cuenta (de «Cuentas») donde se cobró cada dividendo. Vacía = la que tenga
    # marcados los dividendos, que es como funcionaba antes.
    if "cuenta" not in divCols:
        conn.execute("ALTER TABLE dividendos ADD COLUMN cuenta TEXT NOT NULL DEFAULT ''")

    conn.executescript("""
        CREATE TABLE IF NOT EXISTS portfolio_snapshots (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            ts             INTEGER NOT NULL,
            total_value    REAL NOT NULL DEFAULT 0,
            total_invested REAL NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_portfolio_snapshots_ts ON portfolio_snapshots(ts);

        CREATE TABLE IF NOT EXISTS asset_snapshots (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            ts        INTEGER NOT NULL,
            asset_id  TEXT NOT NULL,
            price_eur REAL NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_asset_snapshots_ts ON asset_snapshots(ts);
        CREATE INDEX IF NOT EXISTS idx_asset_snapshots_asset_id_ts ON asset_snapshots(asset_id, ts);

        CREATE TABLE IF NOT EXISTS snapshot_jobs (
            bucket INTEGER PRIMARY KEY,
            ts     INTEGER NOT NULL
        );
    """)

    conn.executescript("""
        CREATE TABLE IF NOT EXISTS private_market (
            id           INTEGER PRIMARY KEY AUTOINCREMENT,
            fecha        TEXT NOT NULL DEFAULT '',
            tipo         TEXT NOT NULL DEFAULT 'pe',
            nombre       TEXT NOT NULL DEFAULT '',
            gestor       TEXT NOT NULL DEFAULT '',
            vintage      TEXT NOT NULL DEFAULT '',
            currency     TEXT NOT NULL DEFAULT 'EUR',
            comprometido TEXT NOT NULL DEFAULT '',
            llamado      TEXT NOT NULL DEFAULT '',
            distribuido  TEXT NOT NULL DEFAULT '',
            valor_actual TEXT NOT NULL DEFAULT '',
            nota         TEXT NOT NULL DEFAULT ''
        );
    """)

    # Un activo tiene UNA moneda. Mientras hubo dos columnas (`currency` para lo
    # invertido y `precio_currency` para la cotización) podían divergir y la
    # misma fila salía con el precio en euros y el invertido en dólares.
    if "precio_currency" in activosCols:
        # Sin compras anotadas manda la de cotización (es lo que se ve); con
        # compras manda la del capital invertido, porque las filas están en esa
        # moneda y el precio se reconvierte solo en el siguiente refresco.
        conn.execute("""
            UPDATE activos SET currency = precio_currency
            WHERE currency <> precio_currency
              AND id NOT IN (SELECT DISTINCT asset_id FROM activo_rows)
              AND id NOT IN (SELECT DISTINCT asset_id FROM activo_operation_rows)
        """)
        conn.execute("ALTER TABLE activos DROP COLUMN precio_currency")

    # Backfill gastos_years from existing data in older DBs
    conn.executescript("""
        INSERT OR IGNORE INTO gastos_years (year)
        SELECT DISTINCT year FROM gastos_rows
        UNION
        SELECT DISTINCT year FROM mensualidades;
    """)


@_migracion(2)
def _esquema2(conn):
    """Planes de inversión y planes de aportación periódica (DCA).

    Solo crea tablas nuevas: no toca ni una fila de las que ya había, así que
    deshacer esta actualización es volver a la imagen anterior —las tablas se
    quedan ahí, sin que nadie las lea—. La definición se repite aquí en vez de
    reaprovechar `_SCHEMA` a propósito: ese texto va a seguir cambiando con las
    versiones siguientes y un paso de migración tiene que describir el esquema
    del momento en que se escribió, no el último.
    """
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS planes_inversion (
            id              TEXT PRIMARY KEY,
            asset_id        TEXT NOT NULL DEFAULT '',
            nombre          TEXT NOT NULL DEFAULT '',
            symbol          TEXT NOT NULL DEFAULT '',
            ticker          TEXT NOT NULL DEFAULT '',
            market_provider TEXT NOT NULL DEFAULT '',
            tv_symbol       TEXT NOT NULL DEFAULT '',
            direccion       TEXT NOT NULL DEFAULT 'Largo',
            currency        TEXT NOT NULL DEFAULT 'EUR',
            precio_entrada  TEXT NOT NULL DEFAULT '',
            precio_salida   TEXT NOT NULL DEFAULT '',
            stop_loss       TEXT NOT NULL DEFAULT '',
            capital         TEXT NOT NULL DEFAULT '',
            horizonte       TEXT NOT NULL DEFAULT 'Medio',
            estado          TEXT NOT NULL DEFAULT 'Pendiente',
            fecha_objetivo  TEXT NOT NULL DEFAULT '',
            notas           TEXT NOT NULL DEFAULT '',
            sort_order      INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS dca_planes (
            id               TEXT PRIMARY KEY,
            asset_id         TEXT NOT NULL DEFAULT '',
            nombre           TEXT NOT NULL DEFAULT '',
            symbol           TEXT NOT NULL DEFAULT '',
            ticker           TEXT NOT NULL DEFAULT '',
            market_provider  TEXT NOT NULL DEFAULT '',
            tv_symbol        TEXT NOT NULL DEFAULT '',
            currency         TEXT NOT NULL DEFAULT 'EUR',
            importe          TEXT NOT NULL DEFAULT '',
            frecuencia       TEXT NOT NULL DEFAULT 'Mensual',
            fecha_inicio     TEXT NOT NULL DEFAULT '',
            fecha_fin        TEXT NOT NULL DEFAULT '',
            aportes_objetivo TEXT NOT NULL DEFAULT '',
            precio_maximo    TEXT NOT NULL DEFAULT '',
            estado           TEXT NOT NULL DEFAULT 'Activo',
            notas            TEXT NOT NULL DEFAULT '',
            sort_order       INTEGER NOT NULL DEFAULT 0
        );
    """)


@_migracion(3)
def _esquema3(conn):
    """Los planes pasan a colgar de un activo, y dejan de ser trading.

    Tres cambios sobre las tablas que creó el paso anterior:

      * Fuera `direccion` y `stop_loss` de `planes_inversion`. Un plan de
        inversión es una compra a plazo: no hay corto que llevar al revés ni
        stop que cortar, y con ellos se iba también el ratio beneficio/riesgo.
      * `asset_id` pasa a ser una clave foránea a `activos` con ON DELETE
        CASCADE. Los planes se consultan desde la ficha de cada activo, así que
        uno sin activo no tendría dónde verse, y al borrar el activo lo que se
        pensaba hacer con él sobra.
      * Por eso mismo se descartan las filas que no apuntan a ningún activo
        existente: la clave foránea no las admitiría. Es la única migración del
        proyecto que borra filas, y por eso conviene la copia previa que hace
        `_copiaAntesDeMigrar` antes de llegar aquí.

    Se reconstruyen las tablas enteras porque SQLite no sabe añadir una clave
    foránea con ALTER TABLE. `legacy_alter_table` mantiene el sentido clásico de
    ALTER ... RENAME: sin él, el motor reescribiría las referencias de las otras
    tablas para que sigan apuntando al nombre nuevo, que es justo lo contrario
    de lo que hace falta aquí.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(planes_inversion)")}
    if not columnas:
        return

    # Una base recién creada ya nace con la tabla de ahora (`_SCHEMA` se aplica
    # antes que las migraciones): no hay nada que reconstruir, y hacerlo sería
    # copiar dos tablas vacías en cada estreno.
    yaMigrada = "direccion" not in columnas and any(
        conn.execute("PRAGMA foreign_key_list(planes_inversion)")
    )
    if yaMigrada:
        return

    conn.execute("PRAGMA legacy_alter_table=ON")
    try:
        conn.executescript("""
            ALTER TABLE planes_inversion RENAME TO planes_inversion_viejo;
            ALTER TABLE dca_planes RENAME TO dca_planes_viejo;

            CREATE TABLE planes_inversion (
                id              TEXT PRIMARY KEY,
                asset_id        TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
                nombre          TEXT NOT NULL DEFAULT '',
                symbol          TEXT NOT NULL DEFAULT '',
                ticker          TEXT NOT NULL DEFAULT '',
                market_provider TEXT NOT NULL DEFAULT '',
                tv_symbol       TEXT NOT NULL DEFAULT '',
                currency        TEXT NOT NULL DEFAULT 'EUR',
                precio_entrada  TEXT NOT NULL DEFAULT '',
                precio_salida   TEXT NOT NULL DEFAULT '',
                capital         TEXT NOT NULL DEFAULT '',
                horizonte       TEXT NOT NULL DEFAULT 'Medio',
                estado          TEXT NOT NULL DEFAULT 'Pendiente',
                fecha_objetivo  TEXT NOT NULL DEFAULT '',
                notas           TEXT NOT NULL DEFAULT '',
                sort_order      INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE dca_planes (
                id               TEXT PRIMARY KEY,
                asset_id         TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
                nombre           TEXT NOT NULL DEFAULT '',
                symbol           TEXT NOT NULL DEFAULT '',
                ticker           TEXT NOT NULL DEFAULT '',
                market_provider  TEXT NOT NULL DEFAULT '',
                tv_symbol        TEXT NOT NULL DEFAULT '',
                currency         TEXT NOT NULL DEFAULT 'EUR',
                importe          TEXT NOT NULL DEFAULT '',
                frecuencia       TEXT NOT NULL DEFAULT 'Mensual',
                fecha_inicio     TEXT NOT NULL DEFAULT '',
                fecha_fin        TEXT NOT NULL DEFAULT '',
                aportes_objetivo TEXT NOT NULL DEFAULT '',
                precio_maximo    TEXT NOT NULL DEFAULT '',
                estado           TEXT NOT NULL DEFAULT 'Activo',
                notas            TEXT NOT NULL DEFAULT '',
                sort_order       INTEGER NOT NULL DEFAULT 0
            );

            INSERT INTO planes_inversion (
                id, asset_id, nombre, symbol, ticker, market_provider, tv_symbol,
                currency, precio_entrada, precio_salida, capital, horizonte,
                estado, fecha_objetivo, notas, sort_order
            )
            SELECT
                id, asset_id, nombre, symbol, ticker, market_provider, tv_symbol,
                currency, precio_entrada, precio_salida, capital, horizonte,
                estado, fecha_objetivo, notas, sort_order
            FROM planes_inversion_viejo
            WHERE asset_id IN (SELECT id FROM activos);

            INSERT INTO dca_planes
            SELECT * FROM dca_planes_viejo
            WHERE asset_id IN (SELECT id FROM activos);

            DROP TABLE planes_inversion_viejo;
            DROP TABLE dca_planes_viejo;
        """)
    finally:
        conn.execute("PRAGMA legacy_alter_table=OFF")


@_migracion(4)
def _esquema4(conn):
    """El día de cobro de una mensualidad puede cambiar de un mes a otro.

    `dia_cobro` guarda un único día para todo el año, y eso no describe lo que
    pasa de verdad: un servicio contratado a mitad de mes se cobra el día 2 en
    unos meses y el 5 en otros, porque el cargo se mueve con los festivos o
    porque se cambió la forma de pago. La columna nueva guarda las excepciones
    —un JSON `{"marzo": "5"}` con solo los meses que se salen de la norma— y
    `dia_cobro` sigue siendo el día por defecto del resto.

    Se guarda como JSON en una columna y no como doce columnas nuevas porque
    son datos opcionales y dispersos: lo normal es que una mensualidad no tenga
    ninguna excepción, y doce columnas vacías por fila costarían más de leer
    en el esquema que el propio dato.

    Solo la tocan las mensualidades. `ingresos_recurrentes` comparte los mismos
    campos, pero una nómina o un alquiler cobrado no tiene esta necesidad y
    añadir ahí una columna que nadie lee sería esquema muerto.

    Añadir una columna con DEFAULT no reescribe la tabla ni puede perder datos:
    deshacer esta actualización es volver a la imagen anterior, que ignorará la
    columna (las excepciones por mes se quedarían sin efecto, pero nada más).
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(mensualidades)")}
    if "dias_cobro" not in columnas:
        conn.execute("ALTER TABLE mensualidades ADD COLUMN dias_cobro TEXT NOT NULL DEFAULT ''")


@_migracion(5)
def _esquema5(conn):
    """Se retiran los planes de aportación periódica (DCA).

    La función se quita entera de la aplicación, así que su tabla deja de tener
    quien la lea o la escriba. Se borra en vez de dejarla ahí: una tabla que nada
    usa es esquema muerto, y quien mire la base dentro de un año no tiene forma
    de saber si está viva.

    Los pasos 2 y 3 siguen creándola y reconstruyéndola porque son historia: una
    base antigua pasa por ellos antes de llegar aquí. Para una base nueva el
    efecto neto es no tenerla nunca.

    Esto **sí borra datos**: los planes DCA guardados se pierden. No hay paso
    inverso; la vuelta atrás es restaurar la copia previa que se guarda sola
    antes de migrar (`data/backups/auto/<portfolio>_pre-esquema-4-a-5_*.db`).

    Las compras de la ficha no se tocan: un aporte que se hubiera registrado como
    compra sigue siendo una compra normal y ahí se queda.
    """
    conn.execute("DROP TABLE IF EXISTS dca_planes")


@_migracion(6)
def _esquema6(conn):
    """Nota libre en cada gasto e ingreso del mes.

    Una columna de texto más en `gastos_rows` e `ingresos_rows`, vacía por
    defecto. No se toca ninguna fila: las que ya había siguen igual, solo que
    ahora con una nota en blanco. Volver atrás es levantar la imagen anterior;
    la columna sobrante no molesta a un esquema que no la lee.

    Idempotente a propósito: una base creada ya con este código trae la
    columna desde `_SCHEMA` y aquí no hay nada que añadir.
    """
    for table in ("gastos_rows", "ingresos_rows"):
        cols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        if "nota" not in cols:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN nota TEXT NOT NULL DEFAULT ''")


@_migracion(7)
def _esquema7(conn):
    """Planes de inversión de la cartera.

    Tres tablas nuevas y ninguna fila tocada: el plan, los activos que agrupa y
    las operaciones (de `operaciones`) que cuelgan de cada activo. Se crean con
    IF NOT EXISTS porque una base nueva ya las trae de `_SCHEMA`, y una que
    venga de la versión 6 las recibe aquí. Volver atrás es levantar la imagen
    anterior: las tres tablas sobran, pero no estorban a un esquema que no las
    lee.
    """
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS planes_cartera (
            id         TEXT PRIMARY KEY,
            nombre     TEXT NOT NULL DEFAULT '',
            archivado  INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS planes_cartera_activos (
            plan_id    TEXT NOT NULL REFERENCES planes_cartera(id) ON DELETE CASCADE,
            asset_id   TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
            sort_order INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (plan_id, asset_id)
        );
        CREATE TABLE IF NOT EXISTS planes_cartera_operaciones (
            plan_id      TEXT NOT NULL REFERENCES planes_cartera(id) ON DELETE CASCADE,
            asset_id     TEXT NOT NULL,
            operacion_id TEXT NOT NULL,
            sort_order   INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (plan_id, operacion_id)
        );
    """)


@_migracion(8)
def _esquema8(conn):
    """Divisa fijada a mano para la cotización, por activo.

    La cotización se guarda siempre convertida a la divisa del activo (que es
    también la de lo invertido). Esta columna recuerda que el usuario la eligió
    desde el interruptor de «Editar activo» y cuál: vacía, el activo conserva
    la divisa que tenga; con un código, esa pasa a ser la del activo.
    """
    activosCols = {row[1] for row in conn.execute("PRAGMA table_info(activos)")}
    if "convert_currency" not in activosCols:
        conn.execute("ALTER TABLE activos ADD COLUMN convert_currency TEXT NOT NULL DEFAULT ''")


@_migracion(9)
def _esquema9(conn):
    """Alertas de precio por activo.

    Una tabla nueva y ninguna fila tocada. Se crea con IF NOT EXISTS porque una
    base nueva ya la trae de `_SCHEMA`, y una que venga de la versión 8 la
    recibe aquí. Volver atrás es levantar la imagen anterior: la tabla sobra,
    pero no estorba a un esquema que no la lee.
    """
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS alertas_precio (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            asset_id       TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
            condicion      TEXT NOT NULL,
            valor          TEXT NOT NULL,
            nota           TEXT NOT NULL DEFAULT '',
            activa         INTEGER NOT NULL DEFAULT 1,
            creada_ts      INTEGER NOT NULL DEFAULT 0,
            disparada_ts   INTEGER,
            precio_disparo TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX IF NOT EXISTS idx_alertas_precio_activo ON alertas_precio(asset_id, activa);
    """)


@_migracion(10)
def _esquema10(conn):
    """Coste anual (TER) a nivel de activo.

    Antes se tecleaba en cada compra, pero es una propiedad del fondo. Se
    añade la columna y se parte del último valor que tuviera alguna compra del
    activo. La columna vieja de `activo_rows` se queda sin leerse: borrarla no
    aporta nada y cierra la vuelta atrás.
    """
    activosCols = {row[1] for row in conn.execute("PRAGMA table_info(activos)")}
    if "coste_anual" not in activosCols:
        conn.execute("ALTER TABLE activos ADD COLUMN coste_anual TEXT NOT NULL DEFAULT ''")
    conn.execute(
        "UPDATE activos SET coste_anual = COALESCE(("
        "SELECT r.coste_anual FROM activo_rows r "
        "WHERE r.asset_id = activos.id AND r.coste_anual != '' "
        "ORDER BY r.id DESC LIMIT 1), '') "
        "WHERE coste_anual = ''"
    )


@_migracion(11)
def _esquema11(conn):
    """Cuentas de dinero y transferencias entre ellas.

    Hasta aquí, meter dinero en una cuenta de ahorro era un **gasto** con la
    categoría reservada «Cuenta de ahorro» (y sacarlo, un **ingreso**), lo que
    contaba como gasto algo que solo es dinero que cambia de sitio. Ahora cada
    cuenta es una fila de `cuentas` y moverlo es una fila de `transferencias`.

    Qué hace, en este orden:

      * crea las dos tablas y la columna `cuenta` de gastos e ingresos (vacía =
        cuenta bancaria, que es lo que eran todas hasta ahora);
      * da de alta la cuenta bancaria y la de ahorro principal, y una cuenta de
        ahorro por cada «Cuenta de ahorro · <nombre>» que hubiera;
      * convierte cada gasto con esa categoría en una transferencia banco →
        ahorro, y cada ingreso, en una ahorro → banco, **y borra la fila**: es
        justo lo que deja de contar como gasto o ingreso;
      * quita esas categorías del catálogo.

    Los nombres y el separador están copiados aquí a propósito y no importados
    de `stores`: una migración describe cómo eran los datos en ese momento, y
    `core` no puede depender de `stores`.

    Idempotente: sin filas con esa categoría no hay nada que convertir, y las
    cuentas se dan de alta con INSERT OR IGNORE.
    """
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS cuentas (
            id            TEXT PRIMARY KEY,
            nombre        TEXT NOT NULL,
            tipo          TEXT NOT NULL DEFAULT 'banco',
            saldo_inicial TEXT NOT NULL DEFAULT '',
            sort_order    INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS transferencias (
            id       INTEGER PRIMARY KEY AUTOINCREMENT,
            fecha    TEXT NOT NULL DEFAULT '',
            origen   TEXT NOT NULL DEFAULT '',
            destino  TEXT NOT NULL DEFAULT '',
            cantidad TEXT NOT NULL DEFAULT '',
            concepto TEXT NOT NULL DEFAULT '',
            nota     TEXT NOT NULL DEFAULT ''
        );
        """
    )
    for tabla in ("gastos_rows", "ingresos_rows"):
        columnas = {fila[1] for fila in conn.execute(f"PRAGMA table_info({tabla})")}
        if "cuenta" not in columnas:
            conn.execute(f"ALTER TABLE {tabla} ADD COLUMN cuenta TEXT NOT NULL DEFAULT ''")

    conn.execute(
        "INSERT OR IGNORE INTO cuentas (id, nombre, tipo, sort_order) VALUES ('banco', 'Cuenta bancaria', 'banco', 0)"
    )
    conn.execute(
        "INSERT OR IGNORE INTO cuentas (id, nombre, tipo, sort_order) VALUES ('ahorro', 'Cuenta de ahorro', 'ahorro', 1)"
    )

    base = "cuenta de ahorro"
    separador = " · "
    meses = [
        "enero", "febrero", "marzo", "abril", "mayo", "junio",
        "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
    ]

    def nombreDeCuenta(tipo):
        texto = str(tipo or "").strip()
        if texto.lower() == base:
            return ""
        if texto.lower().startswith(base + separador):
            return texto[len(base) + len(separador):].strip()
        return None

    def idDeCuenta(nombre):
        if not nombre:
            return "ahorro"
        existente = conn.execute(
            "SELECT id FROM cuentas WHERE lower(nombre) = ?", (nombre.lower(),)
        ).fetchone()
        if existente:
            return existente[0]
        slug = "".join(c if c.isalnum() else "-" for c in nombre.lower()).strip("-") or "cuenta"
        candidato, n = f"ahorro-{slug}", 2
        while conn.execute("SELECT 1 FROM cuentas WHERE id = ?", (candidato,)).fetchone():
            candidato = f"ahorro-{slug}-{n}"
            n += 1
        orden = conn.execute("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM cuentas").fetchone()[0]
        conn.execute(
            "INSERT INTO cuentas (id, nombre, tipo, sort_order) VALUES (?, ?, 'ahorro', ?)",
            (candidato, nombre, orden),
        )
        return candidato

    def fechaDe(fila):
        if fila["fecha"]:
            return fila["fecha"]
        try:
            return f"01-{meses.index(fila['month']) + 1:02d}-{fila['year']}"
        except ValueError:
            return ""

    anterior = conn.row_factory
    conn.row_factory = sqlite3.Row
    try:
        for tabla, haciaAhorro in (("gastos_rows", True), ("ingresos_rows", False)):
            filas = conn.execute(
                f"SELECT id, year, month, fecha, nombre, tipo, cantidad, nota FROM {tabla} "
                "WHERE lower(tipo) LIKE 'cuenta de ahorro%' ORDER BY id"
            ).fetchall()
            for fila in filas:
                nombre = nombreDeCuenta(fila["tipo"])
                if nombre is None:
                    continue
                cuenta = idDeCuenta(nombre)
                origen, destino = ("banco", cuenta) if haciaAhorro else (cuenta, "banco")
                conn.execute(
                    "INSERT INTO transferencias (fecha, origen, destino, cantidad, concepto, nota) "
                    "VALUES (?, ?, ?, ?, ?, ?)",
                    (fechaDe(fila), origen, destino, fila["cantidad"], fila["nombre"], fila["nota"]),
                )
                conn.execute(f"DELETE FROM {tabla} WHERE id = ?", (fila["id"],))
    finally:
        conn.row_factory = anterior

    for catalogo in ("gastos_tipos", "ingresos_tipos"):
        conn.execute(f"DELETE FROM {catalogo} WHERE lower(label) LIKE 'cuenta de ahorro%'")


@_migracion(12)
def _esquema12(conn):
    """Comisión de las transferencias entre cuentas.

    Una columna de texto vacía por defecto (= sin comisión), así que ninguna
    transferencia existente cambia. La paga la cuenta de origen además de la
    cantidad. Volver atrás es levantar la imagen anterior: la columna sobra y no
    estorba a un código que no la lee.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(transferencias)")}
    if "comision" not in columnas:
        conn.execute("ALTER TABLE transferencias ADD COLUMN comision TEXT NOT NULL DEFAULT ''")


@_migracion(13)
def _esquema13(conn):
    """Vínculo entre cada cuenta de dinero y su cuenta remunerada.

    Solo crea una tabla nueva y vacía. Los vínculos que ya hubiera en la
    configuración de la ventana de ahorro (por nombre de cuenta, en las
    preferencias del portfolio) los pasa a esta tabla la ruta que abre esa
    ventana: `core` no lee las preferencias.
    """
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS cuenta_remunerada_vinculo (
            remunerada_id TEXT PRIMARY KEY REFERENCES cuentas_remuneradas(id) ON DELETE CASCADE,
            cuenta_id     TEXT NOT NULL UNIQUE REFERENCES cuentas(id) ON DELETE CASCADE
        )
        """
    )


@_migracion(14)
def _esquema14(conn):
    """Revisión de cada año de gastos e ingresos.

    El guardado de un año sustituye todas sus filas por las que manda la
    pestaña, y la pestaña manda lo que cargó al abrirse. Un gasto apuntado
    entretanto desde el Atajo (o desde otro dispositivo) desaparecía sin aviso.
    Con un contador por año, un guardado hecho sobre una copia antigua se
    rechaza (409) y el navegador fusiona antes de repetirlo. Ver
    stores/revisiones.py. Una tabla aparte y no una columna en `gastos_years`
    porque ingresos no tiene tabla de años: los deduce de sus filas.
    """
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS revisiones_anuales (
            ambito   TEXT NOT NULL,
            year     TEXT NOT NULL,
            revision INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (ambito, year)
        )
        """
    )


@_migracion(15)
def _esquema15(conn):
    """Qué cuenta cobra los dividendos.

    Antes era una casilla de la ventana de ahorro guardada en las preferencias,
    por nombre de cuenta, y solo la veía esa ventana: el saldo de la cuenta en
    «Cuentas» no los sumaba. Ahora es una columna de la cuenta, como el vínculo
    con la remunerada. La casilla antigua la pasa aquí la ruta que abre Cuentas
    o Cuenta de ahorro (`core` no lee las preferencias).
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(cuentas)")}
    if "dividendos" not in columnas:
        conn.execute("ALTER TABLE cuentas ADD COLUMN dividendos INTEGER NOT NULL DEFAULT 0")


@_migracion(16)
def _esquema16(conn):
    """Qué cuentas salen en la ventana Cuenta de ahorro.

    Hasta ahora eran las de tipo `ahorro`, y la ventana creaba cuentas nuevas de
    ese tipo. Ahora una cuenta de ahorro es una cuenta existente que se elige
    como tal, sea del tipo que sea. Las que ya eran de tipo ahorro se quedan
    marcadas, así que la ventana enseña lo mismo que antes.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(cuentas)")}
    if "ahorro" not in columnas:
        conn.execute("ALTER TABLE cuentas ADD COLUMN ahorro INTEGER NOT NULL DEFAULT 0")
    conn.execute("UPDATE cuentas SET ahorro = 1 WHERE tipo = 'ahorro'")


@_migracion(17)
def _esquema17(conn):
    """Cuenta de cada dividendo, para las bases que ya estaban en la versión 16.

    La columna solo se añadía en el paso 1, así que una base creada o importada
    con un esquema 16 anterior a ella (un backup, una cartera exportada) no la
    recibía nunca y leer los dividendos daba error 500.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(dividendos)")}
    if "cuenta" not in columnas:
        conn.execute("ALTER TABLE dividendos ADD COLUMN cuenta TEXT NOT NULL DEFAULT ''")


@_migracion(18)
def _esquema18(conn):
    """Cuenta con la que se paga cada mensualidad.

    Hasta ahora todas salían de la cuenta bancaria. La columna guarda el
    identificador de otra cuenta; vacío sigue siendo la bancaria, así que las
    mensualidades que ya existen no cambian. Es una columna con DEFAULT: no
    reescribe la tabla y la imagen anterior simplemente la ignora.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(mensualidades)")}
    if "cuenta" not in columnas:
        conn.execute("ALTER TABLE mensualidades ADD COLUMN cuenta TEXT NOT NULL DEFAULT ''")


@_migracion(19)
def _esquema19(conn):
    """Cuenta de los ingresos recurrentes y cuenta por mes de las mensualidades.

    `ingresos_recurrentes.cuenta`: como en las mensualidades, vacío = bancaria.
    `mensualidades.cuentas_cobro`: un JSON `{"marzo": "tarjeta"}` con solo los
    meses que se cobran con otra cuenta que la habitual, como `dias_cobro`.

    Es un paso aparte del 18 porque ese ya estaba aplicado en bases que habían
    arrancado con él: un paso ya aplicado no se vuelve a ejecutar si se amplía.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(ingresos_recurrentes)")}
    if "cuenta" not in columnas:
        conn.execute("ALTER TABLE ingresos_recurrentes ADD COLUMN cuenta TEXT NOT NULL DEFAULT ''")
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(mensualidades)")}
    if "cuentas_cobro" not in columnas:
        conn.execute("ALTER TABLE mensualidades ADD COLUMN cuentas_cobro TEXT NOT NULL DEFAULT ''")


@_migracion(20)
def _esquema20(conn):
    """Cuenta por mes de los ingresos recurrentes.

    `ingresos_recurrentes.cuentas_cobro`: un JSON `{"marzo": "tarjeta"}` con solo
    los meses que entran en otra cuenta que la habitual, igual que en las
    mensualidades. Paso aparte del 19 porque ese ya puede estar aplicado.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(ingresos_recurrentes)")}
    if "cuentas_cobro" not in columnas:
        conn.execute("ALTER TABLE ingresos_recurrentes ADD COLUMN cuentas_cobro TEXT NOT NULL DEFAULT ''")


@_migracion(21)
def _esquema21(conn):
    """Wallet de origen de las transacciones cripto.

    Hasta ahora solo se apuntaba adónde iba la cripto; con el origen, el
    gráfico de movimientos puede dibujar de qué wallet a qué wallet pasa. Vacío
    = sin indicar, que es lo que quedan las transacciones que ya existen.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(transacciones)")}
    if "wallet_desde" not in columnas:
        conn.execute("ALTER TABLE transacciones ADD COLUMN wallet_desde TEXT NOT NULL DEFAULT ''")


@_migracion(22)
def _esquema22(conn):
    """Cantidad de la contraparte en las conversiones cripto.

    Una conversión cambia una cripto de la cartera por otra (BTC por ETH), pero
    solo se guardaba la cantidad del activo de la ficha. `cantidad_contraparte`
    es la de la otra cripto del par. Vacío = sin indicar, que es lo que quedan
    las conversiones que ya existen; no interviene en ningún cálculo.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(activo_conversion_rows)")}
    if "cantidad_contraparte" not in columnas:
        conn.execute("ALTER TABLE activo_conversion_rows ADD COLUMN cantidad_contraparte TEXT NOT NULL DEFAULT ''")


@_migracion(23)
def _esquema23(conn):
    """Comisión de las conversiones cripto.

    `comision` es lo que cobró el exchange por la conversión y `comision_moneda`
    en qué se cobró (una de las dos criptos del par o una divisa). Vacío = sin
    comisión o sin indicar; es informativa y no entra en el cálculo de
    posiciones.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(activo_conversion_rows)")}
    if "comision" not in columnas:
        conn.execute("ALTER TABLE activo_conversion_rows ADD COLUMN comision TEXT NOT NULL DEFAULT ''")
    if "comision_moneda" not in columnas:
        conn.execute("ALTER TABLE activo_conversion_rows ADD COLUMN comision_moneda TEXT NOT NULL DEFAULT ''")


@_migracion(25)
def _esquema25(conn):
    """Flujo de dinero de cada snapshot.

    TWR, XIRR y Dietz necesitan saber cuánto dinero entró o salió entre dos
    puntos del histórico. Se deducía de la variación de `total_invested`, que es
    un coste: al vender, lo que sale del invertido es el coste de lo vendido y no
    lo cobrado, así que la ganancia realizada desaparecía del rendimiento.
    `flujo` es el flujo neto real en euros desde el snapshot anterior (compras
    con comisión, ventas cobradas netas, con el tipo de cambio de cada
    operación). NULL = no se guardó o no se pudo calcular; los puntos que ya
    existen quedan así y se siguen estimando con la variación del invertido.
    `snapshot_flujo_base` recuerda el total de caja con el que se calculó el
    último flujo, para que una operación con fecha antigua entre en el flujo del
    siguiente snapshot y no reescriba los ya guardados.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(portfolio_snapshots)")}
    if columnas and "flujo" not in columnas:
        conn.execute("ALTER TABLE portfolio_snapshots ADD COLUMN flujo REAL")
    conn.execute(
        "CREATE TABLE IF NOT EXISTS snapshot_flujo_base ("
        "id INTEGER PRIMARY KEY CHECK (id = 1), total REAL NOT NULL, firma TEXT NOT NULL DEFAULT '')"
    )


@_migracion(24)
def _esquema24(conn):
    """Divisa de cada venta.

    `valor_venta` y `comision_venta` están en la divisa del activo en el momento
    de guardar la venta. Si el activo cambia de divisa después, la venta tiene
    que seguir diciendo en cuál se tecleó, porque el tipo de cambio de `fx_rate`
    solo vale para esa. Las ventas que ya existen toman la divisa que tiene
    ahora su activo, que es la que usaba `fx_historico` al rellenar su tipo.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(ventas)")}
    if "currency" not in columnas:
        conn.execute("ALTER TABLE ventas ADD COLUMN currency TEXT NOT NULL DEFAULT ''")
    columnasActivos = {fila[1] for fila in conn.execute("PRAGMA table_info(activos)")}
    if "currency" in columnasActivos:
        conn.execute(
            "UPDATE ventas SET currency = COALESCE("
            "(SELECT a.currency FROM activos a WHERE a.id = ventas.asset_id), 'EUR') "
            "WHERE currency = ''"
        )
    else:
        conn.execute("UPDATE ventas SET currency = 'EUR' WHERE currency = ''")


@_migracion(26)
def _esquema26(conn):
    """Valor de mercado de cada conversión cripto.

    Convertir una cripto en otra es una permuta: la ganancia de lo entregado y el
    coste de lo recibido salen del valor de mercado en euros en ese momento, y la
    aplicación no puede reconstruirlo. `valor_eur` es lo que el usuario anota
    (texto canónico, vacío = sin valor). Las conversiones que ya existen quedan
    vacías y sus permutas siguen saliendo con incidencia hasta que se complete.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(activo_conversion_rows)")}
    if "valor_eur" not in columnas:
        conn.execute("ALTER TABLE activo_conversion_rows ADD COLUMN valor_eur TEXT NOT NULL DEFAULT ''")


@_migracion(27)
def _esquema27(conn):
    """Las entradas importadas de una wallet dejan de contar hasta verificarlas.

    Se importaban como «recibida» y sumaban a la posición sin que nadie confirmase
    que eran dinero nuevo. El prefijo `wallet-` es el de las filas importadas: las
    escritas a mano las ha verificado quien las escribió. Las marcas están cifradas
    en otro fichero y aquí no se ven: una fila ya verificada la corrige la siguiente
    sincronización (`SincronizadorWallets._importar`).
    """
    conn.execute(
        "UPDATE transacciones SET wallet_tipo = 'pendiente' "
        "WHERE wallet_tipo = 'recibida' AND id LIKE 'wallet-%'"
    )


@_migracion(28)
def _esquema28(conn):
    """Varias etiquetas por cuenta.

    Una misma cuenta puede ser banco y broker (o exchange) a la vez. El tipo de
    siempre se queda como etiqueta principal y las demás van en `etiquetas`
    (JSON); las cuentas que ya existen empiezan sin etiquetas extra.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(cuentas)")}
    if "etiquetas" not in columnas:
        conn.execute("ALTER TABLE cuentas ADD COLUMN etiquetas TEXT NOT NULL DEFAULT ''")


@_migracion(29)
def _esquema29(conn):
    """Alertas de caída brusca y las muestras de precio con las que se miden.

    Tres tablas nuevas y ninguna fila tocada, con IF NOT EXISTS. Las dos de
    caídas las sustituye el paso 30 por `alertas_reglas`; `muestras_precio`
    sigue en `_SCHEMA`.
    """
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS alertas_caida (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            asset_id         TEXT REFERENCES activos(id) ON DELETE CASCADE,
            caida            TEXT NOT NULL,
            ventana_min      INTEGER NOT NULL,
            enfriamiento_min INTEGER NOT NULL,
            nota             TEXT NOT NULL DEFAULT '',
            activa           INTEGER NOT NULL DEFAULT 1,
            creada_ts        INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS alertas_caida_avisos (
            alerta_id  INTEGER NOT NULL REFERENCES alertas_caida(id) ON DELETE CASCADE,
            asset_id   TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
            avisada_ts INTEGER NOT NULL,
            caida      TEXT NOT NULL DEFAULT '',
            precio_max TEXT NOT NULL DEFAULT '',
            precio     TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (alerta_id, asset_id)
        );
        CREATE TABLE IF NOT EXISTS muestras_precio (
            asset_id TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,
            ts       INTEGER NOT NULL,
            precio   TEXT NOT NULL,
            PRIMARY KEY (asset_id, ts)
        ) WITHOUT ROWID;
    """)


@_migracion(30)
def _esquema30(conn):
    """Reglas de alerta de varios tipos en lugar de solo caídas.

    `alertas_caida` pasa a ser el tipo «caida» de `alertas_reglas`, con los
    mismos ids, y sus avisos pasan a `alertas_reglas_avisos`: el enfriamiento
    de cada regla sigue contando desde su último aviso. Las tablas viejas se
    borran porque `_SCHEMA` ya no las crea. Volver atrás es restaurar la copia
    previa a la migración.
    """
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS alertas_reglas (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            tipo             TEXT NOT NULL,
            asset_id         TEXT REFERENCES activos(id) ON DELETE CASCADE,
            sentido          TEXT NOT NULL DEFAULT '',
            unidad           TEXT NOT NULL DEFAULT '',
            valor            TEXT NOT NULL DEFAULT '',
            ventana_min      INTEGER NOT NULL DEFAULT 0,
            enfriamiento_min INTEGER NOT NULL,
            nota             TEXT NOT NULL DEFAULT '',
            activa           INTEGER NOT NULL DEFAULT 1,
            creada_ts        INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS alertas_reglas_avisos (
            regla_id   INTEGER NOT NULL REFERENCES alertas_reglas(id) ON DELETE CASCADE,
            clave      TEXT NOT NULL,
            avisada_ts INTEGER NOT NULL DEFAULT 0,
            dentro     INTEGER NOT NULL DEFAULT 0,
            valor      TEXT NOT NULL DEFAULT '',
            detalle    TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (regla_id, clave)
        );
        CREATE TABLE IF NOT EXISTS muestras_cartera (
            ts    INTEGER PRIMARY KEY,
            valor TEXT NOT NULL
        );
    """)
    tablas = {fila[0] for fila in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    if "alertas_caida" in tablas:
        conn.execute(
            "INSERT OR IGNORE INTO alertas_reglas (id, tipo, asset_id, unidad, valor, ventana_min, "
            "enfriamiento_min, nota, activa, creada_ts) "
            "SELECT id, 'caida', asset_id, '%', caida, ventana_min, enfriamiento_min, nota, activa, creada_ts "
            "FROM alertas_caida"
        )
    if "alertas_caida_avisos" in tablas:
        conn.execute(
            "INSERT OR IGNORE INTO alertas_reglas_avisos (regla_id, clave, avisada_ts, valor) "
            "SELECT alerta_id, asset_id, avisada_ts, caida FROM alertas_caida_avisos"
        )
    conn.execute("DROP TABLE IF EXISTS alertas_caida_avisos")
    conn.execute("DROP TABLE IF EXISTS alertas_caida")


@_migracion(31)
def _esquema31(conn):
    """Pagas extra de los ingresos recurrentes.

    `ingresos_recurrentes.pagas_extra`: un JSON con la lista de pagas extra
    (`[{"nombre": "Extra", "mes": "junio", "importe": "1.000,00 €"}]`). Los
    importes ya van sumados a la columna del mes, así que saldos, histórico y
    métricas no tienen que leer esta columna: solo sirve para saber qué parte
    del mes es paga extra. Vacío = sin pagas extra, que es lo que quedan las
    recurrentes que ya existen.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(ingresos_recurrentes)")}
    if "pagas_extra" not in columnas:
        conn.execute("ALTER TABLE ingresos_recurrentes ADD COLUMN pagas_extra TEXT NOT NULL DEFAULT ''")


@_migracion(32)
def _esquema32(conn):
    """Las compras financiadas se cobran como mensualidades.

    `financiaciones` gana la cuenta de cobro, el día de cobro, la categoría y
    los pagos anticipados (JSON, como en `hipotecas`). `mensualidades` gana
    `financiacion_id`: las filas que genera la compra financiada llevan aquí su
    id y las gestiona el servidor, no el formulario de mensualidades. Vacío = una
    mensualidad normal, que es lo que son todas las que ya existen. Son columnas
    con DEFAULT: no reescriben la tabla y la imagen anterior las ignora.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(financiaciones)")}
    for nombre, definicion in (
        ("cuenta", "TEXT NOT NULL DEFAULT ''"),
        ("dia_cobro", "TEXT NOT NULL DEFAULT ''"),
        ("categoria", "TEXT NOT NULL DEFAULT ''"),
        ("amortizaciones", "TEXT NOT NULL DEFAULT '[]'"),
    ):
        if nombre not in columnas:
            conn.execute(f"ALTER TABLE financiaciones ADD COLUMN {nombre} {definicion}")
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(mensualidades)")}
    if "financiacion_id" not in columnas:
        conn.execute("ALTER TABLE mensualidades ADD COLUMN financiacion_id TEXT NOT NULL DEFAULT ''")


@_migracion(33)
def _esquema33(conn):
    """Tabla `microcreditos`.

    Una base ya en la versión 32 no vuelve a ejecutar `_SCHEMA`, así que la tabla
    se crea también aquí. Es una tabla nueva: la imagen anterior la ignora.
    """
    conn.execute(
        "CREATE TABLE IF NOT EXISTS microcreditos ("
        "id TEXT PRIMARY KEY, nombre TEXT NOT NULL DEFAULT '', "
        "modo TEXT NOT NULL DEFAULT 'unico', importe TEXT NOT NULL DEFAULT '0', "
        "comision TEXT NOT NULL DEFAULT '0', fecha_inicio TEXT NOT NULL DEFAULT '', "
        "fecha_vencimiento TEXT NOT NULL DEFAULT '', devuelto INTEGER NOT NULL DEFAULT 0, "
        "fecha_devolucion TEXT NOT NULL DEFAULT '', cuotas INTEGER NOT NULL DEFAULT 0, "
        "tin TEXT NOT NULL DEFAULT '0', nota TEXT NOT NULL DEFAULT '')"
    )


@_migracion(34)
def _esquema34(conn):
    """Hipotecas y microcréditos se cobran como mensualidades.

    Igual que `financiaciones` en la 32: ganan la cuenta de cobro, el día de
    cobro y la categoría. Son columnas con DEFAULT: no reescriben la tabla y la
    imagen anterior las ignora. Las filas que generan en `mensualidades` llevan
    `financiacion_id` con un prefijo (`hipoteca:`, `microcredito:`).
    """
    for tabla in ("hipotecas", "microcreditos"):
        columnas = {fila[1] for fila in conn.execute(f"PRAGMA table_info({tabla})")}
        for nombre in ("cuenta", "dia_cobro", "categoria"):
            if nombre not in columnas:
                conn.execute(f"ALTER TABLE {tabla} ADD COLUMN {nombre} TEXT NOT NULL DEFAULT ''")


@_migracion(35)
def _esquema35(conn):
    """Fase A de los importes en céntimos: cuentas, transferencias, gastos e ingresos.

    Añade `<col>_cent INTEGER` a `gastos_rows.cantidad`, `ingresos_rows.cantidad`,
    `transferencias.cantidad` y `.comision` y `cuentas.saldo_inicial`, y pasa a
    céntimos todo lo que se puede convertir exacto (ver `core/centimos.py`). Lo
    que no (texto ilegible, más de dos decimales, otra divisa) se deja en su
    columna de texto, que sigue leyéndose: la migración no pierde ni redondea
    nada. Si la suma convertida no cuadra con la original lanza
    `MigracionImportesError`: el paso se revierte entero y el arranque se detiene,
    con la copia `pre-esquema-34-a-35` intacta.

    Las columnas nuevas no llevan DEFAULT y admiten NULL: no reescriben la tabla.
    """
    centimos.anadirColumnasCentimos(conn, centimos.COLUMNAS_FASE_A)
    centimos.convertirImportes(conn, centimos.COLUMNAS_FASE_A)


@_migracion(36)
def _esquema36(conn):
    """Fase B de los importes en céntimos: mensualidades e ingresos recurrentes.

    Igual que el paso 35 (ver `core/centimos.py`), sobre el importe habitual y
    los doce importes mensuales de `mensualidades` e `ingresos_recurrentes`. Lo
    que no cabe en céntimos exactos se queda en su columna de texto y se sigue
    leyendo; si la suma convertida no cuadra, el paso se revierte entero.
    """
    centimos.anadirColumnasCentimos(conn, centimos.COLUMNAS_FASE_B)
    centimos.convertirImportes(conn, centimos.COLUMNAS_FASE_B)

@_migracion(37)
def _esquema37(conn):
    """Fase C de los importes en céntimos: dividendos, intereses, renta fija y bonos.

    Como los pasos 35 y 36 (ver `core/centimos.py`). Dividendos, renta fija y bonos
    guardan cada importe en la divisa de su fila: solo se convierten las filas en
    euros, y el resto sigue como texto.
    """
    centimos.anadirColumnasCentimos(conn, centimos.COLUMNAS_FASE_C)
    centimos.convertirImportes(conn, centimos.COLUMNAS_FASE_C)


@_migracion(38)
def _esquema38(conn):
    """Fase D de los importes en céntimos: hipotecas, financiaciones, microcréditos y ventas.

    De las ventas solo `valor_venta` y `comision_venta` (lo que se teclea, y solo
    en euros): las columnas calculadas son una copia que se recalcula en cada
    lectura. Los importes que van dentro del JSON de amortizaciones no se tocan.
    """
    centimos.anadirColumnasCentimos(conn, centimos.COLUMNAS_FASE_D)
    centimos.convertirImportes(conn, centimos.COLUMNAS_FASE_D)

@_migracion(39)
def _esquema39(conn):
    """Fase E de los importes en céntimos: trading, mercado privado y stablecoins.

    Como los pasos 35 a 38 (ver `core/centimos.py`): solo se convierten las filas
    en euros, y el resto sigue como texto. Staking y earn no tienen importes en
    moneda, solo cantidades de cripto y precios unitarios, y no se tocan.
    """
    centimos.anadirColumnasCentimos(conn, centimos.COLUMNAS_FASE_E)
    centimos.convertirImportes(conn, centimos.COLUMNAS_FASE_E)


@_migracion(40)
def _esquema40(conn):
    """Dividendos reinvertidos: sus datos y la marca de las compras que generan.

    El dividendo guarda cuántas participaciones se compraron con él y a qué
    precio (en la divisa del activo, en formato canónico: un precio unitario no
    cabe en céntimos). Las compras de la ficha que salen de ahí llevan
    `reinvertido = 1`; se regeneran desde los dividendos, ver
    `stores/reinversion_dividendos.py`.
    """
    divCols = {row[1] for row in conn.execute("PRAGMA table_info(dividendos)")}
    for columna, definicion in (
        ("reinvertido", "INTEGER NOT NULL DEFAULT 0"),
        ("reinv_participaciones", "TEXT NOT NULL DEFAULT ''"),
        ("reinv_precio", "TEXT NOT NULL DEFAULT ''"),
    ):
        if columna not in divCols:
            conn.execute(f"ALTER TABLE dividendos ADD COLUMN {columna} {definicion}")

    filaCols = {row[1] for row in conn.execute("PRAGMA table_info(activo_rows)")}
    if "reinvertido" not in filaCols:
        conn.execute("ALTER TABLE activo_rows ADD COLUMN reinvertido INTEGER NOT NULL DEFAULT 0")

@_migracion(41)
def _esquema41(conn):
    """Fase F de los importes en céntimos: el núcleo de inversión.

    Como los pasos 35 a 39 (ver `core/centimos.py`): solo los importes en moneda
    de las filas en euros. Cantidades, precios, comisiones en cripto y tipos de
    cambio siguen en texto; `transacciones` solo tiene cantidades de cripto.
    """
    centimos.anadirColumnasCentimos(conn, centimos.COLUMNAS_FASE_F)
    centimos.convertirImportes(conn, centimos.COLUMNAS_FASE_F)


@_migracion(42)
def _esquema42(conn):
    """Fecha de inicio de cada cuenta: desde cuándo se lleva su saldo.

    Las cuentas llegaron después que Gastos e Ingresos, así que su saldo
    calculado desde el principio no casa con el real. Con `inicio`, el saldo
    inicial pasa a ser el de ese día y lo anterior se ignora en las cuentas,
    sin borrar nada de Gastos ni de Ingresos. Añadir una columna con DEFAULT no
    reescribe la tabla: volver atrás es levantar la imagen anterior, que la
    ignora y vuelve a contar toda la historia.
    """
    columnas = {fila[1] for fila in conn.execute("PRAGMA table_info(cuentas)")}
    if "inicio" not in columnas:
        conn.execute("ALTER TABLE cuentas ADD COLUMN inicio TEXT NOT NULL DEFAULT ''")


@_migracion(43)
def _esquema43(conn):
    """Canjes de valores por fusión (ver `core/canjes.py`).

    Tabla nueva, así que basta con crearla; el `CREATE TABLE IF NOT EXISTS` del
    esquema base ya lo hace en una base nueva. Los importes van en texto
    canónico, como las demás columnas en divisa: pueden estar en dólares, y la
    columna `_cent` se lee siempre como euros.
    """
    conn.execute(
        "CREATE TABLE IF NOT EXISTS canjes ("
        " id TEXT PRIMARY KEY,"
        " fecha TEXT NOT NULL DEFAULT '',"
        " activo_origen TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,"
        " activo_destino TEXT NOT NULL REFERENCES activos(id) ON DELETE CASCADE,"
        " cantidad_entregada TEXT NOT NULL DEFAULT '',"
        " cantidad_recibida TEXT NOT NULL DEFAULT '',"
        " regimen TEXT NOT NULL DEFAULT 'neutral',"
        " valor_mercado TEXT NOT NULL DEFAULT '',"
        " compensacion TEXT NOT NULL DEFAULT '',"
        " picos_cantidad TEXT NOT NULL DEFAULT '',"
        " picos_importe TEXT NOT NULL DEFAULT '',"
        " moneda TEXT NOT NULL DEFAULT 'EUR',"
        " fx_rate TEXT NOT NULL DEFAULT '',"
        " nota TEXT NOT NULL DEFAULT '')"
    )


@_migracion(44)
def _esquema44(conn):
    """Descarta los tipos de cambio de Yahoo guardados con un día de desfase.

    Las velas diarias de divisas de Yahoo llegan fechadas a las 23:00 UTC del
    día anterior en horario de verano, y se guardaban con esa fecha: cada tipo
    de verano quedaba un día antes y una operación acababa con el cierre del
    día siguiente (ver `stores.fx_historico.diaDeLaVela`). Se borra la caché de
    Yahoo y se vacía el tipo de las operaciones que lo tomaron de ella, para
    que «Rellenar tipos de cambio» de Ajustes los vuelva a pedir con la fecha
    buena. Mientras tanto esas operaciones salen como pendientes de tipo, no
    con un valor equivocado.

    Solo se tocan los de origen `yahoo`: los escritos a mano y los reescalados
    al cambiar la divisa de un activo (`conversion`) no salen de esa caché.
    """
    tablas = {fila[0] for fila in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    for tabla in ("activo_rows", "activo_operation_rows", "operaciones", "ventas"):
        if tabla not in tablas:
            continue
        columnas = {fila[1] for fila in conn.execute(f"PRAGMA table_info({tabla})")}
        if "fx_origen" in columnas:
            conn.execute(
                f"UPDATE {tabla} SET fx_rate = '', fx_fecha = '', fx_origen = '' WHERE fx_origen = 'yahoo'"
            )
    if "fx_rates" in tablas:
        conn.execute("DELETE FROM fx_rates WHERE origen = 'yahoo'")


class _CerrarAlTerminarElHilo:
    """Cierra la conexión del hilo cuando el hilo desaparece.

    `getDb()` guarda una conexión por hilo y la reutiliza. Mientras el hilo
    vive es lo que se quiere; pero cuando termina (el servidor de desarrollo
    crea uno por petición, y los pools de hilos los recogen) su almacenamiento
    local se libera sin que nadie cierre la conexión: queda abierta hasta que la
    recoge el recolector, con su descriptor y su WAL, y Python lo avisa con un
    ResourceWarning. Este objeto vive junto a la conexión en el mismo
    `threading.local` y la cierra al destruirse.
    """

    __slots__ = ("conn",)

    def __init__(self, conn):
        self.conn = conn

    def __del__(self):
        try:
            self.conn.close()
        except Exception:
            pass


def getDb() -> sqlite3.Connection:
    _comprobarGeneracionCompartida()
    objetivo = getActiveDbPath()
    stale = (
        not hasattr(_local, "conn")
        or _local.conn is None
        or getattr(_local, "_connGen", -1) < _resetGeneration
        # Con useDbPath() el hilo puede haber cambiado de BD sin que la
        # generación global se mueva: reutilizar la conexión anterior escribiría
        # en el portfolio equivocado.
        or getattr(_local, "connPath", None) != str(objetivo)
    )
    if stale:
        old = getattr(_local, "conn", None)
        if old is not None:
            try:
                old.close()
            except Exception:
                pass
        _local.conn = None
        objetivo.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(objetivo), check_same_thread=False, timeout=settings.dbTimeout())
        try:
            conn.row_factory = sqlite3.Row
            conn.execute(f"PRAGMA busy_timeout={settings.dbBusyTimeoutMs()}")
            conn.execute("PRAGMA synchronous=NORMAL")
            conn.execute("PRAGMA cache_size=-8000")
            dbKey = str(objetivo)
            # Schema + migración solo una vez por BD y proceso. El lock evita
            # que dos hilos ejecuten ALTER TABLE a la vez sobre el mismo
            # fichero; de los otros workers se encarga _aplicarEsquema.
            with _initLock:
                if dbKey not in _initializedPaths:
                    _aplicarEsquema(conn, objetivo)
                    _initializedPaths.add(dbKey)
                else:
                    conn.execute("PRAGMA foreign_keys=ON")
        except Exception:
            conn.close()
            raise
        _local.conn = conn
        _local._cierre = _CerrarAlTerminarElHilo(conn)
        _local.connPath = str(objetivo)
        _local._connGen = _resetGeneration

    conn = _local.conn
    # Red de seguridad: si una escritura anterior falló a medio camino, su
    # transacción (con DELETEs ya aplicados) sigue abierta. Sin este rollback,
    # el siguiente commit() de cualquier otra operación la confirmaría y se
    # perderían datos de forma silenciosa.
    if conn.in_transaction:
        log.warning("[db] Transacción huérfana detectada; ejecutando rollback preventivo")
        try:
            conn.rollback()
        except Exception:
            pass
    return conn


@contextmanager
def openDbAt(path):
    """Conexión de un solo uso a un .db concreto, sin tocar la BD activa.

    Los endpoints del Atajo pueden apuntar a cualquier portfolio, y no pueden
    hacerlo con setActiveDbPath(): esa función cambia la variable global del
    proceso, así que le cambiaría la base de datos por debajo a la sesión web
    que hubiera abierta en ese momento. Aquí se abre, se usa y se cierra.

    Commit al salir con éxito y rollback si hay excepción, igual que
    transaction(). El esquema se aplica la primera vez que el proceso toca ese
    fichero, para que un portfolio creado con una versión anterior no falle por
    una tabla que aún no existía.
    """
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(p), check_same_thread=False, timeout=settings.dbTimeout())

    try:
        conn.row_factory = sqlite3.Row
        conn.execute(f"PRAGMA busy_timeout={settings.dbBusyTimeoutMs()}")
        conn.execute("PRAGMA foreign_keys=ON")

        dbKey = str(p)
        with _initLock:
            if dbKey not in _initializedPaths:
                _aplicarEsquema(conn, p)
                _initializedPaths.add(dbKey)

        yield conn
        conn.commit()
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise
    finally:
        conn.close()


@contextmanager
def transaction():
    """Contexto transaccional: commit al salir con éxito, rollback si hay excepción."""
    conn = getDb()
    try:
        yield conn
        conn.commit()
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise


def transactional(func):
    """Garantiza rollback si la función de escritura falla a medio camino."""
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except Exception:
            conn = getattr(_local, "conn", None)
            if conn is not None and conn.in_transaction:
                try:
                    conn.rollback()
                except Exception:
                    pass
            raise
    return wrapper


def resetDb():
    conn = getattr(_local, "conn", None)
    if conn is not None:
        try:
            conn.close()
        except Exception:
            pass
        _local.conn = None
        _local.connPath = None
    _local._cierre = None


def _invalidarEsteProceso():
    global _resetGeneration
    _resetGeneration += 1
    # El contenido del fichero puede haber cambiado (restore/switch), así que
    # la próxima conexión debe volver a aplicar schema + migraciones.
    with _initLock:
        _initializedPaths.clear()
    resetDb()


def invalidateAllConnections():
    """Force every thread to re-open a fresh connection on their next getDb() call.

    En TODOS los procesos, no solo en este. Restaurar o reparar sustituye el
    .db por otro fichero; el otro worker de gunicorn seguía con sus conexiones
    abiertas sobre el fichero anterior —ya desvinculado— y lo que escribía se
    perdía al reiniciar. Además no migraba un backup de esquema antiguo, porque
    la ruta seguía en `_initialized_paths`. Por eso, además de invalidar aquí,
    se deja constancia en un fichero común que `getDb()` consulta.
    """
    _invalidarEsteProceso()
    _publicarGeneracion()


# ── Generación compartida entre procesos ─────────────────────────────────────
# Un fichero en data/tmp cuyo contenido cambia cada vez que algún proceso
# invalida las conexiones. Cada proceso recuerda la firma que vio por última
# vez; si cambia, cierra y reabre. Comprobarlo cuesta un stat() por getDb().
_SIN_LEER = object()
_generacionVista = _SIN_LEER


def _ficheroGeneracion() -> Path:
    # Se lee `paths.TMP_DIR` en cada llamada: los tests lo redirigen.
    return paths.TMP_DIR / "db-generacion"


def _firmaGeneracion():
    try:
        st = _ficheroGeneracion().stat()
    except OSError:
        return None
    return (st.st_mtime_ns, st.st_size, st.st_ino)


def _publicarGeneracion() -> None:
    global _generacionVista
    ruta = _ficheroGeneracion()
    try:
        ruta.parent.mkdir(parents=True, exist_ok=True)
        tmp = ruta.with_name(f"{ruta.name}.{os.getpid()}.{threading.get_ident()}.tmp")
        tmp.write_text(f"{time.time_ns()}-{os.getpid()}", "utf-8")
        os.replace(tmp, ruta)
    except OSError as error:
        log.warning("[db] No se pudo avisar a los demás procesos del cambio de base de datos: %s", error)
        return
    _generacionVista = _firmaGeneracion()


def _comprobarGeneracionCompartida() -> None:
    global _generacionVista
    firma = _firmaGeneracion()
    if firma == _generacionVista:
        return
    primeraVez = _generacionVista is _SIN_LEER
    _generacionVista = firma
    # La primera lectura de un proceso solo toma nota: lo que hubiera antes de
    # arrancar ya está reflejado en las conexiones que va a abrir.
    if not primeraVez:
        log.info("[db] Otro proceso ha sustituido una base de datos; se reabren las conexiones")
        _invalidarEsteProceso()


def initDb():
    getDb()


def initDbAtPath(path) -> None:
    """Create and initialize an empty DB at the given path without changing the active DB."""
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(p), check_same_thread=False, timeout=settings.backupSqliteTimeout())
    try:
        _aplicarEsquema(conn, p)
    finally:
        conn.close()
