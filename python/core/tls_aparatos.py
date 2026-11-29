"""Aparatos que han entrado por el puerto HTTPS, para enseñarlos en Ajustes.

**De dónde salen los datos.** Caddy termina el TLS y la aplicación solo ve
HTTP, así que no sabe por sí misma con qué versión de TLS ni con qué nombre ha
llegado nadie. El sitio cifrado que genera `tls.construirCaddyfile()` añade a
cada petición las cabeceras de `tls.CABECERAS_TLS` y aquí se apuntan. La IP es
la que deja ProxyFix en `request.remote_addr`.

**Cuándo se fía de ellas.** Solo con un proxy declarado (`proxy_saltos` > 0) y
con la petición marcada como cifrada (`request.is_secure`, de
X-Forwarded-Proto, que Caddy fija él mismo). Sin proxy delante, esas cabeceras
las podría escribir cualquiera. Con el HTTPS impuesto por .env el proxy no es el
nuestro y no hay garantía de que las limpie: el aparato se apunta igual, pero
sin datos del handshake.

**Por qué un fichero y no la base de datos.** Las bases de datos son una por
cartera y esto es del servidor, como `data/tls/estado.json` o
`data/sesion/estado.json`. Va bajo bloqueo entre procesos por lo mismo que
`core/sesion.py`: con varios workers de gunicorn, dos escrituras a la vez se
pisarían.

**Por qué no se escribe en cada petición.** Una página carga decenas de
recursos. Cada worker recuerda en memoria cuándo apuntó por última vez a cada
aparato y no vuelve a tocar el disco hasta pasado `REFRESCO_SEGUNDOS`, salvo
que el aparato acabe de iniciar sesión, que es justo el dato que interesa ver.

**Qué es un aparato.** La pareja IP y User-Agent. Es lo que se puede saber sin
poner nada en el navegador: dos navegadores del mismo portátil son dos
aparatos, y un móvil que cambia de IP aparece dos veces. Para avisar de quién
entra basta.
"""

import hashlib
import json
import logging
import time
from datetime import UTC, datetime

from core import paths
from core.bloqueo import BloqueoOcupado, exclusivo
from core.escritura import escribirJsonAtomico
from core.tls import CABECERAS_TLS

log = logging.getLogger(__name__)

TLS_DIR = paths.DATA_DIR / "tls"
APARATOS_FILE = TLS_DIR / "aparatos.json"
LOCK_FILE = TLS_DIR / "aparatos.lock"

# Tope de aparatos guardados. Cualquiera que llegue al puerto puede abrir un
# TLS sin haber iniciado sesión (un escáner de la red, un navegador que prueba
# la página de login), y el fichero no puede crecer sin fin por eso. Al pasarse
# se olvidan los que llevan más tiempo sin aparecer.
MAX_APARATOS = 200

# Cada cuánto se vuelve a escribir la última vez que se vio un aparato.
REFRESCO_SEGUNDOS = 300

# Sesiones que se recuerdan por aparato para poder cerrarlas. Cada login abre
# una nueva; las viejas caducan o se cierran solas, y con unas pocas basta para
# cubrir el cambio de pestaña o el login repetido del mismo navegador.
MAX_SESIONES_POR_APARATO = 5

# Longitud máxima de cada campo que llega en una cabecera. Un User-Agent normal
# ronda los 150 caracteres; lo que pase de aquí no aporta nada en la lista.
MAX_CAMPO = 300

# Marca en memoria de cuándo apuntó este worker cada aparato: clave → (momento,
# conSesion, último sid). Se vacía entera al pasar del doble del tope, que solo pasa si
# alguien barre la red con User-Agents inventados.
_vistos: dict[str, tuple[float, bool, str | None]] = {}

# Por qué marca se reconoce cada sistema y cada navegador en el User-Agent. El
# orden importa: un Edge lleva también «Chrome/» y «Safari/», y un Android lleva
# «Linux», así que se mira de lo más concreto a lo más general.
_SISTEMAS = (
    ("iPhone", "iPhone"),
    ("iPad", "iPad"),
    ("Android", "Android"),
    ("CrOS", "ChromeOS"),
    ("Windows", "Windows"),
    ("Macintosh", "macOS"),
    ("Mac OS X", "macOS"),
    ("Linux", "Linux"),
)
_NAVEGADORES = (
    ("Edg/", "Edge"),
    ("EdgiOS", "Edge"),
    ("OPR/", "Opera"),
    ("Firefox/", "Firefox"),
    ("FxiOS", "Firefox"),
    ("SamsungBrowser", "Samsung Internet"),
    ("CriOS", "Chrome"),
    ("Chrome/", "Chrome"),
    ("Shortcuts", "Atajos de iOS"),
    ("Safari/", "Safari"),
)


