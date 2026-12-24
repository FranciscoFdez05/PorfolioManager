"""Documentación de la página Herramientas: lee docs/herramientas.md y lo pasa a HTML.

El Markdown es la única fuente: GitHub lo muestra tal cual, el botón
«Documentación» de cada herramienta enseña solo su apartado y la guía completa
los pinta todos. Se admite el subconjunto de Markdown que usa ese fichero en vez
de añadir una biblioteca: son cuatro construcciones, y una dependencia más
habría que auditarla y mantenerla en el lock.

Estructura que espera del fichero::

    <a id="proyeccion"></a>
    ## Nombre de la categoría

    <a id="proyeccion-interes"></a>
    ### Nombre de la herramienta

    #### Apartados, párrafos, listas, tablas, notas (>) e imágenes

El ancla de una herramienta es `<categoría>-<data-tool en kebab-case>`; es como
la encuentra js/analisis/herramientas-documentacion.js.
"""

import logging
import re
from dataclasses import dataclass, field
from html import escape
from pathlib import Path

from core.paths import BASE_DIR

log = logging.getLogger(__name__)

RUTA_DOCUMENTACION = BASE_DIR / "docs" / "herramientas.md"

# El .md enlaza las capturas con una ruta relativa a docs/, que es la que
# entiende GitHub; en la página, img/ cuelga de la raíz.
_PREFIJO_IMAGENES = "../img/"

_ANCLA = re.compile(r'^<a id="([a-z0-9-]+)"></a>$')
_TITULO = re.compile(r"^(#{1,4}) (.+)$")
_IMAGEN = re.compile(r"^!\[([^\]]*)\]\(([^)\s]+)\)$")
_SEPARADOR_TABLA = re.compile(r"^\|(\s*:?-+:?\s*\|)+$")
_CODIGO = re.compile(r"(`[^`]+`)")
_ENLACE = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
_NEGRITA = re.compile(r"\*\*(.+?)\*\*")
_INICIO_DE_BLOQUE = ("#", "|", "- ", ">", "![")


@dataclass
class Seccion:
    """Un apartado de la guía. `herramientas` solo lo usan las categorías."""

    ancla: str
    titulo: str
    html: str = ""
    herramientas: list["Seccion"] = field(default_factory=list)

    def aDict(self) -> dict:
        """Forma en que viaja al navegador."""
        datos = {"ancla": self.ancla, "titulo": self.titulo, "html": self.html}
        if self.herramientas:
            datos["herramientas"] = [h.aDict() for h in self.herramientas]
        return datos


def _enlace(coincidencia: re.Match) -> str:
    texto, destino = coincidencia.groups()
    # Un enlace a otro .md solo tiene sentido en GitHub, y un javascript: en
    # ningún sitio: de los dos queda el texto.
    if not destino.startswith(("#", "https://", "http://")):
        return texto
    externo = "" if destino.startswith("#") else ' target="_blank" rel="noopener noreferrer"'
    return f'<a href="{destino}"{externo}>{texto}</a>'


def _enLinea(texto: str) -> str:
    """Código, negrita y enlaces de una línea; todo lo demás sale escapado."""
    partes = []
    for trozo in _CODIGO.split(texto):
        if len(trozo) > 2 and trozo.startswith("`") and trozo.endswith("`"):
            partes.append(f"<code>{escape(trozo[1:-1])}</code>")
            continue
        html = _NEGRITA.sub(r"<strong>\1</strong>", escape(trozo))
        partes.append(_ENLACE.sub(_enlace, html))
    return "".join(partes)


def _celdas(linea: str) -> list[str]:
    # \| es una barra literal dentro de la celda, igual que en GitHub.
    return [celda.strip().replace("\\|", "|") for celda in re.split(r"(?<!\\)\|", linea.strip()[1:-1])]


def _tabla(lineas: list[str]) -> str:
    cabecera = "".join(f"<th>{_enLinea(celda)}</th>" for celda in _celdas(lineas[0]))
    filas = "".join(
        "<tr>" + "".join(f"<td>{_enLinea(celda)}</td>" for celda in _celdas(linea)) + "</tr>"
        for linea in lineas[2:]
    )
    return f'<div class="hDocTabla"><table><thead><tr>{cabecera}</tr></thead><tbody>{filas}</tbody></table></div>'


