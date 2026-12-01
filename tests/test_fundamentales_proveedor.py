"""Fundamentales de cada activo desde su propio proveedor (stores.fundamentales_proveedor).

Nada sale a la red: el scanner, el feed y Yahoo se sustituyen por dobles.
"""

from datetime import UTC, datetime
from urllib.error import URLError

import pytest

from routes import market as marketRoute
from routes.market import marketBp
from stores import fundamentales_proveedor as fundamentales

DIA = 86400
INICIO = int(datetime(2024, 1, 1, tzinfo=UTC).timestamp())


def _velasOhlc(n: int = 300) -> list[tuple[int, float, float, float, float]]:
    return [(INICIO + i * DIA, 100.0 + i, 101.0 + i, 99.0 + i, 100.5 + i) for i in range(n)]


def _barrasFeed(n: int = 300) -> list[tuple[int, float, float, float, float]]:
    """Formato del feed: (ts, cierre, máximo, mínimo, apertura)."""
    return [(ts, cierre, alto, bajo, apertura) for ts, apertura, alto, bajo, cierre in _velasOhlc(n)]


@pytest.fixture
def scanner(monkeypatch):
    datos = {}
    monkeypatch.setattr(fundamentales.tradingview_client, "fetchStats", lambda simbolos, timeout=None: datos)
    return datos


@pytest.fixture
def feed(monkeypatch):
    series = {}
    llamadas = []

    def falso(simbolos, resolucion, velas, timeout=None):
        llamadas.append(list(simbolos))
        return {s: series[s] for s in simbolos if s in series}

    monkeypatch.setattr(fundamentales.tradingview_feed, "fetchSeriesWithCurrency", falso)
    return series, llamadas


def testAgrupaPorProveedorSinRepetidosYConTradingviewPorDefecto():
    grupos = fundamentales.agruparPorProveedor(
        [("", "xetr:apc"), ("tradingview", "XETR:APC"), ("Yahoo", "aeme.pa"), ("raro", "X:Y"), ("yahoo", " ")]
    )

    assert grupos == {"tradingview": ["XETR:APC", "X:Y"], "yahoo": ["AEME.PA"]}


def testTradingviewUsaElScannerSiTieneElTicker(scanner, feed):
    scanner["XETR:APC"] = {"Recommend.All": 0.4, "sector": "Technology"}

    datos = fundamentales.fundamentalesPorProveedor([("tradingview", "XETR:APC")], timeout=1)

    resultado = datos["tradingview|XETR:APC"]
    assert resultado["stats"]["sector"] == "Technology"
    assert resultado["calculado"] is False
    assert resultado["proveedor"] == "TradingView"
    assert feed[1] == []  # no hace falta el feed


def testTradingviewCalculaElTecnicoConVelasSiElScannerNoTieneElTicker(scanner, feed):
    series, llamadas = feed
    series["OANDA:XAUEUR"] = ("EUR", _barrasFeed())

    datos = fundamentales.fundamentalesPorProveedor([("tradingview", "OANDA:XAUEUR")], timeout=1)

    resultado = datos["tradingview|OANDA:XAUEUR"]
    assert resultado["calculado"] is True
    assert resultado["stats"]["close"] == pytest.approx(_velasOhlc()[-1][4])
    assert resultado["stats"]["Recommend.All"] is not None
    assert llamadas == [["OANDA:XAUEUR"]]


def testTradingviewSinScannerNiVelasDiceQueNoHayDatos(scanner, feed):
    datos = fundamentales.fundamentalesPorProveedor([("tradingview", "NADA:NADA")], timeout=1)

    resultado = datos["tradingview|NADA:NADA"]
    assert resultado["stats"] is None
    assert "TradingView" in resultado["motivo"]


def testCaidaDelScannerSigueConElFeed(monkeypatch, feed):
    def caido(simbolos, timeout=None):
        raise URLError("sin red")

    monkeypatch.setattr(fundamentales.tradingview_client, "fetchStats", caido)
    feed[0]["XETR:APC"] = ("EUR", _barrasFeed())

    datos = fundamentales.fundamentalesPorProveedor([("tradingview", "XETR:APC")], timeout=1)

    assert datos["tradingview|XETR:APC"]["calculado"] is True


def testPocasVelasNoDanTecnico(scanner, feed):
    feed[0]["X:Y"] = ("EUR", _barrasFeed(10))

    datos = fundamentales.fundamentalesPorProveedor([("tradingview", "X:Y")], timeout=1)

    assert datos["tradingview|X:Y"]["stats"] is None
    assert "velas" in datos["tradingview|X:Y"]["motivo"]


def testYahooCalculaElTecnicoConSusVelas(monkeypatch):
    pedidos = []

    def velas(simbolo, desde, hasta, timeout=None):
        pedidos.append(simbolo)
        return _velasOhlc(), None

    monkeypatch.setattr(fundamentales.yahoo_finance_client, "fetchOhlcSeries", velas)

    datos = fundamentales.fundamentalesPorProveedor([("yahoo", "AEME.PA")], timeout=1)

    resultado = datos["yahoo|AEME.PA"]
    assert resultado["calculado"] is True
    assert resultado["proveedor"] == "Yahoo Finance"
    assert resultado["stats"]["RSI"] is not None
    assert pedidos == ["AEME.PA"]


def testYahooConErrorDevuelveElMotivo(monkeypatch):
    monkeypatch.setattr(
        fundamentales.yahoo_finance_client,
        "fetchOhlcSeries",
        lambda *args, **kwargs: ([], "Yahoo Finance devolvió HTTP 404"),
    )

    datos = fundamentales.fundamentalesPorProveedor([("yahoo", "NOEXISTE")], timeout=1)

    assert datos["yahoo|NOEXISTE"]["stats"] is None
    assert datos["yahoo|NOEXISTE"]["motivo"] == "Yahoo Finance devolvió HTTP 404"


