"""Cliente TradingView, sin API key.

Mathieu2301/TradingView-API habla con el feed en tiempo real de TradingView
por WebSocket (protocolo propio de sockets, streaming). Los otros cuatro
proveedores conectados aquí son síncronos por HTTP con `providers.fetchJson`
y no llevan ninguna dependencia nueva; mantener ese mismo patrón importaba más
que el streaming, así que este cliente usa el `scanner.tradingview.com` que
alimenta las tablas de la web —los mismos datos, en una foto en vez de un
flujo— y encaja tal cual en `stores.market_data` (caché + respaldo entre
proveedores) sin tocar esa lógica.

El símbolo va con la sintaxis de TradingView, `MERCADO:TICKER`
(`NASDAQ:AAPL`, `BINANCE:BTCUSDT`, `XETR:SAP`): por eso no es "portable" para
`stores.market_data._isPortableSymbol` y solo se usa cuando el activo lo
pide explícitamente, igual que ya pasa con la sintaxis de Finnhub para
cripto/forex.
"""

import logging
import re
from datetime import datetime
from urllib.error import HTTPError, URLError
from urllib.parse import unquote

from providers import (
    compactSymbol as _compactSymbol,
    fetchJson,
    formatDecimal as _formatDecimal,
    formatPercent as _formatPercent,
    normalizeText as _normalizeText,
    tradingview_feed,
)
from providers.http import motivoConexion

log = logging.getLogger(__name__)

TRADINGVIEW_SCAN_URL = "https://scanner.tradingview.com/global/scan"
TRADINGVIEW_SEARCH_URL = "https://symbol-search.tradingview.com/symbol_search/v3/"

# El scanner por ticker (`TRADINGVIEW_SCAN_URL`, mercado "global") vale para
# cotizar símbolos concretos, pero no hace screener: filtrar y ordenar todo un
# mercado pide su propio endpoint regional (`.../america/scan`, `.../spain/scan`...).
_CAP_COLUMNS = ["close", "currency", "market_cap_calc", "total_shares_outstanding", "description"]

def screenerUrl(market="america"):
    return f"https://scanner.tradingview.com/{market}/scan"

_SCAN_COLUMNS = ["close", "change", "currency", "description", "exchange", "type"]

# Columnas de fundamentales y técnico para la página de Estadísticas de
# mercado. Son los mismos nombres de campo que usa el scanner público de
# TradingView (los que alimentan sus propias tablas): no hay traducción ni
# preferencia por ningún campo concreto, se piden tal cual los pide la página.
_FUNDAMENTAL_COLUMNS = [
    "market_cap_basic",
    "aum",
    "price_earnings_ttm",
    "price_book_ratio",
    "price_sales_ratio",
    "earnings_per_share_basic_ttm",
    "earnings_per_share_diluted_yoy_growth_ttm",
    "dividend_yield_recent",
    "debt_to_equity",
    "return_on_equity",
    "return_on_assets",
    "sector",
    "industry",
    "country",
    "gross_margin",
    "operating_margin",
    "net_margin",
    "free_cash_flow",
    "enterprise_value_current",
    "enterprise_value_ebitda_ttm",
    "earnings_release_next_date",
    "expense_ratio",
    # FCF y EV vienen en la divisa de los estados financieros, que no tiene
    # por qué ser la de cotización (BITVAVO:BTCEUR cotiza en EUR y reporta en USD).
    "fundamental_currency_code",
    "beta_1_year",
    # Moneda real de un par cripto (BITVAVO:BTCEUR -> BTC): el par no tiene
    # capitalización, la moneda sí (ver `fetchCoinData`).
    "base_currency",
]

