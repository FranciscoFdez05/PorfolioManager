"""Rentabilidad y riesgo a partir del histórico de snapshots.

Modified Dietz (que vive en el frontend, en el gráfico de rentabilidad anual)
ya corrige el sesgo de las aportaciones dentro de un año. Lo que falta encima
son las dos medidas que cuentan historias distintas y complementarias:

  * **TWR** (time-weighted return): encadena el rendimiento de cada subperiodo
    entre snapshots quitándole el flujo, así que mide *la cartera* sin que las
    aportaciones la distorsionen. Es la cifra comparable contra un índice.
  * **XIRR**: la TIR de los flujos reales con sus fechas. Mide *tu dinero*: si
    aportaste fuerte justo antes de una subida, la XIRR sube y la TWR no.

Con la serie encadenada salen casi gratis el máximo drawdown y la volatilidad,
que hay que calcular sobre el índice TWR y **no** sobre el valor de la cartera:
una retirada de 5.000 € hunde el valor sin que se haya perdido nada, y saldría
como una caída del 30 % que nunca existió.

El flujo de cada periodo es el dinero que de verdad entró o salió: cada snapshot
guarda el suyo (`f`, ver stores/flujos_snapshot.py), con las compras con
comisión y las ventas cobradas netas, en euros y con el tipo de cambio de cada
operación. Donde no hay (los puntos anteriores a guardarlo, o un tramo con una
operación que no se pudo convertir) se estima con la variación del invertido,
que es un coste y no dinero, y el tramo sale marcado como estimado. TWR, XIRR y
Dietz (en el navegador) usan los mismos flujos por tramo para no contradecirse.
"""

import datetime
import math
from itertools import pairwise

# Días de año usados para anualizar. 365 y no 252 (los días hábiles de bolsa)
# porque la cartera lleva cripto, que cotiza también fines de semana, y los
# snapshots se guardan por reloj, no por sesión de mercado.
DIAS_ANIO = 365

# Por debajo de un año, anualizar convierte una racha de dos semanas en un
# número de tres cifras. Se deja sin anualizar y que lo diga la UI.
MINIMO_DIAS_ANUALIZAR = 365

# Con menos de esto la desviación típica es ruido, no volatilidad.
MINIMO_MUESTRAS_VOLATILIDAD = 5


def _dia(ts):
    """Fecha local del timestamp. Local y no UTC para cuadrar con el frontend,
    que agrupa por año con `new Date(ts * 1000).getFullYear()`."""
    return datetime.date.fromtimestamp(ts)


def serieDiaria(snaps):
    """Un punto por día: el último snapshot de cada jornada.

    El histórico guarda un punto cada pocos minutos. Sin colapsarlo, la
    volatilidad mediría el ruido intradía (y dependería del intervalo que el
    usuario tenga puesto en Ajustes, que es lo último que debería influir en
    una métrica de riesgo).
    """
    porDia = {}
    flujos = {}
    perdido = False
    for punto in snaps:
        try:
            ts = int(punto["ts"])
            valor = float(punto["v"])
            invertido = float(punto["i"])
        except (KeyError, TypeError, ValueError):
            perdido = True  # su flujo no se puede sumar: el tramo siguiente se estima
            continue
        if not (math.isfinite(valor) and math.isfinite(invertido)):
            perdido = True
            continue
        dia = _dia(ts)
        # El flujo de un día es la suma de los de sus snapshots (cada uno cubre
        # desde el anterior); basta con que falte uno para que el día se estime.
        flujo = _flujo(punto)
        if perdido:
            flujo, perdido = None, False
        previo = flujos.get(dia, 0.0)
        flujos[dia] = None if previo is None or flujo is None else previo + flujo
        anterior = porDia.get(dia)
        if anterior is None or ts >= anterior["ts"]:
            porDia[dia] = {"ts": ts, "dia": dia, "v": valor, "i": invertido}

    return [{**porDia[d], "f": flujos[d]} for d in sorted(porDia)]


def _flujo(punto):
    """Flujo real guardado en el punto (`f`), o None si no hay o no es un número."""
    try:
        flujo = float(punto["f"])
    except (KeyError, TypeError, ValueError):
        return None
    return flujo if math.isfinite(flujo) else None


def flujoDelTramo(previo, actual):
    """`(flujo, estimado)` del tramo entre dos días de la serie.

    El real si el punto lo trae; si no, la variación del invertido, marcada como
    estimada.
    """
    real = actual.get("f")
    if real is not None:
        return real, False
    return actual["i"] - previo["i"], True