@pytest.mark.parametrize(
    ("proveedor", "nombre"), [("finnhub", "Finnhub"), ("eodhd", "EODHD"), ("alphavantage", "Alpha Vantage")]
)
def testProveedorSinEstosDatosLoDice(proveedor, nombre):
    datos = fundamentales.fundamentalesPorProveedor([(proveedor, "AAPL")], timeout=1, recolectores={})

    resultado = datos[f"{proveedor}|AAPL"]
    assert resultado["stats"] is None
    assert resultado["proveedor"] == nombre
    assert resultado["motivo"] == f"{nombre} no ofrece estos datos"


def testRecolectorQueOlvidaUnTickerNoDejaHueco():
    datos = fundamentales.fundamentalesPorProveedor(
        [("yahoo", "A"), ("yahoo", "B")], timeout=1, recolectores={"yahoo": lambda simbolos, plazo: {}}
    )

    assert set(datos) == {"yahoo|A", "yahoo|B"}
    assert all(resultado["stats"] is None for resultado in datos.values())


def testDemasiadosActivosEsError():
    activos = [("finnhub", f"T{i}") for i in range(fundamentales.MAX_ACTIVOS + 1)]

    with pytest.raises(ValueError):
        fundamentales.fundamentalesPorProveedor(activos, timeout=1, recolectores={})


# ── HTTP ──────────────────────────────────────────────────────────────────


def _cliente(clienteAutenticado):
    client, _cabeceras, _app = clienteAutenticado(marketBp)
    return client


def testRutaSinActivosEsErrorDeCliente(clienteAutenticado):
    respuesta = _cliente(clienteAutenticado).get("/api/market/fundamentales?activo=sinbarra")

    assert respuesta.status_code == 400
    assert respuesta.get_json()["ok"] is False


def testRutaPasaLosParesAlServicio(clienteAutenticado, monkeypatch):
    recibidos = []

    def falso(activos):
        recibidos.extend(activos)
        return {"yahoo|AEME.PA": {"stats": None}}

    monkeypatch.setattr(marketRoute, "fundamentalesPorProveedor", falso)

    respuesta = _cliente(clienteAutenticado).get(
        "/api/market/fundamentales?activo=tradingview%7COANDA:XAUEUR&activo=yahoo%7CAEME.PA"
    )

    assert respuesta.status_code == 200
    assert respuesta.get_json()["data"] == {"yahoo|AEME.PA": {"stats": None}}
    assert recibidos == [("tradingview", "OANDA:XAUEUR"), ("yahoo", "AEME.PA")]


def testRutaConDemasiadosActivosEs400(clienteAutenticado, monkeypatch):
    def falso(activos):
        raise ValueError("Como mucho 120 activos por petición")

    monkeypatch.setattr(marketRoute, "fundamentalesPorProveedor", falso)

    respuesta = _cliente(clienteAutenticado).get("/api/market/fundamentales?activo=yahoo%7CA")

    assert respuesta.status_code == 400


# ── Capitalización de criptos ─────────────────────────────────────────────


def testParCriptoRecibeLaCapitalizacionYCategoriasDeSuMoneda(scanner, feed, monkeypatch):
    scanner["BITVAVO:BTCEUR"] = {"base_currency": "BTC", "market_cap_basic": None}
    scanner["BITVAVO:NUEVAEUR"] = {"base_currency": "NUEVA", "market_cap_basic": None}
    scanner["XETR:APC"] = {"market_cap_basic": 5e12}
    pedidas = []

    def monedas(bases, timeout=None):
        pedidas.append(sorted(bases))
        return {
            "BTC": {"cap": 1.2e12, "currency": "USD", "categories": ["cryptocurrencies", "layer-1"]},
            "NUEVA": {"cap": None, "currency": "USD", "categories": []},
        }

    monkeypatch.setattr(fundamentales.tradingview_client, "fetchCoinData", monedas)

    datos = fundamentales.fundamentalesPorProveedor(
        [("tradingview", "BITVAVO:BTCEUR"), ("tradingview", "BITVAVO:NUEVAEUR"), ("tradingview", "XETR:APC")],
        timeout=1,
    )

    btc = datos["tradingview|BITVAVO:BTCEUR"]["stats"]
    assert btc["market_cap_calc"] == 1.2e12
    assert btc["market_cap_currency"] == "USD"
    assert btc["crypto_categories"] == ["cryptocurrencies", "layer-1"]
    assert "market_cap_calc" not in datos["tradingview|BITVAVO:NUEVAEUR"]["stats"]
    assert "market_cap_calc" not in datos["tradingview|XETR:APC"]["stats"]
    assert pedidas == [["BTC", "NUEVA"]]  # una sola petición, solo de las criptos


def testCaidaDelScreenerDeMonedasNoTumbaLaTabla(scanner, feed, monkeypatch):
    scanner["BITVAVO:BTCEUR"] = {"base_currency": "BTC", "market_cap_basic": None, "RSI": 40}

    def caido(bases, timeout=None):
        raise URLError("sin red")

    monkeypatch.setattr(fundamentales.tradingview_client, "fetchCoinData", caido)

    datos = fundamentales.fundamentalesPorProveedor([("tradingview", "BITVAVO:BTCEUR")], timeout=1)

    assert datos["tradingview|BITVAVO:BTCEUR"]["stats"]["RSI"] == 40
    assert "market_cap_calc" not in datos["tradingview|BITVAVO:BTCEUR"]["stats"]
