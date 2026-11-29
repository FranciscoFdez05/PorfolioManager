"""Días y velas diarias con más ganancia y más pérdida de la cartera.

Alimenta el «Resumen anual» de Planificación. Sale del histórico de snapshots
(`{ts, v, i, f}`, ver stores/historico_snapshots.py) y mide dos cosas que se
parecen pero no son lo mismo:

  * **Día**: cierre del día contra el cierre del día con datos anterior. Es lo
    que se ha ganado o perdido «de un día para otro».
  * **Vela**: dentro de un mismo día, del primer snapshot (apertura) al último
    (cierre), con el máximo y el mínimo por los que pasó. No incluye el salto
    desde el cierre anterior.

En los dos casos se quita el dinero que entró o salió: una compra de 1.000 €
no es un día de +1.000 €. El porcentaje es sobre el valor de la cartera al
empezar (cierre anterior o apertura), que es la base que se tenía expuesta.

El flujo de cada tramo entre dos snapshots se elige con más cuidado que en
TWR (`core.rentabilidad.flujoDelTramo`), porque aquí se buscan los extremos y
un solo tramo mal medido se convierte en «el peor día»:

  * De los dos candidatos, el flujo guardado y la variación del invertido, se
    toma el que mejor explica el cambio de valor. Lo que no cuadra en un tramo
    es casi siempre el flujo (en un histórico real hay un flujo de 0 € en un
    tramo en que se compraron 1.604 €). Una venta sigue saliendo bien: su
    flujo guardado es lo cobrado y explica el cambio mejor que el invertido,
    que baja solo el coste.
  * Si el flujo hubo que estimarlo con el invertido y aun así queda un
    movimiento de más de `UMBRAL_SALTO_ESTIMADO`, el tramo no se puede medir:
    se toma como un salto de datos (una restauración, otra cartera cargada,
    un flujo que no se guardó) y no cuenta ni como ganancia ni como pérdida.
    Un tramo sin cambio en el invertido no entra aquí: es mercado y se
    respeta, por grande que sea.

Cada vela lleva además `flujoPrevio`, el flujo acumulado hasta su apertura, para
que el gráfico pueda quitar las aportaciones y retiradas entre días y no salgan
escalones que no son mercado.
"""

import datetime
import math
from collections.abc import Iterable
from itertools import pairwise

# Filas que se devuelven por clasificación. Cinco caben en una tarjeta sin
# desplazarse y bastan para ver si el peor día fue un caso aislado.
LIMITE_POR_DEFECTO = 5
CLAVE_TODO = "todo"
# Movimiento máximo (en tanto por uno sobre el valor anterior) que se acepta en
# un tramo cuyo flujo hubo que estimar. Por encima, el tramo es un salto de
# datos: un 5 % con dinero entrando o saliendo a la vez es mucho más probable
# que sea un flujo mal medido que mercado.
UMBRAL_SALTO_ESTIMADO = 0.05
CAMPOS_SERIE = ("dia", "apertura", "maximo", "minimo", "cierre", "estimado", "flujoPrevio")


def extremos(snaps: Iterable[dict], limite: int = LIMITE_POR_DEFECTO) -> dict:
    """Mejores y peores días y velas, por año y de todo el histórico.

    Args:
        snaps: Snapshots `{ts, v, i, f}` ordenados por `ts`.
        limite: Filas por clasificación.

    Returns:
        `{"anios": {"2026": bloque, ...}, "todo": bloque, "serie": [...]}`, donde
        cada bloque es `{"dias": clasif, "velas": clasif, "numDias": int}` y cada
        `clasif` `{"mejoresEur", "peoresEur", "mejoresPct", "peoresPct"}` con
        listas de filas. Un año sin ningún día medible no aparece. `serie` son
        todas las velas diarias en orden de fecha, para dibujar el gráfico.

    Example:
        >>> extremos(historico_snapshots.snapshots())["todo"]["dias"]["peoresEur"][0]["eur"]
        -312.4
    """
    snaps = [p for p in snaps if _puntoValido(p)]
    dias = variacionesDiarias(snaps)
    velas = velasDiarias(snaps)

    anios = sorted({fila["anio"] for fila in dias} | {fila["anio"] for fila in velas}, reverse=True)
    return {
        "anios": {
            str(anio): _bloque(
                [f for f in dias if f["anio"] == anio], [f for f in velas if f["anio"] == anio], limite
            )
            for anio in anios
        },
        CLAVE_TODO: _bloque(dias, velas, limite),
        "serie": _serializar({clave: vela[clave] for clave in CAMPOS_SERIE} for vela in velas),
    }