# Resultados trimestrales y consenso de analistas para la página de
# Fundamentales. `_fq` es el último trimestre presentado y `_next_fq` el
# siguiente; `revenue_fq` es la cifra con la que se compara la estimación
# (`total_revenue_fq` puede incluir partidas que el consenso no cubre, como en
# la banca). Las cifras van en `fundamental_currency_code`.
_RESULTADOS_COLUMNS = [
    "close",
    "currency",
    "fundamental_currency_code",
    "earnings_release_date",
    "earnings_per_share_fq",
    "earnings_per_share_forecast_fq",
    "eps_surprise_percent_fq",
    "revenue_fq",
    "revenue_forecast_fq",
    "revenue_surprise_percent_fq",
    "earnings_release_next_date",
    "earnings_per_share_forecast_next_fq",
    "revenue_forecast_next_fq",
    "total_revenue_yoy_growth_ttm",
    "net_income_yoy_growth_ttm",
    "price_target_average",
    "price_target_high",
    "price_target_low",
    # Dividendos: el último anunciado (`_recent`, cuyo pago puede ser aún
    # futuro) y el siguiente si ya está anunciado (`_upcoming`). Las fechas
    # llegan a las 11:59 UTC del día; el importe va en la divisa de cotización.
    "dividend_ex_date_recent",
    "dividend_payment_date_recent",
    "dividend_amount_recent",
    "dividend_ex_date_upcoming",
    "dividend_payment_date_upcoming",
    "dividend_amount_upcoming",
]

# Rendimiento, rango de precios, volatilidad y volumen: valen para cualquier
# tipo de instrumento, a diferencia de los fundamentales.
_PERFORMANCE_COLUMNS = [
    "Perf.W",
    "Perf.1M",
    "Perf.3M",
    "Perf.6M",
    "Perf.YTD",
    "Perf.Y",
    "price_52_week_high",
    "price_52_week_low",
    "High.All",
    "Low.All",
    "High.1M",
    "Low.1M",
    "High.3M",
    "Low.3M",
    "ATR",
    "Volatility.D",
    "Volatility.W",
    "Volatility.M",
    "relative_volume_10d_calc",
]

# Los pivotes del scanner siguen la temporalidad del gráfico, como el
# indicador "Pivot Points Standard" de TradingView: sin sufijo (diario) da los
# mensuales, `|240` (4 h) los semanales y `|1W` los anuales. Comprobado contra
# (máximo + mínimo + cierre) / 3 de la semana y del año anteriores. `Pivot.W.*`
# existe como nombre pero llega siempre vacío. DeMark solo publica R1, P y S1;
# el resto de sus niveles llega como None y la página no los pinta.
PIVOT_METHODS = ["Classic", "Fibonacci", "Camarilla", "Woodie", "Demark"]
PIVOT_PERIODS = {"M": "", "W": "|240", "Y": "|1W"}
PIVOT_LEVELS = ["R3", "R2", "R1", "Middle", "S1", "S2", "S3"]

_PIVOT_COLUMNS = [
    f"Pivot.M.{method}.{level}{suffix}"
    for suffix in PIVOT_PERIODS.values()
    for method in PIVOT_METHODS
    for level in PIVOT_LEVELS
]

_TECHNICAL_COLUMNS = [
    "Recommend.All",
    "Recommend.MA",
    "Recommend.Other",
    "RSI",
    "MACD.macd",
    "MACD.signal",
    "SMA20",
    "SMA50",
    "SMA100",
    "SMA200",
    "EMA20",
    "EMA50",
    "EMA100",
    "EMA200",
    "ADX",
    "Stoch.K",
    "Stoch.D",
    "Stoch.RSI.K",
    "CCI20",
    "Mom",
    "AO",
    "W.R",
    "UO",
    "BB.upper",
    "BB.lower",
    "Ichimoku.BLine",
    "VWMA",
    "HullMA9",
]

_STATS_COLUMNS = (
    _SCAN_COLUMNS + _FUNDAMENTAL_COLUMNS + _PERFORMANCE_COLUMNS + _TECHNICAL_COLUMNS + _PIVOT_COLUMNS
)

# Extras de la pestaña "Mercado" de la ficha del activo. `base_currency` es la
# moneda real de un par cripto (BITVAVO:BTCEUR -> BTC): de ahí se llega a la
# fila de moneda sin recortar sufijos del ticker a mano.
_FICHA_EXTRA_COLUMNS = [
    "subtype",
    "base_currency",
    "volume",
    "average_volume_30d_calc",
    "total_shares_outstanding",
]
# Sin repetidas: `base_currency` también la pide ya `_STATS_COLUMNS`.
_FICHA_COLUMNS = _STATS_COLUMNS + [c for c in _FICHA_EXTRA_COLUMNS if c not in _STATS_COLUMNS]

