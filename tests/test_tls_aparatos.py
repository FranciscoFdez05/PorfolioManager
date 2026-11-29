"""Aparatos que entran por el puerto HTTPS.

Lo que más importa aquí es **de quién se fía el registro**: las cabeceras con
los datos del handshake solo valen si las ha puesto nuestro Caddy, y sin proxy
delante cualquiera las podría inventar. Después, que el fichero no crezca sin
fin ni se escriba en cada petición.
"""

import json

import pytest

from core import settings, tls, tls_aparatos

UA_IPHONE = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
)
UA_EDGE = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
)
UA_ANDROID = (
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Mobile Safari/537.36"
)
CABECERAS_HANDSHAKE = {
    "X-Tls-Version": "tls1.3",
    "X-Tls-Cipher": "TLS_AES_128_GCM_SHA256",
    "X-Tls-Server-Name": "portfolio.casa",
    "X-Tls-Proto": "h2",
}


@pytest.fixture(autouse=True)
def ficheroAislado(tmp_path, monkeypatch):
    """Saca `data/tls/` del repositorio y empieza cada test sin memoria."""
    destino = tmp_path / "tls"
    monkeypatch.setattr(tls, "TLS_DIR", destino, raising=False)
    monkeypatch.setattr(tls, "ESTADO_FILE", destino / "estado.json", raising=False)
    monkeypatch.setattr(tls_aparatos, "APARATOS_FILE", destino / "aparatos.json")
    monkeypatch.setattr(tls_aparatos, "LOCK_FILE", destino / "aparatos.lock")
    tls_aparatos._vistos.clear()
    yield destino
    tls_aparatos._vistos.clear()


def _datos(ip="192.168.1.20", userAgent=UA_IPHONE, conSesion=False, cabeceras=None, fiarse=True):
    return tls_aparatos.datosDePeticion(
        ip, userAgent, cabeceras if cabeceras is not None else CABECERAS_HANDSHAKE, conSesion,
        fiarseDelProxy=fiarse,
    )


# ── Caddyfile ─────────────────────────────────────────────────────────────────

def testElSitioCifradoPasaLosDatosDelHandshake():
    conf = tls.construirCaddyfile(True, ["casa"])
    sitioTls = conf.split(f"https://casa:{tls.PUERTO_HTTPS}", 1)[1]

    for cabecera, marcador in tls.CABECERAS_TLS.values():
        assert f"header_up {cabecera} {{{marcador}}}" in sitioTls


def testElPuertoEnClaroNoLlevaDatosDeTls():
    conf = tls.construirCaddyfile(True, ["casa"])
    sitioHttp = conf.split(f"http://:{settings.puerto()}", 1)[1].split("https://", 1)[0]

    assert "header_up" not in sitioHttp


@pytest.mark.parametrize("activado, preparando", [(False, False), (False, True)])
def testSinHttpsActivoNoHayCabecerasDeTls(activado, preparando):
    assert "header_up" not in tls.construirCaddyfile(activado, ["casa"], preparando)


def testLasLlavesDelCaddyfileQuedanEquilibradas():
    """Un `{` de más en el bloque nuevo y Caddy rechazaría toda la configuración."""
    conf = tls.construirCaddyfile(True, ["casa", "192.168.1.50"])
    sinMarcadores = conf
    for _cabecera, marcador in tls.CABECERAS_TLS.values():
        sinMarcadores = sinMarcadores.replace(f"{{{marcador}}}", "")

    assert sinMarcadores.count("{") == sinMarcadores.count("}")


# ── User-Agent ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("userAgent, sistema, navegador", [
    (UA_IPHONE, "iPhone", "Safari"),
    (UA_EDGE, "Windows", "Edge"),
    (UA_ANDROID, "Android", "Chrome"),
    ("Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0", "macOS", "Firefox"),
    ("curl/8.5.0", None, "curl"),
    ("", None, None),
])
def testSeReconoceElSistemaYElNavegador(userAgent, sistema, navegador):
    assert tls_aparatos.describirUserAgent(userAgent) == {"sistema": sistema, "navegador": navegador}


def testUnMozillaDesconocidoNoSeLlamaMozilla():
    assert tls_aparatos.describirUserAgent("Mozilla/5.0 (X11)")["navegador"] is None


# ── Datos de una petición ─────────────────────────────────────────────────────

def testSeApuntanLosDatosDelHandshake():
    datos = _datos(conSesion=True)

    assert datos["ip"] == "192.168.1.20"
    assert datos["sistema"] == "iPhone"
    assert datos["versionTls"] == "tls1.3"
    assert datos["cifrado"] == "TLS_AES_128_GCM_SHA256"
    assert datos["sni"] == "portfolio.casa"
    assert datos["alpn"] == "h2"
    assert datos["conSesion"] is True


