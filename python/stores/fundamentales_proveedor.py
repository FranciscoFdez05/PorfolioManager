"""Fundamentales y técnico de cada activo, sacados de la API que usa el activo.

Cada activo cotiza con un proveedor (el que eligió el usuario al crearlo) y
sus datos de la página Fundamentales salen de ese mismo proveedor:

* TradingView: el scanner da fundamentales y técnico. Los tickers que el
  scanner no tiene (cruces como OANDA:XAUEUR, ETF de algunas bolsas) sí están
  en el feed de los gráficos: con sus velas diarias se calcula el técnico.
* Yahoo Finance: no publica ni fundamentales ni técnico en su API gratuita,
  pero da velas diarias; con ellas se calcula el técnico.
* El resto (Finnhub, EODHD, Alpha Vantage): sus planes gratuitos no dan nada
  de esto, así que el activo sale como "sin datos en <proveedor>".

No hay ninguna lista de activos, bolsas ni divisas: qué fuente se usa lo
decide el proveedor del activo, y qué datos salen, lo que devuelva su API.
Cada recolector es una estrategia intercambiable (`_RECOLECTORES`), para que
añadir un proveedor sea añadir una función y no tocar el resto.
"""

import logging
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError, URLError

from core import settings
from providers import tradingview_client, tradingview_feed, yahoo_finance_client
from stores.asset_utils import normalizeMarketProvider
from stores.indicadores_tecnicos import calcularTecnico

log = logging.getLogger(__name__)

PROVEEDOR_POR_DEFECTO = "tradingview"

NOMBRES_PROVEEDOR = {
    "tradingview": "TradingView",
    "yahoo": "Yahoo Finance",
    "finnhub": "Finnhub",
    "eodhd": "EODHD",
    "alphavantage": "Alpha Vantage",
}

# Velas diarias para el técnico calculado: la EMA de 200 necesita bastante más
# de 200 velas para asentarse y el rendimiento a un año, 365 en cripto.
VELAS_TECNICO = 600
_DIAS_HISTORIA_YAHOO = 900  # días naturales: unas 600 sesiones de bolsa

# Tope de activos por petición: una URL manipulada no debe abrir cientos de
# sesiones en el feed ni de peticiones a Yahoo.
MAX_ACTIVOS = 120
_HILOS_YAHOO = 6

Resultado = dict[str, object]
Recolector = Callable[[list[str], float], dict[str, Resultado]]


def _resultado(proveedor: str, stats: dict | None, calculado: bool = False, motivo: str | None = None) -> Resultado:
    return {
        "proveedor": NOMBRES_PROVEEDOR.get(proveedor, proveedor),
        "stats": stats,
        "calculado": calculado,
        "motivo": motivo,
    }


def _sinDatos(proveedor: str, motivo: str) -> Resultado:
    return _resultado(proveedor, None, motivo=motivo)


def _tecnicoConVelas(proveedor: str, velas: list[tuple[int, float, float, float, float]]) -> Resultado:
    stats = calcularTecnico(velas)
    if stats is None:
        return _sinDatos(proveedor, "Pocas velas para calcular el técnico")
    return _resultado(proveedor, stats, calculado=True)


def _completarCripto(scanner: dict[str, dict], timeout: float) -> None:
    """Añade capitalización y categorías de la moneda a los pares cripto del scanner.

    Un par de exchange (BITVAVO:BTCEUR) no tiene capitalización ni sector; su
    moneda base tiene capitalización y categorías en el screener `coin`. Quedan
    en `market_cap_calc` (con su divisa en `market_cap_currency`) y en
    `crypto_categories`, sin pisar las columnas del scanner. Si el screener
    falla, el par se queda sin ellas: no es motivo para tumbar el resto.
    """
    pendientes = {
        simbolo: str(stats.get("base_currency")).upper()
        for simbolo, stats in scanner.items()
        if stats.get("base_currency") and stats.get("market_cap_basic") is None
    }
    if not pendientes:
        return
    try:
        monedas = tradingview_client.fetchCoinData(list(pendientes.values()), timeout)
    except (HTTPError, URLError) as error:
        log.warning("Screener de monedas de TradingView no disponible: %s", error)
        return
    for simbolo, base in pendientes.items():
        moneda = monedas.get(base)
        if not moneda:
            continue
        stats = scanner[simbolo]
        if moneda["cap"] is not None:
            stats["market_cap_calc"], stats["market_cap_currency"] = moneda["cap"], moneda["currency"]
        stats["crypto_categories"] = moneda["categories"]