# El screener `coin` tiene una fila por moneda (no por par de exchange): es el
# único sitio donde el scanner publica suministro, FDV y volumen agregado.
_COIN_COLUMNS = [
    "base_currency",
    "base_currency_desc",
    "close",
    "market_cap_calc",
    "market_cap_diluted_calc",
    "circulating_supply",
    "total_supply",
    "max_supply",
    "24h_vol_cmc",
    "24h_vol_change|5",
    "crypto_total_rank",
    "crypto_common_categories",
]

# La búsqueda de TradingView contesta 403 a peticiones sin pinta de navegador
# (a diferencia del scanner de cotizaciones, que no filtra por esto). No es un
# ajuste de despliegue -como el `user_agent` de [proveedores]-, es lo que pide
# este proveedor en concreto, igual que en yahoo_finance_client.py.
_SEARCH_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "application/json",
    "Origin": "https://www.tradingview.com",
    "Referer": "https://www.tradingview.com/",
}

_TYPE_MAP = {
    "stock": "stock",
    "dr": "stock",
    "fund": "fund",
    "structured": "etf",
    "crypto": "crypto",
    "spot": "crypto",
    "forex": "forex",
    "futures": "futures",
    "index": "index",
    "cfd": "cfd",
    "bond": "bond",
    "economic": "economic",
    "option": "option",
    "commodity": "commodity",
    "swap": "perpetuo",
}

_TAG_RE = re.compile(r"</?em>")

# El scanner gratuito no tiene todos los cruces de divisa que sí se ven en
# tradingview.com: OANDA:XAUEUR no está pero OANDA:XAUUSD sí. Un cruce que falta
# se calcula como lo calculan los propios brókers: el par en dólares del mismo
# mercado entre su tipo de cambio. Comprobado contra el gráfico de OANDA:XAUEUR:
# 4284,97 / 1,13911 = 3761,68, lo mismo que marca TradingView.
#
# No hay ninguna lista de activos, mercados ni divisas: todo sale del ticker que
# eligió el usuario y de lo que devuelva la API. Si al mercado le falta el par
# en dólares o el tipo de cambio, el cruce se queda sin cotización.
_CROSS_RE = re.compile(r"^([A-Z]{3})([A-Z]{3})$")


def _stripMarkup(text):
    """TradingView resalta la coincidencia con `<em>` dentro de symbol/description."""
    return _TAG_RE.sub("", str(text or ""))


def _mapType(rawType):
    return _TYPE_MAP.get(str(rawType or "").strip().lower(), "market")


def _fetchJson(url, params=None, timeout=None, jsonBody=None, headers=None):
    return fetchJson(url, params, timeout=timeout, provider="TradingView", jsonBody=jsonBody, headers=headers)


def _scan(tickers, timeout=None):
    """`{ticker: (precio, variación %, divisa)}` de los que el scanner cotiza.

    Una sola petición para todos. Deja pasar HTTPError/URLError: cada llamante
    decide si eso es un error que enseñar o un "sin cotización".
    """
    if not tickers:
        return {}

    payload = _fetchJson(
        TRADINGVIEW_SCAN_URL,
        jsonBody={"symbols": {"tickers": list(tickers), "query": {"types": []}}, "columns": _SCAN_COLUMNS},
        timeout=timeout,
    )

    cotizados = {}
    for row in payload.get("data") or []:
        values = row.get("d") or []
        if not row.get("s") or len(values) < 3:
            continue
        price = float(values[0] or 0)
        if price <= 0:
            continue
        cotizados[row["s"]] = (price, float(values[1] or 0), str(values[2] or "").strip().upper())
    return cotizados


def _feedQuotes(tickers: list[str], timeout: float | None = None) -> dict[str, tuple[float, float, str]]:
    """Los tickers que el scanner no tiene, pedidos al feed de los gráficos.

    Índices (`TVC:SPX`) y CFD de brókers (`VANTAGE:SP500`) no salen en el
    scanner pero sí en el feed. Un fallo aquí no es un error que enseñar: el
    ticker sigue su camino (cruce calculado o "sin cotización").

    Args:
        tickers: Tickers con mercado que faltan.
        timeout: Plazo total en segundos.

    Returns:
        `{ticker: (precio, variación %, divisa)}`, vacío si el feed falla.
    """
    if not tickers:
        return {}
    try:
        return tradingview_feed.fetchQuotes(tickers, timeout)
    except OSError as error:  # incluye URLError, FeedError, TimeoutError y ssl.SSLError
        log.warning("Feed de TradingView no disponible para %s: %s", ", ".join(tickers), error)
        return {}