def factorDelTramo(v0, v1, flujo):
    """Factor de crecimiento de un tramo sin el efecto del flujo.

    Con granularidad diaria no se sabe a qué hora entró el dinero. Se supone
    al final del tramo, que es lo que impide que una aportación cuente como
    rendimiento del día en que se hizo:

        factor = (V1 - F) / V0

    Esa convención da un factor negativo cuando la aportación es grande frente
    a V0 y el conjunto cae el mismo día (100 € + 1.000 € que acaban en 880 €:
    -1,2). Ese tramo se descartaba como si fuera un dato corrupto, y la caída
    desaparecía de la TWR y del drawdown. En ese caso el flujo se supone al
    inicio, que es lo que de verdad ocurrió con el dinero que luego cayó:

        factor = V1 / (V0 + F)

    Args:
        v0: Valor al cierre del tramo anterior.
        v1: Valor al cierre de este tramo.
        flujo: Dinero que entró (positivo) o salió (negativo) en el tramo.

    Returns:
        `(factor, aproximado)`. `factor` es None si ninguna de las dos
        convenciones da un número positivo (cartera a cero o datos
        incoherentes); `aproximado` dice si hubo que cambiar de convención.

    Example:
        >>> factorDelTramo(100.0, 880.0, 1000.0)
        (0.8, True)
    """
    if v0 <= 0:
        return None, False
    alFinal = (v1 - flujo) / v0
    if math.isfinite(alFinal) and alFinal > 0:
        return alFinal, False
    base = v0 + flujo
    if base > 0:
        alInicio = v1 / base
        if math.isfinite(alInicio) and alInicio > 0:
            return alInicio, True
    return None, False


def _subperiodos(serie):
    """Rendimiento de cada tramo entre dos días con datos, sin el flujo.

    Devuelve `(tramos, descartados)`. Un tramo cuyo factor no se puede
    calcular (ver `factorDelTramo`) no entra en el índice, pero se cuenta: la
    TWR que se apoye en menos tramos de los que hay tiene que poder decirlo.
    Los tramos con la cartera previa vacía no cuentan como descartados: no hay
    base sobre la que medir un porcentaje y el siguiente tramo reengancha.
    """
    tramos = []
    descartados = 0
    for previo, actual in pairwise(serie):
        flujo, estimado = flujoDelTramo(previo, actual)
        if previo["v"] <= 0:
            continue
        factor, aproximado = factorDelTramo(previo["v"], actual["v"], flujo)
        if factor is None:
            descartados += 1
            continue
        tramos.append({
            "ts": actual["ts"],
            "dias": max((actual["dia"] - previo["dia"]).days, 1),
            "factor": factor,
            "flujo": flujo,
            "estimado": estimado or aproximado,
        })
    return tramos, descartados


def indiceTwr(serie):
    """Índice encadenado base 100: cuánto valdrían 100 € invertidos al inicio.

    Es la serie que se compara con un índice de bolsa y sobre la que se miden
    drawdown y volatilidad.
    """
    if not serie:
        return []
    puntos = [{"ts": serie[0]["ts"], "idx": 100.0}]
    acumulado = 100.0
    tramos, _descartados = _subperiodos(serie)
    for tramo in tramos:
        acumulado *= tramo["factor"]
        puntos.append({"ts": tramo["ts"], "idx": acumulado})
    return puntos


def twr(serie):
    """Rentabilidad time-weighted total y anualizada, en tanto por uno.

    `estimado` es cierto si algún tramo usa un flujo estimado, cambió de
    convención de flujo o se descartó; `descartados` dice cuántos se
    descartaron.
    """
    puntos = indiceTwr(serie)
    tramos, descartados = _subperiodos(serie)
    if len(puntos) < 2:
        return {"total": None, "anual": None, "dias": 0, "estimado": descartados > 0,
                "descartados": descartados}

    total = puntos[-1]["idx"] / 100.0 - 1
    dias = max((serie[-1]["dia"] - serie[0]["dia"]).days, 1)
    anual = None
    if dias >= MINIMO_DIAS_ANUALIZAR:
        anual = (1 + total) ** (DIAS_ANIO / dias) - 1
    estimado = descartados > 0 or any(tramo["estimado"] for tramo in tramos)
    return {"total": total, "anual": anual, "dias": dias, "estimado": estimado,
            "descartados": descartados}


# ── XIRR ───────────────────────────────────────────────────────────────────