# ── Lógica pura ───────────────────────────────────────────────────────────────

def _recortar(valor: str | None) -> str:
    return (valor or "").strip()[:MAX_CAMPO]


def claveAparato(ip: str, userAgent: str) -> str:
    """Identificador estable de un aparato, sin enseñar la IP en la URL.

    Args:
        ip: Dirección del cliente.
        userAgent: User-Agent tal y como llega.

    Returns:
        16 caracteres hexadecimales.

    Example:
        >>> len(claveAparato("192.168.1.20", "Mozilla/5.0"))
        16
    """
    return hashlib.sha256(f"{ip}\n{userAgent}".encode()).hexdigest()[:16]


def describirUserAgent(userAgent: str) -> dict:
    """Sistema y navegador en palabras, para no enseñar el User-Agent en bruto.

    Args:
        userAgent: User-Agent tal y como llega.

    Returns:
        `sistema` y `navegador`. Lo que no se reconoce queda en None, salvo el
        navegador de un cliente que no lo es (curl, una librería), que se
        nombra por el primer producto del User-Agent.

    Example:
        >>> describirUserAgent("curl/8.5.0")
        {'sistema': None, 'navegador': 'curl'}
    """
    sistema = next((nombre for marca, nombre in _SISTEMAS if marca in userAgent), None)
    navegador = next((nombre for marca, nombre in _NAVEGADORES if marca in userAgent), None)
    if navegador is None and userAgent and not userAgent.startswith("Mozilla/"):
        navegador = userAgent.split("/", 1)[0].split(" ", 1)[0] or None
    return {"sistema": sistema, "navegador": navegador}


def datosDePeticion(
    ip: str, userAgent: str, cabeceras, conSesion: bool, *, fiarseDelProxy: bool, sid: str | None = None,
) -> dict:
    """Lo que se apunta de una petición cifrada.

    Args:
        ip: Dirección del cliente (la que deja ProxyFix).
        userAgent: User-Agent de la petición.
        cabeceras: Cualquier objeto con `.get(nombre)`, como `request.headers`.
        conSesion: Si la petición llega con la sesión iniciada.
        fiarseDelProxy: Si las cabeceras del handshake las pone nuestro Caddy.
            Con False, esos campos quedan vacíos.
        sid: Identificador de la sesión de la petición (`core.sesion.SID`),
            para poder cerrarla después desde Ajustes. Solo cuenta con sesión.

    Returns:
        Los campos del aparato, sin las marcas de tiempo. `sid` va aparte de los
        demás: `fusionar()` lo mete en la lista de sesiones del aparato.
    """
    ip = _recortar(ip) or "desconocida"
    userAgent = _recortar(userAgent)
    datos = {
        "id": claveAparato(ip, userAgent),
        "ip": ip,
        "userAgent": userAgent,
        **describirUserAgent(userAgent),
        "conSesion": bool(conSesion),
        "sid": sid if conSesion and isinstance(sid, str) and sid else None,
    }
    for campo, (cabecera, _marcador) in CABECERAS_TLS.items():
        datos[campo] = (_recortar(cabeceras.get(cabecera)) or None) if fiarseDelProxy else None
    return datos


def fusionar(guardado: dict | None, nuevo: dict, momento: str) -> dict:
    """Junta lo que ya se sabía de un aparato con lo que trae esta petición.

    Args:
        guardado: Entrada anterior, o None si es la primera vez.
        nuevo: Salida de `datosDePeticion()`.
        momento: Marca de tiempo ISO de esta petición.

    Returns:
        La entrada actualizada. `conSesion` se queda en True una vez visto: lo
        que dice es si ese aparato ha llegado a entrar, no si lo hizo en la
        última petición (la de un recurso público de la página de login, por
        ejemplo). `sesiones` guarda los últimos `MAX_SESIONES_POR_APARATO`
        identificadores, del más antiguo al más reciente.
    """
    anterior = guardado or {}
    campos = {k: v for k, v in nuevo.items() if k != "sid"}
    sesiones = [s for s in anterior.get("sesiones") or [] if isinstance(s, str) and s]
    sid = nuevo.get("sid")
    if sid:
        sesiones = [s for s in sesiones if s != sid] + [sid]
    return {
        **campos,
        "conSesion": nuevo["conSesion"] or bool(anterior.get("conSesion")),
        "sesiones": sesiones[-MAX_SESIONES_POR_APARATO:],
        "primeraVez": anterior.get("primeraVez") or momento,
        "ultimaVez": momento,
    }