def fetchQuotes(tickers, timeout=None):
    """Envoltorio público de `_scan`, para catálogos curados (índices, ETF de
    sector) que no son un activo del usuario y no necesitan los cruces
    sintéticos de `fetchQuote` (esos solo tienen sentido para el ticker
    exacto que pide un activo en concreto).
    """
    return _scan(tickers, timeout)


def fetchScreener(filterClauses, columns, sortBy=None, sortOrder="desc", limit=50,
                    instrumentTypes=None, market="america", timeout=None):
    """Consulta real al screener de TradingView: filtro + orden sobre todo un
    mercado, no una lista de tickers fijada de antemano. La usa
    `stores.market_pulse` para "qué sube y qué baja hoy" y la amplitud de
    mercado. Deja pasar HTTPError/URLError, igual que `_scan`.
    """
    payload = {
        "filter": filterClauses,
        "options": {"lang": "en"},
        "symbols": {"query": {"types": instrumentTypes or []}, "tickers": []},
        "columns": columns,
        "range": [0, max(1, limit)],
    }
    if sortBy:
        payload["sort"] = {"sortBy": sortBy, "sortOrder": sortOrder}

    return _fetchJson(screenerUrl(market), jsonBody=payload, timeout=timeout, headers=_SEARCH_HEADERS)


def fetchStats(tickers, timeout=None):
    """Fundamentales y técnico del scanner para varios tickers a la vez.

    Una sola petición para todos, como `_batchFetchQuotes`. Cada campo sale
    tal cual lo devuelve el scanner: `None` cuando ese dato no existe para el
    tipo de instrumento (una cripto no tiene sector, un índice no tiene PER),
    nunca un valor inventado para rellenar el hueco. Deja pasar
    HTTPError/URLError: quien llama decide si eso es un error que enseñar o
    una fila sin datos.
    """
    if not tickers:
        return {}

    payload = _fetchJson(
        TRADINGVIEW_SCAN_URL,
        jsonBody={"symbols": {"tickers": list(tickers), "query": {"types": []}}, "columns": _STATS_COLUMNS},
        timeout=timeout,
    )

    stats = {}
    for row in payload.get("data") or []:
        symbol = row.get("s")
        values = row.get("d") or []
        if not symbol:
            continue
        stats[symbol] = dict(zip(_STATS_COLUMNS, values, strict=False))
    return stats


def fetchResultados(tickers: list[str], timeout: float | None = None) -> dict[str, dict]:
    """Último trimestre presentado, el siguiente y precio objetivo, para varios tickers.

    Una sola petición al scanner, como `fetchStats`. Cada campo sale tal cual
    lo publica el scanner, con None donde no aplica (una cripto o un índice no
    presentan resultados).

    Args:
        tickers: Tickers con mercado (`NASDAQ:AAPL`).
        timeout: Segundos máximos de la petición; None usa config.ini.

    Returns:
        `{ticker: {columna: valor}}` de los tickers que el scanner conoce.

    Raises:
        HTTPError, URLError: Quien llama decide si eso es un error que enseñar.
    """
    if not tickers:
        return {}

    payload = _fetchJson(
        TRADINGVIEW_SCAN_URL,
        jsonBody={"symbols": {"tickers": list(tickers), "query": {"types": []}}, "columns": _RESULTADOS_COLUMNS},
        timeout=timeout,
    )

    resultados = {}
    for row in payload.get("data") or []:
        symbol = row.get("s")
        if symbol:
            resultados[symbol] = dict(zip(_RESULTADOS_COLUMNS, row.get("d") or [], strict=False))
    return resultados


def fetchFichaStats(ticker: str, timeout: float | None = None) -> dict | None:
    """Estadísticas de un único ticker para la pestaña "Mercado" de la ficha.

    Igual que `fetchStats` más los campos que solo necesita la ficha (tipo,
    moneda base, volumen medio, acciones en circulación).

    Args:
        ticker: Ticker con mercado (`NASDAQ:AAPL`).
        timeout: Segundos máximos de la petición; None usa config.ini.

    Returns:
        `{columna: valor}` con None donde el scanner no publica el dato, o None
        si el scanner no conoce el ticker.

    Raises:
        HTTPError, URLError: Igual que `fetchStats`; quien llama decide qué enseñar.
    """
    payload = _fetchJson(
        TRADINGVIEW_SCAN_URL,
        jsonBody={"symbols": {"tickers": [ticker], "query": {"types": []}}, "columns": _FICHA_COLUMNS},
        timeout=timeout,
    )
    for row in payload.get("data") or []:
        if row.get("s") == ticker:
            return dict(zip(_FICHA_COLUMNS, row.get("d") or [], strict=False))
    return None