def flujosDeCaja(serie):
    """Flujos con fecha, vistos desde el bolsillo del inversor.

    Negativo lo que sale (la cartera inicial y cada aportación), positivo lo
    que entra (las ventas) y, al final, el valor vivo como si se liquidara
    todo hoy. Es la lista que necesita la XIRR.
    """
    if len(serie) < 2:
        return []

    flujos = []
    if serie[0]["v"] > 0:
        flujos.append({"ts": serie[0]["ts"], "importe": -serie[0]["v"]})
    for previo, actual in pairwise(serie):
        flujo, _estimado = flujoDelTramo(previo, actual)
        if abs(flujo) > 0.005:
            flujos.append({"ts": actual["ts"], "importe": -flujo})
    flujos.append({"ts": serie[-1]["ts"], "importe": serie[-1]["v"]})
    return flujos


def _van(flujos, tasa, tsBase):
    total = 0.0
    for flujo in flujos:
        anios = (flujo["ts"] - tsBase) / (DIAS_ANIO * 86400)
        total += flujo["importe"] / (1 + tasa) ** anios
    return total


def xirr(flujos):
    """TIR de flujos con fechas irregulares, en tanto por uno anual.

    Bisección y no Newton: es más lenta y da igual (son cuatro decenas de
    flujos), pero no se escapa a un mínimo local ni diverge, que es justo lo
    que hace Newton con series que alternan aportaciones y retiradas grandes.

    Devuelve None si los flujos no acotan ninguna solución (todo aportaciones
    sin valor final, o una cartera que se quedó a cero).
    """
    if len(flujos) < 2:
        return None
    if not (any(f["importe"] > 0 for f in flujos) and any(f["importe"] < 0 for f in flujos)):
        return None

    tsBase = flujos[0]["ts"]
    # -99,99 %: por debajo, el descuento se dispara y no aporta información.
    baja, alta = -0.9999, 1.0
    vanBaja = _van(flujos, baja, tsBase)

    # La tasa alta se estira hasta encontrar cambio de signo. Una cartera que
    # multiplica por diez en tres meses tiene una TIR anual de miles por cien.
    for _ in range(60):
        if vanBaja * _van(flujos, alta, tsBase) <= 0:
            break
        alta *= 2
        if alta > 1e6:
            return None
    else:
        return None

    for _ in range(200):
        media = (baja + alta) / 2
        vanMedia = _van(flujos, media, tsBase)
        if vanBaja * vanMedia <= 0:
            alta = media
        else:
            baja, vanBaja = media, vanMedia
    tasa = (baja + alta) / 2
    return tasa if math.isfinite(tasa) else None


def rentabilidadDelDineroEnElPeriodo(serie):
    """Rentabilidad del dinero en todo el periodo, sin anualizar (Dietz modificado).

    Complementa a la XIRR cuando esta no tiene solución: una pérdida del 20 %
    en dos días anualizada cae por debajo del -99,99 % y la bisección no
    encuentra raíz, así que la pantalla decía «sin dato» justo cuando había
    algo que contar. Usa los mismos flujos por tramo que TWR y XIRR, cada uno
    ponderado por la fracción del periodo que estuvo invertido.

        r = (V1 - V0 - ΣF) / (V0 + Σ wᵢ·Fᵢ),   wᵢ = (T - tᵢ) / (T - t0)

    Args:
        serie: Serie diaria de `serieDiaria`.

    Returns:
        La rentabilidad en tanto por uno, o None si no hay dos puntos o el
        capital medio invertido no es positivo.
    """
    if len(serie) < 2:
        return None
    inicio, fin = serie[0]["ts"], serie[-1]["ts"]
    duracion = fin - inicio
    if duracion <= 0:
        return None
    sumaFlujos = 0.0
    sumaPonderada = 0.0
    for previo, actual in pairwise(serie):
        flujo, _estimado = flujoDelTramo(previo, actual)
        sumaFlujos += flujo
        sumaPonderada += flujo * (fin - actual["ts"]) / duracion
    capitalMedio = serie[0]["v"] + sumaPonderada
    if capitalMedio <= 0:
        return None
    resultado = (serie[-1]["v"] - serie[0]["v"] - sumaFlujos) / capitalMedio
    return resultado if math.isfinite(resultado) else None


# ── riesgo ─────────────────────────────────────────────────────────────────

