"""Pruebas de la compresión gzip instalada en `core/seguridad_app.py`.

No hay por qué depender de que Caddy (u otro proxy) comprima delante: una
instalación sin proxy, o con uno que no comprima, tiene que servir el JS/CSS/
JSON propios comprimidos igual. Este `after_request` es lo único que lo
garantiza, así que es lo único que hay que comprobar aquí.
"""

import gzip
import json

import pytest
from flask import Blueprint, Response

pruebasBp = Blueprint("pruebas_gzip", __name__)

TEXTO_GRANDE = "x" * 5000
TEXTO_PEQUENO = "hola"


@pruebasBp.route("/prueba/json-grande")
def jsonGrande():
    return Response(json.dumps({"datos": TEXTO_GRANDE}), mimetype="application/json")


@pruebasBp.route("/prueba/texto-pequeno")
def textoPequeno():
    return Response(TEXTO_PEQUENO, mimetype="text/plain")


@pruebasBp.route("/prueba/binario")
def binario():
    # bytes no comprimibles (mimetype fuera de la lista blanca), del tamaño
    # que sea: nunca debe llevar Content-Encoding.
    return Response(TEXTO_GRANDE.encode(), mimetype="application/octet-stream")


@pytest.fixture
def cliente(clienteAutenticado):
    client, cabeceras, _app = clienteAutenticado(pruebasBp)
    return client, cabeceras


def testUnaRespuestaGrandeYComprimibleSeMandaEnGzip(cliente):
    client, cabeceras = cliente

    respuesta = client.get(
        "/prueba/json-grande", headers={**cabeceras, "Accept-Encoding": "gzip"}
    )

    assert respuesta.headers.get("Content-Encoding") == "gzip"
    assert "Accept-Encoding" in respuesta.headers.get("Vary", "")
    descomprimido = gzip.decompress(respuesta.get_data())
    assert json.loads(descomprimido)["datos"] == TEXTO_GRANDE


def testSinAcceptEncodingNoSeComprime(cliente):
    client, cabeceras = cliente

    respuesta = client.get("/prueba/json-grande", headers=cabeceras)

    assert "Content-Encoding" not in respuesta.headers
    assert json.loads(respuesta.get_data())["datos"] == TEXTO_GRANDE


def testUnaRespuestaPequenaNoSeComprimeAunqueSeAcepte(cliente):
    """Por debajo del umbral, la cabecera de gzip pesa más que lo que ahorra."""
    client, cabeceras = cliente

    respuesta = client.get(
        "/prueba/texto-pequeno", headers={**cabeceras, "Accept-Encoding": "gzip"}
    )

    assert "Content-Encoding" not in respuesta.headers
    assert respuesta.get_data(as_text=True) == TEXTO_PEQUENO


def testUnMimetypeNoComprimibleNoSeToca(cliente):
    client, cabeceras = cliente

    respuesta = client.get(
        "/prueba/binario", headers={**cabeceras, "Accept-Encoding": "gzip"}
    )

    assert "Content-Encoding" not in respuesta.headers
    assert respuesta.get_data() == TEXTO_GRANDE.encode()


def testUnEstaticoJsSeSirveComprimido(clienteAutenticado):
    """El caso real: send_from_directory con direct_passthrough=True.

    Es justo el camino por el que sale todo el JS/CSS propio, y el que un
    chequeo ingenuo de `response.direct_passthrough` dejaría siempre sin
    comprimir.
    """
    from flask import send_from_directory

    from core.paths import BASE_DIR

    estaticosBp = Blueprint("estaticos_prueba", __name__)

    @estaticosBp.route("/prueba/estatico")
    def estatico():
        return send_from_directory(BASE_DIR, "js/core/dom.js")

    client, cabeceras, _app = clienteAutenticado(estaticosBp)

    original = (BASE_DIR / "js/core/dom.js").read_bytes()
    respuesta = client.get(
        "/prueba/estatico", headers={**cabeceras, "Accept-Encoding": "gzip"}
    )

    assert respuesta.headers.get("Content-Encoding") == "gzip"
    assert gzip.decompress(respuesta.get_data()) == original


# ── Caché de la versión comprimida de los estáticos ──────────────────────────
# Comprimir era ~1 ms de los ~2,3 ms que cuesta servir un JS: el mismo fichero
# se comprimía en cada petición. Se guarda la versión comprimida por ETag
# (Werkzeug lo calcula de la fecha y el tamaño del fichero), así que un fichero
# que cambia nunca se sirve con la compresión del anterior.

@pytest.fixture
def clienteEstaticos(clienteAutenticado, tmp_path, monkeypatch):
    from flask import send_from_directory

    from core import seguridad_app

    seguridad_app.vaciarCacheGzip()
    llamadas = []
    original = gzip.compress
    monkeypatch.setattr(seguridad_app.gzip, "compress",
                        lambda datos, **kw: llamadas.append(1) or original(datos, **kw))

    fichero = tmp_path / "app.js"
    fichero.write_text("console.log('uno');\n" * 100, "utf-8")
    contador = {"n": 0}

    bp = Blueprint("estaticos_cache", __name__)

    @bp.route("/prueba/fichero")
    def servirFichero():
        return send_from_directory(tmp_path, "app.js")

    @bp.route("/prueba/dinamico")
    def dinamico():
        contador["n"] += 1
        return Response(json.dumps({"n": contador["n"], "relleno": TEXTO_GRANDE}), mimetype="application/json")

    client, cabeceras, _app = clienteAutenticado(bp)
    yield client, {**cabeceras, "Accept-Encoding": "gzip"}, fichero, llamadas
    seguridad_app.vaciarCacheGzip()