def fetchCoin(baseCurrency: str, timeout: float | None = None) -> dict | None:
    """Fila de moneda (suministro, FDV, volumen agregado) de una cripto.

    Args:
        baseCurrency: Moneda base tal cual la da el scanner (`BTC`).
        timeout: Segundos máximos de la petición; None usa config.ini.

    Returns:
        `{columna: valor}` con None donde no hay dato, o None si el scanner no
        tiene esa moneda.

    Raises:
        HTTPError, URLError: Igual que `fetchScreener`.
    """
    payload = fetchScreener(
        [{"left": "base_currency", "operation": "equal", "right": baseCurrency}],
        _COIN_COLUMNS, limit=1, market="coin", timeout=timeout,
    )
    rows = payload.get("data") or []
    if not rows:
        return None
    return dict(zip(_COIN_COLUMNS, rows[0].get("d") or [], strict=False))


def fetchCoinData(baseCurrencies: list[str], timeout: float | None = None) -> dict[str, dict]:
    """Capitalización y categorías de varias criptos en una sola petición al screener `coin`.

    Args:
        baseCurrencies: Monedas base tal cual las da el scanner (`BTC`, `XRP`).
        timeout: Segundos máximos de la petición; None usa config.ini.

    Returns:
        `{moneda: {"cap", "currency", "categories"}}` de las que el screener
        tiene; `cap` es None si no publica capitalización y `categories` una
        lista (vacía si no tiene ninguna).

    Raises:
        HTTPError, URLError: Igual que `fetchScreener`.
    """
    bases = sorted({str(base).strip().upper() for base in baseCurrencies if str(base or "").strip()})
    if not bases:
        return {}
    columns = ["base_currency", "market_cap_calc", "currency", "crypto_common_categories"]
    payload = fetchScreener(
        [{"left": "base_currency", "operation": "in_range", "right": bases}],
        columns, sortBy="market_cap_calc", limit=len(bases) * 2, market="coin", timeout=timeout,
    )
    monedas: dict[str, dict] = {}
    for row in payload.get("data") or []:
        datos = dict(zip(columns, row.get("d") or [], strict=False))
        base = str(datos.get("base_currency") or "").upper()
        # Ordenado de mayor a menor: si una moneda base sale repetida, manda la primera.
        if not base or base in monedas:
            continue
        cap = datos.get("market_cap_calc")
        categorias = datos.get("crypto_common_categories")
        monedas[base] = {
            "cap": float(cap) if cap else None,
            "currency": str(datos.get("currency") or "USD").upper(),
            "categories": [str(c) for c in categorias] if isinstance(categorias, list) else [],
        }
    return monedas


def fetchCapitalizacion(tickers, timeout=None):
    """Precio, divisa, capitalización y acciones/monedas en circulación.

    Cada campo sale tal cual lo devuelve el scanner y es `None` cuando ese
    instrumento no lo publica (el oro no tiene capitalización): no se estima ni
    se rellena. Una sola petición para todos. Deja pasar HTTPError/URLError.
    """
    if not tickers:
        return {}

    payload = _fetchJson(
        TRADINGVIEW_SCAN_URL,
        jsonBody={"symbols": {"tickers": list(tickers), "query": {"types": []}}, "columns": _CAP_COLUMNS},
        timeout=timeout,
    )

    datos = {}
    for row in payload.get("data") or []:
        if not row.get("s"):
            continue
        d = dict(zip(_CAP_COLUMNS, row.get("d") or [], strict=False))
        datos[row["s"]] = {
            "precio": d.get("close"),
            "divisa": str(d.get("currency") or "").strip().upper() or None,
            "capitalizacion": d.get("market_cap_calc"),
            "suministro": d.get("total_shares_outstanding"),
            "nombre": d.get("description"),
        }
    return datos


