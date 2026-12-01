import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta
from decimal import Decimal
from urllib.error import HTTPError, URLError

from flask import Blueprint, jsonify, request

from core import dinero, paths, settings
from core.db import getActiveDbPath, getDb
from providers.alpha_vantage_client import searchSymbol as searchAvSymbol
from providers.eodhd_client import searchSymbol as buscarSimboloEodhd
from providers.finnhub_client import (
    fetchCandleClose,
    fetchCurrencies,
    fetchExchangeRate,
    fetchExchangeRates,
    searchSymbol,
)
from providers.http import motivoConexion
from providers.tradingview_client import (
    fetchStats as fetchTradingviewStats,
    searchSymbol as searchTradingviewSymbol,
)
from providers.tradingview_noticias import NoticiaInvalida
from providers.yahoo_finance_client import searchSymbol as buscarSimboloYahoo
from stores import benchmark, calendario_macro, fundamentales_activos, rendimiento_activo, series_tradingview
from stores.asset_store import listAssets
from stores.asset_utils import SUPPORTED_ASSET_CURRENCIES
from stores.divisas_historico import HistoricoInvalido, historicoPar
from stores.fundamentales_proveedor import fundamentalesPorProveedor
from stores.helpers import (
    callAlphaVantageWithFallbacks,
    callEodhdWithFallbacks,
    callFinnhubWithFallbacks,
    isTemporaryServiceError,
    normalizeCurrencyCode,
    parseLooseNumber,
)
from stores.market_data import fetchAssetQuote
from stores.mercado_ficha import fichaMercado

log = logging.getLogger(__name__)

# {(ruta de la cartera, periodo): {"data": {...}, "ts": float, "marca": float}}
# La cartera va en la clave: con solo el periodo, tras cambiar de cartera se
# servían durante horas las variaciones de los activos de la anterior.
_histCache = {}

# Días naturales de velas diarias en la vista previa de los mapas: unos cinco
# meses, lo que cabe legible en el recuadro (el gráfico de TradingView enseñaba
# más o menos lo mismo).
VELAS_VISTA_PREVIA_DIAS = 150


def _ficheroInvalidacion():
    return paths.TMP_DIR / "historico-invalidado"


def _marcaInvalidacion() -> float:
    """Cuándo se invalidó la caché por última vez, en cualquier worker.

    La caché vive en la memoria de cada proceso, y /invalidate solo vaciaba la
    del worker que atendía la petición: el otro seguía sirviendo lo viejo. Con
    una marca en disco (un stat por petición) todos se enteran.
    """
    try:
        return _ficheroInvalidacion().stat().st_mtime
    except OSError:
        return 0.0

marketBp = Blueprint("market", __name__)


@marketBp.route("/api/exchange-rate", methods=["GET"])
def getExchangeRate():
    sourceCurrency = normalizeCurrencyCode(
        request.args.get("source") or request.args.get("from", ""), fallback="EUR"
    )
    targetCurrency = normalizeCurrencyCode(
        request.args.get("target") or request.args.get("to", ""), fallback=sourceCurrency
    )

    if sourceCurrency == targetCurrency:
        return jsonify({"ok": True, "source": sourceCurrency, "target": targetCurrency, "rate": 1.0})

    rate, error = fetchExchangeRate(sourceCurrency, targetCurrency)

    if error:
        statusCode = 503 if isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({"ok": True, "source": sourceCurrency, "target": targetCurrency, "rate": rate})


@marketBp.route("/api/divisas", methods=["GET"])
def listDivisas():
    """Divisas a las que se puede pasar un activo ahora mismo, con su nombre.

    Las que admite el activo, filtradas por las que publica hoy el servicio de
    cambio: si dejara de convertir una, desaparece del selector en vez de
    fallar al guardar. Sin respuesta del servicio se ofrecen todas las del
    activo, y la conversión dirá en su momento si alguna no se puede hacer.
    """
    publicadas, error = fetchCurrencies()
    codigos = sorted(SUPPORTED_ASSET_CURRENCIES)

    if error:
        return jsonify({
            "ok": True,
            "divisas": [{"code": codigo, "name": codigo} for codigo in codigos],
            "aviso": error,
        })

    return jsonify({
        "ok": True,
        "divisas": [{"code": codigo, "name": publicadas[codigo]} for codigo in codigos if codigo in publicadas],
    })


