"""Gestionar los aparatos del HTTPS: cerrar su sesión y bloquear o desbloquear su IP.

Lo que se comprueba aquí, por orden de importancia:

1. Que no se pueda gestionar nada solo con la cookie: hace falta la contraseña
   actual y, con 2FA, el código o la frase. Y que los fallos cuenten para el
   mismo bloqueo por IP que el login.
2. Que ninguna acción te deje fuera: ni bloquear tu propia IP o la de loopback,
   ni cerrar la sesión desde la que lo pides.
3. Que lo que se hace, se haga de verdad: la sesión cerrada deja de valer y la
   IP bloqueada recibe 403 en toda la aplicación.
"""

import json

import pytest
from werkzeug.security import generate_password_hash

from core import dos_factores, sesion, settings, telegram_notifier, tls, tls_aparatos, tls_bloqueos, tls_gestion

CONTRASENA = "la-de-siempre"
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1"


@pytest.fixture(autouse=True)
def aislado(tmp_path, monkeypatch):
    destino = tmp_path / "tls"
    monkeypatch.setattr(tls, "TLS_DIR", destino, raising=False)
    monkeypatch.setattr(tls, "ESTADO_FILE", destino / "estado.json", raising=False)
    monkeypatch.setattr(tls_aparatos, "APARATOS_FILE", destino / "aparatos.json")
    monkeypatch.setattr(tls_aparatos, "LOCK_FILE", destino / "aparatos.lock")
    monkeypatch.setattr(tls_bloqueos, "BLOQUEOS_FILE", destino / "bloqueados.json")
    monkeypatch.setattr(tls_bloqueos, "LOCK_FILE", destino / "bloqueados.lock")
    monkeypatch.setattr(tls_bloqueos, "_cache", {"firma": None, "ips": frozenset()})
    tls_aparatos._vistos.clear()
    yield destino
    tls_aparatos._vistos.clear()


@pytest.fixture
def avisos(monkeypatch):
    """Telegram de mentira: lo que se habría enviado."""
    enviados = []
    monkeypatch.setattr(telegram_notifier, "notificar", lambda categoria, texto, **kw: enviados.append(
        (categoria, texto)) or True)
    return enviados


@pytest.fixture
def fallos(monkeypatch):
    """IPs a las que se ha anotado un intento fallido (el contador del login)."""
    from routes import auth

    anotados = []
    monkeypatch.setattr(auth, "_recordFailure", anotados.append)
    return anotados


@pytest.fixture
def credenciales(monkeypatch):
    from routes import auth

    monkeypatch.setattr(auth, "_loadCredentials", lambda: (
        "admin", generate_password_hash(CONTRASENA, method="pbkdf2:sha256:1000")))


def _apuntar(ip="192.168.1.20", sid="sid-movil", userAgent=UA, ahora=1_000_000):
    datos = tls_aparatos.datosDePeticion(ip, userAgent, {}, bool(sid), fiarseDelProxy=True, sid=sid)
    tls_aparatos.anotar(datos, ahora=ahora)
    return datos["id"]


def _contexto(ip="192.168.1.50", sid="sid-portatil"):
    return tls_gestion.Contexto(ipActual=ip, sidActual=sid)


def _sesionCon(sid):
    """Una cookie de sesión recién sellada, con este identificador."""
    datos = {}
    sesion.abrir(datos)
    datos[sesion.SID] = sid
    return datos


# ── sesion.revocar ────────────────────────────────────────────────────────────

def testRevocarUnaSesionConcretaNoTocaLasDemas():
    movil, portatil = _sesionCon("sid-movil"), _sesionCon("sid-portatil")

    assert sesion.revocar(["sid-movil"]) is True

    assert sesion.motivoInvalidez(movil) == "revocada al cerrar sesión"
    assert sesion.motivoInvalidez(portatil) is None


def testRevocarNadaNoEscribe():
    antes = sesion.leerEstado()

    assert sesion.revocar([None, "", 3]) is True
    assert sesion.leerEstado() == antes


# ── Sesiones apuntadas en cada aparato ────────────────────────────────────────

def testCadaAparatoRecuerdaSusUltimasSesiones():
    for i in range(tls_aparatos.MAX_SESIONES_POR_APARATO + 2):
        _apuntar(sid=f"sid-{i}", ahora=1_000_000 + i)

    guardado = next(iter(json.loads(tls_aparatos.APARATOS_FILE.read_text("utf-8"))["aparatos"].values()))

    assert guardado["sesiones"] == [f"sid-{i}" for i in range(2, tls_aparatos.MAX_SESIONES_POR_APARATO + 2)]