def _imagen(alt: str, ruta: str) -> str:
    if ruta.startswith(_PREFIJO_IMAGENES):
        ruta = "img/" + ruta.removeprefix(_PREFIJO_IMAGENES)
    return (
        f'<a class="hDocCaptura" href="{escape(ruta)}" target="_blank" rel="noopener">'
        f'<img src="{escape(ruta)}" alt="{escape(alt)}" loading="lazy"></a>'
    )


def convertirBloques(lineas: list[str]) -> str:
    """Convierte a HTML las líneas de un apartado, con todo el texto escapado."""
    salida: list[str] = []
    i = 0

    def tomarMientras(condicion) -> list[str]:
        nonlocal i
        inicio = i
        while i < len(lineas) and condicion(lineas[i]):
            i += 1
        return lineas[inicio:i]

    while i < len(lineas):
        linea = lineas[i]
        if not linea.strip():
            i += 1
        elif titulo := _TITULO.match(linea):
            nivel = len(titulo.group(1))
            salida.append(f"<h{nivel}>{_enLinea(titulo.group(2))}</h{nivel}>")
            i += 1
        elif imagen := _IMAGEN.match(linea):
            salida.append(_imagen(*imagen.groups()))
            i += 1
        elif linea.startswith("|") and i + 1 < len(lineas) and _SEPARADOR_TABLA.match(lineas[i + 1]):
            salida.append(_tabla(tomarMientras(lambda actual: actual.startswith("|"))))
        elif linea.startswith("- "):
            elementos = tomarMientras(lambda actual: actual.startswith("- "))
            salida.append("<ul>" + "".join(f"<li>{_enLinea(e[2:])}</li>" for e in elementos) + "</ul>")
        elif linea.startswith(">"):
            nota = " ".join(e.lstrip("> ") for e in tomarMientras(lambda actual: actual.startswith(">")))
            salida.append(f'<p class="hDocNota">{_enLinea(nota)}</p>')
        else:
            # La primera línea entra siempre: así una tabla sin separador sale
            # como texto y no deja el bucle parado en la misma posición.
            i += 1
            resto = tomarMientras(lambda actual: bool(actual.strip()) and not actual.startswith(_INICIO_DE_BLOQUE))
            salida.append(f"<p>{_enLinea(' '.join([linea, *resto]))}</p>")
    return "\n".join(salida)


def interpretar(texto: str) -> list[Seccion]:
    """Divide el Markdown en categorías y herramientas y convierte cada apartado.

    Lo que va antes de la primera categoría (el título y el índice para GitHub)
    no se devuelve: la guía de la aplicación pinta su propio índice.
    """
    categorias: list[Seccion] = []
    seccion: Seccion | None = None
    pendientes: list[str] = []
    ancla = ""

    def cerrar() -> None:
        if seccion is not None:
            seccion.html = convertirBloques(pendientes)
        pendientes.clear()

    for linea in texto.splitlines():
        if coincidencia := _ANCLA.match(linea):
            ancla = coincidencia.group(1)
        elif ancla and linea.startswith("## "):
            cerrar()
            seccion = Seccion(ancla, linea[3:].strip())
            categorias.append(seccion)
            ancla = ""
        elif ancla and categorias and linea.startswith("### "):
            cerrar()
            seccion = Seccion(ancla, linea[4:].strip())
            categorias[-1].herramientas.append(seccion)
            ancla = ""
        else:
            pendientes.append(linea)
    cerrar()
    return categorias


def leer(ruta: Path = RUTA_DOCUMENTACION) -> list[Seccion]:
    """Categorías documentadas, o una lista vacía si el fichero no se puede leer.

    Sin documentación las herramientas siguen funcionando, así que no merece un
    error 500: se anota y la página se queda sin los botones.
    """
    try:
        return interpretar(ruta.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError) as error:
        log.warning("[documentacion] No se pudo leer %s: %s", ruta.name, error)
        return []