def variacionesDiarias(snaps: list[dict]) -> list[dict]:
    """Ganancia de cada día de cierre a cierre, sin aportaciones ni retiradas.

    Args:
        snaps: Snapshots válidos ordenados por `ts`.

    Returns:
        Una fila por día con día anterior: `dia` (ISO), `anio`, `eur`, `pct`
        (None si la cartera valía 0 al empezar), `base`, `dias` (los que cubre el
        tramo: más de 1 si faltan snapshots entre medias) y `estimado`.
    """
    filas = []
    for (diaPrevio, previos), (dia, puntos) in pairwise(_agruparPorDia(_tramos(snaps)).items()):
        cierrePrevio = previos[-1]["v"]
        # El flujo del día es el de todos sus tramos, también el primero, que va
        # desde el cierre del día anterior.
        flujo = sum(p["flujo"] for p in puntos)
        eur = puntos[-1]["v"] - cierrePrevio - flujo
        filas.append({
            "dia": dia.isoformat(),
            "anio": dia.year,
            "eur": eur,
            "pct": _pct(eur, cierrePrevio),
            "base": cierrePrevio,
            "dias": max((dia - diaPrevio).days, 1),
            "estimado": any(p["estimado"] for p in puntos),
        })
    return filas


def velasDiarias(snaps: list[dict]) -> list[dict]:
    """Vela de cada día (apertura, máximo, mínimo y cierre) sin los flujos del día.

    Cada punto se corrige restándole lo que entró desde la apertura, así que el
    máximo y el mínimo también son de mercado. Un día con un solo snapshot no
    tiene vela.

    Args:
        snaps: Snapshots válidos ordenados por `ts`.

    Returns:
        Una fila por día con dos o más snapshots: `dia`, `anio`, `apertura`,
        `maximo`, `minimo`, `cierre`, `eur` (cierre - apertura), `pct`, `puntos`,
        `estimado` y `flujoPrevio` (flujo acumulado desde el primer snapshot
        hasta la apertura, incluida).
    """
    filas = []
    for dia, puntos in _agruparPorDia(_tramos(snaps)).items():
        if len(puntos) < 2:
            continue
        apertura = puntos[0]["v"]
        corregidos = [apertura]
        acumulado = 0.0
        for punto in puntos[1:]:
            acumulado += punto["flujo"]
            corregidos.append(punto["v"] - acumulado)
        cierre = corregidos[-1]
        filas.append({
            "dia": dia.isoformat(),
            "anio": dia.year,
            "apertura": apertura,
            "maximo": max(corregidos),
            "minimo": min(corregidos),
            "cierre": cierre,
            "eur": cierre - apertura,
            "pct": _pct(cierre - apertura, apertura),
            "puntos": len(puntos),
            "estimado": any(p["estimado"] for p in puntos[1:]),
            "flujoPrevio": puntos[0]["flujoAcumulado"],
        })
    return filas


def _tramos(snaps: list[dict]) -> list[dict]:
    """Snapshots normalizados con el flujo que se atribuye al tramo que cierran.

    Cada punto sale como `{ts, dia, v, flujo, estimado, flujoAcumulado}`. El
    primero no tiene tramo: flujo 0.
    """
    puntos = []
    acumulado = 0.0
    previo = None
    for snap in snaps:
        punto = {
            "ts": int(snap["ts"]),
            "v": float(snap["v"]),
            "i": float(snap["i"]),
            "f": _numeroONulo(snap.get("f")),
        }
        flujo, estimado = (0.0, False) if previo is None else flujoDelTramo(previo, punto)
        acumulado += flujo
        puntos.append({
            "ts": punto["ts"],
            # Fecha local por lo mismo que `rentabilidad._dia`: el frontend agrupa así.
            "dia": datetime.date.fromtimestamp(punto["ts"]),
            "v": punto["v"],
            "flujo": flujo,
            "estimado": estimado,
            "flujoAcumulado": acumulado,
        })
        previo = punto
    return puntos


