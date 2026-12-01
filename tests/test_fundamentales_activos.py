"""Noticias y resultados de la página de Fundamentales (store, proveedor y HTTP).

Nada sale a la red: los fetch se inyectan en el store y se sustituyen con
monkeypatch en la ruta y en el proveedor.
"""

from urllib.error import HTTPError, URLError

import pytest

from providers import tradingview_noticias
from routes.market import marketBp
from stores import fundamentales_activos as fa

FILA_SAN = {
    "close": 10.9,
    "currency": "EUR",
    "fundamental_currency_code": "USD",
    "earnings_release_date": 1793167740,
    "earnings_per_share_fq": 0.28,
    "earnings_per_share_forecast_fq": 0.26,
    "eps_surprise_percent_fq": 7.7,
    "revenue_fq": 18e9,
    "revenue_forecast_fq": 18.3e9,
    "revenue_surprise_percent_fq": -1.4,
    "earnings_release_next_date": 1801656000,
    "earnings_per_share_forecast_next_fq": 0.27,
    "revenue_forecast_next_fq": 18.3e9,
    "total_revenue_yoy_growth_ttm": 14.6,
    "net_income_yoy_growth_ttm": 18.9,
    "price_target_average": 15.1,
    "price_target_high": 17.5,
    "price_target_low": 13.1,
    "dividend_ex_date_recent": 1793275140,
    "dividend_payment_date_recent": 1793620740,
    "dividend_amount_recent": 0.115,
    "dividend_ex_date_upcoming": None,
    "dividend_payment_date_upcoming": None,
    "dividend_amount_upcoming": None,
}
FILA_CRIPTO = {"close": 90000, "currency": "USDT", **{c: None for c in FILA_SAN if c not in ("close", "currency")}}


@pytest.fixture(autouse=True)
def _cacheLimpia():
    fa.vaciarCache()
    yield
    fa.vaciarCache()


class Reloj:
    def __init__(self):
        self.ahora = 1000.0

    def __call__(self):
        return self.ahora


# ── normalizarIdioma / normalizarResultados ─────────────────────────────


@pytest.mark.parametrize(
    ("entrada", "esperado"),
    [("es", "es"), ("en-GB", "en"), ("EN", "en"), ("", "es"), (None, "es"), ("1x", "es"), ("e", "es")],
)
def testNormalizarIdioma(entrada, esperado):
    assert fa.normalizarIdioma(entrada) == esperado


def testNormalizarResultadosAgrupaPorBloques():
    resultados = fa.normalizarResultados(FILA_SAN)

    assert resultados["divisa"] == "EUR"
    assert resultados["divisaCifras"] == "USD"
    assert resultados["ultimo"]["bpaReal"] == 0.28
    assert resultados["ultimo"]["ventasSorpresaPct"] == -1.4
    assert resultados["proximo"]["fecha"] == 1801656000
    assert resultados["crecimiento"]["beneficioInteranualPct"] == 18.9
    assert resultados["objetivo"] == {"medio": 15.1, "alto": 17.5, "bajo": 13.1}
    # Sin dividendo próximo anunciado, esos campos llegan a None y el último se conserva.
    assert resultados["dividendos"] == {
        "exUltimo": 1793275140,
        "pagoUltimo": 1793620740,
        "importeUltimo": 0.115,
        "exProximo": None,
        "pagoProximo": None,
        "importeProximo": None,
    }


def testUnActivoSoloConDividendosNoEsNone():
    # Un ETF de distribución no presenta resultados pero sí reparte.
    resultados = fa.normalizarResultados({"currency": "USD", "dividend_ex_date_recent": 1789732740})
    assert resultados["dividendos"]["exUltimo"] == 1789732740
    assert resultados["ultimo"] is None


def testSinNingunDatoEsNone():
    assert fa.normalizarResultados(FILA_CRIPTO) is None
    assert fa.normalizarResultados(None) is None
    assert fa.normalizarResultados({}) is None


