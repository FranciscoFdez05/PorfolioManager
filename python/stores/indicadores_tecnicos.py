"""Indicadores técnicos calculados a partir de velas diarias.

Cuando el proveedor del activo no publica el técnico ya hecho (el scanner de
TradingView no tiene todos los tickers que sí tiene su feed de gráficos, y
Yahoo solo da velas), se calcula aquí con las velas de ese mismo proveedor.

Las fórmulas siguen las de los indicadores de TradingView (Pine): medias con
`ta.sma`/`ta.ema`, suavizado de Wilder (`ta.rma`) en RSI, ATR y ADX, y el
"Technical Ratings" publicado por TradingView para el rating global. Aun así,
el resultado puede diferir algo del que enseña TradingView: la historia
disponible es finita (las medias exponenciales arrancan en la primera vela que
llega) y el proveedor puede no tener las mismas velas.

Las claves del resultado son las mismas columnas que devuelve el scanner, para
que la página las pinte sin distinguir el origen. Lo que no se puede calcular
con las velas recibidas (VWMA y volumen relativo sin volumen, pivotes,
volatilidad) no aparece: nunca un valor de relleno.
"""

import math
from collections.abc import Callable, Sequence
from datetime import UTC, datetime

Serie = list[float | None]

# Velas mínimas para que el técnico signifique algo: con menos no hay ni la
# media de 50 sesiones que usan el rating y la Stoch RSI.
VELAS_MINIMAS = 60


def _ventana(valores: Serie, fin: int, longitud: int) -> list[float] | None:
    """Los `longitud` valores que terminan en `fin`, o None si falta alguno."""
    inicio = fin - longitud + 1
    if inicio < 0:
        return None
    tramo = valores[inicio : fin + 1]
    if any(valor is None for valor in tramo):
        return None
    return tramo  # type: ignore[return-value]


def _porVentana(valores: Serie, longitud: int, funcion: Callable[[list[float]], float | None]) -> Serie:
    resultado: Serie = []
    for indice in range(len(valores)):
        tramo = _ventana(valores, indice, longitud)
        resultado.append(None if tramo is None else funcion(tramo))
    return resultado


def sma(valores: Serie, longitud: int) -> Serie:
    """Media simple (`ta.sma`).

    Args:
        valores: Serie con None donde no hay dato.
        longitud: Número de valores de la media.

    Returns:
        Serie de la misma longitud, None mientras la ventana no está completa.
    """
    return _porVentana(valores, longitud, lambda tramo: sum(tramo) / longitud)


def wma(valores: Serie, longitud: int) -> Serie:
    """Media ponderada lineal (`ta.wma`): la vela más reciente pesa `longitud`."""
    divisor = longitud * (longitud + 1) / 2
    return _porVentana(
        valores, longitud, lambda tramo: sum(valor * (peso + 1) for peso, valor in enumerate(tramo)) / divisor
    )


def ema(valores: Serie, longitud: int) -> Serie:
    """Media exponencial (`ta.ema`): arranca en el primer valor disponible."""
    alfa = 2 / (longitud + 1)
    resultado: Serie = []
    previo: float | None = None
    for valor in valores:
        if valor is None:
            resultado.append(None)
            continue
        previo = valor if previo is None else alfa * valor + (1 - alfa) * previo
        resultado.append(previo)
    return resultado


def rma(valores: Serie, longitud: int) -> Serie:
    """Suavizado de Wilder (`ta.rma`): arranca con la media simple de los
    primeros `longitud` valores, como hace TradingView en RSI, ATR y ADX."""
    alfa = 1 / longitud
    inicial = sma(valores, longitud)
    resultado: Serie = []
    previo: float | None = None
    for indice, valor in enumerate(valores):
        if previo is None:
            previo = inicial[indice]
        elif valor is not None:
            previo = alfa * valor + (1 - alfa) * previo
        resultado.append(previo if valor is not None else None)
    return resultado


def maximo(valores: Serie, longitud: int) -> Serie:
    """Máximo de las últimas `longitud` velas (`ta.highest`)."""
    return _porVentana(valores, longitud, max)


def minimo(valores: Serie, longitud: int) -> Serie:
    """Mínimo de las últimas `longitud` velas (`ta.lowest`)."""
    return _porVentana(valores, longitud, min)


def _combinar(funcion: Callable[..., float | None], *series: Serie) -> Serie:
    """Aplica `funcion` vela a vela; None si a alguna serie le falta el dato."""
    return [None if None in valores else funcion(*valores) for valores in zip(*series, strict=True)]


