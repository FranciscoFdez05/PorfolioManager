"""IPs bloqueadas desde Ajustes › HTTPS: la aplicación les responde 403 a todo.

**Qué bloquea y qué no.** Se bloquea por IP porque es lo único que el cliente
no elige: el User-Agent lo escribe él, y bloquear por «este navegador» se
saltaría cambiándolo. Se aplica a toda la aplicación, también al login y al
puerto en claro; si no, el aparato bloqueado volvería a entrar por
`http://<ip>:5080`. Lo que no puede impedir es la conexión TCP ni el handshake:
eso lo hace Caddy antes de que la petición llegue aquí.

**Qué no se puede bloquear.** La IP desde la que se está pidiendo el bloqueo
(lo comprueba `core/tls_gestion.py`) y las de loopback: por 127.0.0.1 entran el
healthcheck del contenedor y el acceso de emergencia desde el propio servidor,
y bloquearlas dejaría a Docker reiniciando la aplicación en bucle.

**Si aun así te quedas fuera,** se borra `data/tls/bloqueados.json` en el
servidor (o se quita la IP del fichero) y vuelve a entrar en la siguiente
petición, sin reiniciar nada.

**Coste por petición.** Se consulta en cada petición, así que no se lee el JSON
cada vez: se mira la fecha y el tamaño del fichero y solo se vuelve a leer si
han cambiado, que es como se entera un worker de lo que ha bloqueado otro.
"""

import ipaddress
import json
import logging
from datetime import UTC, datetime

from core import paths
from core.bloqueo import BloqueoOcupado, exclusivo
from core.escritura import escribirJsonAtomico

log = logging.getLogger(__name__)

TLS_DIR = paths.DATA_DIR / "tls"
BLOQUEOS_FILE = TLS_DIR / "bloqueados.json"
LOCK_FILE = TLS_DIR / "bloqueados.lock"

# Tope de IPs bloqueadas. Esto es para echar a un aparato concreto de la red de
# casa, no un cortafuegos: una lista larga es señal de que hace falta otra cosa.
MAX_BLOQUEOS = 100

# Caché por proceso: firma del fichero (mtime en ns, tamaño) → IPs bloqueadas.
_cache: dict = {"firma": None, "ips": frozenset()}


def normalizarIp(texto) -> str | None:
    """La IP en su forma canónica, o None si no es una IP.

    Una IPv4 escrita como IPv6 (`::ffff:192.168.1.20`, como la dan algunos
    sockets de doble pila) se convierte a IPv4: si no, la misma dirección
    podría bloquearse con una forma y entrar con la otra.

    Args:
        texto: Lo que haya llegado.

    Returns:
        La IP normalizada.

    Example:
        >>> normalizarIp(" ::ffff:192.168.1.20 ")
        '192.168.1.20'
    """
    if not isinstance(texto, str):
        return None
    try:
        ip = ipaddress.ip_address(texto.strip())
    except ValueError:
        return None
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return str(ip)


def esProtegida(ip: str) -> bool:
    """¿Es una IP que nunca se puede bloquear? Hoy, las de loopback."""
    try:
        return ipaddress.ip_address(ip).is_loopback
    except ValueError:
        return False


def _leerFichero() -> dict:
    """IP → datos del bloqueo. Nunca lanza: un fichero roto se lee como vacío.

    Caer del lado de «nadie bloqueado» es lo seguro aquí: al revés, un JSON
    corrupto podría dejar fuera a todo el mundo y sin interfaz para arreglarlo.
    Se registra en el log para que se note.
    """
    try:
        datos = json.loads(BLOQUEOS_FILE.read_text("utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as e:
        log.warning("[tls] bloqueados.json ilegible (%s); no se bloquea a nadie hasta arreglarlo", e)
        return {}
    ips = datos.get("ips") if isinstance(datos, dict) else None
    if not isinstance(ips, dict):
        return {}
    return {ip: v for ip, v in ips.items() if normalizarIp(ip) == ip and isinstance(v, dict)}


def _firma():
    try:
        estado = BLOQUEOS_FILE.stat()
    except OSError:
        return None
    return (estado.st_mtime_ns, estado.st_size)


def estaBloqueada(ip: str | None) -> bool:
    """¿Hay que rechazar esta petición? Pensada para llamarse en cada una.

    Args:
        ip: `request.remote_addr`, tal cual.

    Returns:
        True si la IP, normalizada, está en la lista.
    """
    normalizada = normalizarIp(ip)
    if not normalizada:
        return False
    firma = _firma()
    if firma is None:
        return False
    if firma != _cache["firma"]:
        _cache["ips"] = frozenset(_leerFichero())
        _cache["firma"] = firma
    return normalizada in _cache["ips"]


def lista() -> list[dict]:
    """Las IPs bloqueadas, de la más reciente a la más antigua.

    Returns:
        `{"ip", "desde"}` por cada una.
    """
    entradas = [{"ip": ip, "desde": datos.get("desde")} for ip, datos in _leerFichero().items()]
    return sorted(entradas, key=lambda e: e["desde"] or "", reverse=True)


def _modificar(cambio) -> bool:
    try:
        with exclusivo(LOCK_FILE, espera=1.0, obligatorio=False):
            ips = cambio(_leerFichero())
            escribirJsonAtomico(BLOQUEOS_FILE, {"ips": ips})
            return True
    except BloqueoOcupado:  # pragma: no cover - obligatorio=False no lo lanza
        return False
    except OSError as e:
        log.error("[tls] No se pudo guardar bloqueados.json: %s", e)
        return False


class ListaLlena(Exception):
    """Ya hay `MAX_BLOQUEOS` IPs bloqueadas."""


def bloquear(ip: str) -> bool:
    """Añade una IP ya validada a la lista. Si ya estaba, no cambia su fecha.

    Args:
        ip: IP normalizada (`normalizarIp`) y que no sea protegida.

    Returns:
        Si se ha podido guardar.

    Raises:
        ListaLlena: Si la lista ya está en el tope y la IP no estaba.
    """
    momento = datetime.now(UTC).isoformat(timespec="seconds")

    def cambio(ips: dict) -> dict:
        if ip not in ips and len(ips) >= MAX_BLOQUEOS:
            raise ListaLlena(f"Ya hay {MAX_BLOQUEOS} IPs bloqueadas: desbloquea alguna antes.")
        ips.setdefault(ip, {"desde": momento})
        return ips

    return _modificar(cambio)


def desbloquear(ip: str) -> bool:
    """Quita una IP de la lista. Devuelve si se ha podido guardar."""
    def cambio(ips: dict) -> dict:
        ips.pop(ip, None)
        return ips

    return _modificar(cambio)


__all__ = [
    "BLOQUEOS_FILE", "MAX_BLOQUEOS", "ListaLlena",
    "bloquear", "desbloquear", "esProtegida", "estaBloqueada", "lista", "normalizarIp",
]