@marketBp.route("/api/divisas/historico", methods=["GET"])
def getHistoricoDivisas():
    """Serie de un par de divisas para el comparador de Herramientas."""
    try:
        datos, error = historicoPar(
            request.args.get("base"), request.args.get("quote"), request.args.get("rango", "1M")
        )
    except HistoricoInvalido as invalido:
        return jsonify({"ok": False, "error": str(invalido)}), 400

    if error:
        return jsonify({"ok": False, "error": error}), 502

    return jsonify({"ok": True, **datos})


@marketBp.route("/api/divisas/cambio", methods=["GET"])
def getCambiosDivisa():
    """Comprobación del servicio de cambio para Ajustes: los tipos de `base` a
    las demás divisas del activo, de dónde salen, de qué fecha son y cuánto
    tardó en contestar. Es la misma fuente que usa la conversión de cotizaciones.
    """
    base = normalizeCurrencyCode(request.args.get("base", ""), fallback="EUR")
    if base not in SUPPORTED_ASSET_CURRENCIES:
        return jsonify({"ok": False, "error": f"Divisa no admitida: {base}"}), 400

    inicio = time.monotonic()
    datos, error = fetchExchangeRates(base, sorted(SUPPORTED_ASSET_CURRENCIES - {base}))
    ms = round((time.monotonic() - inicio) * 1000)

    if error:
        return jsonify({"ok": False, "error": error, "ms": ms}), 503

    nombres, _ = fetchCurrencies()
    nombres = nombres or {}
    return jsonify({
        "ok": True,
        "base": base,
        "fuente": datos["fuente"],
        "fecha": datos["fecha"],
        "ms": ms,
        "comprobado": datetime.now().astimezone().isoformat(timespec="seconds"),
        "cambios": [
            {"code": codigo, "name": nombres.get(codigo, codigo), "rate": rate}
            for codigo, rate in sorted(datos["rates"].items())
        ],
    })


@marketBp.route("/api/finnhub/search", methods=["GET"])
@marketBp.route("/api/market/search", methods=["GET"])
def searchFinnhubSymbol():
    query = str(request.args.get("q", "")).strip()
    assetName = str(request.args.get("assetName", "")).strip()
    assetType = str(request.args.get("assetType", "")).strip()
    results, error = callFinnhubWithFallbacks(
        lambda apiKey: searchSymbol(query, apiKey, assetName=assetName, preferredAssetType=assetType)
    )

    if error:
        statusCode = 503 if "API key" in error or isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({"ok": True, "results": results})


# Una variación mayor que esto no es un movimiento de precio sino un snapshot
# erróneo (un punto guardado con otra escala, una cartera a medio cargar): se
# descarta en vez de mostrarla como dato, y el activo cae al proveedor o a N/D.
_VARIACION_MAXIMA_CREIBLE = 1000


def _esCreible(variacion) -> bool:
    return abs(variacion) <= _VARIACION_MAXIMA_CREIBLE


def _datosDePosicion(conn) -> dict:
    """Filas, operaciones, ventas, transacciones y conversiones de cada activo."""
    return rendimiento_activo.cargarPosiciones(conn)