def testBloqueSinDatosEsNoneYElRestoSeConserva():
    fila = {"currency": "USD", "price_target_average": 100}
    resultados = fa.normalizarResultados(fila)

    assert resultados["ultimo"] is None
    assert resultados["objetivo"]["medio"] == 100
    # Sin divisa de los estados financieros se usa la de cotización.
    assert resultados["divisaCifras"] == "USD"


def testValoresNoNumericosSeDescartan():
    resultados = fa.normalizarResultados({"earnings_per_share_fq": "2,1", "price_target_average": True})
    assert resultados is None


# ── fundamentalesDeActivos ──────────────────────────────────────────────


def _titular(n):
    return {"id": f"tv:{n}:0", "titulo": f"Titular {n}", "fuente": "TV", "publicado": n, "url": None, "urgente": False}


def testJuntaResultadosYNoticiasPorTicker():
    pedidosNoticias = []

    def fetchTitulares(ticker, lang, limite):
        pedidosNoticias.append((ticker, lang, limite))
        return [_titular(1)]

    datos = fa.fundamentalesDeActivos(
        ["BME:SAN", "BINANCE:BTCUSDT"],
        "es",
        fetchResultados=lambda tickers: {"BME:SAN": FILA_SAN, "BINANCE:BTCUSDT": FILA_CRIPTO},
        fetchTitulares=fetchTitulares,
    )

    assert datos["BME:SAN"]["resultados"]["ultimo"]["bpaReal"] == 0.28
    assert datos["BINANCE:BTCUSDT"]["resultados"] is None
    assert datos["BINANCE:BTCUSDT"]["errorResultados"] is None
    assert datos["BME:SAN"]["noticias"][0]["titulo"] == "Titular 1"
    assert sorted(pedidosNoticias) == [
        ("BINANCE:BTCUSDT", "es", fa.TITULARES_POR_ACTIVO),
        ("BME:SAN", "es", fa.TITULARES_POR_ACTIVO),
    ]


def testCacheEvitaRepetirPeticionesHastaQueCaduca():
    reloj = Reloj()
    llamadas = {"resultados": 0, "noticias": 0}

    def fetchResultados(tickers):
        llamadas["resultados"] += 1
        return {"BME:SAN": FILA_SAN}

    def fetchTitulares(ticker, lang, limite):
        llamadas["noticias"] += 1
        return []

    for _ in range(2):
        fa.fundamentalesDeActivos(["BME:SAN"], "es", fetchResultados, fetchTitulares, clock=reloj)
    assert llamadas == {"resultados": 1, "noticias": 1}

    # Otro idioma son otros titulares; los resultados no dependen del idioma.
    fa.fundamentalesDeActivos(["BME:SAN"], "en", fetchResultados, fetchTitulares, clock=reloj)
    assert llamadas == {"resultados": 1, "noticias": 2}

    reloj.ahora += fa.CACHE_TTL_SEGUNDOS + 1
    fa.fundamentalesDeActivos(["BME:SAN"], "es", fetchResultados, fetchTitulares, clock=reloj)
    assert llamadas == {"resultados": 2, "noticias": 3}


def testSinResultadosTambienSeCachea():
    llamadas = []

    def fetchResultados(tickers):
        llamadas.append(tickers)
        return {}

    for _ in range(2):
        fa.fundamentalesDeActivos(["TVC:SPX"], "es", fetchResultados, lambda *a: [])
    assert len(llamadas) == 1


def testSoloSePidenLosResultadosQueNoEstanEnCache():
    llamadas = []

    def fetchResultados(tickers):
        llamadas.append(list(tickers))
        return dict.fromkeys(tickers, FILA_SAN)

    fa.fundamentalesDeActivos(["BME:SAN"], "es", fetchResultados, lambda *a: [])
    fa.fundamentalesDeActivos(["BME:SAN", "XETR:SAP"], "es", fetchResultados, lambda *a: [])

    assert llamadas == [["BME:SAN"], ["XETR:SAP"]]


