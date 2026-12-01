"""Calendario económico de la página de Fundamentales (proveedor, store y HTTP).

Nada sale a la red: el fetch se inyecta en el store y se sustituye con
monkeypatch en el proveedor y en la ruta.
"""

from datetime import UTC, date, datetime
from urllib.error import HTTPError, URLError

import pytest

from providers import tradingview_macro
from routes.market import marketBp
from stores import calendario_macro as cm


@pytest.fixture(autouse=True)
def _cacheLimpia():
    cm.vaciarCache()
    yield
    cm.vaciarCache()


def _evento(**extra):
    base = {
        "id": "1001",
        "title": "Inflation Rate YoY",
        "country": "es",
        "currency": "eur",
        "importance": 1,
        "date": "2026-12-01T08:00:00.000Z",
        "period": "Nov. 2026",
        "actual": 2.9,
        "forecast": 3.0,
        "previous": 3.1,
        "unit": "%",
        "scale": None,
        "source": "INE",
    }
    base.update(extra)
    return base


# ── Proveedor ───────────────────────────────────────────────────────────


def testFetchEventosNormalizaYOrdena(monkeypatch):
    pedidos = []
    items = [
        _evento(id="2", title="PMI", importance=-1, date="2026-12-02T09:00:00.000Z"),
        _evento(id="1", importance=1),
        _evento(id="3", title="Sin importancia conocida", importance=5),
        _evento(id="", title="Sin id"),
        _evento(id="4", title="Texto", actual="2,9", unit="<script>"),
        "basura",
    ]

    def fake(url, params=None, **kwargs):
        pedidos.append(params)
        return {"result": items}

    monkeypatch.setattr(tradingview_macro, "fetchJson", fake)
    desde = datetime(2026, 11, 30, tzinfo=UTC)
    hasta = datetime(2026, 12, 3, tzinfo=UTC)

    eventos = tradingview_macro.fetchEventos(desde, hasta, ["US", "ES"])

    assert pedidos[0]["from"] == "2026-11-30T00:00:00.000Z"
    assert pedidos[0]["countries"] == "US,ES"
    assert [e["id"] for e in eventos] == ["1", "4", "2"]
    primero = eventos[0]
    assert primero["pais"] == "ES" and primero["divisa"] == "EUR"
    # De -1..1 del servicio a 1..3 de la página.
    assert primero["importancia"] == 3
    assert eventos[2]["importancia"] == 1
    assert (primero["real"], primero["prevision"], primero["anterior"]) == (2.9, 3.0, 3.1)
    # Un texto donde va un número no se convierte, y una unidad rara se descarta.
    assert eventos[1]["real"] is None
    assert eventos[1]["unidad"] == ""


def testEnlacesDelEvento(monkeypatch):
    items = [
        _evento(id="1", ticker="ECONOMICS:USPSP", source_url="https://www.bea.gov"),
        _evento(id="2", ticker=None, source_url="http://www.ine.es/"),
        _evento(id="3", ticker="ECONOMICS:<script>", source_url="javascript:alert(1)"),
        _evento(id="4", ticker="NASDAQ:AAPL", source_url=""),
    ]
    monkeypatch.setattr(tradingview_macro, "fetchJson", lambda *a, **k: {"result": items})
    desde = datetime(2026, 11, 30, tzinfo=UTC)

    eventos = {e["id"]: e for e in tradingview_macro.fetchEventos(desde, desde, ["US"])}

    assert eventos["1"]["enlace"] == "https://www.tradingview.com/symbols/ECONOMICS-USPSP/"
    assert eventos["1"]["fuenteUrl"] == "https://www.bea.gov"
    assert eventos["2"]["enlace"] is None
    assert eventos["2"]["fuenteUrl"] == "http://www.ine.es/"
    # Ni tickers con caracteres raros ni enlaces que no sean http(s).
    assert eventos["3"]["enlace"] is None and eventos["3"]["fuenteUrl"] is None
    # Solo indicadores económicos: un ticker de acción no tiene página de indicador.
    assert eventos["4"]["enlace"] is None and eventos["4"]["fuenteUrl"] is None


# ── normalizarPeticion ──────────────────────────────────────────────────


def testSinPaisesSonTodosLosDisponibles():
    desde, hasta, paises = cm.normalizarPeticion("2026-12-01", "2026-12-07", None)
    assert (desde, hasta) == (date(2026, 12, 1), date(2026, 12, 7))
    assert paises == cm.PAISES_DISPONIBLES


def testPaisesEnMayusculasOrdenadosYSinRepetir():
    assert cm.normalizarPeticion("2026-12-01", "2026-12-01", "us, es,US")[2] == ("ES", "US")


@pytest.mark.parametrize(
    ("desde", "hasta", "paises"),
    [
        ("", "2026-12-01", ""),
        ("2026-12-01", "01-12-2026", ""),
        ("2026-12-07", "2026-12-01", ""),
        ("2026-12-01", "2027-01-01", ""),  # 32 días
        ("2026-12-01", "2026-12-02", "XX"),
        ("2026-12-01", "2026-12-02", "U$"),
    ],
)
def testPeticionesInvalidas(desde, hasta, paises):
    with pytest.raises(cm.PeticionMacroInvalida):
        cm.normalizarPeticion(desde, hasta, paises)


