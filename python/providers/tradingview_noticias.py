"""Titulares y resúmenes de noticias de TradingView, sin API key.

Es el mismo servicio que alimenta el apartado de noticias de cada símbolo en
la web de TradingView: titulares filtrados por ticker (`MERCADO:TICKER`) y en
el idioma pedido, y el resumen corto de cada noticia bajo demanda. Igual que
el resto de proveedores, va por `providers.fetchJson` (timeouts, reintentos y
contador de uso de Ajustes › API).
"""

import logging
import re

from providers import fetchJson

log = logging.getLogger(__name__)

NOTICIAS_HEADLINES_URL = "https://news-headlines.tradingview.com/v2/headlines"
NOTICIAS_STORY_URL = "https://news-headlines.tradingview.com/v2/story"
NOTICIAS_WEB_BASE = "https://www.tradingview.com"

# Igual que la búsqueda de símbolos: el servicio de noticias es de la web y
# espera peticiones con pinta de navegador.
_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    "Accept": "application/json",
    "Origin": "https://www.tradingview.com",
    "Referer": "https://www.tradingview.com/",
}

# Los ids son `proveedor:hash:0` o `tag:dominio,año:id:0`; cualquier otra cosa
# no se reenvía a TradingView.
_ID_RE = re.compile(r"^[A-Za-z0-9_.,:\-]{1,200}$")
_STORY_PATH_RE = re.compile(r"^/news/[A-Za-z0-9_.,:\-]{1,200}/?$")


class NoticiaInvalida(ValueError):
    """Id de noticia con formato no válido. La ruta lo traduce a un 400."""


def _fetchJson(url: str, params: dict, timeout: float | None) -> dict:
    return fetchJson(url, params, timeout=timeout, provider="TradingView", headers=_HEADERS)


def _urlNoticia(storyPath: str) -> str | None:
    """Enlace a la noticia en la web de TradingView, o None si la ruta no tiene la forma esperada."""
    if not isinstance(storyPath, str) or not _STORY_PATH_RE.match(storyPath):
        return None
    return NOTICIAS_WEB_BASE + storyPath


def _normalizarTitular(item: dict) -> dict | None:
    """Los campos que usa la página; None si falta el id o el título."""
    noticiaId = str(item.get("id") or "")
    titulo = str(item.get("title") or "").strip()
    if not titulo or not _ID_RE.match(noticiaId):
        return None
    publicado = item.get("published")
    relacionados = item.get("relatedSymbols")
    return {
        "id": noticiaId,
        "titulo": titulo,
        "fuente": str(item.get("source") or item.get("provider") or "").strip(),
        "publicado": publicado if isinstance(publicado, int) else None,
        "url": _urlNoticia(item.get("storyPath")),
        # Urgencia 1 es la más alta en este servicio (noticias de última hora).
        "urgente": item.get("urgency") == 1,
        # Cuántos activos menciona: una noticia de muchos es de mercado en general.
        "simbolos": len(relacionados) if isinstance(relacionados, list) else 1,
    }


def fetchTitulares(ticker: str, lang: str, limite: int, timeout: float | None = None) -> list[dict]:
    """Últimos titulares de un ticker, del más reciente al más antiguo.

    Args:
        ticker: Ticker con mercado (`BME:SAN`).
        lang: Código de idioma de dos letras (`es`, `en`).
        limite: Máximo de titulares que devolver.
        timeout: Segundos máximos de la petición; None usa config.ini.

    Returns:
        Lista de `{id, titulo, fuente, publicado, url, urgente}`.

    Raises:
        HTTPError, URLError: Quien llama decide qué enseñar.
    """
    payload = _fetchJson(
        NOTICIAS_HEADLINES_URL,
        {"client": "web", "lang": lang, "symbol": ticker, "streaming": "false"},
        timeout,
    )
    titulares = []
    for item in payload.get("items") or []:
        titular = _normalizarTitular(item) if isinstance(item, dict) else None
        if titular:
            titulares.append(titular)
        if len(titulares) >= limite:
            break
    return titulares


def fetchResumen(noticiaId: str, lang: str, timeout: float | None = None) -> str:
    """Resumen corto de una noticia, tal como lo publica TradingView.

    Args:
        noticiaId: Id de la noticia (el que devuelve `fetchTitulares`).
        lang: Código de idioma de dos letras.
        timeout: Segundos máximos de la petición; None usa config.ini.

    Returns:
        El resumen, o cadena vacía si la noticia no lo trae (algunas agencias
        solo licencian el titular).

    Raises:
        NoticiaInvalida: Si el id no tiene la forma de un id de TradingView.
        HTTPError, URLError: Quien llama decide qué enseñar.
    """
    if not _ID_RE.match(noticiaId or ""):
        raise NoticiaInvalida("id de noticia no válido")
    payload = _fetchJson(NOTICIAS_STORY_URL, {"id": noticiaId, "lang": lang}, timeout)
    return str(payload.get("shortDescription") or "").strip()
