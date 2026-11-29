"""Inventario de los certificados TLS que existen: la CA y los que sirve Caddy.

Como en `test_tls.py`, no se levanta ningún Caddy: se sustituye `_admin` para la
API de admin y `_certificadoServido` para los handshakes. Los certificados sí
son de verdad, generados aquí con `cryptography`, porque lo que se comprueba es
justo lo que se lee de ellos.
"""

import ipaddress
import json
from datetime import UTC, datetime, timedelta

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID

from core import tls

INICIO = datetime(2026, 1, 1, tzinfo=UTC)


def _certificado(cn: str, nombres: tuple[str, ...] = (), dias: int = 30) -> x509.Certificate:
    """Certificado autofirmado con `nombres` en el SAN (DNS o IP según parezcan)."""
    clave = ec.generate_private_key(ec.SECP256R1())
    sujeto = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, cn)])
    constructor = (
        x509.CertificateBuilder()
        .subject_name(sujeto)
        .issuer_name(sujeto)
        .public_key(clave.public_key())
        .serial_number(0xABCDEF)
        .not_valid_before(INICIO)
        .not_valid_after(INICIO + timedelta(days=dias))
    )
    if nombres:
        entradas = []
        for nombre in nombres:
            try:
                entradas.append(x509.IPAddress(ipaddress.ip_address(nombre)))
            except ValueError:
                entradas.append(x509.DNSName(nombre))
        constructor = constructor.add_extension(x509.SubjectAlternativeName(entradas), critical=False)
    return constructor.sign(clave, hashes.SHA256())


def _pem(cert: x509.Certificate) -> str:
    return cert.public_bytes(serialization.Encoding.PEM).decode("ascii")


def _der(cert: x509.Certificate) -> bytes:
    return cert.public_bytes(serialization.Encoding.DER)


@pytest.fixture(autouse=True)
def estadoAislado(tmp_path, monkeypatch):
    destino = tmp_path / "tls"
    monkeypatch.setattr(tls, "TLS_DIR", destino, raising=False)
    monkeypatch.setattr(tls, "ESTADO_FILE", destino / "estado.json", raising=False)
    return destino


@pytest.fixture
def raiz():
    return _certificado("Caddy Local Authority - 2026 ECC Root", dias=3650)


@pytest.fixture
def intermedia():
    return _certificado("Caddy Local Authority - ECC Intermediate", dias=7)


@pytest.fixture
def caddy(monkeypatch, raiz, intermedia):
    """API de admin de mentira con una CA completa y el sitio de prueba en pie."""
    llamadas = []

    def _admin(ruta, datos=None, tipo=None):
        llamadas.append(ruta)
        if ruta.startswith("/pki/ca/"):
            return json.dumps({
                "root_certificate": _pem(raiz),
                "intermediate_certificate": _pem(intermedia),
            }).encode()
        return f"{{\"listen\": [\":{tls.PUERTO_HTTPS}\"]}}".encode()

    monkeypatch.setattr(tls, "_admin", _admin)
    # La CA de mentira no firma nada, así que el contexto real no se podría
    # construir con ella; los handshakes también van sustituidos.
    monkeypatch.setattr(tls, "_contextoDeConfianza", lambda: object())
    return llamadas


# ── Descripción de un certificado ─────────────────────────────────────────────

def testSeDescribeLoQueSeEnseñaEnElPanel():
    cert = _certificado("casa", ("portfolio.casa", "192.168.1.50"), dias=10)

    descrito = tls.describirCertificado(cert, ahora=(INICIO + timedelta(days=3, hours=12)).timestamp())

    assert descrito["sujeto"] == "casa"
    assert descrito["emisor"] == "casa"
    assert descrito["cubre"] == ["portfolio.casa", "192.168.1.50"]
    assert descrito["emitido"] == "2026-01-01"
    assert descrito["caduca"] == "2026-01-11"
    # 6,5 días que quedan se cuentan como 6: redondear al alza tranquiliza de más.
    assert descrito["dias"] == 6
    assert descrito["serie"] == "abcdef"


def testLaHuellaEsLaQueEnseñaElSistemaAlInstalar():
    cert = _certificado("casa")

    huella = tls.describirCertificado(cert)["huella"]

    assert huella == cert.fingerprint(hashes.SHA256()).hex(":").upper()
    assert len(huella.split(":")) == 32


def testUnaRaizSinSanNoCubreNingunNombre(raiz):
    assert tls.describirCertificado(raiz)["cubre"] == []


def testUnCertificadoCaducadoTieneDiasNegativos():
    cert = _certificado("viejo", dias=1)

    assert tls.describirCertificado(cert, ahora=(INICIO + timedelta(days=5)).timestamp())["dias"] < 0


