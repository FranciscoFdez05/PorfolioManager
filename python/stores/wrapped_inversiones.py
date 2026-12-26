"""Wrapped de inversiones: cuánto ganó o perdió cada activo dentro de un año.

No es lo que mide «Resumen anual» (`stores.compras_anuales`), que agrupa por año de
compra y valora a hoy. Aquí cuenta lo que pasó entre el 1 de enero y el 31 de
diciembre, se comprara cuando se comprara:

    resultado = latente al acabar - latente al empezar + realizado en el año

El latente (valor menos coste) sale de `asset_snapshots` y lo realizado, del FIFO de
`stores.ventas_fifo`. El porcentaje es sobre el dinero que estuvo puesto: lo que valía
al empezar más lo comprado durante el año. Los dividendos no entran.

Como todo sale del último snapshot del año, un año cerrado da siempre lo mismo. Lo
único que lo cambiaría es purgar el histórico, y para eso `guardarAntesDePurgar` deja
el resumen hecho en `wrapped_anual`.
"""

import datetime
import json
import logging

from core import dias_extremos
from core.db import getDb
from core.fifo import FifoError, parseFecha
from stores import historico_snapshots, rendimiento_activo, ventas_fifo
from stores.eventos_posicion import Posicion
from stores.fx_historico import tipoActualConMemo

log = logging.getLogger(__name__)

_CAMPOS_DE_FECHA = {
    "filas": "fecha_operacion",
    "operaciones": "fecha_apertura",
    "transacciones": "fecha_operacion",
    "conversiones": "fecha",
}
# Por debajo de esto no hay posición que medir (restos de redondeo).
_CAPITAL_MINIMO = 0.01


def aniosConDatos(conn=None) -> list[int]:
    """Años con histórico o con resumen guardado, del más reciente al más antiguo."""
    conn = conn or getDb()
    anios = {fila["anio"] for fila in conn.execute("SELECT anio FROM wrapped_anual")}
    primero, ultimo = conn.execute("SELECT MIN(ts), MAX(ts) FROM asset_snapshots").fetchone()
    if primero is not None:
        for anio in range(_anioDe(primero), _anioDe(ultimo) + 1):
            if _ultimoSnapshot(conn, *_limites(anio)) is not None:
                anios.add(anio)
    return sorted(anios, reverse=True)


def resumen(anio: int, conn=None) -> dict | None:
    """Wrapped de un año, o None si no hay datos.

    Args:
        anio: Año natural.
        conn: Conexión; la de la base activa si falta.

    Returns:
        `{"anio", "hasta", "desde", "total", "activos", "meses", "mejorDia", "peorDia"}`.
        `hasta` es el día del último dato y `desde`, el primero si algún activo se tenía
        de antes y el histórico empezó con el año en marcha (None si cubre el año). `activos` va de
        mayor a menor rendimiento en %.
    """
    conn = conn or getDb()
    guardado = conn.execute("SELECT datos FROM wrapped_anual WHERE anio = ?", (anio,)).fetchone()
    return json.loads(guardado["datos"]) if guardado else _calcular(anio, conn)


def guardarAntesDePurgar(conn, corteTs: int, hoy: datetime.date | None = None) -> None:
    """Guarda el wrapped de los años cerrados que una purga dejaría sin datos.

    El año en curso no se guarda: quedaría congelado a medias. Un año ya guardado no
    se toca, porque ahora se calcularía con menos histórico.

    Args:
        conn: Conexión dentro de la transacción de la purga, antes de borrar.
        corteTs: Se va a borrar todo lo anterior a este instante.
        hoy: Fecha de hoy; se inyecta en los tests.
    """
    actual = (hoy or datetime.date.today()).year
    for anio in aniosConDatos(conn):
        # Un año empieza a perder datos en su punto de partida: el cierre del anterior.
        inicio = _limites(anio)[0]
        if anio >= actual or (_ultimoSnapshot(conn, 0, inicio) or inicio) >= corteTs:
            continue
        datos = resumen(anio, conn)
        if datos is not None:
            conn.execute(
                "INSERT OR IGNORE INTO wrapped_anual (anio, datos) VALUES (?, ?)",
                (anio, json.dumps(datos, ensure_ascii=False)),
            )