def _desplazar(valores: Serie, velas: int) -> Serie:
    """El valor de hace `velas` velas (`serie[velas]` en Pine)."""
    return [None] * velas + valores[: len(valores) - velas]


def _dividir(numerador: float, denominador: float) -> float | None:
    return None if denominador == 0 else numerador / denominador


def rsi(cierres: Serie, longitud: int = 14) -> Serie:
    """RSI de Wilder (`ta.rsi`)."""
    previos = _desplazar(cierres, 1)
    subidas = rma(_combinar(lambda c, p: max(c - p, 0.0), cierres, previos), longitud)
    bajadas = rma(_combinar(lambda c, p: max(p - c, 0.0), cierres, previos), longitud)

    def valor(subida: float, bajada: float) -> float:
        if bajada == 0:
            return 100.0
        if subida == 0:
            return 0.0
        return 100 - 100 / (1 + subida / bajada)

    return _combinar(valor, subidas, bajadas)


def estocastico(fuente: Serie, altos: Serie, bajos: Serie, longitud: int) -> Serie:
    """%K sin suavizar (`ta.stoch`)."""
    return _combinar(
        lambda c, alto, bajo: _dividir(100 * (c - bajo), alto - bajo),
        fuente,
        maximo(altos, longitud),
        minimo(bajos, longitud),
    )


def cci(fuente: Serie, longitud: int = 20) -> Serie:
    """Commodity Channel Index (`ta.cci`)."""

    def valor(tramo: list[float]) -> float | None:
        media = sum(tramo) / longitud
        desviacion = sum(abs(x - media) for x in tramo) / longitud
        return _dividir(tramo[-1] - media, 0.015 * desviacion)

    return _porVentana(fuente, longitud, valor)


def rangoVerdadero(altos: Serie, bajos: Serie, cierres: Serie) -> Serie:
    """True range (`ta.tr`): la primera vela usa solo máximo menos mínimo."""
    previos = _desplazar(cierres, 1)
    return [
        None
        if alto is None or bajo is None
        else (alto - bajo if previo is None else max(alto - bajo, abs(alto - previo), abs(bajo - previo)))
        for alto, bajo, previo in zip(altos, bajos, previos, strict=True)
    ]


def dmi(altos: Serie, bajos: Serie, cierres: Serie, longitud: int = 14) -> tuple[Serie, Serie, Serie]:
    """+DI, -DI y ADX (`ta.dmi`), con el mismo periodo para DI y ADX."""
    subida = _combinar(lambda a, p: a - p, altos, _desplazar(altos, 1))
    bajada = _combinar(lambda p, b: p - b, _desplazar(bajos, 1), bajos)
    masDm = _combinar(lambda s, b: s if s > b and s > 0 else 0.0, subida, bajada)
    menosDm = _combinar(lambda s, b: b if b > s and b > 0 else 0.0, subida, bajada)
    rangoSuave = rma(rangoVerdadero(altos, bajos, cierres), longitud)
    masDi = _combinar(lambda dm, tr: _dividir(100 * dm, tr), rma(masDm, longitud), rangoSuave)
    menosDi = _combinar(lambda dm, tr: _dividir(100 * dm, tr), rma(menosDm, longitud), rangoSuave)
    dx = _combinar(lambda mas, menos: _dividir(abs(mas - menos), mas + menos) or 0.0, masDi, menosDi)
    adx = [None if valor is None else 100 * valor for valor in rma(dx, longitud)]
    return masDi, menosDi, adx


def osciladorDefinitivo(altos: Serie, bajos: Serie, cierres: Serie) -> Serie:
    """Ultimate Oscillator (7, 14, 28)."""
    previos = _desplazar(cierres, 1)
    bajoReal = _combinar(min, bajos, previos)
    presion = _combinar(lambda c, b: c - b, cierres, bajoReal)
    rango = _combinar(lambda a, p, b: max(a, p) - b, altos, previos, bajoReal)

    def media(longitud: int) -> Serie:
        sumaPresion = _porVentana(presion, longitud, sum)
        sumaRango = _porVentana(rango, longitud, sum)
        return _combinar(_dividir, sumaPresion, sumaRango)

    return _combinar(lambda a7, a14, a28: 100 * (4 * a7 + 2 * a14 + a28) / 7, media(7), media(14), media(28))