def vistaPublica(aparato: dict) -> dict:
    """La entrada tal y como sale por la API: sin los identificadores de sesión.

    El identificador solo no abre ninguna sesión (la cookie va firmada), pero es
    lo que se compara al revocar y no tiene por qué salir del servidor. La
    interfaz solo necesita saber cuántas hay.

    Args:
        aparato: Entrada guardada.

    Returns:
        Copia con `sesiones` sustituida por su número.
    """
    return {**aparato, "sesiones": len(aparato.get("sesiones") or [])}


def podar(aparatos: dict, maximo: int | None = None) -> dict:
    """Deja como mucho `maximo` aparatos, quitando los que hace más que no se ven.

    Args:
        aparatos: clave → entrada.
        maximo: Tope de entradas; por defecto, `MAX_APARATOS` tal y como esté
            al llamar (no al importar, para que se pueda ajustar).

    Returns:
        Un dict nuevo con los que se quedan.
    """
    if maximo is None:
        maximo = MAX_APARATOS
    if len(aparatos) <= maximo:
        return dict(aparatos)
    recientes = sorted(aparatos.items(), key=lambda par: par[1].get("ultimaVez") or "", reverse=True)
    return dict(recientes[:maximo])


def tocaEscribir(clave: str, conSesion: bool, ahora: float, sid: str | None = None) -> bool:
    """¿Hay que llevar esta petición al disco o ya está apuntada?

    Args:
        clave: `claveAparato()` del aparato.
        conSesion: Si esta petición llega con la sesión iniciada.
        ahora: Momento actual en segundos.
        sid: Identificador de la sesión de la petición, si la hay.

    Returns:
        True la primera vez que este worker ve el aparato, pasado
        `REFRESCO_SEGUNDOS` desde la última escritura, si acaba de iniciar
        sesión o si llega con una sesión distinta de la última apuntada. Esto
        último es lo que hace que «Cerrar su sesión» cierre la de ahora y no la
        de hace cinco minutos.
    """
    visto = _vistos.get(clave)
    if visto is None:
        return True
    momento, yaConSesion, ultimoSid = visto
    return (
        ahora - momento >= REFRESCO_SEGUNDOS
        or (conSesion and not yaConSesion)
        or bool(sid and sid != ultimoSid)
    )


def _marcarVisto(clave: str, conSesion: bool, ahora: float, sid: str | None = None) -> None:
    if len(_vistos) > 2 * MAX_APARATOS:
        _vistos.clear()
    anterior = _vistos.get(clave)
    _vistos[clave] = (
        ahora,
        conSesion or bool(anterior and anterior[1]),
        sid or (anterior[2] if anterior else None),
    )


# ── Fichero ───────────────────────────────────────────────────────────────────