def testFalloDelScannerNoTumbaLasNoticias():
    def fetchResultados(tickers):
        raise URLError("sin red")

    datos = fa.fundamentalesDeActivos(["BME:SAN"], "es", fetchResultados, lambda *a: [_titular(1)])

    assert datos["BME:SAN"]["resultados"] is None
    assert "TradingView" in datos["BME:SAN"]["errorResultados"]
    assert len(datos["BME:SAN"]["noticias"]) == 1


def testFalloDeNoticiasDeUnTickerNoAfectaAlResto():
    def fetchTitulares(ticker, lang, limite):
        if ticker == "BME:SAN":
            raise HTTPError("u", 429, "Too Many", {}, None)
        return [_titular(2)]

    datos = fa.fundamentalesDeActivos(["BME:SAN", "XETR:SAP"], "es", lambda t: {}, fetchTitulares)

    assert datos["BME:SAN"]["noticias"] == []
    assert "HTTP 429" in datos["BME:SAN"]["errorNoticias"]
    assert datos["XETR:SAP"]["noticias"][0]["titulo"] == "Titular 2"
    assert datos["XETR:SAP"]["errorNoticias"] is None


def testErrorDeNoticiasNoSeCachea():
    estado = {"fallar": True, "llamadas": 0}

    def fetchTitulares(ticker, lang, limite):
        estado["llamadas"] += 1
        if estado["fallar"]:
            raise URLError("sin red")
        return [_titular(1)]

    fa.fundamentalesDeActivos(["BME:SAN"], "es", lambda t: {}, fetchTitulares)
    estado["fallar"] = False
    datos = fa.fundamentalesDeActivos(["BME:SAN"], "es", lambda t: {}, fetchTitulares)

    assert estado["llamadas"] == 2
    assert len(datos["BME:SAN"]["noticias"]) == 1


def testResumenSeCachea():
    llamadas = []

    def fetchResumen(noticiaId, lang):
        llamadas.append((noticiaId, lang))
        return "Resumen"

    assert fa.resumenNoticia("tv:1:0", "es", fetchResumen) == "Resumen"
    assert fa.resumenNoticia("tv:1:0", "es", fetchResumen) == "Resumen"
    assert llamadas == [("tv:1:0", "es")]


# ── Proveedor de noticias ───────────────────────────────────────────────


def testFetchTitularesNormalizaYLimita(monkeypatch):
    items = [
        {"id": "reuters:a:0", "title": " Uno ", "source": "Reuters", "published": 10, "urgency": 1,
         "storyPath": "/news/reuters:a:0/"},
        {"id": "tv:b:0", "title": "", "published": 9},  # sin título: fuera
        {"id": "x y", "title": "Id raro", "published": 8},  # id no válido: fuera
        {"id": "tv:c:0", "title": "Dos", "provider": "tradingview", "published": "7",
         "storyPath": "javascript:alert(1)"},
        {"id": "tv:d:0", "title": "Tres", "published": 6},
    ]
    pedidos = []

    def fake(url, params=None, **kwargs):
        pedidos.append(params)
        return {"items": items}

    monkeypatch.setattr(tradingview_noticias, "fetchJson", fake)

    titulares = tradingview_noticias.fetchTitulares("BME:SAN", "es", 2)

    assert pedidos[0]["symbol"] == "BME:SAN" and pedidos[0]["lang"] == "es"
    assert [t["titulo"] for t in titulares] == ["Uno", "Dos"]
    assert titulares[0]["url"] == "https://www.tradingview.com/news/reuters:a:0/"
    assert titulares[0]["urgente"] is True
    # Una ruta que no es de noticias no se convierte en enlace.
    assert titulares[1]["url"] is None
    assert titulares[1]["fuente"] == "tradingview"
    assert titulares[1]["publicado"] is None