def testSinProxyPropioNoSeCreenLasCabeceras():
    """Con el HTTPS de .env el proxy es ajeno: las X-Tls-* las podría mandar el cliente."""
    datos = _datos(fiarse=False)

    assert datos["versionTls"] is None and datos["sni"] is None
    assert datos["ip"] == "192.168.1.20"


def testUnaCabeceraEnormeSeRecorta():
    datos = _datos(userAgent="x" * 5000, cabeceras={"X-Tls-Server-Name": "a" * 5000})

    assert len(datos["userAgent"]) == tls_aparatos.MAX_CAMPO
    assert len(datos["sni"]) == tls_aparatos.MAX_CAMPO


def testElMismoAparatoTieneSiempreLaMismaClave():
    assert _datos()["id"] == _datos(conSesion=True)["id"]
    assert _datos()["id"] != _datos(ip="192.168.1.21")["id"]
    assert _datos()["id"] != _datos(userAgent=UA_EDGE)["id"]


def testLaSesionSeRecuerdaAunqueLaUltimaPeticionNoLaTraiga():
    primera = tls_aparatos.fusionar(None, _datos(conSesion=True), "2026-11-28T10:00:00+00:00")
    segunda = tls_aparatos.fusionar(primera, _datos(conSesion=False), "2026-11-28T11:00:00+00:00")

    assert segunda["conSesion"] is True
    assert segunda["primeraVez"] == "2026-11-28T10:00:00+00:00"
    assert segunda["ultimaVez"] == "2026-11-28T11:00:00+00:00"


def testAlPasarDelTopeSeOlvidanLosQueHaceMasQueNoSeVen():
    aparatos = {f"a{i}": {"ultimaVez": f"2026-11-{i + 1:02d}T00:00:00+00:00"} for i in range(5)}

    podados = tls_aparatos.podar(aparatos, maximo=3)

    assert sorted(podados) == ["a2", "a3", "a4"]


# ── Fichero ───────────────────────────────────────────────────────────────────

def testAnotarGuardaYListarDevuelveElMasRecientePrimero():
    tls_aparatos.anotar(_datos(ip="192.168.1.20"), ahora=1_000_000)
    tls_aparatos.anotar(_datos(ip="192.168.1.21"), ahora=1_000_100)

    lista = tls_aparatos.listar()

    assert [a["ip"] for a in lista] == ["192.168.1.21", "192.168.1.20"]
    assert lista[0]["primeraVez"] == lista[0]["ultimaVez"]


def testNoSeEscribeEnCadaPeticion():
    assert tls_aparatos.anotar(_datos(), ahora=1_000_000) is True
    assert tls_aparatos.anotar(_datos(), ahora=1_000_010) is False
    assert tls_aparatos.anotar(_datos(), ahora=1_000_000 + tls_aparatos.REFRESCO_SEGUNDOS) is True


def testIniciarSesionSeApuntaEnSeguida():
    tls_aparatos.anotar(_datos(conSesion=False), ahora=1_000_000)

    assert tls_aparatos.anotar(_datos(conSesion=True), ahora=1_000_005) is True
    assert tls_aparatos.listar()[0]["conSesion"] is True


def testUnFicheroRotoSeLeeComoListaVacia(ficheroAislado):
    ficheroAislado.mkdir(parents=True, exist_ok=True)
    (ficheroAislado / "aparatos.json").write_text("{roto", encoding="utf-8")

    assert tls_aparatos.listar() == []
    assert tls_aparatos.anotar(_datos(), ahora=1_000_000) is True
    assert len(tls_aparatos.listar()) == 1


def testElFicheroNoPasaDelTope(monkeypatch, ficheroAislado):
    monkeypatch.setattr(tls_aparatos, "MAX_APARATOS", 3)
    for i in range(6):
        tls_aparatos.anotar(_datos(ip=f"10.0.0.{i}"), ahora=1_000_000 + i)

    guardados = json.loads((ficheroAislado / "aparatos.json").read_text("utf-8"))["aparatos"]

    assert sorted(a["ip"] for a in guardados.values()) == ["10.0.0.3", "10.0.0.4", "10.0.0.5"]


def testOlvidarVaciaLaListaYElAparatoVuelveAAparecer():
    tls_aparatos.anotar(_datos(), ahora=1_000_000)

    assert tls_aparatos.olvidar() is True
    assert tls_aparatos.listar() == []
    assert tls_aparatos.anotar(_datos(), ahora=1_000_001) is True


# ── Registro desde las peticiones ─────────────────────────────────────────────

@pytest.fixture
def bpTls():
    from routes.tls import tlsBp
    return tlsBp


@pytest.fixture
def conProxy(monkeypatch):
    """Como en Docker: Caddy delante, declarado con PROXY_FIX_HOPS=1."""
    monkeypatch.setattr(settings, "proxySaltos", lambda: 1)