def _variacionDePrecio(posicion, asset, valorAhora, valorAntes, tsAntes):
    """% de variación del precio por participación entre un snapshot y el último, o None.

    Divide el valor de cada snapshot entre las participaciones que había en esa
    fecha según las operaciones. Si no se puede saber (sin operaciones, o sin
    posición en alguna de las dos fechas) devuelve None.
    """
    if not posicion:
        return None
    esCripto = str(asset.get("type") or "").strip().lower() == "cripto"

    def cantidad(hasta):
        lotes = rendimiento_activo.lotesVivos(
            posicion["filas"], posicion["operaciones"], esCripto, posicion["ventas"], hasta=hasta,
            transacciones=posicion["transacciones"], conversiones=posicion["conversiones"],
        )
        return sum((lote["cantidad"] for lote in lotes), Decimal("0"))

    antes = cantidad(datetime.fromtimestamp(tsAntes).date())
    ahora = cantidad(None)
    if antes <= 0 or ahora <= 0:
        return None
    precioAntes = dinero.aDecimal(valorAntes) / antes
    precioAhora = dinero.aDecimal(valorAhora) / ahora
    if precioAntes <= 0:
        return None
    return float(dinero.redondear((precioAhora - precioAntes) / precioAntes * 100))


@marketBp.route("/api/historical-changes", methods=["GET"])
def getHistoricalChanges():
    period = str(request.args.get("period", "semana")).strip().lower()
    if period not in ("semana", "mes", "ytd", "anyo"):
        return jsonify({"ok": False, "error": "Periodo inválido"}), 400

    # TTL 0 en [mercado] historico_ttl_segundos desactiva la caché: útil para
    # depurar sin tener que esperar a que caduque.
    ttl = settings.historicoTtlSegundos()
    clave = (str(getActiveDbPath()), period)
    marca = _marcaInvalidacion()
    cached = _histCache.get(clave)
    if ttl > 0 and cached and cached.get("marca") == marca and time.time() - cached["ts"] < ttl:
        return jsonify({"ok": True, "data": cached["data"], "cached": True})

    # Hora local, no `utcnow()`: `.timestamp()` interpreta un datetime sin zona
    # como local, y con UTC la ventana quedaba desplazada el desfase horario.
    now = datetime.now()
    if period == "semana":
        target = now - timedelta(days=7)
    elif period == "mes":
        target = now - timedelta(days=30)
    elif period == "ytd":
        target = datetime(now.year, 1, 2)
    else:
        target = now - timedelta(days=365)

    fromTs    = int(target.timestamp())
    safeLimit = int((now - timedelta(days=2)).timestamp())
    toTs      = min(fromTs + 10 * 86400, safeLimit)

    conn   = getDb()
    result = {}

    # Snapshot más reciente por activo (valor actual)
    latest: dict[str, tuple] = {}
    for row in conn.execute(
        "SELECT asset_id, price_eur, cost_eur FROM asset_snapshots "
        "WHERE ts = (SELECT MAX(ts) FROM asset_snapshots)"
    ).fetchall():
        latest[row["asset_id"]] = (row["price_eur"], row["cost_eur"] or 0.0)

    # Snapshot del periodo objetivo por activo (primer registro en la ventana)
    past: dict[str, tuple] = {}
    for row in conn.execute(
        "SELECT asset_id, price_eur, cost_eur, ts FROM asset_snapshots "
        "WHERE ts BETWEEN ? AND ? ORDER BY ts ASC",
        (fromTs, toTs)
    ).fetchall():
        if row["asset_id"] not in past:
            past[row["asset_id"]] = (row["price_eur"], row["cost_eur"] or 0.0, row["ts"])

    posiciones = _datosDePosicion(conn)

    assetsNeedingApi = []
    for asset in listAssets():
        aid  = asset["id"]
        cur, curCost = latest.get(aid, (None, 0.0))
        prev, prevCost, prevTs = past.get(aid, (None, 0.0, 0))
        # `price_eur` es el valor de la posición, no el precio de una
        # participación: solo equivale a la variación del precio si no se ha
        # comprado ni vendido nada entre los dos puntos, y eso se nota en que el
        # coste no se ha movido.
        mismaPosicion = abs((curCost or 0.0) - (prevCost or 0.0)) <= max(0.01, 0.005 * (prevCost or 0.0))
        if cur and prev and prev > 0 and mismaPosicion:
            variacion = round((cur - prev) / prev * 100, 2)
            if _esCreible(variacion):
                result[aid] = variacion
                continue

        # Si la posición cambió, el precio de una participación sale de dividir
        # el valor entre las participaciones que había en cada momento, que se
        # reconstruyen con las operaciones.
        if cur and prev and prev > 0:
            variacion = _variacionDePrecio(posiciones.get(aid), asset, cur, prev, prevTs)
            if variacion is not None and _esCreible(variacion):
                result[aid] = variacion
                continue

        if asset.get("marketSymbol") or asset.get("finnhubSymbol"):
            assetsNeedingApi.append(asset)

    # Fallback a Finnhub para activos sin snapshots almacenados
    if assetsNeedingApi:
        def fetchOne(asset):
            symbol    = str(asset.get("marketSymbol") or asset.get("finnhubSymbol") or "").strip()
            curPrice = parseLooseNumber(asset.get("price"))
            if not symbol or not curPrice or curPrice <= 0:
                return asset["id"], None
            histPrice, _ = callFinnhubWithFallbacks(
                lambda apiKey: fetchCandleClose(symbol, fromTs, toTs, apiKey)
            )
            if not histPrice or histPrice <= 0:
                return asset["id"], None
            # El precio actual sale de una columna TEXT (Decimal) y el histórico
            # de la API de Finnhub (float). Restarlos directamente es un
            # TypeError, así que el float del proveedor entra por `dinero`, que
            # lo convierte por su representación más corta en vez de arrastrar
            # la cola binaria.
            hist = dinero.aDecimal(histPrice, "precio histórico")
            variacion = (curPrice - hist) / hist * 100
            return asset["id"], float(dinero.redondear(variacion))

        with ThreadPoolExecutor(max_workers=settings.maxPeticionesParalelas()) as pool:
            futures = {pool.submit(fetchOne, a): a for a in assetsNeedingApi}
            for f in as_completed(futures):
                assetId, pct = f.result()
                if pct is not None:
                    result[assetId] = pct

    _histCache[clave] = {"data": result, "ts": time.time(), "marca": marca}
    return jsonify({"ok": True, "data": result, "cached": False})