def hull(fuente: Serie, longitud: int = 9) -> Serie:
    """Hull Moving Average (`ta.hma`)."""
    doble = _combinar(lambda corta, larga: 2 * corta - larga, wma(fuente, longitud // 2), wma(fuente, longitud))
    return wma(doble, math.floor(math.sqrt(longitud)))


def desviacionTipica(fuente: Serie, longitud: int) -> Serie:
    """Desviación típica poblacional (`ta.stdev`), la que usan las Bollinger."""

    def valor(tramo: list[float]) -> float:
        media = sum(tramo) / longitud
        return math.sqrt(sum((x - media) ** 2 for x in tramo) / longitud)

    return _porVentana(fuente, longitud, valor)


def _donchian(altos: Serie, bajos: Serie, longitud: int) -> Serie:
    return _combinar(lambda a, b: (a + b) / 2, maximo(altos, longitud), minimo(bajos, longitud))


# ── Rating ─────────────────────────────────────────────────────────────────
# Cada indicador vota 1 (compra), -1 (venta) o 0 (neutral) con las reglas del
# "Technical Ratings" de TradingView; el rating es la media de los votos.


def _voto(compra: bool, venta: bool) -> int:
    return 1 if compra else -1 if venta else 0


def _media(votos: list[int | None]) -> float | None:
    validos = [voto for voto in votos if voto is not None]
    return sum(validos) / len(validos) if validos else None


def _ultimos(serie: Serie, cuantos: int = 2) -> list[float] | None:
    """Los últimos valores (el más reciente al final), o None si falta alguno."""
    tramo = serie[-cuantos:]
    if len(tramo) < cuantos or any(valor is None for valor in tramo):
        return None
    return tramo  # type: ignore[return-value]


def _votoMedia(media: Serie, cierre: float) -> int | None:
    valor = media[-1] if media else None
    return None if valor is None else _voto(valor < cierre, valor > cierre)


def _votoIchimoku(conversion: Serie, base: Serie, lider1: Serie, lider2: Serie, cierres: Serie) -> int | None:
    valores = [conversion[-1], base[-1], lider1[-1], lider2[-1]]
    ultimos = _ultimos(cierres)
    if None in valores or ultimos is None:
        return None
    conv, bas, l1, l2 = valores
    previo, cierre = ultimos
    return _voto(
        l1 > l2 and cierre > l1 and cierre < bas and previo < conv and cierre > conv,
        l2 > l1 and cierre < l2 and cierre > bas and previo > conv and cierre < conv,
    )


def _votoAo(ao: Serie) -> int | None:
    ultimos = _ultimos(ao, 3)
    if ultimos is None:
        return None
    antes, previo, actual = ultimos
    platilloAlcista = actual > 0 and previo > 0 and antes > previo and actual > previo
    platilloBajista = actual < 0 and previo < 0 and antes < previo and actual < previo
    return _voto(
        platilloAlcista or (previo < 0 < actual),
        platilloBajista or (previo > 0 > actual),
    )


def _ratingOsciladores(datos: dict[str, Serie], cierre: float) -> float | None:
    votos: list[int | None] = []

    def conDos(clave: str, regla: Callable[[float, float], int]) -> None:
        ultimos = _ultimos(datos[clave])
        votos.append(None if ultimos is None else regla(*ultimos))

    conDos("rsi", lambda p, a: _voto(a < 30 and a > p, a > 70 and a < p))
    k, d = datos["stochK"][-1], datos["stochD"][-1]
    votos.append(None if k is None or d is None else _voto(k < 20 and d < 20 and k > d, k > 80 and d > 80 and k < d))
    conDos("cci", lambda p, a: _voto(a < -100 and a > p, a > 100 and a < p))

    adx, masDi, menosDi = _ultimos(datos["adx"]), _ultimos(datos["masDi"]), _ultimos(datos["menosDi"])
    if adx is None or masDi is None or menosDi is None:
        votos.append(None)
    else:
        votos.append(
            _voto(
                adx[1] > 20 and masDi[0] < menosDi[0] and masDi[1] > menosDi[1],
                adx[1] > 20 and masDi[0] > menosDi[0] and masDi[1] < menosDi[1],
            )
        )

    votos.append(_votoAo(datos["ao"]))
    conDos("mom", lambda p, a: _voto(a > p, a < p))
    macd, senal = datos["macd"][-1], datos["senal"][-1]
    votos.append(None if macd is None or senal is None else _voto(macd > senal, macd < senal))

    # Stoch RSI y Bull Bear Power solo votan a favor de la tendencia, que se
    # mide con el cierre frente a la media de 50 sesiones.
    media50 = datos["sma50"][-1]
    alcista = media50 is not None and cierre > media50
    bajista = media50 is not None and cierre < media50
    rk, rd = datos["stochRsiK"][-1], datos["stochRsiD"][-1]
    votos.append(
        None
        if rk is None or rd is None
        else _voto(bajista and rk < 20 and rd < 20 and rk > rd, alcista and rk > 80 and rd > 80 and rk < rd)
    )
    conDos("wr", lambda p, a: _voto(a < -80 and a > p, a > -20 and a < p))

    fuerzaBajista, fuerzaAlcista = _ultimos(datos["bearPower"]), _ultimos(datos["bullPower"])
    if fuerzaBajista is None or fuerzaAlcista is None:
        votos.append(None)
    else:
        votos.append(
            _voto(
                alcista and fuerzaBajista[1] < 0 and fuerzaBajista[1] > fuerzaBajista[0],
                bajista and fuerzaAlcista[1] > 0 and fuerzaAlcista[1] < fuerzaAlcista[0],
            )
        )

    uo = datos["uo"][-1]
    votos.append(None if uo is None else _voto(uo > 70, uo < 30))
    return _media(votos)


# ── Rendimiento ────────────────────────────────────────────────────────────


def _restarMeses(fecha: datetime, meses: int) -> datetime:
    """La misma fecha `meses` antes; el 31 cae en el último día del mes."""
    total = fecha.year * 12 + fecha.month - 1 - meses
    anio, mes = divmod(total, 12)
    mes += 1
    siguiente = datetime(anio + (mes == 12), mes % 12 + 1, 1, tzinfo=UTC)
    ultimoDia = (siguiente - datetime(anio, mes, 1, tzinfo=UTC)).days
    return fecha.replace(year=anio, month=mes, day=min(fecha.day, ultimoDia))


def _cierreEnFecha(marcas: list[int], cierres: list[float], limiteTs: float) -> float | None:
    """Cierre de la última vela abierta antes de `limiteTs`; None si no hay tanta historia.

    Estrictamente antes: es lo que cuadra al céntimo con el `Perf.*` del
    scanner en cripto (la vela que abre justo en la fecha límite no cuenta).
    """
    if not marcas or marcas[0] >= limiteTs:
        return None
    candidato = None
    for ts, cierre in zip(marcas, cierres, strict=True):
        if ts >= limiteTs:
            break
        candidato = cierre
    return candidato


def _rendimientos(marcas: list[int], cierres: list[float]) -> dict[str, float | None]:
    ultimoTs, ultimo = marcas[-1], cierres[-1]
    fecha = datetime.fromtimestamp(ultimoTs, UTC)

    def variacion(referencia: float | None) -> float | None:
        return None if not referencia else (ultimo / referencia - 1) * 100

    def haceMeses(meses: int) -> float | None:
        return variacion(_cierreEnFecha(marcas, cierres, _restarMeses(fecha, meses).timestamp()))

    inicioAnio = datetime(fecha.year, 1, 1, tzinfo=UTC).timestamp()
    return {
        "Perf.W": variacion(_cierreEnFecha(marcas, cierres, ultimoTs - 7 * 86400)),
        "Perf.1M": haceMeses(1),
        "Perf.3M": haceMeses(3),
        "Perf.6M": haceMeses(6),
        "Perf.YTD": variacion(_cierreEnFecha(marcas, cierres, inicioAnio)),
        "Perf.Y": haceMeses(12),
    }


def _rango52Semanas(marcas: list[int], altos: list[float], bajos: list[float]) -> dict[str, float | None]:
    desde = marcas[-1] - 365 * 86400
    # Sin un año de velas el "máximo de 52 semanas" sería el de otro periodo.
    if marcas[0] > desde:
        return {"price_52_week_high": None, "price_52_week_low": None}
    indices = [i for i, ts in enumerate(marcas) if ts >= desde]
    return {
        "price_52_week_high": max(altos[i] for i in indices),
        "price_52_week_low": min(bajos[i] for i in indices),
    }


# ── Entrada ────────────────────────────────────────────────────────────────


def calcularTecnico(velas: Sequence[tuple[int, float, float, float, float]]) -> dict[str, float | None] | None:
    """Técnico de un activo con sus velas diarias, en columnas del scanner.

    Args:
        velas: `(ts, apertura, máximo, mínimo, cierre)` ordenadas por `ts`.

    Returns:
        `{columna: valor}` con None donde el indicador aún no tiene historia
        suficiente, o None si hay menos de `VELAS_MINIMAS` velas.

    Example:
        >>> calcularTecnico(velas)["RSI"]  # doctest: +SKIP
        44.4
    """
    if len(velas) < VELAS_MINIMAS:
        return None

    marcas = [int(vela[0]) for vela in velas]
    altos: Serie = [float(vela[2]) for vela in velas]
    bajos: Serie = [float(vela[3]) for vela in velas]
    cierres: Serie = [float(vela[4]) for vela in velas]
    cierre = float(cierres[-1])  # type: ignore[arg-type]
    medio = _combinar(lambda a, b: (a + b) / 2, altos, bajos)

    medias = {
        f"{tipo}{n}": funcion(cierres, n)
        for tipo, funcion in (("SMA", sma), ("EMA", ema))
        for n in (10, 20, 30, 50, 100, 200)
    }
    conversion, base, lider2 = _donchian(altos, bajos, 9), _donchian(altos, bajos, 26), _donchian(altos, bajos, 52)
    lider1 = _combinar(lambda c, b: (c + b) / 2, conversion, base)
    hullMa = hull(cierres, 9)

    stochK = sma(estocastico(cierres, altos, bajos, 14), 3)
    rsiSerie = rsi(cierres, 14)
    stochRsiK = sma(estocastico(rsiSerie, rsiSerie, rsiSerie, 14), 3)
    masDi, menosDi, adx = dmi(altos, bajos, cierres, 14)
    ema12, ema26, ema13 = ema(cierres, 12), ema(cierres, 26), ema(cierres, 13)
    macd = _combinar(lambda a, b: a - b, ema12, ema26)
    osciladores = {
        "rsi": rsiSerie,
        "stochK": stochK,
        "stochD": sma(stochK, 3),
        # El CCI del rating se calcula sobre el precio típico (hlc3): con
        # el cierre no cuadra con el del scanner.
        "cci": cci(_combinar(lambda a, b, c: (a + b + c) / 3, altos, bajos, cierres), 20),
        "adx": adx,
        "masDi": masDi,
        "menosDi": menosDi,
        "ao": _combinar(lambda a, b: a - b, sma(medio, 5), sma(medio, 34)),
        "mom": _combinar(lambda a, b: a - b, cierres, _desplazar(cierres, 10)),
        "macd": macd,
        "senal": ema(macd, 9),
        "sma50": medias["SMA50"],
        "stochRsiK": stochRsiK,
        "stochRsiD": sma(stochRsiK, 3),
        "wr": _combinar(lambda c, a, b: _dividir(100 * (c - a), a - b), cierres, maximo(altos, 14), minimo(bajos, 14)),
        "bullPower": _combinar(lambda a, e: a - e, altos, ema13),
        "bearPower": _combinar(lambda b, e: b - e, bajos, ema13),
        "uo": osciladorDefinitivo(altos, bajos, cierres),
    }

    votosMedias = [_votoMedia(serie, cierre) for serie in medias.values()]
    votosMedias.append(_votoIchimoku(conversion, base, lider1, lider2, cierres))
    votosMedias.append(_votoMedia(hullMa, cierre))
    ratingMedias = _media(votosMedias)
    ratingOsciladores = _ratingOsciladores(osciladores, cierre)
    ratingGlobal = None if ratingMedias is None or ratingOsciladores is None else (ratingMedias + ratingOsciladores) / 2

    media20, desviacion20 = medias["SMA20"][-1], desviacionTipica(cierres, 20)[-1]
    bandas = (
        None if media20 is None or desviacion20 is None else (media20 + 2 * desviacion20, media20 - 2 * desviacion20)
    )

    resultado: dict[str, float | None] = {
        "close": cierre,
        "Recommend.All": ratingGlobal,
        "Recommend.MA": ratingMedias,
        "Recommend.Other": ratingOsciladores,
        "RSI": rsiSerie[-1],
        "MACD.macd": macd[-1],
        "MACD.signal": osciladores["senal"][-1],
        "ADX": adx[-1],
        "Stoch.K": stochK[-1],
        "Stoch.D": osciladores["stochD"][-1],
        "Stoch.RSI.K": stochRsiK[-1],
        "CCI20": osciladores["cci"][-1],
        "Mom": osciladores["mom"][-1],
        "AO": osciladores["ao"][-1],
        "W.R": osciladores["wr"][-1],
        "UO": osciladores["uo"][-1],
        "Ichimoku.BLine": base[-1],
        "HullMA9": hullMa[-1],
        "BB.upper": bandas[0] if bandas else None,
        "BB.lower": bandas[1] if bandas else None,
        "ATR": rma(rangoVerdadero(altos, bajos, cierres), 14)[-1],
    }
    resultado.update({clave: serie[-1] for clave, serie in medias.items() if clave[3:] in ("20", "50", "100", "200")})
    resultado.update(_rendimientos(marcas, [float(c) for c in cierres]))  # type: ignore[arg-type]
    resultado.update(_rango52Semanas(marcas, [float(a) for a in altos], [float(b) for b in bajos]))  # type: ignore[arg-type]
    return resultado
