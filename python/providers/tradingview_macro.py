"""Calendario económico de TradingView, sin API key.

Es el servicio que alimenta el calendario económico de la web de TradingView:
publicaciones macro (IPC, PIB, empleo, decisiones de tipos...) de cada país,
con su importancia y los datos real, previsto y anterior. Igual que el resto de
proveedores, va por `providers.fetchJson` (timeouts, reintentos y contador de
uso de Ajustes › API).

Los títulos llegan siempre en inglés: el servicio no los traduce aunque se le
pida otro idioma.
"""

import logging
import re
from datetime import UTC, datetime

from providers import fetchJson

log = logging.getLogger(__name__)

MACRO_EVENTS_URL = "https://economic-calendar.tradingview.com/events"

# Como el resto de servicios web de TradingView, espera peticiones con pinta de navegador.
_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "application/json",
    "Origin": "https://www.tradingview.com",
    "Referer": "https://www.tradingview.com/",
}

# El servicio puntúa la importancia de -1 a 1; la página la enseña de 1 a 3,
# como las estrellas de Investing.
_IMPORTANCIA_A_NIVEL = {-1: 1, 0: 2, 1: 3}
_TEXTO_CORTO_RE = re.compile(r"^[\w .,%/()+\-&'\u2019:]{0,120}$", re.UNICODE)
MACRO_WEB_BASE = "https://www.tradingview.com"
# Ticker de indicador de TradingView: su página es /symbols/ECONOMICS-USPSP/.
_TICKER_RE = re.compile(r"^ECONOMICS:[A-Z0-9_]{2,30}$")
# La web de la fuente se enlaza tal cual: solo http(s), nada de javascript: ni data:.
_URL_RE = re.compile(r"^https?://[^\s\"'<>]{3,300}$", re.IGNORECASE)


def _enlaceIndicador(ticker) -> str | None:
    """Página del indicador en la web de TradingView, o None sin ticker válido."""
    texto = _texto(ticker, 40).upper()
    if not _TICKER_RE.match(texto):
        return None
    return f"{MACRO_WEB_BASE}/symbols/{texto.replace(':', '-')}/"


def _urlFuente(valor) -> str | None:
    texto = _texto(valor, 300)
    return texto if _URL_RE.match(texto) else None


def _numero(valor) -> float | None:
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        return None
    return float(valor)


def _texto(valor, maximo: int = 200) -> str:
    return str(valor or "").strip()[:maximo]


def _corto(valor) -> str:
    """Unidad o escala ("%", "B", "USD"); cualquier otra cosa se descarta."""
    texto = _texto(valor, 20)
    return texto if _TEXTO_CORTO_RE.match(texto) else ""


def _normalizarEvento(item: dict) -> dict | None:
    """Los campos que usa la página; None si falta lo imprescindible."""
    eventoId = _texto(item.get("id"), 40)
    titulo = _texto(item.get("title"))
    fecha = _texto(item.get("date"), 40)
    nivel = _IMPORTANCIA_A_NIVEL.get(item.get("importance"))
    if not eventoId or not titulo or not fecha or nivel is None:
        return None
    return {
        "id": eventoId,
        "titulo": titulo,
        "pais": _texto(item.get("country"), 4).upper(),
        "divisa": _texto(item.get("currency"), 6).upper(),
        "importancia": nivel,
        "fecha": fecha,
        "periodo": _texto(item.get("period"), 40),
        "real": _numero(item.get("actual")),
        "prevision": _numero(item.get("forecast")),
        "anterior": _numero(item.get("previous")),
        "unidad": _corto(item.get("unit")),
        "escala": _corto(item.get("scale")),
        "fuente": _texto(item.get("source"), 80),
        # Adónde lleva pulsar la fila: la página del indicador en TradingView
        # (histórico y explicación) y, si no la hay, la web del organismo.
        "enlace": _enlaceIndicador(item.get("ticker")),
        "fuenteUrl": _urlFuente(item.get("source_url")),
    }


def _iso(instante: datetime) -> str:
    return instante.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def fetchEventos(desde: datetime, hasta: datetime, paises: list[str], timeout: float | None = None) -> list[dict]:
    """Publicaciones macro entre dos instantes, de las más antiguas a las más recientes.

    Args:
        desde: Inicio del intervalo (con zona horaria).
        hasta: Fin del intervalo (con zona horaria).
        paises: Códigos de país de dos letras (`US`, `EU`, `ES`...).
        timeout: Segundos máximos de la petición; None usa config.ini.

    Returns:
        Lista de `{id, titulo, pais, divisa, importancia, fecha, periodo, real,
        prevision, anterior, unidad, escala, fuente, enlace, fuenteUrl}` con la
        importancia de 1 a 3, la fecha en ISO 8601 UTC y los enlaces a None
        cuando no los hay.

    Raises:
        HTTPError, URLError: Quien llama decide qué enseñar.
    """
    payload = _fetchJson(
        {
            "from": _iso(desde),
            "to": _iso(hasta),
            "countries": ",".join(paises),
            # -1 es la mínima: se piden todas y el filtro de importancia es de la página.
            "minImportance": "-1",
        },
        timeout,
    )
    eventos = []
    for item in payload.get("result") or []:
        evento = _normalizarEvento(item) if isinstance(item, dict) else None
        if evento:
            eventos.append(evento)
    eventos.sort(key=lambda e: (e["fecha"], -e["importancia"], e["titulo"]))
    return eventos


def _fetchJson(params: dict, timeout: float | None) -> dict:
    return fetchJson(MACRO_EVENTS_URL, params, timeout=timeout, provider="TradingView", headers=_HEADERS)