@marketBp.route("/api/market/benchmarks", methods=["GET"])
def listBenchmarks():
    return jsonify({"ok": True, "indices": benchmark.catalogo()})


@marketBp.route("/api/market/benchmark", methods=["GET"])
def getBenchmark():
    """Cierres diarios del índice pedido, para superponerlo a la evolución."""
    clave = request.args.get("indice", "")
    ahora = int(time.time())
    try:
        desde = int(request.args.get("from") or (ahora - 365 * 86400))
        hasta = int(request.args.get("to") or ahora)
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "Rango inválido"}), 400
    if desde >= hasta:
        return jsonify({"ok": False, "error": "Rango inválido"}), 400

    datos, error = benchmark.serie(clave, desde, hasta)
    if error:
        statusCode = 503 if isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({"ok": True, **datos})


@marketBp.route("/api/historical-changes/invalidate", methods=["POST"])
def invalidateHistoricalCache():
    _histCache.clear()
    # Para los demás workers: su caché se descarta al ver la marca nueva.
    try:
        ruta = _ficheroInvalidacion()
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.touch()
        ahora = time.time()
        os.utime(ruta, (ahora, ahora))
    except OSError as error:
        log.warning("No se pudo marcar la caché de variaciones como invalidada: %s", error)
    return jsonify({"ok": True})


@marketBp.route("/api/eodhd/search", methods=["GET"])
def searchEodhdSymbol():
    query = str(request.args.get("q", "")).strip()
    assetName = str(request.args.get("assetName", "")).strip()
    assetType = str(request.args.get("assetType", "")).strip()
    results, error = callEodhdWithFallbacks(
        lambda apiKey: buscarSimboloEodhd(query, apiKey, assetName=assetName, preferredAssetType=assetType)
    )

    if error:
        statusCode = 503 if "API key" in error or isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({"ok": True, "results": results})


@marketBp.route("/api/yahoo/search", methods=["GET"])
def searchYahooSymbol():
    query = str(request.args.get("q", "")).strip()
    assetName = str(request.args.get("assetName", "")).strip()
    assetType = str(request.args.get("assetType", "")).strip()
    results, error = buscarSimboloYahoo(query, assetName=assetName, preferredAssetType=assetType)

    if error:
        statusCode = 503 if isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({"ok": True, "results": results})