def _crossPlan(ticker):
    """Con qué tickers se calcula el cruce `MERCADO:BBBQQQ` si el scanner no lo
    tiene, o None: `(par en USD, cambio QQQUSD, cambio USDQQQ, divisa QQQ)`.

    Se piden las dos orientaciones del tipo de cambio porque cada divisa cotiza
    en una (EURUSD pero USDJPY) y eso no se supone: se usa la que exista.
    """
    exchange, _, symbol = ticker.partition(":")
    match = _CROSS_RE.match(symbol)
    if not exchange or not match:
        return None

    base, target = match.groups()
    if "USD" in (base, target):
        return None  # ya es un par en dólares: no hay de dónde calcularlo

    return f"{exchange}:{base}USD", f"{exchange}:{target}USD", f"{exchange}:USD{target}", target


def _syntheticQuotes(tickers, timeout=None):
    """Calcula los cruces que el scanner no tiene: `{ticker: (precio, variación %,
    divisa, origen)}`. Una sola petición para todas las piezas que hagan falta."""
    plans = {ticker: plan for ticker in tickers if (plan := _crossPlan(ticker))}
    if not plans:
        return {}

    piezas = sorted({pieza for base, directo, inverso, _ in plans.values() for pieza in (base, directo, inverso)})
    try:
        cotizados = _scan(piezas, timeout)
    except (HTTPError, URLError):
        return {}

    calculados = {}
    for ticker, (base, directo, inverso, target) in plans.items():
        if cotizados.get(base, (0, 0, ""))[2] != "USD":
            continue
        basePrice, baseChange, _ = cotizados[base]

        # La variación del cruce no es la resta de las dos: se compone.
        if directo in cotizados:  # QQQUSD: dólares por unidad, se divide
            fx = directo
            fxPrice, fxChange, _ = cotizados[fx]
            price = basePrice / fxPrice
            change = ((1 + baseChange / 100) / (1 + fxChange / 100) - 1) * 100
        elif inverso in cotizados:  # USDQQQ: unidades por dólar, se multiplica
            fx = inverso
            fxPrice, fxChange, _ = cotizados[fx]
            price = basePrice * fxPrice
            change = ((1 + baseChange / 100) * (1 + fxChange / 100) - 1) * 100
        else:
            continue

        calculados[ticker] = (price, change, target, f"{base} / {fx}")

    return calculados


def fetchQuote(symbol, timeout=None):
    # Quien copia el símbolo desde la URL de tradingview.com (?symbol=BINANCE%3ABTCUSD)
    # se lleva los dos puntos codificados: la barra de direcciones no los decodifica
    # siempre. Sin este `unquote` ese pegado no tiene ":" y cae directo en el error
    # de abajo aunque el ticker sea correcto.
    normalizedSymbol = unquote(str(symbol or "").strip()).upper()

    if not normalizedSymbol:
        return None, "El ticker de TradingView es obligatorio"

    if ":" not in normalizedSymbol:
        return None, "El ticker de TradingView necesita el mercado delante (p.ej. NASDAQ:AAPL)"

    try:
        cotizados = _scan([normalizedSymbol], timeout)
    except HTTPError as error:
        return None, f"TradingView devolvió HTTP {error.code}"
    except URLError as error:
        return None, f"No se pudo conectar con TradingView: {motivoConexion(error, 'TradingView')}"

    if normalizedSymbol not in cotizados:
        cotizados.update(_feedQuotes([normalizedSymbol], timeout))

    status = "Cotización actualizada"
    if normalizedSymbol in cotizados:
        currentPrice, percentChange, currency = cotizados[normalizedSymbol]
        currency = currency or "USD"
    else:
        calculado = _syntheticQuotes([normalizedSymbol], timeout).get(normalizedSymbol)
        if not calculado:
            return None, "TradingView no devolvió cotización para ese ticker"
        currentPrice, percentChange, currency, origen = calculado
        # Se dice de dónde sale: no es la cotización de ese ticker en concreto
        # sino la del par en dólares pasada por el cambio, y puede diferir en
        # el diferencial del bróker.
        status = f"Cotización calculada ({origen})"

    previousClose = currentPrice / (1 + percentChange / 100) if percentChange != -100 else currentPrice

    return {
        "symbol": normalizedSymbol,
        "price": _formatDecimal(currentPrice),
        "currency": currency,
        "change": _formatPercent(percentChange),
        "status": status,
        "lastUpdated": datetime.now().astimezone().isoformat(),
        "marketData": {
            "currentPrice": currentPrice,
            "percentChange": percentChange,
            "previousClose": previousClose
        }
    }, None