def flujoDelTramo(previo: dict, actual: dict) -> tuple[float, bool]:
    """Flujo que se atribuye a un tramo y si hubo que estimarlo.

    Ver la explicación del módulo: el candidato que mejor explica el cambio de
    valor y, si es una estimación con dinero de por medio que deja un
    movimiento mayor que `UMBRAL_SALTO_ESTIMADO`, todo el cambio como flujo.

    Args:
        previo: Punto anterior `{v, i, f}` con números (`f` puede ser None).
        actual: Punto que cierra el tramo.

    Returns:
        `(flujo, estimado)`. `estimado` es True si no se usó el flujo guardado.

    Example:
        >>> flujoDelTramo({"v": 1000, "i": 1000, "f": None}, {"v": 1520, "i": 1500, "f": 0.0})
        (500.0, True)
    """
    cambio = actual["v"] - previo["v"]
    porInvertido = actual["i"] - previo["i"]
    guardado = actual["f"]
    if guardado is not None and abs(cambio - guardado) <= abs(cambio - porInvertido):
        return guardado, False
    # Hay que estimar con el invertido. Si no se movió, no hay flujo que medir
    # mal: lo que cambió es mercado.
    if porInvertido == 0:
        return 0.0, True
    if previo["v"] > 0 and abs(cambio - porInvertido) / previo["v"] > UMBRAL_SALTO_ESTIMADO:
        return cambio, True
    return porInvertido, True


def _agruparPorDia(puntos: list[dict]) -> dict[datetime.date, list[dict]]:
    """Puntos por fecha local, en el orden en que llegan."""
    porDia: dict[datetime.date, list[dict]] = {}
    for punto in puntos:
        porDia.setdefault(punto["dia"], []).append(punto)
    return porDia


def _puntoValido(punto: dict) -> bool:
    """Si el snapshot tiene `ts`, valor e invertido numéricos y finitos."""
    try:
        int(punto["ts"])
        return math.isfinite(float(punto["v"])) and math.isfinite(float(punto["i"]))
    except (KeyError, TypeError, ValueError):
        return False


def _numeroONulo(valor) -> float | None:
    try:
        numero = float(valor)
    except (TypeError, ValueError):
        return None
    return numero if math.isfinite(numero) else None


def _pct(variacion: float, base: float) -> float | None:
    return variacion / base * 100 if base > 0 else None


def _bloque(dias: list[dict], velas: list[dict], limite: int) -> dict:
    return {"dias": _clasificar(dias, limite), "velas": _clasificar(velas, limite), "numDias": len(dias)}


def _clasificar(filas: list[dict], limite: int) -> dict:
    """Las `limite` filas con más ganancia y más pérdida, en euros y en %.

    Solo entran ganancias positivas en «mejores» y pérdidas negativas en
    «peores»: con un año de solo subidas, «peores días» sale vacío en vez de
    enseñar la subida más pequeña como si fuera una pérdida.
    """
    conPct = [f for f in filas if f["pct"] is not None]
    return {
        "mejoresEur": _serializar(sorted((f for f in filas if f["eur"] > 0), key=lambda f: -f["eur"])[:limite]),
        "peoresEur": _serializar(sorted((f for f in filas if f["eur"] < 0), key=lambda f: f["eur"])[:limite]),
        "mejoresPct": _serializar(sorted((f for f in conPct if f["pct"] > 0), key=lambda f: -f["pct"])[:limite]),
        "peoresPct": _serializar(sorted((f for f in conPct if f["pct"] < 0), key=lambda f: f["pct"])[:limite]),
    }


def _serializar(filas: Iterable[dict]) -> list[dict]:
    """Filas listas para JSON: importes a 2 decimales y sin el campo interno `anio`."""
    return [
        {
            clave: (round(valor, 2) if isinstance(valor, float) else valor)
            for clave, valor in fila.items()
            if clave != "anio"
        }
        for fila in filas
    ]
