"""Documentación de las herramientas (docs/herramientas.md y core/documentacion.py).

Lo que se comprueba es que la guía no se quede atrás: una herramienta nueva sin
apartado, en otro orden o sin captura falla aquí. Y que el conversor de Markdown
escape todo el texto, porque el navegador lo inserta como HTML.
"""

import re

import pytest

from core import documentacion
from core.paths import BASE_DIR
from routes.herramientas import herramientasBp

# Las de «Propias» no están en herramientas.html: las monta el JS.
PROPIAS = ["propias-regla-del-4", "propias-nueva-herramienta"]


def _anclasDeLaPagina():
    html = (BASE_DIR / "html" / "analisis" / "herramientas.html").read_text(encoding="utf-8")
    pestanas = re.findall(r'class="herramientaBtn[^"]*" data-cat="([^"]+)" data-tool="([^"]+)"', html)
    # El mismo paso a kebab-case que hDocAncla() en herramientas-documentacion.js.
    return [f"{cat}-" + re.sub(r"[A-Z]", lambda m: "-" + m[0].lower(), tool) for cat, tool in pestanas]


@pytest.fixture(scope="module")
def categorias():
    return documentacion.leer()


def testDocumentaTodasLasHerramientasEnElOrdenDeLaPagina(categorias):
    documentadas = [h.ancla for categoria in categorias for h in categoria.herramientas]

    assert len(documentadas) > len(PROPIAS)
    assert documentadas == _anclasDeLaPagina() + PROPIAS


def testCadaHerramientaTieneEjemploCasosDeUsoYCaptura(categorias):
    for categoria in categorias:
        for herramienta in categoria.herramientas:
            slug = herramienta.ancla.removeprefix(f"{categoria.ancla}-")
            captura = f"img/documentacion/{categoria.ancla}/{slug}.webp"
            assert "<h4>Ejemplo</h4>" in herramienta.html, herramienta.ancla
            assert "<h4>Casos de uso</h4>\n<ul>" in herramienta.html, herramienta.ancla
            assert f'src="{captura}"' in herramienta.html, herramienta.ancla
            assert (BASE_DIR / captura).is_file(), captura


def testElIndiceYLosEnlacesInternosApuntanAApartadosQueExisten(categorias):
    texto = documentacion.RUTA_DOCUMENTACION.read_text(encoding="utf-8")
    anclas = {c.ancla for c in categorias} | {h.ancla for c in categorias for h in c.herramientas}
    indice = texto[: texto.index('<a id="')]

    assert set(re.findall(r"\]\(#([^)]+)\)", indice)) == anclas
    assert set(re.findall(r"\]\(#([^)]+)\)", texto)) <= anclas


def testLaRutaDevuelveLaGuia(clienteAutenticado):
    client, _cabeceras, _app = clienteAutenticado(herramientasBp)

    datos = client.get("/api/herramientas/documentacion").get_json()

    assert datos["ok"] is True
    assert datos["categorias"][0]["ancla"] == "proyeccion"
    assert datos["categorias"][0]["herramientas"][0]["titulo"] == "Interés compuesto"


def testSinFicheroNoHayErrorSinoListaVacia(tmp_path):
    assert documentacion.leer(tmp_path / "no-existe.md") == []


@pytest.mark.parametrize("markdown, esperado", [
    ("Hola <script>x</script>", "<p>Hola &lt;script&gt;x&lt;/script&gt;</p>"),
    ("- `a|b` y **c**\n- d", "<ul><li><code>a|b</code> y <strong>c</strong></li><li>d</li></ul>"),
    ("[x](javascript:alert)", "<p>x</p>"),
    ("[guía](otra.md)", "<p>guía</p>"),
    ('[x](https://e.es/"onclick=1)', '<p><a href="https://e.es/&quot;onclick=1" target="_blank" '
                                     'rel="noopener noreferrer">x</a></p>'),
    ("> uno\n> dos", '<p class="hDocNota">uno dos</p>'),
    ("| sin | separador |", "<p>| sin | separador |</p>"),
    ("#sin espacio", "<p>#sin espacio</p>"),
])
def testConvertirBloques(markdown, esperado):
    assert documentacion.convertirBloques(markdown.split("\n")) == esperado


def testUnaBarraEscapadaNoParteLaCelda():
    html = documentacion.convertirBloques(["| A | B |", "| --- | --- |", r"| x \| y | z |"])

    assert "<td>x | y</td><td>z</td>" in html