def testUnaSesionNuevaSeApuntaSinEsperarAlRefresco():
    """Si no, «Cerrar su sesión» cerraría la de antes de volver a entrar y no la de ahora."""
    _apuntar(sid="sid-viejo", ahora=1_000_000)

    assert tls_aparatos.anotar(
        tls_aparatos.datosDePeticion("192.168.1.20", UA, {}, True, fiarseDelProxy=True, sid="sid-nuevo"),
        ahora=1_000_010,
    ) is True


def testLosIdentificadoresDeSesionNoSalenPorLaApi():
    _apuntar(sid="sid-secreto")

    publico = tls_aparatos.listar()[0]

    assert publico["sesiones"] == 1
    assert "sid-secreto" not in json.dumps(publico)


def testSinSesionNoSeApuntaNingunIdentificador():
    _apuntar(sid=None)

    assert tls_aparatos.listar()[0]["sesiones"] == 0


# ── Lista de bloqueos ─────────────────────────────────────────────────────────

@pytest.mark.parametrize("entrada, esperado", [
    ("192.168.1.20", "192.168.1.20"),
    (" 192.168.1.20 ", "192.168.1.20"),
    ("::ffff:192.168.1.20", "192.168.1.20"),
    ("FE80::1", "fe80::1"),
    ("192.168.1.256", None),
    ("casa", None),
    (None, None),
])
def testLasIpsSeNormalizan(entrada, esperado):
    assert tls_bloqueos.normalizarIp(entrada) == esperado


def testUnaIpBloqueadaSeRechazaEnCualquierForma():
    tls_bloqueos.bloquear("192.168.1.20")

    assert tls_bloqueos.estaBloqueada("192.168.1.20")
    assert tls_bloqueos.estaBloqueada("::ffff:192.168.1.20")
    assert not tls_bloqueos.estaBloqueada("192.168.1.21")


def testOtroWorkerSeEnteraDelBloqueo(aislado):
    """La caché se invalida por la firma del fichero, no por tiempo."""
    assert not tls_bloqueos.estaBloqueada("192.168.1.20")

    aislado.mkdir(parents=True, exist_ok=True)
    (aislado / "bloqueados.json").write_text(
        json.dumps({"ips": {"192.168.1.20": {"desde": "2026-11-28T10:00:00+00:00"}}}), encoding="utf-8")

    assert tls_bloqueos.estaBloqueada("192.168.1.20")


def testUnFicheroDeBloqueosRotoNoDejaFueraANadie(aislado):
    aislado.mkdir(parents=True, exist_ok=True)
    (aislado / "bloqueados.json").write_text("{roto", encoding="utf-8")

    assert not tls_bloqueos.estaBloqueada("192.168.1.20")


def testLaListaDeBloqueosTieneTope(monkeypatch):
    monkeypatch.setattr(tls_bloqueos, "MAX_BLOQUEOS", 2)
    tls_bloqueos.bloquear("10.0.0.1")
    tls_bloqueos.bloquear("10.0.0.2")

    with pytest.raises(tls_bloqueos.ListaLlena):
        tls_bloqueos.bloquear("10.0.0.3")
    # Volver a bloquear una que ya está no cuenta como nueva.
    assert tls_bloqueos.bloquear("10.0.0.1") is True


def testDesbloquearLaQuitaDeLaLista():
    tls_bloqueos.bloquear("192.168.1.20")
    tls_bloqueos.desbloquear("192.168.1.20")

    assert tls_bloqueos.lista() == []
    assert not tls_bloqueos.estaBloqueada("192.168.1.20")


# ── Reglas de cada acción ─────────────────────────────────────────────────────

def testNoSePuedeBloquearLaIpDesdeLaQueEntras():
    with pytest.raises(tls_gestion.GestionRechazada, match="te dejaría fuera"):
        tls_gestion.comprobar("bloquear", "192.168.1.50", _contexto(ip="::ffff:192.168.1.50"))


@pytest.mark.parametrize("ip", ["127.0.0.1", "127.0.0.9", "::1"])
def testNoSePuedeBloquearLoopback(ip):
    with pytest.raises(tls_gestion.GestionRechazada, match="loopback"):
        tls_gestion.comprobar("bloquear", ip, _contexto())


def testBloquearAlgoQueNoEsUnaIpEsUn400():
    with pytest.raises(tls_gestion.GestionRechazada) as error:
        tls_gestion.comprobar("bloquear", "portfolio.casa", _contexto())
    assert error.value.estado == 400