def drawdown(puntosIndice):
    """Peor caída desde un máximo del índice TWR, y la caída actual.

    Se mide sobre el índice y no sobre el valor en euros: retirar dinero baja
    el valor sin que la cartera haya perdido nada.
    """
    vacio = {"maximo": None, "ts_pico": None, "ts_valle": None, "actual": None}
    if len(puntosIndice) < 2:
        return vacio

    pico = puntosIndice[0]["idx"]
    tsPicoActual = puntosIndice[0]["ts"]
    peor, tsPico, tsValle = 0.0, None, None

    for punto in puntosIndice:
        if punto["idx"] > pico:
            pico = punto["idx"]
            tsPicoActual = punto["ts"]
        caida = punto["idx"] / pico - 1
        if caida < peor:
            peor, tsPico, tsValle = caida, tsPicoActual, punto["ts"]

    return {
        "maximo": peor,
        "ts_pico": tsPico,
        "ts_valle": tsValle,
        "actual": puntosIndice[-1]["idx"] / pico - 1,
    }


def volatilidad(serie):
    """Desviación típica de los rendimientos, diaria y anualizada.

    Los tramos no siempre miden un día: si no hubo snapshots durante una
    semana, ese rendimiento acumula siete. Cada uno se normaliza dividiendo
    por la raíz de sus días (la varianza escala con el tiempo) antes de
    promediar, que si no una temporada sin registrar infla la cifra.
    """
    tramos, _descartados = _subperiodos(serie)
    rendimientos = [math.log(t["factor"]) / math.sqrt(t["dias"]) for t in tramos]
    if len(rendimientos) < MINIMO_MUESTRAS_VOLATILIDAD:
        return {"diaria": None, "anual": None, "muestras": len(rendimientos)}

    media = sum(rendimientos) / len(rendimientos)
    varianza = sum((r - media) ** 2 for r in rendimientos) / (len(rendimientos) - 1)
    diaria = math.sqrt(varianza)
    return {
        "diaria": diaria,
        "anual": diaria * math.sqrt(DIAS_ANIO),
        "muestras": len(rendimientos),
    }


# ── cobertura del histórico ────────────────────────────────────────────────

def coberturaAnual(snaps, hoy=None):
    """Cuántos días de cada año tienen snapshot, y cuántos debería haber.

    La rentabilidad anual se dibuja como una barra por año, y una barra
    calculada con tres puntos pesa lo mismo en el gráfico que una con
    trescientos. Esto es lo que deja marcarlas.
    """
    hoy = hoy or datetime.date.today()
    diasPorAnio = {}
    totalPorAnio = {}
    for punto in snaps:
        try:
            ts = int(punto["ts"])
        except (KeyError, TypeError, ValueError):
            continue
        dia = _dia(ts)
        diasPorAnio.setdefault(dia.year, set()).add(dia)
        totalPorAnio[dia.year] = totalPorAnio.get(dia.year, 0) + 1

    resultado = {}
    for anio, dias in diasPorAnio.items():
        if anio == hoy.year:
            esperados = (hoy - datetime.date(anio, 1, 1)).days + 1
        else:
            esperados = (datetime.date(anio, 12, 31) - datetime.date(anio, 1, 1)).days + 1
        resultado[anio] = {
            "dias": len(dias),
            "esperados": esperados,
            "snapshots": totalPorAnio[anio],
            "pct": round(len(dias) / esperados * 100, 1) if esperados else 0.0,
        }
    return resultado


# ── fachada ────────────────────────────────────────────────────────────────

def resumen(snaps, hoy=None):
    """Todas las métricas de una pasada, con la serie del índice TWR."""
    serie = serieDiaria(snaps)
    puntosIndice = indiceTwr(serie)
    tramosDeFlujo = [flujoDelTramo(previo, actual) for previo, actual in pairwise(serie)]
    estimados = sum(1 for _flujo, estimado in tramosDeFlujo if estimado)

    return {
        "twr":          twr(serie),
        "xirr":         xirr(flujosDeCaja(serie)),
        # Sin anualizar: es lo que se enseña cuando la XIRR no tiene solución.
        "dineroPeriodo": rentabilidadDelDineroEnElPeriodo(serie),
        # Los mismos flujos por tramo que usan TWR y XIRR, para que Dietz los reutilice.
        "xirrEstimado": estimados > 0,
        "flujos": {
            "tramos": len(tramosDeFlujo),
            "reales": len(tramosDeFlujo) - estimados,
            "estimados": estimados,
            "serie": [
                {"ts": actual["ts"], "flujo": flujo, "estimado": estimado}
                for (_previo, actual), (flujo, estimado) in zip(pairwise(serie), tramosDeFlujo, strict=True)
            ],
        },
        "drawdown":     drawdown(puntosIndice),
        "volatilidad":  volatilidad(serie),
        "cobertura":    coberturaAnual(snaps, hoy=hoy),
        "indice":       [{"ts": p["ts"], "idx": round(p["idx"], 4)} for p in puntosIndice],
        "dias":         len(serie),
    }