def testFetchResumenRechazaIdsNoValidos(monkeypatch):
    monkeypatch.setattr(tradingview_noticias, "fetchJson", lambda *a, **k: pytest.fail("no debe pedir nada"))

    for noticiaId in ("", "a/b", "../x", "x" * 201):
        with pytest.raises(tradingview_noticias.NoticiaInvalida):
            tradingview_noticias.fetchResumen(noticiaId, "es")


def testFetchResumenDevuelveLaDescripcionCorta(monkeypatch):
    monkeypatch.setattr(tradingview_noticias, "fetchJson", lambda *a, **k: {"shortDescription": " Texto "})
    assert tradingview_noticias.fetchResumen("tv:1:0", "es") == "Texto"

    monkeypatch.setattr(tradingview_noticias, "fetchJson", lambda *a, **k: {})
    assert tradingview_noticias.fetchResumen("tv:1:0", "es") == ""


# ── HTTP ────────────────────────────────────────────────────────────────


def _cliente(clienteAutenticado):
    client, _cabeceras, _app = clienteAutenticado(marketBp)
    return client


def testNoticiasSinSymbolsEs400(clienteAutenticado):
    client = _cliente(clienteAutenticado)

    assert client.get("/api/market/noticias").status_code == 400
    # Sin mercado no es un ticker de TradingView.
    assert client.get("/api/market/noticias?symbols=AAPL").status_code == 400


def testNoticiasPasaTickersEIdioma(clienteAutenticado, monkeypatch):
    llamadas = []

    def fake(tickers, lang):
        llamadas.append((tickers, lang))
        return {t: {"resultados": None, "noticias": [], "errorResultados": None, "errorNoticias": None} for t in tickers}

    monkeypatch.setattr(fa, "fundamentalesDeActivos", fake)
    client = _cliente(clienteAutenticado)

    respuesta = client.get("/api/market/noticias?symbols=bme:san,BME:SAN,AAPL,nasdaq:aapl&lang=en-US")

    assert respuesta.status_code == 200
    datos = respuesta.get_json()
    assert datos["ok"] is True and datos["lang"] == "en"
    assert llamadas == [(["BME:SAN", "NASDAQ:AAPL"], "en")]


def testNoticiasRefreshVaciaLaCache(clienteAutenticado, monkeypatch):
    vaciados = []
    monkeypatch.setattr(fa, "vaciarCache", lambda: vaciados.append(True))
    monkeypatch.setattr(fa, "fundamentalesDeActivos", lambda tickers, lang: {})
    client = _cliente(clienteAutenticado)

    client.get("/api/market/noticias?symbols=BME:SAN")
    client.get("/api/market/noticias?symbols=BME:SAN&refresh=1")

    assert vaciados == [True]


def testNoticiaDevuelveResumen(clienteAutenticado, monkeypatch):
    monkeypatch.setattr(fa, "resumenNoticia", lambda noticiaId, lang: f"{noticiaId}|{lang}")
    client = _cliente(clienteAutenticado)

    datos = client.get("/api/market/noticia?id=tv:1:0&lang=es").get_json()

    assert datos == {"ok": True, "resumen": "tv:1:0|es"}


def testNoticiaIdNoValidoEs400(clienteAutenticado):
    client = _cliente(clienteAutenticado)
    assert client.get("/api/market/noticia?id=../etc").status_code == 400


def testNoticiaErrorDeRedEs503(clienteAutenticado, monkeypatch):
    def fake(noticiaId, lang):
        raise URLError("sin red")

    monkeypatch.setattr(fa, "resumenNoticia", fake)
    client = _cliente(clienteAutenticado)

    respuesta = client.get("/api/market/noticia?id=tv:1:0")

    assert respuesta.status_code == 503
    assert respuesta.get_json()["ok"] is False