def testUnaAccionDesconocidaSeRechaza():
    with pytest.raises(tls_gestion.GestionRechazada) as error:
        tls_gestion.comprobar("borrarTodo", "x", _contexto())
    assert error.value.estado == 400


def testNoSeCierraLaSesionDesdeLaQueLoPides():
    aparatoId = _apuntar(sid="sid-portatil")

    with pytest.raises(tls_gestion.GestionRechazada, match="desde la que estás"):
        tls_gestion.comprobar("cerrarSesion", aparatoId, _contexto(sid="sid-portatil"))


def testCerrarSesionDeUnAparatoSinSesionSeRechaza():
    aparatoId = _apuntar(sid=None)

    with pytest.raises(tls_gestion.GestionRechazada, match="ninguna sesión"):
        tls_gestion.comprobar("cerrarSesion", aparatoId, _contexto())


def testCerrarSesionDeUnAparatoQueNoExisteEsUn404():
    with pytest.raises(tls_gestion.GestionRechazada) as error:
        tls_gestion.comprobar("cerrarSesion", "0123456789abcdef", _contexto())
    assert error.value.estado == 404


def testCerrarSesionLaDejaSinValerYVaciaLaFicha():
    movil = _sesionCon("sid-movil")
    aparatoId = _apuntar(sid="sid-movil")

    resultado = tls_gestion.ejecutar("cerrarSesion", aparatoId, _contexto())

    assert sesion.motivoInvalidez(movil) == "revocada al cerrar sesión"
    assert tls_aparatos.listar()[0]["sesiones"] == 0
    assert "192.168.1.20" in resultado.aviso


def testBloquearCierraTambienLasSesionesDeEsaIp():
    movil = _sesionCon("sid-movil")
    _apuntar(sid="sid-movil")

    resultado = tls_gestion.ejecutar("bloquear", "192.168.1.20", _contexto())

    assert tls_bloqueos.estaBloqueada("192.168.1.20")
    assert sesion.motivoInvalidez(movil) == "revocada al cerrar sesión"
    assert "cerrada su sesión" in resultado.mensaje


def testDesbloquearUnaIpQueNoLoEstaEsUn404():
    with pytest.raises(tls_gestion.GestionRechazada) as error:
        tls_gestion.comprobar("desbloquear", "192.168.1.20", _contexto())
    assert error.value.estado == 404


# ── Endpoints ─────────────────────────────────────────────────────────────────

@pytest.fixture
def bpTls():
    from routes.tls import tlsBp
    return tlsBp


def _gestion(client, cabeceras, **cuerpo):
    return client.post("/api/tls/gestion", json=cuerpo, headers=cabeceras)


def testGestionarExigeSesionYCsrf(crearApp, clienteAutenticado, bpTls):
    assert crearApp(bpTls).test_client().post("/api/tls/gestion", json={}).status_code in (401, 403)
    client, _cab, _app = clienteAutenticado(bpTls)
    assert client.post("/api/tls/gestion", json={"accion": "bloquear", "objetivo": "10.0.0.9"}).status_code == 403


def testSinContrasenaSePideVerificacionYNoSeHaceNada(clienteAutenticado, bpTls, credenciales, avisos):
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="10.0.0.9")

    assert res.status_code == 403
    assert res.get_json()["requiereVerificacion"] is True
    assert tls_bloqueos.lista() == []
    assert avisos == []


def testConContrasenaIncorrectaNoSeHaceNadaYCuentaComoFallo(clienteAutenticado, bpTls, credenciales, avisos, fallos):
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="10.0.0.9", currentPassword="otra")

    assert res.status_code == 400
    assert tls_bloqueos.lista() == []
    assert fallos == ["127.0.0.1"]


def testTrasAgotarLosIntentosSeBloqueaAunqueSeAcierte(clienteAutenticado, bpTls, credenciales, monkeypatch):
    from routes import auth

    monkeypatch.setattr(auth, "_secondsLockedOut", lambda ip: 300)
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="10.0.0.9", currentPassword=CONTRASENA)

    assert res.status_code == 429
    assert tls_bloqueos.lista() == []


def testConLaContrasenaSeBloqueaYSeAvisaPorTelegram(clienteAutenticado, bpTls, credenciales, avisos):
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="10.0.0.9", currentPassword=CONTRASENA)

    assert res.status_code == 200
    datos = res.get_json()
    assert [b["ip"] for b in datos["bloqueadas"]] == ["10.0.0.9"]
    assert avisos and avisos[0][0] == "seguridad" and "10.0.0.9" in avisos[0][1]