@marketBp.route("/api/alphavantage/search", methods=["GET"])
def searchAlphaVantageSymbol():
    query = str(request.args.get("q", "")).strip()
    assetName = str(request.args.get("assetName", "")).strip()
    assetType = str(request.args.get("assetType", "")).strip()
    results, error = callAlphaVantageWithFallbacks(
        lambda apiKey: searchAvSymbol(query, apiKey, assetName=assetName, preferredAssetType=assetType)
    )

    if error:
        statusCode = 503 if "API key" in error or isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({"ok": True, "results": results})

@marketBp.route("/api/tradingview/search", methods=["GET"])
def searchTradingViewSymbol():
    query = str(request.args.get("q", "")).strip()
    assetName = str(request.args.get("assetName", "")).strip()
    assetType = str(request.args.get("assetType", "")).strip()
    results, error = searchTradingviewSymbol(query, assetName=assetName, preferredAssetType=assetType)

    if error:
        statusCode = 503 if isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({"ok": True, "results": results})


@marketBp.route("/api/tradingview/stats", methods=["GET"])
def getTradingViewStats():
    """Fundamentales y técnico del scanner de TradingView, para la página de
    Estadísticas de mercado.

    Los tickers ya vienen resueltos por el frontend (`buildTVSymbol`, el mismo
    que abre el gráfico de cada activo): aquí no se adivina ni se completa
    ningún ticker, solo se pide al scanner lo que llega en la petición.
    """
    rawSymbols = str(request.args.get("symbols", "")).strip()
    symbols = sorted({s.strip().upper() for s in rawSymbols.split(",") if s.strip()})

    if not symbols:
        return jsonify({"ok": False, "error": "symbols requerido"}), 400

    try:
        stats = fetchTradingviewStats(symbols)
    except HTTPError as error:
        return jsonify({"ok": False, "error": f"TradingView devolvió HTTP {error.code}"}), 503
    except URLError as error:
        return jsonify({"ok": False, "error": f"No se pudo conectar con TradingView: {motivoConexion(error, 'TradingView')}"}), 503

    return jsonify({"ok": True, "data": stats})


@marketBp.route("/api/market/fundamentales", methods=["GET"])
def getMarketFundamentales():
    """Fundamentales y técnico de cada activo, de la API que usa ese activo.

    Cada activo llega como `activo=proveedor|SIMBOLO` (repetible). El símbolo
    de TradingView viene ya resuelto por el frontend (`buildTVSymbol`).
    """
    activos = [tuple(valor.split("|", 1)) for valor in request.args.getlist("activo") if "|" in valor]
    if not activos:
        return jsonify({"ok": False, "error": "activo requerido (proveedor|SIMBOLO)"}), 400

    try:
        data = fundamentalesPorProveedor(activos)
    except ValueError as error:
        return jsonify({"ok": False, "error": str(error)}), 400

    return jsonify({"ok": True, "data": data})


@marketBp.route("/api/market/ficha", methods=["GET"])
def getMarketFicha():
    """Información de mercado de un activo (pestaña "Mercado" de su ficha).

    El ticker llega ya resuelto por el frontend (`buildTVSymbol`): aquí no se
    adivina ni se completa.
    """
    ticker = str(request.args.get("symbol", "")).strip().upper()
    if ":" not in ticker:
        return jsonify({"ok": False, "error": "symbol requerido con mercado (MERCADO:TICKER)"}), 400

    try:
        data = fichaMercado(ticker)
    except HTTPError as error:
        return jsonify({"ok": False, "error": f"TradingView devolvió HTTP {error.code}"}), 503
    except URLError as error:
        return jsonify({"ok": False, "error": f"No se pudo conectar con TradingView: {motivoConexion(error, 'TradingView')}"}), 503

    return jsonify({"ok": True, **data})