def testUnEstaticoNoSeVuelveAComprimir(clienteEstaticos):
    client, cabeceras, fichero, llamadas = clienteEstaticos

    primera = client.get("/prueba/fichero", headers=cabeceras)
    segunda = client.get("/prueba/fichero", headers=cabeceras)

    assert len(llamadas) == 1
    assert segunda.headers["Content-Encoding"] == "gzip"
    assert gzip.decompress(segunda.get_data()) == fichero.read_bytes()
    assert segunda.headers["Content-Length"] == primera.headers["Content-Length"]


def testUnEstaticoQueCambiaSeSirveNuevo(clienteEstaticos):
    import os

    client, cabeceras, fichero, _llamadas = clienteEstaticos
    client.get("/prueba/fichero", headers=cabeceras)

    fichero.write_text("console.log('dos, distinto');\n" * 100, "utf-8")
    st = fichero.stat()
    os.utime(fichero, ns=(st.st_atime_ns, st.st_mtime_ns + 2_000_000_000))

    respuesta = client.get("/prueba/fichero", headers=cabeceras)
    assert gzip.decompress(respuesta.get_data()) == fichero.read_bytes()


def testLasRespuestasDinamicasNoSeCachean(clienteEstaticos):
    client, cabeceras, _fichero, _llamadas = clienteEstaticos

    primera = json.loads(gzip.decompress(client.get("/prueba/dinamico", headers=cabeceras).get_data()))
    segunda = json.loads(gzip.decompress(client.get("/prueba/dinamico", headers=cabeceras).get_data()))

    assert (primera["n"], segunda["n"]) == (1, 2)


# ── Tope de tamaño ────────────────────────────────────────────────────────────
# /api/history/by-type de una cartera con años de snapshots ronda los 4,4 MB de
# JSON: con el tope anterior (3 MiB) viajaba sin comprimir.

@pytest.fixture
def clienteTope(clienteAutenticado):
    from core import seguridad_app

    bp = Blueprint("tope_gzip", __name__)

    @bp.route("/prueba/json-4mb")
    def json4Mb():
        return Response('{"p":[' + "1.5," * (1_100_000) + "0]}", mimetype="application/json")

    @bp.route("/prueba/json-sobre-tope")
    def jsonSobreTope():
        return Response("[" + "1," * (seguridad_app._COMPRESION_MAX_BYTES // 2) + "0]", mimetype="application/json")

    client, cabeceras, _app = clienteAutenticado(bp)
    return client, {**cabeceras, "Accept-Encoding": "gzip"}


def testUnaRespuestaDeCuatroMegasSeComprime(clienteTope):
    client, cabeceras = clienteTope

    respuesta = client.get("/prueba/json-4mb", headers=cabeceras)

    assert respuesta.headers.get("Content-Encoding") == "gzip"
    assert len(respuesta.get_data()) < 1024 * 1024
    assert gzip.decompress(respuesta.get_data()).startswith(b'{"p":[1.5,')


def testUnaRespuestaSobreElTopeNoSeComprime(clienteTope):
    from core import seguridad_app

    client, cabeceras = clienteTope

    respuesta = client.get("/prueba/json-sobre-tope", headers=cabeceras)

    assert "Content-Encoding" not in respuesta.headers
    assert len(respuesta.get_data()) > seguridad_app._COMPRESION_MAX_BYTES


def testElNivelDeGzipSaleDeLaConstanteDeConfiguracion(clienteTope, monkeypatch):
    from core import seguridad_app

    # Se espía el nivel real con el que se llama a zlib: así el test falla si
    # alguien vuelve a poner un número suelto en lugar de la constante.
    niveles = []
    original = seguridad_app.gzip.compress

    def espia(datos, compresslevel=9, **kwargs):
        niveles.append(compresslevel)
        return original(datos, compresslevel=compresslevel, **kwargs)

    monkeypatch.setattr(seguridad_app.gzip, "compress", espia)
    client, cabeceras = clienteTope

    respuesta = client.get("/prueba/json-4mb", headers=cabeceras)

    assert respuesta.headers.get("Content-Encoding") == "gzip"
    assert niveles == [seguridad_app._COMPRESION_NIVEL]
    assert 1 <= seguridad_app._COMPRESION_NIVEL <= 4


@pytest.mark.parametrize("tipo", ["application/javascript", "text/javascript"])
def testElJavascriptSeComprimeConCualquieraDeSusTipos(clienteAutenticado, tipo):
    """Python lo llama de una forma u otra según el sistema."""
    bp = Blueprint("tipo_js", __name__)

    @bp.route("/prueba/js")
    def js():
        return Response(TEXTO_GRANDE, mimetype=tipo)

    client, cabeceras, _app = clienteAutenticado(bp)
    respuesta = client.get("/prueba/js", headers={**cabeceras, "Accept-Encoding": "gzip"})

    assert respuesta.headers.get("Content-Encoding") == "gzip"
