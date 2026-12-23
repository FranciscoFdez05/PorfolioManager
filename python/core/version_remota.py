"""¿Hay publicada una versión más nueva que la que está corriendo?

El botón de Ajustes lanzaba la actualización a ciegas: `docker-update.sh` hace
`git pull` y reconstruye la imagen aunque no haya nada que traer, y eso son un
par de minutos sin servicio para acabar en la misma versión. La única forma de
saberlo antes era entrar por SSH.

Aquí se mira, y solo se mira: esto no actualiza nada —no puede, y
`core/actualizacion.py` explica por qué—. Es la lectura de un fichero público.

**Qué se lee.** La última release de GitHub, que es a lo que lleva
`docker-update.sh`: se publica cuando los tests han pasado y la imagen ya está
subida. Si el repositorio no tiene ninguna, o se sigue una rama distinta de
`main`, se lee `python/core/version.py` de la rama, que es lo que traería
entonces el `git pull`. En los dos casos se contesta a la pregunta de quien mira
el panel: «si pulso, ¿a qué versión voy?».

La respuesta se guarda en `data/tmp/` con su fecha: el panel se consulta al
abrir Ajustes, y otra vez cada 5 segundos mientras dura una actualización, y
GitHub no tiene por qué enterarse de eso. Los fallos también se recuerdan,
menos tiempo: sin ello, con GitHub caído cada carga del panel se comería el
timeout entero.
"""

import json
import logging
import re
import threading
from datetime import datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from core import paths, settings
from core.escritura import escribirJsonAtomico
from core.version import __version__

log = logging.getLogger(__name__)

NOMBRE_CACHE = "actualizacion.remota"
RUTA_VERSION = "python/core/version.py"

# Se lee por la API de contenidos y no por raw.githubusercontent.com: raw va
# detrás de una CDN con `max-age=300`, y una comprobación en los cinco minutos
# siguientes a un push recibía la versión anterior. Como el «al día» se guarda
# seis horas, el panel seguía negando la versión nueva toda la tarde. La API
# lee la rama en el momento. Sin token permite 60 peticiones por hora y IP, que
# con la caché de abajo no se acercan ni de lejos.
PLANTILLA_URL = "https://api.github.com/repos/{repositorio}/contents/{ruta}?ref={rama}"
URL_RELEASE = "https://api.github.com/repos/{repositorio}/releases/latest"
ACCEPT_JSON = "application/vnd.github+json"
ACCEPT_CONTENIDO = "application/vnd.github.raw"
VERSION_API_GITHUB = "2022-11-28"

# Un fallo se recuerda mucho menos que un acierto: puede ser un corte de un
# minuto, y dejar el panel diciendo «no se pudo comprobar» durante seis horas
# sería mentir por comodidad.
ESPERA_TRAS_FALLO_SEGUNDOS = 600

# Tope al «Comprobar» manual: forzar salta la caché, pero no permite pulsar
# treinta veces seguidas contra GitHub.
ESPERA_MINIMA_FORZADO_SEGUNDOS = 20

# version.py son 1,5 KB. El tope está por si esa URL acaba sirviendo otra cosa
# —una página de error, un repositorio equivocado—: se lee y se descarta sin
# cargar en memoria lo que mande el servidor.
MAX_BYTES = 64 * 1024
# La release trae sus notas dentro del JSON.
MAX_BYTES_RELEASE = 512 * 1024
# Solo esta rama tiene releases; en otra se compara con lo que haya en ella.
RAMA_CON_RELEASES = "main"

_PATRON_VERSION = re.compile(r'^__version__\s*=\s*"(\d+\.\d+\.\d+)"', re.M)

# Novedades: las secciones del CHANGELOG.md de la misma rama que sean más nuevas
# que la instalada, para que la pantalla diga qué trae la actualización y no solo
# un número. Solo se descarga si hay versión nueva, y solo el principio: el
# fichero entero pasa de 180 KB y lo reciente va arriba.
RUTA_CHANGELOG = "CHANGELOG.md"
MAX_BYTES_CHANGELOG = 128 * 1024
MAX_NOVEDADES = 8
MAX_CARACTERES_NOVEDAD = 8000
_PATRON_SECCION = re.compile(r"^## \[(\d+\.\d+\.\d+)\][ \t]*(?:[\u2014\u2013-][ \t]*(\S+))?[ \t]*$", re.M)
_PATRON_REPOSITORIO = re.compile(r"^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$")
_PATRON_RAMA = re.compile(r"^[A-Za-z0-9._/-]+$")

# Dos pestañas abiertas no tienen por qué preguntar dos veces: la segunda espera
# a la primera y se encuentra la respuesta ya guardada.
_cerrojo = threading.Lock()


def _archivoCache() -> Path:
    return paths.TMP_DIR / NOMBRE_CACHE


def _ahora() -> datetime:
    return datetime.now().astimezone()


def _segundosDesde(marca) -> float | None:
    try:
        momento = datetime.fromisoformat(str(marca))
    except (TypeError, ValueError):
        return None
    if momento.tzinfo is None:
        momento = momento.astimezone()
    return max(0.0, (_ahora() - momento).total_seconds())