def _clienteHttps(crearApp, bpTls):
    from conftest import CSRF_PRUEBA

    from core import sesion

    client = crearApp(bpTls).test_client()
    with client.session_transaction(base_url="https://localhost") as sesionPrueba:
        sesionPrueba["logged_in"] = True
        sesionPrueba["csrf_token"] = CSRF_PRUEBA
        sesion.abrir(sesionPrueba)
    return client, {"X-CSRF-Token": CSRF_PRUEBA}


def testUnaPeticionCifradaApuntaElAparato(crearApp, bpTls, conProxy, monkeypatch):
    monkeypatch.setattr(tls, "proxyDisponible", lambda: False)
    tls.guardarEstado(True, ["localhost"])
    client, _cab = _clienteHttps(crearApp, bpTls)

    res = client.get(
        "/api/tls/aparatos", base_url="https://localhost",
        headers={"User-Agent": UA_IPHONE, "X-Forwarded-For": "192.168.1.20", **CABECERAS_HANDSHAKE},
    )

    assert res.status_code == 200
    assert res.get_json()["registrando"] is True
    aparato = tls_aparatos.listar()[0]
    assert aparato["ip"] == "192.168.1.20"
    assert aparato["versionTls"] == "tls1.3"
    assert aparato["conSesion"] is True


def testSinSesionTambienSeApuntaPeroSeDistingue(crearApp, bpTls, conProxy):
    """Quien llega a la pantalla de login también ha abierto un TLS con el servidor."""
    client = crearApp(bpTls).test_client()

    res = client.get("/api/tls", base_url="https://localhost", headers={"User-Agent": UA_EDGE})

    assert res.status_code == 401
    assert tls_aparatos.listar()[0]["conSesion"] is False


def testPorElPuertoEnClaroNoSeApuntaNada(crearApp, bpTls, conProxy):
    client = crearApp(bpTls).test_client()

    client.get("/api/tls", headers={"User-Agent": UA_EDGE, **CABECERAS_HANDSHAKE})

    assert tls_aparatos.listar() == []


def testSinProxyDelanteNoSeCreeANadie(crearApp, bpTls, monkeypatch):
    """Sin Caddy, `X-Forwarded-Proto` y las X-Tls-* las escribiría el propio cliente."""
    monkeypatch.setattr(settings, "proxySaltos", lambda: 0)
    client = crearApp(bpTls).test_client()

    client.get(
        "/api/tls", headers={"X-Forwarded-Proto": "https", "User-Agent": UA_EDGE, **CABECERAS_HANDSHAKE},
    )

    assert tls_aparatos.listar() == []


def testConHttpsDeEntornoSeApuntaSinDatosDelHandshake(crearApp, bpTls, conProxy, monkeypatch):
    monkeypatch.setattr(settings, "httpsActivado", lambda: True)
    client = crearApp(bpTls).test_client()

    client.get("/api/tls", base_url="https://localhost", headers={"User-Agent": UA_EDGE, **CABECERAS_HANDSHAKE})

    aparato = tls_aparatos.listar()[0]
    assert aparato["versionTls"] is None and aparato["sni"] is None


def testUnFalloAlGuardarNoRompeLaRespuesta(crearApp, bpTls, conProxy, monkeypatch):
    def _roto(datos, ahora=None):
        raise OSError("disco lleno")

    monkeypatch.setattr(tls_aparatos, "anotar", _roto)
    client = crearApp(bpTls).test_client()

    assert client.get("/api/tls", base_url="https://localhost").status_code == 401


def testLaListaExigeSesion(crearApp, bpTls):
    client = crearApp(bpTls).test_client()

    assert client.get("/api/tls/aparatos").status_code == 401
    assert client.delete("/api/tls/aparatos").status_code in (401, 403)


def testVaciarLaListaPideCsrf(clienteAutenticado, bpTls):
    tls_aparatos.anotar(_datos(), ahora=1_000_000)
    client, _cab, _app = clienteAutenticado(bpTls)

    assert client.delete("/api/tls/aparatos").status_code == 403
    assert len(tls_aparatos.listar()) == 1


def testSeVaciaLaLista(clienteAutenticado, bpTls):
    tls_aparatos.anotar(_datos(), ahora=1_000_000)
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = client.delete("/api/tls/aparatos", headers=cabeceras)

    assert res.status_code == 200
    assert res.get_json()["aparatos"] == []
    assert tls_aparatos.listar() == []


def testSinHttpsActivoLaListaDiceQueNoSeEstaRegistrando(clienteAutenticado, bpTls):
    client, _cab, _app = clienteAutenticado(bpTls)

    datos = client.get("/api/tls/aparatos").get_json()

    assert datos["registrando"] is False
    assert datos["aparatos"] == []