def _calcular(anio: int, conn) -> dict | None:
    inicio, fin = _limites(anio)
    tsFinal = _ultimoSnapshot(conn, inicio, fin)
    if tsFinal is None:
        return None
    tsInicial = _ultimoSnapshot(conn, 0, inicio)
    alEmpezar = _foto(conn, tsInicial)
    alAcabar = _foto(conn, tsFinal)
    primeros = _primerosDelAnio(conn, inicio, fin)
    posiciones = rendimiento_activo.cargarPosiciones(conn)
    ventas = _transmisionesPorActivo(anio)
    tipo = tipoActualConMemo()
    ultimoDia = datetime.date(anio, 12, 31)

    activos = []
    partidasTardias = []
    for activo in conn.execute("SELECT id, name, symbol, type, currency FROM activos"):
        assetId = activo["id"]
        transmisiones = ventas.get(assetId, [])
        if assetId not in primeros and not transmisiones:
            continue
        datos = posiciones.get(assetId)
        partida = alEmpezar.get(assetId)
        if partida and partida[1] <= 0 and assetId in primeros and primeros[assetId][2] > 0:
            partida = None  # snapshot antiguo, de cuando no se guardaba el coste
        if partida is None and _primerMovimiento(datos) < datetime.date(anio, 1, 1) and assetId in primeros:
            # Ya se tenía pero no hay cierre del año anterior: se mide desde el primer
            # dato, y lo vendido antes de él no se puede atribuir a este año.
            ts, valor, coste = primeros[assetId]
            partida = (valor, coste)
            transmisiones = [t for t in transmisiones if t.fecha > datetime.date.fromtimestamp(ts)]
            partidasTardias.append(ts)
        valorInicial, costeInicial = partida or (0.0, 0.0)

        # Si se vendió todo, el último snapshot puede ser de antes de la venta.
        posicion = Posicion.deActivo(datos, activo["type"], activo["currency"])
        vivo = bool(rendimiento_activo.lotesVivos(posicion, hasta=ultimoDia, tipo=tipo))
        valorFinal, costeFinal = alAcabar.get(assetId, (0.0, 0.0)) if vivo else (0.0, 0.0)

        # Sin coste conocido (incidencia) no hay ganancia que contar. Una transferencia
        # saca participaciones, pero no es una venta.
        realizado = sum(float(t.ganancia) for t in transmisiones if not t.incidencia and t.origen != "transferencia")
        costeVendido = sum(float(t.costeAdquisicion) for t in transmisiones if not t.incidencia)
        comprado = max(costeFinal - costeInicial + costeVendido, 0.0)
        capital = valorInicial + comprado
        if capital < _CAPITAL_MINIMO:
            continue
        rendimiento = (valorFinal - costeFinal) - (valorInicial - costeInicial) + realizado
        activos.append({
            "id": assetId,
            "nombre": activo["name"] or activo["symbol"] or assetId,
            "tipo": activo["type"] or "",
            "rendimiento": rendimiento,
            "rendimientoPct": rendimiento / capital * 100,
            "capital": capital,
            "comprado": comprado,
            "realizado": realizado,
            "valorFinal": valorFinal,
        })
    if not activos:
        return None

    activos.sort(key=lambda a: a["rendimientoPct"], reverse=True)
    total = {
        campo: sum(a[campo] for a in activos)
        for campo in ("rendimiento", "capital", "comprado", "realizado", "valorFinal")
    }
    total["rendimientoPct"] = total["rendimiento"] / total["capital"] * 100
    return {
        "anio": anio,
        "hasta": datetime.date.fromtimestamp(tsFinal).isoformat(),
        "desde": datetime.date.fromtimestamp(min(partidasTardias)).isoformat() if partidasTardias else None,
        "total": _redondear(total),
        "activos": [_redondear(a) for a in activos],
        **_mesesYDias(anio, conn),
    }