def _tupla(version) -> tuple[int, ...] | None:
    try:
        partes = str(version).strip().split(".")
        return tuple(int(p) for p in partes) if len(partes) == 3 else None
    except (TypeError, ValueError):
        return None


def hayNueva(instalada, publicada) -> bool | None:
    """`True`, `False`, o `None` si alguna de las dos no es comparable.

    `None` no es lo mismo que `False`: el panel no debe decir «estás al día»
    cuando lo que pasa es que no ha podido saberlo.
    """
    a, b = _tupla(instalada), _tupla(publicada)
    if a is None or b is None:
        return None
    return b > a


def _origen() -> tuple[str, str] | None:
    """Repositorio y rama configurados, o `None` si no son válidos."""
    repositorio = settings.actualizacionRepositorio().strip().strip("/")
    rama = settings.actualizacionRama().strip().strip("/")

    # El host es fijo, así que esto no puede acabar llamando a otro sitio; lo
    # que evita es que un valor con `..` o con espacios pida una ruta absurda.
    if not _PATRON_REPOSITORIO.match(repositorio) or not _PATRON_RAMA.match(rama):
        log.warning("Repositorio o rama no válidos: %r / %r", repositorio, rama)
        return None
    if ".." in repositorio or ".." in rama:
        return None
    return repositorio, rama


def _url(ruta: str = RUTA_VERSION, ref: str | None = None) -> str | None:
    """URL de un fichero del repositorio en `ref` (por defecto, la rama)."""
    origen = _origen()
    if origen is None:
        return None
    repositorio, rama = origen
    # La rama va en la query: una rama con `/` tiene que ir codificada entera.
    return PLANTILLA_URL.format(repositorio=repositorio, rama=quote(ref or rama, safe=""), ruta=ruta)


def _leerUrl(url: str, maximo: int, accept: str = ACCEPT_CONTENIDO) -> str:
    peticion = Request(url, headers={
        "User-Agent": f"PorfolioManager/{__version__}",
        "Accept": accept,
        "X-GitHub-Api-Version": VERSION_API_GITHUB,
    })
    with urlopen(peticion, timeout=settings.actualizacionTimeout()) as respuesta:
        return respuesta.read(maximo).decode("utf-8", errors="replace")


def _descargar(url: str) -> str:
    return _leerUrl(url, MAX_BYTES)


def _descargarRelease(url: str) -> str:
    return _leerUrl(url, MAX_BYTES_RELEASE, ACCEPT_JSON)


def _descargarChangelog(url: str) -> str:
    return _leerUrl(url, MAX_BYTES_CHANGELOG)


def extraerNovedades(texto, instalada) -> list[dict]:
    """Las secciones del changelog posteriores a `instalada`, de la más nueva a
    la más vieja: `[{"version", "fecha", "texto"}]`, el texto en Markdown.

    El fichero llega cortado, así que la última sección del trozo puede estar a
    medias: solo se da por buena una sección si después viene otra cabecera.
    """
    texto = (texto or "").replace("\r\n", "\n")
    cabeceras = list(_PATRON_SECCION.finditer(texto))
    base = _tupla(instalada)
    novedades = []

    for i, cabecera in enumerate(cabeceras):
        if len(novedades) >= MAX_NOVEDADES or i + 1 >= len(cabeceras):
            break
        version = _tupla(cabecera.group(1))
        if base is not None and version <= base:
            break
        cuerpo = texto[cabecera.end():cabeceras[i + 1].start()].strip()
        # El separador `---` entre versiones no es contenido.
        cuerpo = re.sub(r"\n-{3,}\s*$", "", cuerpo).strip()
        if len(cuerpo) > MAX_CARACTERES_NOVEDAD:
            cuerpo = cuerpo[:MAX_CARACTERES_NOVEDAD].rsplit("\n", 1)[0] + "\n\n…"
        novedades.append({"version": cabecera.group(1), "fecha": cabecera.group(2), "texto": cuerpo})

    return novedades


def _consultarNovedades(ref: str | None = None) -> list[dict]:
    """Novedades desde la instalada. Un fallo deja la lista vacía y nada más:
    no saber qué trae no cambia que haya versión nueva."""
    url = _url(RUTA_CHANGELOG, ref)
    if url is None:
        return []
    try:
        return extraerNovedades(_descargarChangelog(url), __version__)
    except (TimeoutError, URLError, OSError, ValueError) as error:
        log.info("No se pudieron leer las novedades: %s", error)
        return []


def _extraer(texto) -> str | None:
    encontrado = _PATRON_VERSION.search(texto or "")
    return encontrado.group(1) if encontrado else None