# Qué tipos de la API corresponden a cada tipo de activo de la aplicación (el
# que eliges al crear el activo). Es la traducción entre el vocabulario de la
# app y el de TradingView, no una preferencia por ningún activo, marca ni
# mercado: qué resultado encaja lo deciden tu elección y el tipo que da la API.
_TIPOS_API_POR_CATEGORIA = {
    "acciones": {"stock", "dr"},
    "etfs": {"fund", "structured"},
    "cripto": {"crypto", "spot"},
    "comoditis": {"commodity", "futures", "cfd"},
    "indices": {"index"},
}


def _scoreResult(symbol, description, queryText, normalizedAssetName="", rankIndex=0):
    """Relevancia de un resultado, solo con lo que escribió el usuario y lo que
    dice la API: sin listas de palabras, marcas ni mercados preferidos."""
    normalizedQuery = _normalizeText(queryText)
    compactQuery = _compactSymbol(queryText)
    compactSymbol = _compactSymbol(symbol)
    normalizedDescription = _normalizeText(description)

    # TradingView ya devuelve sus propios resultados ordenados por relevancia.
    # Este suelo, que baja con la posición original, hace que esa ordenación
    # mande salvo que el símbolo o el nombre coincidan mejor con lo buscado.
    score = max(0, 200 - rankIndex * 6)

    if compactQuery:
        if compactSymbol == compactQuery:
            score += 500
        elif compactSymbol.startswith(compactQuery):
            score += 220
        if normalizedQuery and normalizedQuery in normalizedDescription:
            score += 180

    if normalizedAssetName:
        if normalizedAssetName == normalizedDescription:
            score += 260
        elif normalizedAssetName in normalizedDescription:
            score += 160

    return score


def _batchFetchQuotes(symbols, timeout=None):
    """Cotiza varios símbolos de una vez: una sola llamada al scanner, no una
    por resultado. El scanner ya acepta una lista de `tickers`; usarla aquí es
    lo que permite mirar más candidatos de golpe sin multiplicar peticiones.
    """
    if not symbols:
        return {}

    try:
        cotizados = _scan(symbols, timeout)
    except (HTTPError, URLError):
        return {}

    # Los que el scanner no tiene (índices, CFD de brókers) se piden al feed en
    # una sola sesión para todos.
    cotizados.update(_feedQuotes([symbol for symbol in symbols if symbol not in cotizados], timeout))

    # Los que el scanner no tiene y son un cruce calculable con piezas del mismo
    # mercado (OANDA:XAUEUR) salen con precio en vez de "sin cotización".
    faltan = [symbol for symbol in symbols if symbol not in cotizados]
    for symbol, (price, change, currency, _origen) in _syntheticQuotes(faltan, timeout).items():
        cotizados[symbol] = (price, change, currency)

    return {
        symbol: {
            "price": _formatDecimal(price),
            "currency": currency,
            "change": _formatPercent(change),
        }
        for symbol, (price, change, currency) in cotizados.items()
    }


def _searchSymbolRequest(text, exchange, timeout):
    return _fetchJson(
        TRADINGVIEW_SEARCH_URL,
        {
            "text": text,
            "hl": 1,
            "exchange": exchange,
            "lang": "en",
            "search_type": "undefined",
            "domain": "production",
        },
        timeout=timeout,
        headers=_SEARCH_HEADERS,
    )