def testUnMesEntero():
    desde, hasta, _ = cm.normalizarPeticion("2026-12-01", "2026-12-31", "")
    assert (hasta - desde).days == 30


# ── eventosMacro ────────────────────────────────────────────────────────


class Reloj:
    def __init__(self):
        self.ahora = 1000.0

    def __call__(self):
        return self.ahora


def testPideConUnDiaDeMargenACadaLado():
    pedidos = []

    def fetch(inicio, fin, paises):
        pedidos.append((inicio, fin, paises))
        return []

    cm.eventosMacro(date(2026, 12, 1), date(2026, 12, 7), ("ES", "US"), fetch)

    inicio, fin, paises = pedidos[0]
    assert inicio == datetime(2026, 11, 30, tzinfo=UTC)
    assert fin == datetime(2026, 12, 9, tzinfo=UTC)
    assert paises == ["ES", "US"]


def testCacheHastaQueCaduca():
    reloj = Reloj()
    llamadas = []

    def fetch(inicio, fin, paises):
        llamadas.append(paises)
        return [{"id": str(len(llamadas))}]

    clave = (date(2026, 12, 1), date(2026, 12, 7), ("US",))
    assert cm.eventosMacro(*clave, fetch, reloj) == [{"id": "1"}]
    assert cm.eventosMacro(*clave, fetch, reloj) == [{"id": "1"}]
    # Otros países son otra consulta.
    cm.eventosMacro(clave[0], clave[1], ("ES",), fetch, reloj)
    assert len(llamadas) == 2

    reloj.ahora += cm.CACHE_TTL_SEGUNDOS + 1
    assert cm.eventosMacro(*clave, fetch, reloj) == [{"id": "3"}]


def testUnFalloNoSeCachea():
    estado = {"fallar": True, "llamadas": 0}

    def fetch(inicio, fin, paises):
        estado["llamadas"] += 1
        if estado["fallar"]:
            raise URLError("sin red")
        return []

    clave = (date(2026, 12, 1), date(2026, 12, 1), ("US",))
    with pytest.raises(URLError):
        cm.eventosMacro(*clave, fetch)
    estado["fallar"] = False
    assert cm.eventosMacro(*clave, fetch) == []
    assert estado["llamadas"] == 2


# ── HTTP ────────────────────────────────────────────────────────────────


def _cliente(clienteAutenticado):
    client, _cabeceras, _app = clienteAutenticado(marketBp)
    return client


def testMacroDevuelveEventosYPaises(clienteAutenticado, monkeypatch):
    llamadas = []

    def fake(desde, hasta, paises):
        llamadas.append((desde, hasta, paises))
        return [{"id": "1", "titulo": "CPI"}]

    monkeypatch.setattr(cm, "eventosMacro", fake)
    client = _cliente(clienteAutenticado)

    datos = client.get("/api/market/macro?desde=2026-12-01&hasta=2026-12-07&paises=us,es").get_json()

    assert datos["ok"] is True
    assert datos["eventos"] == [{"id": "1", "titulo": "CPI"}]
    assert datos["paises"] == ["ES", "US"]
    assert datos["paisesDisponibles"] == list(cm.PAISES_DISPONIBLES)
    assert llamadas == [(date(2026, 12, 1), date(2026, 12, 7), ("ES", "US"))]


def testMacroPeticionInvalidaEs400(clienteAutenticado):
    client = _cliente(clienteAutenticado)
    assert client.get("/api/market/macro").status_code == 400
    assert client.get("/api/market/macro?desde=2026-12-01&hasta=2026-12-02&paises=ZZ").status_code == 400


def testMacroRefreshVaciaLaCache(clienteAutenticado, monkeypatch):
    vaciados = []
    monkeypatch.setattr(cm, "vaciarCache", lambda: vaciados.append(True))
    monkeypatch.setattr(cm, "eventosMacro", lambda *a: [])
    client = _cliente(clienteAutenticado)

    client.get("/api/market/macro?desde=2026-12-01&hasta=2026-12-02")
    client.get("/api/market/macro?desde=2026-12-01&hasta=2026-12-02&refresh=1")

    assert vaciados == [True]


@pytest.mark.parametrize("error", [URLError("sin red"), HTTPError("u", 502, "Bad", {}, None)])
def testMacroErrorDeRedEs503(clienteAutenticado, monkeypatch, error):
    def fake(*a):
        raise error

    monkeypatch.setattr(cm, "eventosMacro", fake)
    client = _cliente(clienteAutenticado)

    respuesta = client.get("/api/market/macro?desde=2026-12-01&hasta=2026-12-02")

    assert respuesta.status_code == 503
    assert respuesta.get_json()["ok"] is False