def _leerCache() -> dict | None:
    try:
        datos = json.loads(_archivoCache().read_text("utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as error:
        log.warning("No se pudo leer %s: %s", NOMBRE_CACHE, error)
        return None
    return datos if isinstance(datos, dict) else None


def _guardarCache(publicada, error, novedades=None) -> dict:
    datos = {
        "publicada": publicada,
        "error": error,
        "momento": _ahora().isoformat(),
        "instalada": __version__,
        "novedades": novedades or [],
    }
    try:
        paths.TMP_DIR.mkdir(parents=True, exist_ok=True)
        escribirJsonAtomico(_archivoCache(), datos)
    except OSError as fallo:
        # Sin caché se sigue funcionando: solo se pregunta más de la cuenta.
        log.warning("No se pudo guardar %s: %s", NOMBRE_CACHE, fallo)
    return datos


def _vigente(cache, forzar: bool) -> bool:
    if not cache:
        return False
    # La caché vive en el volumen de datos y sobrevive a las actualizaciones: tras
    # instalar una versión nueva seguiría diciendo lo que GitHub contestó antes.
    if cache.get("instalada") != __version__:
        return False
    edad = _segundosDesde(cache.get("momento"))
    if edad is None:
        return False
    if forzar:
        return edad < ESPERA_MINIMA_FORZADO_SEGUNDOS
    if cache.get("error"):
        return edad < ESPERA_TRAS_FALLO_SEGUNDOS
    return edad < settings.actualizacionCacheSegundos()


def _versionDeRelease(repositorio: str) -> str | None:
    """Versión de la última release, o `None` si el repositorio no tiene ninguna.

    Los demás fallos salen como excepción: con GitHub limitando consultas no se
    puede pasar a leer la rama y anunciar una versión que aún no está publicada.
    """
    try:
        datos = json.loads(_descargarRelease(URL_RELEASE.format(repositorio=repositorio)))
    except HTTPError as error:
        if error.code == 404:
            return None
        raise
    etiqueta = datos.get("tag_name") if isinstance(datos, dict) else None
    version = str(etiqueta or "").removeprefix("v")
    return version if _tupla(version) else None


def _consultarAGithub() -> tuple[str | None, str | None, str | None]:
    """Devuelve `(version, error, ref)`. De aquí no sale ninguna excepción.

    `ref` es la etiqueta de la release, o `None` si la versión sale de la rama.
    """
    origen = _origen()
    if origen is None:
        return None, "El repositorio o la rama configurados no son válidos", None
    repositorio, rama = origen

    try:
        if rama == RAMA_CON_RELEASES:
            publicada = _versionDeRelease(repositorio)
            if publicada:
                return publicada, None, f"v{publicada}"
        publicada = _extraer(_descargar(_url()))
    except HTTPError as error:
        if error.code == 404:
            return None, "GitHub no encuentra el repositorio o la rama configurados", None
        # La API sin token responde 403 o 429 al agotar las 60 peticiones/hora.
        if error.code in (403, 429):
            return None, f"GitHub limita las consultas ahora mismo ({error.code}); prueba más tarde", None
        return None, f"GitHub respondió {error.code}", None
    except (TimeoutError, URLError, OSError) as error:
        return None, f"No se pudo conectar con GitHub ({error})", None
    except ValueError:
        return None, "GitHub no ha devuelto una respuesta legible", None

    if publicada is None:
        return None, "La respuesta de GitHub no declara ninguna versión", None

    return publicada, None, None


def _respuesta(cache, activo=True) -> dict:
    publicada = (cache or {}).get("publicada")
    return {
        "activo": activo,
        "publicada": publicada,
        "hayNueva": hayNueva(__version__, publicada) if publicada else None,
        "comprobado": (cache or {}).get("momento"),
        "error": (cache or {}).get("error"),
        "novedades": (cache or {}).get("novedades") or [],
        "repositorio": settings.actualizacionRepositorio(),
        "rama": settings.actualizacionRama(),
    }


def consultar(forzar: bool = False) -> dict:
    """Versión publicada, de la caché o preguntando. No lanza nunca."""
    if not settings.comprobarVersionRemota():
        return _respuesta(None, activo=False)

    cache = _leerCache()
    if _vigente(cache, forzar):
        return _respuesta(cache)

    with _cerrojo:
        # Otra petición pudo preguntar mientras esta esperaba el cerrojo.
        cache = _leerCache()
        if _vigente(cache, forzar):
            return _respuesta(cache)

        publicada, error, ref = _consultarAGithub()
        novedades = []
        if error:
            log.info("No se pudo comprobar la versión publicada: %s", error)
            # Se conserva la última versión conocida: saber que hace seis horas
            # había una 1.8.0 es más útil que un hueco por un corte de red.
            publicada = publicada or (cache or {}).get("publicada")
            if cache and cache.get("publicada") == publicada:
                novedades = cache.get("novedades") or []
        elif hayNueva(__version__, publicada):
            novedades = _consultarNovedades(ref)
        cache = _guardarCache(publicada, error, novedades)

    return _respuesta(cache)


__all__ = [
    "ESPERA_MINIMA_FORZADO_SEGUNDOS",
    "ESPERA_TRAS_FALLO_SEGUNDOS",
    "NOMBRE_CACHE",
    "consultar",
    "hayNueva",
]
