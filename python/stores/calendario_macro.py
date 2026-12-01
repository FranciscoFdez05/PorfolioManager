"""Calendario económico (publicaciones macro) para la página de Fundamentales.

Valida el intervalo y los países que pide la página, guarda unos minutos lo que
devuelve TradingView y deja el filtrado por importancia a la página: así cambiar
de filtro no cuesta ninguna petición.
"""

import logging
import re
import threading
import time
from collections.abc import Callable
from datetime import UTC, date, datetime, time as hora, timedelta

from providers import tradingview_macro

log = logging.getLogger(__name__)

# Los datos reales se publican a una hora fija y el resto del día no cambian:
# diez minutos de caché bastan para que el "Real" aparezca poco después.
CACHE_TTL_SEGUNDOS = 10 * 60
_CACHE_MAX = 64
# Un mes como mucho por petición: más no cabe en la vista y el servicio tarda.
MAX_DIAS = 31
# Las economías que más mueven los mercados de una cartera europea; la página
# deja quitar y poner países, pero solo de esta lista conocida.
PAISES_DISPONIBLES = ("US", "EU", "ES", "DE", "FR", "IT", "GB", "CH", "CN", "JP")
_PAIS_RE = re.compile(r"^[A-Z]{2}$")

_cache: dict = {}
_cacheLock = threading.Lock()


class PeticionMacroInvalida(ValueError):
    """Fechas o países no válidos. La ruta lo traduce a un 400."""


def _leerFecha(texto: str, campo: str) -> date:
    try:
        return date.fromisoformat(str(texto or "").strip())
    except ValueError as error:
        raise PeticionMacroInvalida(f"{campo} debe ser una fecha AAAA-MM-DD") from error


def normalizarPeticion(desdeTexto: str, hastaTexto: str, paisesTexto: str | None) -> tuple[date, date, tuple[str, ...]]:
    """Valida las fechas y los países que llegan en la petición.

    Args:
        desdeTexto: Primer día, `AAAA-MM-DD`.
        hastaTexto: Último día incluido, `AAAA-MM-DD`.
        paisesTexto: Códigos separados por comas; vacío o None son todos los disponibles.

    Returns:
        `(desde, hasta, paises)` con los países ordenados y sin repetir.

    Raises:
        PeticionMacroInvalida: Fechas ilegibles o al revés, intervalo de más de
            `MAX_DIAS` días o algún país fuera de `PAISES_DISPONIBLES`.

    Example:
        >>> normalizarPeticion("2026-12-01", "2026-12-07", "us,es")[2]
        ('ES', 'US')
    """
    desde = _leerFecha(desdeTexto, "desde")
    hasta = _leerFecha(hastaTexto, "hasta")
    if hasta < desde:
        raise PeticionMacroInvalida("hasta no puede ser anterior a desde")
    if (hasta - desde).days + 1 > MAX_DIAS:
        raise PeticionMacroInvalida(f"Como mucho {MAX_DIAS} días por petición")

    pedidos = [p.strip().upper() for p in str(paisesTexto or "").split(",") if p.strip()]
    if not pedidos:
        return desde, hasta, PAISES_DISPONIBLES
    desconocidos = [p for p in pedidos if not _PAIS_RE.match(p) or p not in PAISES_DISPONIBLES]
    if desconocidos:
        raise PeticionMacroInvalida(f"País no disponible: {', '.join(desconocidos[:3])}")
    return desde, hasta, tuple(sorted(set(pedidos)))


def _limitesUtc(desde: date, hasta: date) -> tuple[datetime, datetime]:
    """Del inicio del primer día al final del último, con un día de margen a cada lado.

    La página agrupa por la fecha local del navegador; con el margen, una
    publicación de madrugada en Asia o de noche en EE. UU. no se queda fuera por
    la diferencia horaria. La página descarta lo que caiga fuera de sus días.
    """
    inicio = datetime.combine(desde - timedelta(days=1), hora.min, tzinfo=UTC)
    fin = datetime.combine(hasta + timedelta(days=2), hora.min, tzinfo=UTC)
    return inicio, fin


def vaciarCache() -> None:
    """Olvida todo lo cacheado (para los tests y el botón Actualizar)."""
    with _cacheLock:
        _cache.clear()


def eventosMacro(
    desde: date,
    hasta: date,
    paises: tuple[str, ...],
    fetch: Callable | None = None,
    clock: Callable[[], float] = time.monotonic,
) -> list[dict]:
    """Publicaciones macro del intervalo, de la caché o de TradingView.

    Args:
        desde: Primer día.
        hasta: Último día incluido.
        paises: Países ya validados (ver `normalizarPeticion`).
        fetch: Sustituto de `tradingview_macro.fetchEventos` (tests).
        clock: Reloj para la caché (tests).

    Returns:
        Lista de eventos tal como los da `tradingview_macro.fetchEventos`.

    Raises:
        HTTPError, URLError: Si TradingView no contesta (no se cachea el fallo).
    """
    fetch = fetch or tradingview_macro.fetchEventos
    clave = (desde, hasta, paises)
    ahora = clock()
    with _cacheLock:
        entrada = _cache.get(clave)
    if entrada and ahora - entrada[0] < CACHE_TTL_SEGUNDOS:
        return entrada[1]

    inicio, fin = _limitesUtc(desde, hasta)
    eventos = fetch(inicio, fin, list(paises))
    with _cacheLock:
        if len(_cache) >= _CACHE_MAX:
            del _cache[min(_cache, key=lambda k: _cache[k][0])]
        _cache[clave] = (ahora, eventos)
    return eventos