def _desdeTradingview(simbolos: list[str], timeout: float) -> dict[str, Resultado]:
    """Scanner para lo que tenga; feed de gráficos y técnico calculado para el resto."""
    resultados: dict[str, Resultado] = {}
    try:
        scanner = tradingview_client.fetchStats(simbolos, timeout)
    except (HTTPError, URLError) as error:
        log.warning("Scanner de TradingView no disponible: %s", error)
        scanner = {}

    _completarCripto(scanner, timeout)
    for simbolo, stats in scanner.items():
        resultados[simbolo] = _resultado("tradingview", stats)

    faltan = [simbolo for simbolo in simbolos if simbolo not in resultados]
    if not faltan:
        return resultados

    try:
        series = tradingview_feed.fetchSeriesWithCurrency(faltan, "1D", VELAS_TECNICO, timeout=timeout)
    except OSError as error:  # incluye URLError, FeedError, TimeoutError y ssl.SSLError
        log.warning("Feed de TradingView no disponible para %s: %s", ", ".join(faltan), error)
        series = {}

    for simbolo in faltan:
        _divisa, barras = series.get(simbolo, (None, []))
        if not barras:
            resultados[simbolo] = _sinDatos("tradingview", "TradingView no tiene datos de este ticker")
            continue
        # El feed entrega (ts, cierre, máximo, mínimo, apertura).
        velas = [(ts, apertura, alto, bajo, cierre) for ts, cierre, alto, bajo, apertura in barras]
        resultados[simbolo] = _tecnicoConVelas("tradingview", velas)
    return resultados


def _desdeYahoo(simbolos: list[str], timeout: float) -> dict[str, Resultado]:
    """Técnico calculado con las velas diarias de Yahoo, un ticker por petición."""
    ahora = int(time.time())
    desde = ahora - _DIAS_HISTORIA_YAHOO * 86400

    def uno(simbolo: str) -> Resultado:
        velas, error = yahoo_finance_client.fetchOhlcSeries(simbolo, desde, ahora, timeout)
        if error:
            return _sinDatos("yahoo", error)
        return _tecnicoConVelas("yahoo", velas)

    with ThreadPoolExecutor(max_workers=min(_HILOS_YAHOO, len(simbolos))) as hilos:
        return dict(zip(simbolos, hilos.map(uno, simbolos), strict=True))


_RECOLECTORES: dict[str, Recolector] = {
    "tradingview": _desdeTradingview,
    "yahoo": _desdeYahoo,
}


def clave(proveedor: str, simbolo: str) -> str:
    """Clave de un activo en la respuesta: `proveedor|SIMBOLO`."""
    return f"{proveedor}|{simbolo}"


def agruparPorProveedor(activos: list[tuple[str, str]]) -> dict[str, list[str]]:
    """Normaliza los pares `(proveedor, símbolo)` y los agrupa sin repetidos.

    Un proveedor vacío o desconocido se toma como TradingView, el que usa la
    aplicación por defecto. Los símbolos vacíos se descartan.

    Args:
        activos: Pares tal cual llegan de la petición.

    Returns:
        `{proveedor: [símbolos]}` en mayúsculas y en el orden de llegada.
    """
    grupos: dict[str, list[str]] = {}
    for proveedorBruto, simboloBruto in activos:
        simbolo = str(simboloBruto or "").strip().upper()
        if not simbolo:
            continue
        proveedor = normalizeMarketProvider(str(proveedorBruto or ""), fallback=PROVEEDOR_POR_DEFECTO)
        lista = grupos.setdefault(proveedor, [])
        if simbolo not in lista:
            lista.append(simbolo)
    return grupos


def fundamentalesPorProveedor(
    activos: list[tuple[str, str]],
    timeout: float | None = None,
    recolectores: dict[str, Recolector] | None = None,
) -> dict[str, Resultado]:
    """Datos de la página Fundamentales para cada activo, de su propio proveedor.

    Args:
        activos: Pares `(proveedor, símbolo)`; el símbolo de TradingView ya
            resuelto con mercado (`XETR:APC`).
        timeout: Segundos máximos por llamada; None usa config.ini.
        recolectores: Estrategias por proveedor, inyectables para los tests.

    Returns:
        `{"proveedor|SIMBOLO": {"proveedor", "stats", "calculado", "motivo"}}`.
        `stats` es None cuando la API no tiene esos datos, y `motivo` lo dice.

    Raises:
        ValueError: Si llegan más de `MAX_ACTIVOS` activos distintos.
    """
    grupos = agruparPorProveedor(activos)
    if sum(len(simbolos) for simbolos in grupos.values()) > MAX_ACTIVOS:
        raise ValueError(f"Como mucho {MAX_ACTIVOS} activos por petición")

    estrategias = _RECOLECTORES if recolectores is None else recolectores
    plazo = float(timeout or settings.proveedorTimeout())
    resultados: dict[str, Resultado] = {}

    for proveedor, simbolos in grupos.items():
        recolector = estrategias.get(proveedor)
        if recolector is None:
            nombre = NOMBRES_PROVEEDOR.get(proveedor, proveedor)
            datos = {s: _sinDatos(proveedor, f"{nombre} no ofrece estos datos") for s in simbolos}
        else:
            datos = recolector(simbolos, plazo)
        for simbolo in simbolos:
            resultados[clave(proveedor, simbolo)] = datos.get(simbolo) or _sinDatos(
                proveedor, f"{NOMBRES_PROVEEDOR.get(proveedor, proveedor)} no tiene datos de este ticker"
            )
    return resultados