def _leerFichero() -> dict:
    """Los aparatos guardados. Nunca lanza: un fichero roto es una lista vacía.

    Es una lista informativa; perderla no deja a nadie fuera, y reventar aquí
    tumbaría la respuesta a la que va enganchado el registro.
    """
    try:
        datos = json.loads(APARATOS_FILE.read_text("utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as e:
        log.warning("[tls] aparatos.json ilegible (%s); se empieza una lista nueva", e)
        return {}
    aparatos = datos.get("aparatos") if isinstance(datos, dict) else None
    if not isinstance(aparatos, dict):
        return {}
    return {str(k): v for k, v in aparatos.items() if isinstance(v, dict)}


def _modificar(cambio) -> bool:
    """Aplica `cambio(aparatos)` bajo bloqueo y guarda. False si no se pudo.

    Args:
        cambio: Recibe el dict de aparatos y devuelve el que hay que guardar.
    """
    try:
        with exclusivo(LOCK_FILE, espera=1.0, obligatorio=False):
            aparatos = podar(cambio(_leerFichero()))
            escribirJsonAtomico(APARATOS_FILE, {"aparatos": aparatos})
            return True
    except BloqueoOcupado:  # pragma: no cover - obligatorio=False no lo lanza
        return False
    except OSError as e:
        log.warning("[tls] No se pudo guardar aparatos.json: %s", e)
        return False


def anotar(datos: dict, ahora: float | None = None) -> bool:
    """Apunta un aparato si toca. Devuelve si se ha escrito.

    Args:
        datos: Salida de `datosDePeticion()`.
        ahora: Momento en segundos; por defecto, el actual.

    Returns:
        True si se ha llevado al disco; False si no tocaba o no se ha podido.
    """
    momentoSegundos = time.time() if ahora is None else ahora
    sid = datos.get("sid")
    if not tocaEscribir(datos["id"], datos["conSesion"], momentoSegundos, sid):
        return False

    momento = datetime.fromtimestamp(momentoSegundos, UTC).isoformat(timespec="seconds")

    def cambio(aparatos: dict) -> dict:
        aparatos[datos["id"]] = fusionar(aparatos.get(datos["id"]), datos, momento)
        return aparatos

    escrito = _modificar(cambio)
    if escrito:
        _marcarVisto(datos["id"], datos["conSesion"], momentoSegundos, sid)
    return escrito


def listar() -> list[dict]:
    """Los aparatos guardados, del que se ha visto más recientemente al que menos.

    Returns:
        Una entrada por aparato, en su `vistaPublica()`.
    """
    aparatos = sorted(_leerFichero().values(), key=lambda a: a.get("ultimaVez") or "", reverse=True)
    return [vistaPublica(a) for a in aparatos]


def buscar(aparatoId: str) -> dict | None:
    """La entrada completa de un aparato, con sus sesiones, o None si no está.

    Solo para uso interno: lo que devuelve no debe salir por la API tal cual.
    """
    return _leerFichero().get(aparatoId)


def sesionesDeIp(ip: str) -> list[str]:
    """Todas las sesiones apuntadas de los aparatos que entran desde `ip`.

    Args:
        ip: Dirección exacta, ya normalizada.

    Returns:
        Identificadores sin repetir.
    """
    sesiones: list[str] = []
    for aparato in _leerFichero().values():
        if aparato.get("ip") == ip:
            sesiones.extend(s for s in aparato.get("sesiones") or [] if s not in sesiones)
    return sesiones


def quitarSesiones(sids) -> bool:
    """Borra de todos los aparatos los identificadores ya revocados.

    Así la ficha deja de contar sesiones que ya no valen, y una segunda
    pulsación de «Cerrar sesión» dice que no queda ninguna en vez de revocar
    lo mismo otra vez.

    Args:
        sids: Identificadores que se acaban de revocar.

    Returns:
        Si se ha podido guardar.
    """
    quitar = set(sids)
    # Este worker también los olvida: si el aparato vuelve a entrar con la misma
    # cookie (rechazada ya), no debe parecer que sigue teniendo esa sesión.
    for clave, (momento, conSesion, ultimoSid) in list(_vistos.items()):
        if ultimoSid in quitar:
            _vistos[clave] = (momento, conSesion, None)

    def cambio(aparatos: dict) -> dict:
        for aparato in aparatos.values():
            aparato["sesiones"] = [s for s in aparato.get("sesiones") or [] if s not in quitar]
        return aparatos

    return _modificar(cambio)


def olvidar() -> bool:
    """Vacía la lista. Devuelve si se ha podido guardar.

    También se olvida la memoria de este worker, para que el aparato desde el
    que se ha vaciado vuelva a aparecer en su siguiente petición y no dentro de
    cinco minutos. Los demás workers lo harán al pasar su `REFRESCO_SEGUNDOS`.
    """
    _vistos.clear()
    return _modificar(lambda _aparatos: {})


__all__ = [
    "APARATOS_FILE", "MAX_APARATOS", "MAX_SESIONES_POR_APARATO", "REFRESCO_SEGUNDOS",
    "anotar", "buscar", "claveAparato", "datosDePeticion", "describirUserAgent", "fusionar",
    "listar", "olvidar", "podar", "quitarSesiones", "sesionesDeIp", "tocaEscribir", "vistaPublica",
]