@marketBp.route("/api/market/noticias", methods=["GET"])
def getMarketNoticias():
    """Resultados trimestrales y titulares de los activos (página de Fundamentales).

    `?symbols=BME:SAN,NASDAQ:AAPL&lang=es[&refresh=1]` ->
    `{"ok": true, "lang", "data": {ticker: {resultados, noticias, errorResultados, errorNoticias}}}`.
    Los tickers llegan ya resueltos por el frontend (`buildTVSymbol`); los que
    no tienen forma de ticker se descartan. Un fallo de TradingView no es un
    error de la petición: cada parte lleva su propio mensaje.
    """
    try:
        simbolos = series_tradingview.normalizarSimbolos(str(request.args.get("symbols", "")).split(","))
    except series_tradingview.SimbolosInvalidos as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    simbolos = [s for s in simbolos if ":" in s]
    if not simbolos:
        return jsonify({"ok": False, "error": "symbols requerido con mercado (MERCADO:TICKER)"}), 400

    lang = fundamentales_activos.normalizarIdioma(request.args.get("lang"))
    if request.args.get("refresh") == "1":
        fundamentales_activos.vaciarCache()
    data = fundamentales_activos.fundamentalesDeActivos(simbolos, lang)
    return jsonify({"ok": True, "lang": lang, "data": data})


@marketBp.route("/api/market/macro", methods=["GET"])
def getMarketMacro():
    """Calendario económico: publicaciones macro de un intervalo de días.

    `?desde=2026-12-01&hasta=2026-12-07[&paises=US,EU][&refresh=1]` ->
    `{"ok": true, "paises": [...], "paisesDisponibles": [...], "eventos": [...]}`.
    Los eventos traen un día de margen a cada lado (ver
    `calendario_macro._limitesUtc`): la página filtra por su fecha local.
    """
    try:
        desde, hasta, paises = calendario_macro.normalizarPeticion(
            request.args.get("desde", ""), request.args.get("hasta", ""), request.args.get("paises")
        )
    except calendario_macro.PeticionMacroInvalida as error:
        return jsonify({"ok": False, "error": str(error)}), 400

    if request.args.get("refresh") == "1":
        calendario_macro.vaciarCache()
    try:
        eventos = calendario_macro.eventosMacro(desde, hasta, paises)
    except HTTPError as error:
        return jsonify({"ok": False, "error": f"TradingView devolvió HTTP {error.code}"}), 503
    except URLError as error:
        return jsonify({"ok": False, "error": f"No se pudo conectar con TradingView: {motivoConexion(error, 'TradingView')}"}), 503
    return jsonify({
        "ok": True,
        "paises": list(paises),
        "paisesDisponibles": list(calendario_macro.PAISES_DISPONIBLES),
        "eventos": eventos,
    })


@marketBp.route("/api/market/noticia", methods=["GET"])
def getMarketNoticia():
    """Resumen corto de una noticia: `?id=...&lang=es` -> `{"ok": true, "resumen"}`."""
    noticiaId = str(request.args.get("id", "")).strip()
    lang = fundamentales_activos.normalizarIdioma(request.args.get("lang"))
    try:
        resumen = fundamentales_activos.resumenNoticia(noticiaId, lang)
    except NoticiaInvalida as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    except HTTPError as error:
        return jsonify({"ok": False, "error": f"TradingView devolvió HTTP {error.code}"}), 503
    except URLError as error:
        return jsonify({"ok": False, "error": f"No se pudo conectar con TradingView: {motivoConexion(error, 'TradingView')}"}), 503
    return jsonify({"ok": True, "resumen": resumen})


@marketBp.route("/api/market/quote", methods=["GET"])
def getMarketQuote():
    symbol = str(request.args.get("symbol", "")).strip().upper()
    providerRaw = str(request.args.get("provider", "")).strip()

    if not symbol:
        return jsonify({"ok": False, "error": "symbol requerido"}), 400

    quote, error = fetchAssetQuote(symbol, providerRaw)

    if error:
        statusCode = 503 if "API key" in error or isTemporaryServiceError(error) else 400
        return jsonify({"ok": False, "error": error}), statusCode

    return jsonify({
        "ok":          True,
        "price":       quote.get("price"),
        # `price` va redondeado a 2 decimales: una memecoin (0,00000493) llegaría como 0,00.
        "currentPrice": (quote.get("marketData") or {}).get("currentPrice"),
        "change":      quote.get("change"),
        "currency":    quote.get("currency", "EUR"),
        "lastUpdated": quote.get("lastUpdated"),
    })