def testLoQueTeDejariaFueraSeRechazaAntesDeGastarLaContrasena(clienteAutenticado, bpTls, credenciales, fallos):
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="127.0.0.1", currentPassword="mal")

    assert res.status_code == 409
    assert fallos == []


def testConDosFactoresLaContrasenaSolaNoBasta(clienteAutenticado, bpTls, credenciales, monkeypatch, avisos):
    monkeypatch.setattr(dos_factores, "activa", lambda: True)
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="10.0.0.9", currentPassword=CONTRASENA)

    assert res.status_code == 403
    assert res.get_json()["dosFactores"] is True
    assert tls_bloqueos.lista() == []


def testConDosFactoresUnCodigoIncorrectoNoBloquea(clienteAutenticado, bpTls, credenciales, monkeypatch):
    monkeypatch.setattr(dos_factores, "activa", lambda: True)
    monkeypatch.setattr(dos_factores, "anotarFalloGlobal", lambda: False)

    def _mal(retoId, proposito, codigo):
        raise dos_factores.CodigoIncorrecto("Código incorrecto")

    monkeypatch.setattr(dos_factores, "comprobarCodigo", _mal)
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="10.0.0.9",
                   currentPassword=CONTRASENA, codigo="000000")

    assert res.status_code == 400
    assert tls_bloqueos.lista() == []


def testConDosFactoresElCodigoDelPropositoTlsBloquea(clienteAutenticado, bpTls, credenciales, monkeypatch, avisos):
    monkeypatch.setattr(dos_factores, "activa", lambda: True)
    pedidos = []
    monkeypatch.setattr(dos_factores, "comprobarCodigo",
                        lambda retoId, proposito, codigo: pedidos.append(proposito) or {})
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = _gestion(client, cabeceras, accion="bloquear", objetivo="10.0.0.9",
                   currentPassword=CONTRASENA, codigo="123456")

    assert res.status_code == 200
    assert pedidos == ["tls"]


def testElCodigoSoloSeEnviaConDosFactores(clienteAutenticado, bpTls):
    client, cabeceras, _app = clienteAutenticado(bpTls)

    assert client.post("/api/tls/gestion/codigo", headers=cabeceras).status_code == 400


def testElCodigoSePideConSuPropioProposito(clienteAutenticado, bpTls, monkeypatch):
    monkeypatch.setattr(dos_factores, "activa", lambda: True)
    creados = []
    monkeypatch.setattr(dos_factores, "crearReto", lambda proposito, datos=None: creados.append(proposito) or (
        "reto-1", True))
    client, cabeceras, _app = clienteAutenticado(bpTls)

    res = client.post("/api/tls/gestion/codigo", headers=cabeceras)

    assert res.status_code == 200
    assert creados == ["tls"]


def testElPropositoTlsTieneSuPropioMensaje():
    assert "bloquear un aparato" in dos_factores._textoCodigo("123456", "tls")


def testLaListaDiceDesdeQueIpEstasYSiHay2fa(clienteAutenticado, bpTls):
    client, _cab, _app = clienteAutenticado(bpTls)

    datos = client.get("/api/tls/aparatos").get_json()

    assert datos["ipActual"] == "127.0.0.1"
    assert datos["dosFactores"] is False
    assert datos["bloqueadas"] == []


# ── El bloqueo, aplicado ──────────────────────────────────────────────────────

def testUnaIpBloqueadaRecibe403EnTodo(crearApp, bpTls, monkeypatch):
    monkeypatch.setattr(settings, "proxySaltos", lambda: 1)
    tls_bloqueos.bloquear("192.168.1.66")
    client = crearApp(bpTls).test_client()
    desdeBloqueada = {"X-Forwarded-For": "192.168.1.66"}

    api = client.get("/api/tls", headers=desdeBloqueada)
    pagina = client.get("/cualquier/cosa", headers=desdeBloqueada)

    assert api.status_code == 403 and api.get_json()["ok"] is False
    assert pagina.status_code == 403
    # Las demás siguen como siempre: sin sesión, 401.
    assert client.get("/api/tls", headers={"X-Forwarded-For": "192.168.1.67"}).status_code == 401


def testLaSaludNoSeBloquea(crearApp, bpTls, monkeypatch):
    from flask import Blueprint

    salud = Blueprint("salud", __name__)
    salud.add_url_rule("/api/health", "getHealth", lambda: {"ok": True})
    tls_bloqueos.bloquear("127.0.0.2")
    monkeypatch.setattr(settings, "proxySaltos", lambda: 1)
    client = crearApp(bpTls, salud).test_client()

    assert client.get("/api/health", headers={"X-Forwarded-For": "127.0.0.2"}).status_code == 200