def _mesesYDias(anio: int, conn) -> dict:
    """Resultado de cada mes y los días extremos, con el criterio de `core.dias_extremos`."""
    dias = [d for d in dias_extremos.variacionesDiarias(historico_snapshots.snapshots(conn)) if d["anio"] == anio]
    meses: dict[int, float] = {}
    for dia in dias:
        mes = int(dia["dia"][5:7])
        meses[mes] = meses.get(mes, 0.0) + dia["eur"]
    mejor = max(dias, key=lambda d: d["eur"], default=None)
    peor = min(dias, key=lambda d: d["eur"], default=None)
    return {
        "meses": [{"mes": mes, "eur": round(eur, 2)} for mes, eur in sorted(meses.items())],
        "mejorDia": _dia(mejor) if mejor and mejor["eur"] > 0 else None,
        "peorDia": _dia(peor) if peor and peor["eur"] < 0 else None,
    }


def _dia(fila: dict) -> dict:
    return _redondear({clave: fila[clave] for clave in ("dia", "eur", "pct")})


def _redondear(datos: dict) -> dict:
    return {clave: round(valor, 2) if isinstance(valor, float) else valor for clave, valor in datos.items()}


def _limites(anio: int) -> tuple[int, int]:
    """Primer instante del año y del siguiente, en hora local como el resto del histórico."""
    return tuple(int(datetime.datetime(a, 1, 1).timestamp()) for a in (anio, anio + 1))


def _anioDe(ts: int) -> int:
    return datetime.date.fromtimestamp(ts).year


def _ultimoSnapshot(conn, desde: int, hasta: int) -> int | None:
    return conn.execute(
        "SELECT MAX(ts) FROM asset_snapshots WHERE ts >= ? AND ts < ?", (desde, hasta)
    ).fetchone()[0]


def _foto(conn, ts: int | None) -> dict[str, tuple[float, float]]:
    """`{activo: (valor, coste)}` de un snapshot, en euros."""
    filas = conn.execute("SELECT asset_id, price_eur, cost_eur FROM asset_snapshots WHERE ts = ?", (ts,))
    return {fila["asset_id"]: (fila["price_eur"], fila["cost_eur"]) for fila in filas}


def _primerosDelAnio(conn, inicio: int, fin: int) -> dict[str, tuple[int, float, float]]:
    """`{activo: (ts, valor, coste)}` del primer snapshot de cada activo en el año.

    Los primeros snapshots de la aplicación no guardaban el coste (quedó a 0), y medir
    desde ellos daría por ganado todo su valor: solo se usan si el activo no tiene
    ninguno con coste, como lo recibido sin compra.
    """
    # Con un solo MIN(), SQLite toma las demás columnas de la fila del mínimo.
    filas = conn.execute(
        "SELECT asset_id, MIN(ts) AS ts, price_eur, cost_eur FROM asset_snapshots "
        "WHERE ts >= ? AND ts < ? GROUP BY asset_id, cost_eur > 0 ORDER BY cost_eur > 0", (inicio, fin),
    )
    return {fila["asset_id"]: (fila["ts"], fila["price_eur"], fila["cost_eur"]) for fila in filas}


def _primerMovimiento(datos: dict | None) -> datetime.date:
    """Día de la operación más antigua del activo; `date.max` si no hay ninguna legible."""
    fechas = [datetime.date.max]
    for fuente, columna in _CAMPOS_DE_FECHA.items():
        for fila in (datos or {}).get(fuente, ()):
            try:
                fechas.append(parseFecha(fila[columna]))
            except FifoError:
                continue
    return min(fechas)


def _transmisionesPorActivo(anio: int) -> dict[str, list]:
    porActivo: dict[str, list] = {}
    for resultado in ventas_fifo.calcularTodo()["resultados"]:
        if resultado.fecha.year == anio:
            porActivo.setdefault(resultado.activoId, []).append(resultado)
    return porActivo


__all__ = ["aniosConDatos", "guardarAntesDePurgar", "resumen"]