def testSinNombreComunSeEnseñaElSujetoEntero():
    clave = ec.generate_private_key(ec.SECP256R1())
    sujeto = x509.Name([x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Casa")])
    cert = (
        x509.CertificateBuilder().subject_name(sujeto).issuer_name(sujeto)
        .public_key(clave.public_key()).serial_number(1)
        .not_valid_before(INICIO).not_valid_after(INICIO + timedelta(days=1))
        .sign(clave, hashes.SHA256())
    )

    assert tls.describirCertificado(cert)["sujeto"] == "O=Casa"


# ── Agrupar lo que se sirve ───────────────────────────────────────────────────

def testLosNombresConElMismoCertificadoVanJuntos():
    compartido = _certificado("compartido", ("casa", "portfolio.casa"))
    propio = _certificado("ip", ("192.168.1.50",))

    servidos, fallos = tls.agruparServidos([
        ("casa", _der(compartido), None),
        ("192.168.1.50", _der(propio), None),
        ("portfolio.casa", _der(compartido), None),
    ])

    assert fallos == []
    assert [s["nombres"] for s in servidos] == [["casa", "portfolio.casa"], ["192.168.1.50"]]


def testUnNombreQueNoValidaVaAparteConSuMotivo():
    cert = _certificado("casa", ("casa",))

    servidos, fallos = tls.agruparServidos([
        ("casa", _der(cert), None),
        ("otro", None, "El certificado no vale para este nombre"),
    ])

    assert len(servidos) == 1
    assert fallos == [{"nombre": "otro", "error": "El certificado no vale para este nombre"}]


# ── Inventario completo ───────────────────────────────────────────────────────

def testConElProxyCaidoSeDiceDondeMirar(monkeypatch):
    monkeypatch.setattr(tls, "proxyDisponible", lambda: False)

    inventario = tls.inventarioCertificados()

    assert inventario["proxy"] is False
    assert "caddy" in inventario["error"]
    assert inventario["ca"] == [] and inventario["servidos"] == []


def testSinCaTodaviaSeExplicaEnVezDeFallar(monkeypatch):
    import urllib.error

    def _admin(ruta, datos=None, tipo=None):
        if ruta.startswith("/pki/ca/"):
            raise urllib.error.HTTPError(ruta, 404, "no", {}, None)
        return b"{}"

    monkeypatch.setattr(tls, "_admin", _admin)

    inventario = tls.inventarioCertificados()

    assert inventario["proxy"] is True
    assert "Todavía no hay ninguna CA" in inventario["error"]


def testUnaCaIlegibleSeDiceComoTal(monkeypatch):
    def _admin(ruta, datos=None, tipo=None):
        if ruta.startswith("/pki/ca/"):
            return json.dumps({"root_certificate": "-----BEGIN CERTIFICATE-----\nX\n"}).encode()
        return b"{}"

    monkeypatch.setattr(tls, "_admin", _admin)

    assert "no es un certificado legible" in tls.inventarioCertificados()["error"]


def testSinNombresSeEnseñaLaCaYNingunServido(caddy):
    inventario = tls.inventarioCertificados()

    assert inventario["error"] is None
    assert [c["tipo"] for c in inventario["ca"]] == ["raiz", "intermedia"]
    assert inventario["ca"][0]["sujeto"].endswith("Root")
    assert inventario["servidos"] == [] and inventario["puerto"] is None


def testAntesDeActivarSeMiraElPuertoDeComprobacion(caddy, monkeypatch):
    tls.guardarEstado(False, ["casa"])
    cert = _certificado("casa", ("casa",))
    pedidos = []

    def _servido(contexto, nombre, puerto):
        pedidos.append((nombre, puerto))
        return _der(cert), None

    monkeypatch.setattr(tls, "_certificadoServido", _servido)

    inventario = tls.inventarioCertificados()

    assert inventario["puerto"] == tls.PUERTO_HTTPS
    assert pedidos == [("casa", tls.PUERTO_HTTPS)]
    assert inventario["servidos"][0]["nombres"] == ["casa"]
    assert inventario["servidos"][0]["cubre"] == ["casa"]


def testSiElSitioDeComprobacionSeHaCaidoSeVuelveALevantar(caddy, monkeypatch):
    tls.guardarEstado(False, ["casa"])
    cargas = []
    monkeypatch.setattr(tls, "sitioDePruebaLevantado", lambda: False)
    monkeypatch.setattr(tls, "aplicar", lambda activado, nombres, preparando=False: cargas.append(
        (activado, nombres, preparando)))
    monkeypatch.setattr(tls, "_certificadoServido", lambda c, n, p: (None, "sin conexión"))

    inventario = tls.inventarioCertificados()

    assert cargas == [(False, ["casa"], True)]
    assert inventario["fallos"] == [{"nombre": "casa", "error": "sin conexión"}]


def testConElHttpsActivoSeMiraSuPuerto(caddy, monkeypatch):
    tls.guardarEstado(True, ["casa"])
    puertos = []

    def _servido(contexto, nombre, puerto):
        puertos.append(puerto)
        return None, "x"

    monkeypatch.setattr(tls, "_certificadoServido", _servido)

    tls.inventarioCertificados()

    assert puertos == [tls.PUERTO_HTTPS]


# ── Endpoint ──────────────────────────────────────────────────────────────────

@pytest.fixture
def bpTls():
    from routes.tls import tlsBp
    return tlsBp


def testElInventarioExigeSesion(crearApp, bpTls):
    client = crearApp(bpTls).test_client()

    assert client.get("/api/tls/certificados").status_code == 401


def testElInventarioContesta200AunqueNoHayaCa(clienteAutenticado, bpTls, monkeypatch):
    monkeypatch.setattr(tls, "proxyDisponible", lambda: False)
    client, _cab, _app = clienteAutenticado(bpTls)

    res = client.get("/api/tls/certificados")

    assert res.status_code == 200
    datos = res.get_json()
    assert datos["ok"] is True and datos["error"]


def testElInventarioDevuelveLaCa(clienteAutenticado, bpTls, caddy):
    client, _cab, _app = clienteAutenticado(bpTls)

    datos = client.get("/api/tls/certificados").get_json()

    assert [c["tipo"] for c in datos["ca"]] == ["raiz", "intermedia"]
    assert all(len(c["huella"].split(":")) == 32 for c in datos["ca"])
