"""Noticias y resultados trimestrales de los activos, para la página de Fundamentales.

Junta dos fuentes de TradingView sin ninguna lista por activo, bolsa o divisa:

* el scanner, en una sola petición para todos los tickers: último trimestre
  presentado frente al consenso, el siguiente, crecimiento interanual y precio
  objetivo de los analistas;
* el servicio de noticias, una petición por ticker (en paralelo), con los
  últimos titulares en el idioma de la app.

Cada parte que falla llega vacía con su mensaje de error: la página enseña
"sin datos", nunca un valor inventado, y un fallo en las noticias de un activo
no deja sin nada al resto.
"""

import logging
import re
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError, URLError

from providers import tradingview_client, tradingview_noticias
from providers.http import motivoConexion
from stores import importancia_noticias

log = logging.getLogger(__name__)

# Titulares y resultados cambian poco en minutos, y cada apertura de la página
# son tantas peticiones de noticias como activos: un cuarto de hora de caché
# evita repetirlas al ir y venir entre pestañas.
CACHE_TTL_SEGUNDOS = 15 * 60
_CACHE_MAX = 512
# Todas las que da el servicio: devuelve como mucho 200 por ticker y no admite
# paginar hacia atrás (se probaron to, before, page y offset). En español
# suelen cubrir de dos a tres meses. La página las muestra por tandas.
TITULARES_POR_ACTIVO = 200
_MAX_HILOS = 6
IDIOMA_POR_DEFECTO = "es"
_IDIOMA_RE = re.compile(r"^[a-z]{2}$")

_cache: dict = {}
_cacheLock = threading.Lock()

# Columna del scanner -> clave que usa la página, agrupadas por bloque.
_CAMPOS_ULTIMO = {
    "fecha": "earnings_release_date",
    "bpaReal": "earnings_per_share_fq",
    "bpaEstimado": "earnings_per_share_forecast_fq",
    "bpaSorpresaPct": "eps_surprise_percent_fq",
    "ventasReal": "revenue_fq",
    "ventasEstimado": "revenue_forecast_fq",
    "ventasSorpresaPct": "revenue_surprise_percent_fq",
}
_CAMPOS_PROXIMO = {
    "fecha": "earnings_release_next_date",
    "bpaEstimado": "earnings_per_share_forecast_next_fq",
    "ventasEstimado": "revenue_forecast_next_fq",
}
_CAMPOS_CRECIMIENTO = {
    "ventasInteranualPct": "total_revenue_yoy_growth_ttm",
    "beneficioInteranualPct": "net_income_yoy_growth_ttm",
}
_CAMPOS_OBJETIVO = {
    "medio": "price_target_average",
    "alto": "price_target_high",
    "bajo": "price_target_low",
}
_CAMPOS_DIVIDENDOS = {
    "exUltimo": "dividend_ex_date_recent",
    "pagoUltimo": "dividend_payment_date_recent",
    "importeUltimo": "dividend_amount_recent",
    "exProximo": "dividend_ex_date_upcoming",
    "pagoProximo": "dividend_payment_date_upcoming",
    "importeProximo": "dividend_amount_upcoming",
}


def normalizarIdioma(lang: str | None) -> str:
    """Código de idioma de dos letras en minúsculas, o el de por defecto.

    Args:
        lang: Lo que llega en la petición (`es`, `en-GB`...).

    Returns:
        `es`, `en`... nunca una cadena vacía ni algo que no sea un código.
    """
    codigo = str(lang or "").strip().lower()[:2]
    return codigo if _IDIOMA_RE.match(codigo) else IDIOMA_POR_DEFECTO


def _numero(valor) -> float | None:
    """El valor del scanner si es un número; None si no lo es (incluye bool)."""
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        return None
    return float(valor)


def _bloque(fila: dict, campos: dict[str, str]) -> dict | None:
    """Las claves de `campos` con su valor, o None si el bloque no trae ninguno."""
    bloque = {clave: _numero(fila.get(columna)) for clave, columna in campos.items()}
    return bloque if any(valor is not None for valor in bloque.values()) else None


def normalizarResultados(fila: dict | None) -> dict | None:
    """Agrupa la fila del scanner en los bloques que pinta la página.

    Args:
        fila: `{columna: valor}` de `tradingview_client.fetchResultados`.

    Returns:
        `{divisa, divisaCifras, precio, ultimo, proximo, crecimiento, objetivo,
        dividendos}` con None en cada bloque sin datos, o None si no hay
        ninguno (criptos, índices, materias primas).

    Example:
        >>> normalizarResultados({"currency": "USD", "earnings_per_share_fq": 2.1})["ultimo"]["bpaReal"]
        2.1
    """
    if not fila:
        return None
    bloques = {
        "ultimo": _bloque(fila, _CAMPOS_ULTIMO),
        "proximo": _bloque(fila, _CAMPOS_PROXIMO),
        "crecimiento": _bloque(fila, _CAMPOS_CRECIMIENTO),
        "objetivo": _bloque(fila, _CAMPOS_OBJETIVO),
        "dividendos": _bloque(fila, _CAMPOS_DIVIDENDOS),
    }
    if not any(bloques.values()):
        return None
    divisa = str(fila.get("currency") or "").upper() or None
    return {
        "divisa": divisa,
        # Ventas y BPA van en la divisa de los estados financieros, que no
        # tiene por qué ser la de cotización (un ADR cotiza en USD y reporta en EUR).
        "divisaCifras": str(fila.get("fundamental_currency_code") or "").upper() or divisa,
        "precio": _numero(fila.get("close")),
        **bloques,
    }