@marketBp.route("/api/market/series", methods=["GET"])
def getMarketSeries():
    """Velas de cierre de TradingView para la línea de las casillas del mapa.

    `?symbols=A,B&periodo=dia` -> `{"ok": true, "periodo", "series": {ticker: [[ts, cierre], ...]}}`.
    Los tickers sin velas no aparecen: el frontend usa para ellos los snapshots.
    """
    periodo = str(request.args.get("periodo", "dia")).strip().lower()
    rawSymbols = str(request.args.get("symbols", ""))
    try:
        simbolos = series_tradingview.normalizarSimbolos(rawSymbols.split(","))
        series = series_tradingview.seriesDeSimbolos(simbolos, periodo)
    except (series_tradingview.PeriodoInvalido, series_tradingview.SimbolosInvalidos) as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    return jsonify({"ok": True, "periodo": periodo, "series": series})


@marketBp.route("/api/market/velas", methods=["GET"])
def getMarketVelas():
    """Últimas velas diarias de un ticker, con la de hoy en curso, para la vista previa de los mapas.

    `?symbol=XETR:NVD` -> `{"ok": true, "simbolo", "divisa", "velas": [[ts, apertura, máximo, mínimo, cierre], ...]}`.
    La vista previa era el gráfico incrustado de TradingView, que en bolsas como
    Xetra solo da datos al cierre del día y se quedaba en la sesión anterior; el
    feed sí trae la vela de hoy. Sin velas responde `divisa: null` y `velas: []`.
    """
    try:
        simbolos = series_tradingview.normalizarSimbolos([str(request.args.get("symbol", ""))])
    except series_tradingview.SimbolosInvalidos as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    if not simbolos:
        return jsonify({"ok": False, "error": "Ticker no válido"}), 400
    simbolo = simbolos[0]
    desdeTs = int(time.time()) - VELAS_VISTA_PREVIA_DIAS * 86400
    velas = series_tradingview.velasDelGrafico(simbolo, "TODO", desdeTs=desdeTs)
    divisa, filas = velas if velas else (None, [])
    return jsonify({
        "ok": True,
        "simbolo": simbolo,
        "divisa": divisa,
        # El feed las da como [ts, cierre, máximo, mínimo, apertura]; se mandan en orden OHLC.
        "velas": [[f[0], f[4], f[2], f[3], f[1]] for f in filas if len(f) >= 5],
    })


@marketBp.route("/api/market/historico", methods=["GET"])
def getMarketHistorico():
    """Todas las velas diarias de un ticker con su divisa, para los estacionales de la ficha.

    `?symbol=BITSTAMP:BTCUSD` -> `{"ok": true, "simbolo", "divisa", "data": [[ts, cierre], ...]}`.
    Sin velas (ticker desconocido o feed caído) responde `divisa: null` y `data: []`:
    el frontend usa entonces el histórico propio del activo.
    """
    try:
        simbolos = series_tradingview.normalizarSimbolos([str(request.args.get("symbol", ""))])
    except series_tradingview.SimbolosInvalidos as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    if not simbolos:
        return jsonify({"ok": False, "error": "Ticker no válido"}), 400
    simbolo = simbolos[0]
    # «TODO» sin fecha de inicio pide el máximo de velas diarias que da el feed.
    velas = series_tradingview.velasDelGrafico(simbolo, "TODO")
    divisa, cierres = velas if velas else (None, [])
    return jsonify({
        "ok": True,
        "simbolo": simbolo,
        "divisa": divisa,
        "data": [[vela[0], vela[1]] for vela in cierres],
    })