def searchSymbol(queryText, timeout=None, limit=8, assetName="", preferredAssetType=""):
    normalizedQuery = unquote(str(queryText or "").strip())

    if not normalizedQuery:
        return None, "Escribe un nombre o ticker para buscar"

    # Si pegan un ticker ya con mercado (p.ej. "BITVAVO:BTCEUR", copiado del
    # propio campo "Ticker mercado" o de la URL de TradingView), mandar los dos
    # puntos dentro de `text` no encuentra ese mercado: la búsqueda de
    # TradingView no lo interpreta como filtro, solo como texto suelto, y el
    # resultado que sale primero suele ser el de un mercado distinto (comprobado
    # contra la API real: "BITVAVO:BTCEUR" como texto devuelve Bybit/Bitfinex,
    # nunca Bitvavo). Separarlo en `text` + `exchange` sí filtra de verdad.
    exchangeFilter = ""
    searchText = normalizedQuery
    if ":" in normalizedQuery:
        possibleExchange, possibleSymbol = normalizedQuery.split(":", 1)
        if possibleExchange.strip() and possibleSymbol.strip():
            exchangeFilter = possibleExchange.strip().upper()
            searchText = possibleSymbol.strip()

    try:
        payload = _searchSymbolRequest(searchText, exchangeFilter, timeout)
        # Un prefijo que no es un código de mercado real de TradingView filtra a
        # cero en vez de dar error (comprobado: "exchange" inválido -> lista
        # vacía). Repetir como texto libre evita dejar al usuario sin nada por
        # una suposición nuestra que no encaja.
        if exchangeFilter and not (payload.get("symbols") or []):
            payload = _searchSymbolRequest(normalizedQuery, "", timeout)
    except HTTPError as error:
        return None, f"TradingView devolvió HTTP {error.code}"
    except URLError as error:
        return None, f"No se pudo conectar con TradingView: {motivoConexion(error, 'TradingView')}"

    rawResults = payload.get("symbols") or []
    normalizedAssetName = _normalizeText(assetName)
    tiposCategoria = _TIPOS_API_POR_CATEGORIA.get(str(preferredAssetType or "").strip().lower())
    rankedResults = []
    seenSymbols = set()

    for rankIndex, item in enumerate(rawResults):
        exchange = str(item.get("exchange", "")).strip().upper()
        rawSymbol = _stripMarkup(item.get("symbol", "")).strip().upper()
        description = _stripMarkup(item.get("description", "")).strip()
        rawType = str(item.get("type", "")).strip().lower()
        currency = str(item.get("currency_code", "")).strip().upper()

        if not rawSymbol or not exchange or not description:
            continue

        fullSymbol = f"{exchange}:{rawSymbol}"

        if fullSymbol in seenSymbols:
            continue

        seenSymbols.add(fullSymbol)
        score = _scoreResult(rawSymbol, description, normalizedQuery, normalizedAssetName, rankIndex)
        # Sin tipo de activo elegido, todos cuentan igual.
        enCategoria = rawType in tiposCategoria if tiposCategoria else True
        rankedResults.append((score, enCategoria, {
            "symbol": fullSymbol,
            "displaySymbol": fullSymbol,
            "description": description,
            "type": _mapType(rawType),
            "exchange": exchange,
            "provider": "tradingview",
            "price": "",
            "currency": currency,
            "change": ""
        }))

    # Primero lo que la API marca como del tipo de activo elegido; dentro, por
    # relevancia. Así, buscando "XAG" en un activo de materias primas, la plata
    # de los brókers (tipo "commodity") va antes que los contratos perpetuos de
    # los exchanges de cripto (tipo "swap"), sin nombrar a ninguno de los dos.
    rankedResults.sort(key=lambda row: (not row[1], -row[0], row[2]["symbol"]))

    # Se cotiza un grupo más amplio que lo que se va a enseñar (`_ENRICH_POOL`,
    # no `limit`): mirar la cotización solo cambia si un resultado sale al
    # final antes de saber si es el que sirve. Hay listados que el scanner
    # gratuito no tiene aunque coticen en tradingview.com, y sin este margen uno
    # sin precio se quedaba en el hueco de otro mercado del mismo instrumento
    # que sí lo tiene y rankeaba justo un poco peor.
    _ENRICH_POOL = max(limit, 20)
    candidates = [(enCategoria, item) for _, enCategoria, item in rankedResults[:_ENRICH_POOL]]
    quotes = _batchFetchQuotes([item["symbol"] for _, item in candidates], timeout=timeout)

    for _, candidate in candidates:
        quote = quotes.get(candidate["symbol"])
        if quote:
            candidate["price"] = quote["price"]
            candidate["currency"] = quote["currency"]
            candidate["change"] = quote["change"]

    # Sort estable: dentro del tipo de activo elegido va antes lo que tiene
    # cotización, y a igualdad se respeta el orden de relevancia.
    candidates.sort(key=lambda pair: (not pair[0], pair[1]["price"] == ""))

    return [item for _, item in candidates[:limit]], None