def _mensajeError(etiqueta: str, error: Exception) -> str:
    if isinstance(error, HTTPError):
        return f"{etiqueta} devolvió HTTP {error.code}"
    return f"No se pudo conectar con {etiqueta}: {motivoConexion(error, etiqueta)}"


def _deCache(clave: tuple, ahora: float):
    with _cacheLock:
        entrada = _cache.get(clave)
    if entrada and ahora - entrada[0] < CACHE_TTL_SEGUNDOS:
        return entrada[1]
    return None


def _aCache(clave: tuple, valor, ahora: float) -> None:
    with _cacheLock:
        if len(_cache) >= _CACHE_MAX:
            # Fuera la más antigua: con TTL corto y pocas claves basta.
            del _cache[min(_cache, key=lambda k: _cache[k][0])]
        _cache[clave] = (ahora, valor)


def vaciarCache() -> None:
    """Olvida todo lo cacheado (para los tests y el botón Actualizar)."""
    with _cacheLock:
        _cache.clear()


def _resultados(tickers: list[str], fetch: Callable, ahora: float) -> tuple[dict, str | None]:
    """`({ticker: resultados normalizados}, error)`; solo pide los que no están en caché."""
    salida = {}
    pendientes = []
    for ticker in tickers:
        cacheado = _deCache(("resultados", ticker), ahora)
        if cacheado is None:
            pendientes.append(ticker)
        else:
            salida[ticker] = cacheado["valor"]
    if not pendientes:
        return salida, None
    try:
        filas = fetch(pendientes)
    except (HTTPError, URLError) as error:
        log.warning("Resultados de TradingView no disponibles: %s", error)
        return salida, _mensajeError("TradingView", error)
    for ticker in pendientes:
        valor = normalizarResultados(filas.get(ticker))
        # Envuelto para que un "sin resultados" (None) también cuente como cacheado.
        _aCache(("resultados", ticker), {"valor": valor}, ahora)
        salida[ticker] = valor
    return salida, None


def conImportancia(titular: dict) -> dict:
    """El titular con su importancia estimada (`importancia` de 1 a 3 y `motivo`).

    Args:
        titular: Titular de `tradingview_noticias.fetchTitulares`.

    Returns:
        Un dict nuevo con los campos del titular más los de la estimación.
    """
    estimacion = importancia_noticias.clasificar(
        titular.get("titulo", ""), titular.get("simbolos", 1), bool(titular.get("urgente"))
    )
    return {**titular, **estimacion}


def _titulares(ticker: str, lang: str, fetch: Callable, ahora: float) -> tuple[list, str | None]:
    """`(titulares, error)` de un ticker, de la caché o del servicio de noticias."""
    clave = ("titulares", ticker, lang)
    cacheado = _deCache(clave, ahora)
    if cacheado is not None:
        return cacheado, None
    try:
        titulares = fetch(ticker, lang, TITULARES_POR_ACTIVO)
    except (HTTPError, URLError) as error:
        log.warning("Noticias de %s no disponibles: %s", ticker, error)
        return [], _mensajeError("TradingView", error)
    titulares = [conImportancia(t) for t in titulares]
    _aCache(clave, titulares, ahora)
    return titulares, None


def fundamentalesDeActivos(
    tickers: list[str],
    lang: str,
    fetchResultados: Callable | None = None,
    fetchTitulares: Callable | None = None,
    clock: Callable[[], float] = time.monotonic,
) -> dict[str, dict]:
    """Resultados y titulares de cada ticker.

    Args:
        tickers: Tickers con mercado, ya normalizados y sin repetir.
        lang: Código de idioma de dos letras (ver `normalizarIdioma`).
        fetchResultados: Sustituto de `tradingview_client.fetchResultados` (tests).
        fetchTitulares: Sustituto de `tradingview_noticias.fetchTitulares` (tests).
        clock: Reloj para la caché (tests).

    Returns:
        `{ticker: {resultados, noticias, errorResultados, errorNoticias}}`.
    """
    fetchResultados = fetchResultados or tradingview_client.fetchResultados
    fetchTitulares = fetchTitulares or tradingview_noticias.fetchTitulares
    ahora = clock()

    resultados, errorResultados = _resultados(tickers, fetchResultados, ahora)
    with ThreadPoolExecutor(max_workers=min(_MAX_HILOS, max(1, len(tickers)))) as pool:
        noticias = dict(zip(tickers, pool.map(lambda t: _titulares(t, lang, fetchTitulares, ahora), tickers), strict=True))

    return {
        ticker: {
            "resultados": resultados.get(ticker),
            "errorResultados": errorResultados if ticker not in resultados else None,
            "noticias": noticias[ticker][0],
            "errorNoticias": noticias[ticker][1],
        }
        for ticker in tickers
    }


def resumenNoticia(
    noticiaId: str,
    lang: str,
    fetchResumen: Callable | None = None,
    clock: Callable[[], float] = time.monotonic,
) -> str:
    """Resumen corto de una noticia, de la caché o de TradingView.

    Args:
        noticiaId: Id de la noticia.
        lang: Código de idioma de dos letras.
        fetchResumen: Sustituto de `tradingview_noticias.fetchResumen` (tests).
        clock: Reloj para la caché (tests).

    Returns:
        El resumen, o cadena vacía si la noticia no lo trae.

    Raises:
        tradingview_noticias.NoticiaInvalida: Id con formato no válido.
        HTTPError, URLError: Si TradingView no contesta.
    """
    fetchResumen = fetchResumen or tradingview_noticias.fetchResumen
    ahora = clock()
    clave = ("resumen", noticiaId, lang)
    cacheado = _deCache(clave, ahora)
    if cacheado is not None:
        return cacheado
    resumen = fetchResumen(noticiaId, lang)
    _aCache(clave, resumen, ahora)
    return resumen
