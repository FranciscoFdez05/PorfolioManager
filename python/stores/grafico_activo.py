"""Serie de un activo para el gráfico de su ficha.

Sale solo de `asset_snapshots`, el histórico que guarda la propia aplicación:
TradingView, el proveedor de la mayoría de los activos, no da cotizaciones
pasadas. A cambio, el gráfico empieza donde empiezan los snapshots del activo y
sus importes van siempre en euros, que es como se guardan.

El snapshot guarda el valor de la posición y no el precio, así que el precio por
participación se reconstruye dividiendo entre la cantidad de ese momento. Las
operaciones solo tienen fecha, sin hora, y a veces se apuntan días después de
hacerse: mientras tanto el snapshot todavía no las incluía, y dividir entre la
cantidad de esa fecha daría una caída de precio que nunca existió. Por eso el
coste del snapshot, que sí refleja lo que había al guardarlo, decide la cantidad.

Si el frontend manda el ticker de TradingView del activo y tiene velas en el
rango, la línea sale entera de ellas (ver `puntosDeVelas`), como en Paneles, y
los snapshots quedan de respaldo. Así las compras anteriores al histórico propio
también tienen dónde colocar su punto.
"""

import bisect
import logging
import statistics
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from itertools import pairwise

from core import dinero
from core.centimos import importeSql
from core.db import getDb
from core.fifo import FifoError, parseFecha
from stores import rendimiento_activo, series_tradingview
from stores.eventos_posicion import Posicion
from stores.fx_historico import tasa, tipoActualConMemo

log = logging.getLogger(__name__)

_DIA = 86400
_MARGEN_INICIO_DIAS = 30
_HORA = 3600

# `cubeta` son los segundos que resume cada punto: un año de snapshots son decenas
# de miles de filas por activo, y el gráfico no puede pintar más que unos cientos.
# `hueco` es la distancia a partir de la cual la línea se corta en vez de unir dos
# puntos como si se conociera lo que pasó entre ellos.
RANGOS = {
    "1D": {"segundos": _DIA, "cubeta": 300, "hueco": 6 * _HORA},
    "7D": {"segundos": 7 * _DIA, "cubeta": 1800, "hueco": _DIA},
    "30D": {"segundos": 30 * _DIA, "cubeta": 4 * _HORA, "hueco": 2 * _DIA},
    # Sin `segundos` fijos: su inicio depende de la fecha (ver `_inicioDelRango`).
    "YTD": {"segundos": None, "cubeta": _DIA, "hueco": 7 * _DIA},
    "1A":{"segundos": 365 * _DIA, "cubeta": _DIA, "hueco": 7 * _DIA},
    "TODO": {"segundos": None, "cubeta": _DIA, "hueco": 7 * _DIA},
}

# Margen para colocar una operación en el snapshot más cercano. Cubre un servidor
# parado unos días; más allá, el punto ya no diría nada de esa fecha.
_TOLERANCIA_OPERACION = 3 * _DIA

# Diferencia relativa admitida entre el coste del snapshot y el de una posición.
# La de euros absorbe las comisiones, que el coste de los lotes no descuenta. En
# otra divisa además hay que absorber lo que se ha movido el cambio, porque el coste
# de los lotes se convierte con el de hoy y el del snapshot se convirtió con el suyo.
_TOLERANCIA_COSTE_EUROS = Decimal("0.05")
_TOLERANCIA_COSTE_OTRA_DIVISA = Decimal("0.20")

# Con velas de TradingView, la distancia entre dos no es falta de datos sino mercado
# cerrado (noches, fines de semana, festivos): la línea las une. Cubre los cierres
# más largos, como el del año nuevo chino.
_HUECO_VELAS = 15 * _DIA

_CERO = Decimal("0")


class RangoInvalido(ValueError):
    """Rango que no está en `RANGOS`. La ruta lo traduce a un 400."""


class ActivoNoEncontrado(LookupError):
    """El activo no existe en el portfolio activo. La ruta lo traduce a un 404."""


@dataclass(frozen=True)
class _Tramo:
    """Posición tras los movimientos de un día, con su coste en euros."""

    dia: date
    cantidad: Decimal
    costeEur: Decimal


def _fechaLegible(texto) -> date | None:
    try:
        return parseFecha(texto)
    except FifoError:
        return None


def _fechasDeMovimientos(datos: dict) -> list[date]:
    """Días en los que cambió la posición, de todas las fuentes y sin repetir."""
    textos = [fila["fecha_operacion"] for fila in datos["filas"]]
    textos += [fila["fecha_apertura"] for fila in datos["operaciones"]]
    textos += [fila["fecha"] for fila in datos["ventas"]]
    textos += [fila["fecha_operacion"] for fila in datos["transacciones"]]
    textos += [fila["fecha"] for fila in datos["conversiones"]]
    return sorted({dia for dia in map(_fechaLegible, textos) if dia is not None})


def construirTramos(datos: dict, esCripto: bool, moneda: str, tipo, conn=None, assetId=None) -> list[_Tramo]:
    """Línea temporal de la posición: un tramo por cada día con movimientos.

    Args:
        datos: Una entrada de `rendimiento_activo.cargarPosiciones`.
        esCripto: Si el activo es de tipo cripto.
        moneda: Divisa del activo.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy.
        conn: Conexión de la que salieron los datos; con `assetId`, los eventos de la
            posición salen de la caché por activo.
        assetId: Id del activo, solo si `datos` es su posición completa.

    Returns:
        Tramos ordenados por día; el coste va en euros para poder compararlo con
        el del snapshot. El último, con día `date.max`, es la posición completa:
        `lotesVivos` cuenta las operaciones sin fecha legible en el total pero no
        al filtrar por día, así que ninguna fecha llegaría a esa cantidad. Solo se
        elige cuadrando por coste, porque ninguna fecha cae en él.
    """
    aEuros = Decimal("1") if moneda == "EUR" else (tipo(moneda, "EUR") or Decimal("1"))
    dias = [*_fechasDeMovimientos(datos), None]
    # Una sola pasada FIFO para todos los días: rehacerla entera por cada día con
    # movimientos costaba O(días x eventos) y dominaba /api/activos-serie-dia.
    posiciones = rendimiento_activo.posicionPorDias(
        Posicion(**datos, esCripto=esCripto, moneda=moneda), dias, tipo, conn, assetId)
    return [_Tramo(dia or date.max, posiciones[dia][0], posiciones[dia][1] * aEuros) for dia in dias]


def _indiceDeCostes(tramos: list[_Tramo]) -> tuple[list, list[int], list[_Tramo]]:
    """Tramos con posición ordenados por coste, para buscar el más cercano por bisección.

    Se ordena por `(coste, posición original)`: entre dos tramos a la misma
    distancia gana el primero de `tramos`, como con `min` sobre la lista entera.

    Returns:
        `(costes, posiciones originales, tramos)`, tres listas paralelas.
    """
    orden = sorted((tramo.costeEur, posicion) for posicion, tramo in enumerate(tramos) if tramo.cantidad > 0)
    return [coste for coste, _ in orden], [posicion for _, posicion in orden], [tramos[p] for _, p in orden]


def _tramoMasCercano(indiceCostes: tuple[list, list[int], list[_Tramo]], coste: Decimal) -> _Tramo | None:
    """El tramo con posición cuyo coste está más cerca de `coste`, o None si no hay ninguno."""
    costes, posiciones, tramos = indiceCostes
    if not costes:
        return None
    sitio = bisect.bisect_left(costes, coste)
    candidatos = []
    if sitio < len(costes):
        candidatos.append(sitio)
    if sitio > 0:
        # El primero de la tanda de costes iguales por debajo: es el de menor posición original.
        candidatos.append(bisect.bisect_left(costes, costes[sitio - 1]))
    mejor = min(candidatos, key=lambda c: (abs(costes[c] - coste), posiciones[c]))
    return tramos[mejor]


def cantidadDelSnapshot(
    ts: int, costeEur, tramos: list[_Tramo], dias: list[date], tolerancia: Decimal = _TOLERANCIA_COSTE_EUROS,
    indiceCostes: tuple[list, list[int], list[_Tramo]] | None = None,
) -> Decimal | None:
    """Participaciones que había cuando se guardó un snapshot.

    Manda la fecha. Si el coste del snapshot no cuadra con la posición de esa
    fecha, es que la operación se apuntó después de guardarlo, y se usa la
    posición cuyo coste sí cuadra. Si no cuadra con ninguna (operaciones borradas
    o una cartera sustituida al restaurar), no se puede saber: un precio dividido
    entre una cantidad que nunca existió se vería como un movimiento real. Sin
    coste (snapshots antiguos) solo queda la fecha.

    Args:
        ts: Instante del snapshot.
        costeEur: Coste guardado en el snapshot.
        tramos: Resultado de `construirTramos`.
        dias: El día de cada tramo, para buscar con bisección.
        tolerancia: Diferencia relativa de coste admitida.
        indiceCostes: Resultado de `_indiceDeCostes(tramos)`; quien llama por muchos
            snapshots lo calcula una vez. Sin él se calcula aquí.

    Returns:
        La cantidad, o None si no se puede saber.
    """
    indice = bisect.bisect_right(dias, date.fromtimestamp(ts)) - 1
    porFecha = tramos[indice] if indice >= 0 and tramos[indice].cantidad > 0 else None
    coste = dinero.aDecimal(costeEur or 0)
    if coste <= 0:
        return porFecha.cantidad if porFecha else None

    margen = tolerancia * coste
    if porFecha and abs(porFecha.costeEur - coste) <= margen:
        return porFecha.cantidad

    mejor = _tramoMasCercano(indiceCostes if indiceCostes is not None else _indiceDeCostes(tramos), coste)
    if mejor is None:
        return None
    return mejor.cantidad if abs(mejor.costeEur - coste) <= margen else None


def _leerSnapshots(conn, assetId: str, desdeTs: int, cubeta: int) -> list:
    # SQLite garantiza que, con un único MAX(), las demás columnas salen de esa
    # misma fila: cada cubeta se queda con su último snapshot.
    return conn.execute(
        "SELECT MAX(ts) AS ts, price_eur, cost_eur FROM asset_snapshots "
        "WHERE asset_id = ? AND ts >= ? AND price_eur > 0 GROUP BY ts / ? ORDER BY ts",
        (assetId, desdeTs, cubeta),
    ).fetchall()


def construirPuntos(filas, tramos: list[_Tramo], moneda: str = "EUR") -> list[dict]:
    """Puntos del gráfico: valor y coste en euros, y precio por participación."""
    dias = [tramo.dia for tramo in tramos]
    tolerancia = _TOLERANCIA_COSTE_EUROS if moneda == "EUR" else _TOLERANCIA_COSTE_OTRA_DIVISA
    puntos = []
    indiceCostes = _indiceDeCostes(tramos)
    for fila in filas:
        cantidad = cantidadDelSnapshot(fila["ts"], fila["cost_eur"], tramos, dias, tolerancia, indiceCostes)
        precio = dinero.aDecimal(fila["price_eur"]) / cantidad if cantidad else None
        puntos.append({
            "ts": fila["ts"],
            "valor": fila["price_eur"],
            "coste": fila["cost_eur"] or 0,
            "precio": float(dinero.redondear(precio, 8)) if precio is not None else None,
        })
    return puntos


def _importe(texto) -> Decimal:
    return rendimiento_activo.numero(texto)


def _operacion(tipoOperacion: str, textoFecha, cantidad: Decimal, precio: Decimal, divisa: str) -> dict | None:
    dia = _fechaLegible(textoFecha)
    if dia is None or cantidad <= 0:
        return None
    return {
        "tipo": tipoOperacion,
        "fecha": dia.strftime("%d-%m-%Y"),
        # A mediodía: sin hora, es el instante más cercano a cualquier momento del día.
        "ts": int(datetime.combine(dia, time(12)).timestamp()),
        "cantidad": float(cantidad),
        "precio": float(dinero.redondear(precio, 8)) if precio > 0 else None,
        "divisa": divisa,
    }


def _operacionesDeFicha(filas, esCripto: bool, moneda: str) -> list[dict | None]:
    resultado = []
    for fila in filas:
        tipoFila = str(fila["tipo_operacion"] or "").strip().lower()
        if tipoFila not in ("compra", "venta"):
            # «X convertidos» y similares son conversiones, no compras ni ventas.
            continue
        cantidad = _importe(fila["participaciones"])
        precio = _importe(fila["precio_participacion"])
        if precio <= 0 and cantidad > 0:
            precio = _importe(fila["capital_invertido_bruto"]) / cantidad
        # Solo las filas de cripto tienen divisa propia; el resto va en la del activo.
        divisa = str(fila["currency"] or moneda).strip().upper() if esCripto else moneda
        resultado.append(_operacion(tipoFila, fila["fecha_operacion"], cantidad, precio, divisa))
    return resultado


def _operacionesCompletadas(conn, assetId: str, moneda: str) -> list[dict | None]:
    # La fecha de cierre tampoco está en `cargarPosiciones`, que no la necesita. Si
    # la de apertura no se entiende, es la que dice cuándo se ejecutó la orden.
    filas = conn.execute(
        "SELECT fecha_apertura, fecha_cierre, orden, cantidad, precio_orden, precio_currency, "
        f"{importeSql('total')} AS total, currency "
        "FROM activo_operation_rows WHERE asset_id = ? AND estado = 'Completado' ORDER BY rowid",
        (assetId,),
    ).fetchall()
    resultado = []
    for fila in filas:
        tipoFila = str(fila["orden"] or "").strip().lower()
        if tipoFila not in ("compra", "venta"):
            continue
        cantidad = _importe(fila["cantidad"])
        precio = _importe(fila["precio_orden"])
        divisa = str(fila["precio_currency"] or fila["currency"] or moneda).strip().upper()
        if precio <= 0 and cantidad > 0:
            precio = _importe(fila["total"]) / cantidad
            divisa = str(fila["currency"] or moneda).strip().upper()
        textoFecha = fila["fecha_apertura"] if _fechaLegible(fila["fecha_apertura"]) else fila["fecha_cierre"]
        resultado.append(_operacion(tipoFila, textoFecha, cantidad, precio, divisa))
    return resultado


def _ventasRegistradas(conn, assetId: str, moneda: str) -> list[dict | None]:
    # El precio no está en `cargarPosiciones`, que solo necesita la cantidad.
    filas = conn.execute(
        f"SELECT fecha, cantidad, {importeSql('valor_venta')} AS valor_venta, currency FROM ventas "
        "WHERE asset_id = ? ORDER BY year, rowid",
        (assetId,),
    ).fetchall()
    return [
        _operacion(
            "venta", fila["fecha"], _importe(fila["cantidad"]), _importe(fila["valor_venta"]),
            str(fila["currency"] or moneda).strip().upper(),
        )
        for fila in filas
    ]


def _dividendosCobrados(conn, nombreActivo: str, ahora: float) -> list[dict]:
    """Cobros de dividendos del activo, sacados de la ventana «Dividendos».

    Se enlazan por el nombre del activo, que es lo que guarda el dividendo. Los que
    no tienen día (mm-aaaa) no se pueden colocar, y los de fecha futura todavía no
    se han cobrado: ninguno de los dos sale.

    Args:
        conn: Conexión a la base del portfolio.
        nombreActivo: Nombre del activo.
        ahora: Instante de referencia.

    Returns:
        Una operación por cobro, con `tipo` «dividendo» y sin `precio`: su marca va
        sobre la línea. `importe` e `impuestos` van en `divisa`, y `porAccion` en
        `divisaPorAccion`; cada uno es None si no está apuntado.
    """
    nombre = str(nombreActivo or "").strip()
    if not nombre:
        return []
    filas = conn.execute(
        f"SELECT fecha, acciones, dividendo_accion, moneda_dividendo, {importeSql('impuestos')} AS impuestos, "
        f"{importeSql('total')} AS total, moneda_total, reinvertido "
        "FROM dividendos WHERE trim(instrumento) = ? ORDER BY id",
        (nombre,),
    ).fetchall()

    def positivo(texto) -> float | None:
        valor = _importe(texto)
        return float(valor) if valor > 0 else None

    hoy = date.fromtimestamp(ahora)
    cobros = []
    for fila in filas:
        dia = _fechaLegible(fila["fecha"])
        if dia is None or dia > hoy:
            continue
        cobros.append({
            "tipo": "dividendo",
            "fecha": dia.strftime("%d-%m-%Y"),
            "ts": int(datetime.combine(dia, time(12)).timestamp()),
            "cantidad": positivo(fila["acciones"]),
            "precio": None,
            "divisa": str(fila["moneda_total"] or "EUR").strip().upper(),
            "importe": positivo(fila["total"]),
            "impuestos": positivo(fila["impuestos"]),
            "porAccion": positivo(fila["dividendo_accion"]),
            "divisaPorAccion": str(fila["moneda_dividendo"] or "USD").strip().upper(),
            "reinvertido": bool(fila["reinvertido"]),
        })
    return cobros


def _precioEnEuros(operacion: dict, tipo) -> float | None:
    """Precio de una operación en euros, la unidad de la línea del gráfico.

    Args:
        operacion: Resultado de `_operacion`.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy.

    Returns:
        El precio convertido, o None si no hay precio o tipo de cambio.
    """
    if operacion["precio"] is None:
        return None
    # Sin descarga: una petición a Yahoo por operación bloquearía el gráfico. Si la
    # fecha no está en caché, el cambio de hoy solo desplaza un poco la marca.
    cambio, _origen, _fecha = tasa(operacion["divisa"], operacion["fecha"], permitirDescarga=False)
    if cambio is None:
        cambio = tipo(operacion["divisa"], "EUR")
    if cambio is None:
        return None
    return float(dinero.redondear(dinero.aDecimal(operacion["precio"]) * cambio, 8))


def _puntoMasParecidoDelDia(operacion: dict, puntos: list[dict], marcas: list[int], cercano: int) -> int:
    """Snapshot del día de la operación cuyo precio se parece más al suyo.

    Las operaciones no tienen hora: a mediodía, una compra hecha por la tarde caería
    antes de un movimiento que ya había ocurrido cuando se ejecutó.

    Args:
        operacion: Operación con `precioEur`.
        puntos: Puntos del gráfico, ordenados por `ts`.
        marcas: El `ts` de cada punto.
        cercano: Índice del punto más cercano en el tiempo, por si no se puede elegir.

    Returns:
        El índice elegido en `puntos`.
    """
    precio = operacion.get("precioEur")
    if precio is None:
        return cercano
    dia = date.fromtimestamp(operacion["ts"])
    inicio = bisect.bisect_left(marcas, int(datetime.combine(dia, time.min).timestamp()))
    fin = bisect.bisect_right(marcas, int(datetime.combine(dia, time.max).timestamp()))
    delDia = [i for i in range(inicio, fin) if puntos[i]["precio"] is not None]
    return min(delDia, key=lambda i: abs(puntos[i]["precio"] - precio), default=cercano)


def _leerSnapshotsDelDia(conn, assetId: str, dia: date, desdeTs: int) -> list:
    inicio = max(desdeTs, int(datetime.combine(dia, time.min).timestamp()))
    fin = int(datetime.combine(dia, time.max).timestamp())
    return conn.execute(
        "SELECT ts, price_eur, cost_eur FROM asset_snapshots "
        "WHERE asset_id = ? AND ts BETWEEN ? AND ? AND price_eur > 0 ORDER BY ts",
        (assetId, inicio, fin),
    ).fetchall()


def puntosDeOperaciones(
    conn, assetId: str, operaciones: list[dict], desdeTs: int, tramos: list[_Tramo], moneda: str
) -> list[dict]:
    """Snapshot del día de cada operación con el precio más parecido al suyo.

    Cada cubeta conserva solo su último snapshot, así que la línea casi nunca pasa
    por el precio al que se operó y la marca quedaría flotando. Añadir estos puntos
    a la línea la hace pasar por ese momento.

    Args:
        conn: Conexión a la base del portfolio.
        assetId: Id del activo.
        operaciones: Operaciones del rango, con `precioEur`.
        desdeTs: Inicio del rango; un día a medias no aporta nada anterior.
        tramos: Resultado de `construirTramos`.
        moneda: Divisa del activo.

    Returns:
        Los puntos, sin repetir, en el mismo formato que `construirPuntos`.
    """
    porDia = {}
    elegidos = {}
    for operacion in operaciones:
        if operacion["precioEur"] is None:
            continue
        dia = date.fromtimestamp(operacion["ts"])
        if dia not in porDia:
            filas = _leerSnapshotsDelDia(conn, assetId, dia, desdeTs)
            porDia[dia] = [p for p in construirPuntos(filas, tramos, moneda) if p["precio"] is not None]
        mejor = min(porDia[dia], key=lambda p: abs(p["precio"] - operacion["precioEur"]), default=None)
        if mejor is not None:
            elegidos[mejor["ts"]] = mejor
    return list(elegidos.values())


def _inicioDelRango(rango: str, ajustes: dict, ahora: float) -> int:
    if rango == "YTD":
        return int(datetime(datetime.fromtimestamp(ahora).year, 1, 1).timestamp())
    return int(ahora - ajustes["segundos"]) if ajustes["segundos"] else 0


def colocarOperaciones(
    operaciones: list[dict], puntos: list[dict], tolerancia: int = _TOLERANCIA_OPERACION
) -> tuple[list[dict], int]:
    """Asigna a cada operación su punto del gráfico.

    Es el punto más cercano o, si la operación tiene `precioEur` y hay snapshots de
    ese día, el de precio más parecido.

    Args:
        operaciones: Operaciones del tramo pedido.
        puntos: Puntos del gráfico, ordenados por `ts`.
        tolerancia: Segundos que puede haber como mucho entre una operación y su
            punto. Con velas semanales una compra del jueves queda a más de
            tres días del lunes en que abre su vela.

    Returns:
        Las operaciones colocadas, con su `indice` en `puntos`, y cuántas no
        tienen ningún snapshot lo bastante cerca para colocarlas.
    """
    marcas = [punto["ts"] for punto in puntos]
    colocadas = []
    sinPunto = 0
    for operacion in operaciones:
        posicion = bisect.bisect_left(marcas, operacion["ts"])
        candidatos = [i for i in (posicion - 1, posicion) if 0 <= i < len(marcas)]
        indice = min(candidatos, key=lambda i: abs(marcas[i] - operacion["ts"]), default=None)
        if indice is None or abs(marcas[indice] - operacion["ts"]) > tolerancia:
            sinPunto += 1
            continue
        colocadas.append({**operacion, "indice": _puntoMasParecidoDelDia(operacion, puntos, marcas, indice)})
    return colocadas, sinPunto


@dataclass(frozen=True)
class _Vela:
    """Vela de TradingView ya en euros."""

    ts: int
    cierre: Decimal
    maximo: Decimal
    minimo: Decimal
    apertura: Decimal


def velasEnEuros(velas: list[list], divisa: str, tipo) -> list[_Vela]:
    """Velas pasadas a euros, la unidad de la línea del gráfico.

    Con el cambio de cada día si está en caché y, si no, con el de hoy: igual
    que el precio de las operaciones (`_precioEnEuros`), así una compra y la
    vela de su día se comparan con el mismo cambio. No se descarga nada
    mientras se espera el gráfico.

    Args:
        velas: `[[ts, cierre, máximo, mínimo, apertura], ...]` en `divisa`. Sin
            apertura, se toma el cierre.
        divisa: Divisa en que cotiza el ticker.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy.

    Returns:
        Las velas en euros; las que no tienen ningún cambio posible se omiten.
    """
    cambios: dict[date, Decimal | None] = {}
    resultado = []
    # La apertura es opcional: la caché de `series_tradingview` puede guardar
    # velas de antes de que el feed la conservara.
    for ts, cierre, maximo, minimo, *resto in velas:
        apertura = resto[0] if resto else cierre
        dia = date.fromtimestamp(ts)
        if dia not in cambios:
            cambio, _origen, _fecha = tasa(divisa, dia, permitirDescarga=False)
            cambios[dia] = cambio if cambio is not None else tipo(divisa, "EUR")
        cambio = cambios[dia]
        if cambio is not None:
            resultado.append(_Vela(
                int(ts), Decimal(str(cierre)) * cambio, Decimal(str(maximo)) * cambio, Decimal(str(minimo)) * cambio,
                Decimal(str(apertura)) * cambio,
            ))
    return resultado


def _puntoDePrecio(ts: int, precio: Decimal, tramos: list[_Tramo], dias: list[date], fuente: str) -> dict:
    """Punto de la línea con un precio conocido y la posición de su día.

    El valor y el coste se reconstruyen con la posición de esa fecha
    (participaciones × precio y coste de los lotes), como `cantidadDelSnapshot`
    cuando no hay coste que cuadrar. Es una aproximación: no descuenta
    comisiones.
    """
    indice = bisect.bisect_right(dias, date.fromtimestamp(ts)) - 1
    tramo = tramos[indice] if indice >= 0 else None
    cantidad = tramo.cantidad if tramo else _CERO
    coste = tramo.costeEur if tramo else _CERO
    return {
        "ts": ts,
        "valor": float(dinero.redondear(cantidad * precio, 2)),
        "coste": float(dinero.redondear(coste, 2)),
        "precio": float(dinero.redondear(precio, 8)),
        "fuente": fuente,
    }


def puntosDeVelas(velas: list[_Vela], tramos: list[_Tramo]) -> list[dict]:
    """Puntos de la línea sacados de las velas: el cierre de cada una.

    Args:
        velas: Resultado de `velasEnEuros`, ordenado por `ts`.
        tramos: Resultado de `construirTramos`.

    Returns:
        Los puntos, en el formato de `construirPuntos` y con `"fuente": "tradingview"`.
        Llevan además `apertura`, `maximo` y `minimo` en euros para pintar velas.
    """
    dias = [tramo.dia for tramo in tramos]
    return [
        {
            **_puntoDePrecio(vela.ts, vela.cierre, tramos, dias, "tradingview"),
            "apertura": float(dinero.redondear(vela.apertura, 8)),
            "maximo": float(dinero.redondear(vela.maximo, 8)),
            "minimo": float(dinero.redondear(vela.minimo, 8)),
        }
        for vela in velas
    ]


def duracionDeVela(velas: list[_Vela]) -> int | None:
    """Lo que dura cada vela, en segundos: la separación más habitual entre dos.

    Es la mediana y no el mínimo ni la media: las noches y los fines de semana de
    bolsa separan más algunas velas, y no deben contar como su duración.

    Args:
        velas: Velas ordenadas por `ts`.

    Returns:
        Los segundos, o None si hay menos de dos velas.
    """
    separaciones = [b.ts - a.ts for a, b in pairwise(velas) if b.ts > a.ts]
    return int(statistics.median(separaciones)) if separaciones else None


def puntosDeOperacionesEnVelas(operaciones: list[dict], velas: list[_Vela], tramos: list[_Tramo]) -> list[dict]:
    """Un punto en la línea con el precio de cada operación, para que pase por su marca.

    Con velas diarias la línea solo pasa por el cierre, y la marca de una compra,
    que va a la altura de lo que se pagó, quedaba suelta. Es lo mismo que hace
    `puntosDeOperaciones` con los snapshots del día, pero aquí no hay snapshots
    que elegir: el punto es el propio precio de la operación. Solo se pone si ese
    precio está entre el mínimo y el máximo de las velas de su día; si no
    (comisiones metidas en el precio, otro mercado, un dato mal apuntado), la
    línea no se dobla hacia un precio que no cotizó. Con velas de más de un día
    (semanales), el día de la operación no tiene vela propia y vale la que lo
    contiene.

    Args:
        operaciones: Operaciones del rango, con `precioEur`.
        velas: Resultado de `velasEnEuros`, ordenado por `ts`.
        tramos: Resultado de `construirTramos`.

    Returns:
        Los puntos, uno por instante, con `"fuente": "operacion"`.
    """
    rangoDelDia: dict[date, tuple[Decimal, Decimal]] = {}
    for vela in velas:
        dia = date.fromtimestamp(vela.ts)
        minimo, maximo = rangoDelDia.get(dia, (vela.minimo, vela.maximo))
        rangoDelDia[dia] = (min(minimo, vela.minimo), max(maximo, vela.maximo))
    aperturas = [vela.ts for vela in velas]
    duracion = duracionDeVela(velas)

    def rangoDe(ts: int) -> tuple[Decimal, Decimal] | None:
        rango = rangoDelDia.get(date.fromtimestamp(ts))
        if rango or not duracion:
            return rango
        indice = bisect.bisect_right(aperturas, ts) - 1
        if indice >= 0 and ts - aperturas[indice] < duracion:
            return velas[indice].minimo, velas[indice].maximo
        return None

    dias = [tramo.dia for tramo in tramos]
    puntos: dict[int, dict] = {}
    for operacion in operaciones:
        if operacion["precioEur"] is None or operacion["ts"] in puntos:
            continue
        precio = Decimal(str(operacion["precioEur"]))
        rango = rangoDe(operacion["ts"])
        if rango and rango[0] <= precio <= rango[1]:
            puntos[operacion["ts"]] = _puntoDePrecio(operacion["ts"], precio, tramos, dias, "operacion")
    return list(puntos.values())


def _desdeParaVelas(
    rango: str, desdeTs: int, tramos: list[_Tramo], primerSnapshot: int | None, ahora: float
) -> int:
    """Desde cuándo hacen falta velas.

    El inicio del rango o, en «TODO», el primer movimiento, pero nunca después
    del inicio de «1A»: con la primera compra reciente «Todo» enseñaba menos
    cotización que «1A» o «YTD».

    Args:
        rango: Clave de `RANGOS`.
        desdeTs: Inicio del rango según `_inicioDelRango` (0 en «TODO»).
        tramos: Resultado de `construirTramos`.
        primerSnapshot: `ts` del primer snapshot con precio, o None.
        ahora: Instante de referencia.

    Returns:
        El `ts` desde el que pedir velas; 0 pide el máximo que dé el feed.
    """
    if desdeTs or rango != "TODO":
        return desdeTs
    inicioDeUnAnyo = _inicioDelRango("1A", RANGOS["1A"], ahora)
    primerMovimiento = next((tramo.dia for tramo in tramos if tramo.dia != date.max), None)
    if primerMovimiento is not None:
        # Un mes de cotización previa para que la primera compra no quede pegada al borde.
        inicio = int(datetime.combine(primerMovimiento - timedelta(days=_MARGEN_INICIO_DIAS), time.min).timestamp())
        return min(inicio, inicioDeUnAnyo)
    return min(primerSnapshot, inicioDeUnAnyo) if primerSnapshot else 0


def _velasDelRango(
    simboloTv: str,
    rango: str,
    desdeTs: int,
    ahora: float,
    tipo,
    velas: Callable,
    conPrevios: bool = False,
    temporalidad: str | None = None,
) -> list[_Vela]:
    """Velas del ticker en euros dentro del rango; vacía si no hay o falla el feed.

    Con `conPrevios` se piden también las anteriores al rango, con su misma
    resolución; con `temporalidad`, las de esa temporalidad. En los dos casos no
    se descarta ninguna anterior a `desdeTs`.
    """
    opciones = {"temporalidad": temporalidad} if temporalidad else {"conPrevios": True} if conPrevios else {}
    respuesta = velas(simboloTv, rango, desdeTs=desdeTs, ahoraTs=ahora, **opciones)
    if opciones:
        desdeTs = 0
    if not respuesta:
        return []
    divisa, crudas = respuesta
    return velasEnEuros([vela for vela in crudas if desdeTs <= vela[0] <= ahora], divisa, tipo)


def _primerSnapshot(conn, assetId: str) -> int | None:
    fila = conn.execute(
        "SELECT ts FROM asset_snapshots WHERE asset_id = ? AND price_eur > 0 ORDER BY ts LIMIT 1",
        (assetId,),
    ).fetchone()
    return fila["ts"] if fila else None


def datosDelGrafico(
    assetId: str,
    rango: str,
    ahora: float | None = None,
    simboloTv: str | None = None,
    velas: Callable[..., tuple[str, list[list]] | None] | None = None,
    conPrevios: bool = False,
    temporalidad: str | None = None,
) -> dict:
    """Puntos y operaciones de un activo en el rango pedido.

    Args:
        assetId: Id del activo.
        rango: Una de las claves de `RANGOS`.
        ahora: Instante de referencia; por defecto, el actual.
        simboloTv: Ticker de TradingView del activo, ya normalizado. Si tiene
            velas en el rango, la línea sale de ellas y no de los snapshots.
        velas: Función que da las velas; por defecto,
            `series_tradingview.velasDelGrafico`. Inyectable para los tests.
        conPrevios: En los rangos intradía con velas, incluir también las
            anteriores al rango con su misma resolución (y sus operaciones),
            para verlas al alejar el gráfico sin que cambie la separación.
        temporalidad: Clave de `series_tradingview.TEMPORALIDADES_FICHA` para el
            gráfico de velas: la línea sale de todas las velas de esa
            temporalidad que da el feed, y entran todas las operaciones que caen
            en ellas. Si no hay velas, se queda como sin ella.

    Returns:
        `{"rango", "temporalidad", "moneda", "segundosHueco", "inicioHistorico",
        "inicioRango", "conVelas", "puntos", "operaciones",
        "operacionesSinPunto"}`. Los importes
        de `puntos` van en euros, y el precio de cada operación en la divisa en
        que se hizo. Cada operación lleva además `precioEur`, la altura de su
        marca en la vista de precio, o None si no se puede convertir. Los cobros de
        dividendos van también en `operaciones` (ver `_dividendosCobrados`). `conVelas`
        dice si la línea sale de las velas de TradingView. `inicioRango` es el
        inicio del rango pedido (0 en «TODO»): con `conPrevios` puede haber
        puntos anteriores.

    Raises:
        RangoInvalido: Si `rango` o `temporalidad` no existen.
        ActivoNoEncontrado: Si el activo no existe.
    """
    ajustes = RANGOS.get(rango)
    if ajustes is None:
        raise RangoInvalido(f"Rango no admitido: {rango or 'vacío'}")
    if temporalidad is not None and temporalidad not in series_tradingview.TEMPORALIDADES_FICHA:
        raise RangoInvalido(f"Temporalidad no admitida: {temporalidad or 'vacía'}")

    conn = getDb()
    activo = conn.execute("SELECT name, type, currency FROM activos WHERE id = ?", (assetId,)).fetchone()
    if activo is None:
        raise ActivoNoEncontrado(assetId)

    ahora = datetime.now().timestamp() if ahora is None else ahora
    desdeTs = _inicioDelRango(rango, ajustes, ahora)
    esCripto = str(activo["type"] or "").strip().lower() == "cripto"
    moneda = str(activo["currency"] or "EUR").strip().upper() or "EUR"
    datos = rendimiento_activo.cargarPosiciones(conn).get(assetId) or {
        "filas": [], "operaciones": [], "ventas": [], "transacciones": [], "conversiones": [],
    }

    tipo = tipoActualConMemo()
    tramos = construirTramos(datos, esCripto, moneda, tipo)

    primerSnapshot = _primerSnapshot(conn, assetId)
    velasRango = []
    if simboloTv:
        velasRango = _velasDelRango(
            simboloTv, rango, _desdeParaVelas(rango, desdeTs, tramos, primerSnapshot, ahora), ahora, tipo,
            velas or series_tradingview.velasDelGrafico,
            conPrevios=conPrevios and rango in series_tradingview.RANGOS_FICHA_PREVIOS,
            temporalidad=temporalidad,
        )
    # Las operaciones de las velas previas también tienen que tener su marca.
    desdeOperaciones = min(desdeTs, velasRango[0].ts) if len(velasRango) >= 2 and desdeTs else desdeTs

    # Se compara por día: la operación de ayer cae dentro de «las últimas 24 h» si
    # el rango llega a ese día, porque no se sabe a qué hora se hizo.
    diaInicial = date.fromtimestamp(desdeOperaciones) if desdeOperaciones else date.min
    candidatas = (
        _operacionesDeFicha(datos["filas"], esCripto, moneda)
        + _operacionesCompletadas(conn, assetId, moneda)
        + _ventasRegistradas(conn, assetId, moneda)
        + _dividendosCobrados(conn, activo["name"], ahora)
    )
    enRango = sorted(
        (
            {**op, "precioEur": _precioEnEuros(op, tipo)}
            for op in candidatas
            if op and date.fromtimestamp(op["ts"]) >= diaInicial
        ),
        key=lambda op: op["ts"],
    )

    if len(velasRango) >= 2:
        # Con velas, la línea sale entera de ellas, como en Paneles. Mezclarlas
        # con los snapshots dejaba huecos (snapshots sin precio reconstruible
        # cuentan como cubiertos) y tramos con un precio por participación mal
        # reconstruido. Los snapshots quedan para cuando no hay velas.
        conOperaciones = puntosDeOperacionesEnVelas(enRango, velasRango, tramos)
        porInstante = {punto["ts"]: punto for punto in [*conOperaciones, *puntosDeVelas(velasRango, tramos)]}
        puntos = sorted(porInstante.values(), key=lambda punto: punto["ts"])
    else:
        velasRango = []
        puntos = construirPuntos(_leerSnapshots(conn, assetId, desdeTs, ajustes["cubeta"]), tramos, moneda)
        extras = puntosDeOperaciones(conn, assetId, enRango, desdeTs, tramos, moneda)
        puntos = sorted({punto["ts"]: punto for punto in [*puntos, *extras]}.values(), key=lambda punto: punto["ts"])
    # Una vela semanal abre el lunes: una compra del jueves está a más de la
    # tolerancia normal de su punto, pero dentro de su vela.
    tolerancia = max(_TOLERANCIA_OPERACION, duracionDeVela(velasRango) or 0)
    operaciones, sinPunto = colocarOperaciones(enRango, puntos, tolerancia)

    return {
        "rango": rango,
        # Solo si de verdad salen de esas velas: sin ellas la línea es la del rango.
        "temporalidad": temporalidad if velasRango else None,
        "moneda": "EUR",
        "segundosHueco": max(ajustes["hueco"], _HUECO_VELAS) if velasRango else ajustes["hueco"],
        "inicioHistorico": primerSnapshot,
        "inicioRango": desdeTs,
        "conVelas": bool(velasRango),
        "puntos": puntos,
        "operaciones": operaciones,
        "operacionesSinPunto": sinPunto,
    }


# Minigráfico del día en los mapas de calor: un punto cada diez minutos sobra para
# una baldosa de unos cientos de píxeles y deja la cartera entera en una respuesta
# pequeña. Pasado `_HUECO_DIA` sin snapshots (servidor parado) la línea se corta.
_CUBETA_DIA = 600
_HUECO_DIA = 2 * _HORA


def _leerSnapshotsDesde(conn, desdeTs: int, hastaTs: int, cubeta: int) -> dict[str, list]:
    # Una sola consulta para todos los activos en vez de una por baldosa. Como en
    # `_leerSnapshots`, cada cubeta se queda con su último snapshot.
    # Antes era un GROUP BY asset_id, ts / ? sobre toda la ventana: SQLite no puede
    # usar un índice para agrupar por una expresión, así que ordenaba en un B-tree
    # temporal las 500-850 mil filas del año (~1 s, 70 % de la petición). Ahora se
    # busca, por cada par (activo, cubeta), la última fila con el índice
    # (asset_id, ts) que ya existe: 4.900 búsquedas en lugar de 850.000 filas.
    # Los ids de activo salen de un recorrido suelto del mismo índice (MIN con
    # asset_id > anterior) y los límites de cada cubeta se recortan a la ventana.
    desdeTs, hastaTs, cubeta = int(desdeTs), int(hastaTs), int(cubeta)
    filas = conn.execute(
        """
        WITH RECURSIVE
          ids(id) AS (
            SELECT MIN(asset_id) FROM asset_snapshots
            UNION ALL
            SELECT (SELECT MIN(asset_id) FROM asset_snapshots WHERE asset_id > ids.id)
            FROM ids WHERE ids.id IS NOT NULL
          ),
          cubetas(k) AS (
            SELECT ? / ?
            UNION ALL
            SELECT k + 1 FROM cubetas WHERE k < (? - 1) / ?
          )
        SELECT s.asset_id, s.ts, s.price_eur, s.cost_eur
        FROM (
          SELECT
            (SELECT m.id FROM asset_snapshots m
              WHERE m.asset_id = ids.id
                AND m.ts >= MAX(?, cubetas.k * ?) AND m.ts < MIN(?, (cubetas.k + 1) * ?)
                AND m.price_eur > 0
              ORDER BY m.ts DESC LIMIT 1) AS snapshotId
          FROM ids, cubetas WHERE ids.id IS NOT NULL
        ) ultimos
        JOIN asset_snapshots s ON s.id = ultimos.snapshotId
        ORDER BY s.asset_id, s.ts
        """,
        (
            desdeTs, cubeta, hastaTs, cubeta,
            desdeTs, cubeta, hastaTs, cubeta,
        ),
    ).fetchall()
    porActivo: dict[str, list] = {}
    for fila in filas:
        porActivo.setdefault(fila["asset_id"], []).append(fila)
    return porActivo


def lineaDelDia(puntos: list[dict]) -> list[list]:
    """Pares `[ts, valor]` que dibujan la evolución de un activo en el día.

    Manda el precio por participación, que es lo que se ha movido el activo. Si no
    se puede reconstruir en al menos dos puntos (activo sin operaciones o con un
    coste que no cuadra), se usa el valor de la posición: sin compras ni ventas
    en el día tiene la misma forma.

    Args:
        puntos: Resultado de `construirPuntos`, ordenado por `ts`.

    Returns:
        La línea, o una lista vacía si no hay dos puntos que unir.
    """
    conPrecio = [[p["ts"], p["precio"]] for p in puntos if p["precio"] is not None]
    if len(conPrecio) >= 2:
        return conPrecio
    conValor = [[p["ts"], p["valor"]] for p in puntos]
    return conValor if len(conValor) >= 2 else []


def seriesDelDia(ahora: float | None = None) -> dict:
    """Evolución de hoy de todos los activos, para los minigráficos de los mapas.

    El día es el natural en la hora del servidor: el eje va de las 00:00 a las 24:00
    y la línea llega hasta el último snapshot, así que se va completando a lo largo
    del día.

    Args:
        ahora: Instante de referencia; por defecto, el actual.

    Returns:
        `{"periodo": "dia", "inicio", "fin", "segundosHueco", "series": {asset_id: [[ts, valor], ...]}}`.
        Solo aparecen los activos con al menos dos puntos.
    """
    ahora = datetime.now().timestamp() if ahora is None else ahora
    hoy = date.fromtimestamp(ahora)
    inicio = int(datetime.combine(hoy, time.min).timestamp())
    # Por fecha y no sumando 86400: los días de cambio de hora duran 23 o 25 horas.
    fin = int(datetime.combine(date.fromordinal(hoy.toordinal() + 1), time.min).timestamp())

    series = _seriesEntre(getDb(), inicio, fin, _CUBETA_DIA)
    return {"periodo": "dia", "inicio": inicio, "fin": fin, "segundosHueco": _HUECO_DIA, "series": series}


# Periodos del mapa de Paneles y el rango del gráfico de la ficha que les
# corresponde: misma ventana, resolución y cortes, así que la línea de la casilla
# es la misma que se ve al abrir el activo.
PERIODOS_MAPA = {"semana": "7D", "mes": "30D", "anyo": "1A", "ytd": "YTD"}


def seriesDelPeriodo(periodo: str, ahora: float | None = None) -> dict:
    """Evolución de todos los activos en un periodo, para los minigráficos de los mapas.

    Args:
        periodo: "dia" o una de las claves de `PERIODOS_MAPA`.
        ahora: Instante de referencia; por defecto, el actual.

    Returns:
        Lo mismo que `seriesDelDia`. Fuera de «dia» el eje acaba en `ahora`, porque
        el periodo es «los últimos N días» y no uno natural que se vaya completando.

    Raises:
        RangoInvalido: Si `periodo` no existe.
    """
    if periodo == "dia":
        return seriesDelDia(ahora)
    rango = PERIODOS_MAPA.get(periodo)
    if rango is None:
        raise RangoInvalido(f"Periodo no admitido: {periodo or 'vacío'}")

    ajustes = RANGOS[rango]
    ahora = datetime.now().timestamp() if ahora is None else ahora
    inicio = _inicioDelRango(rango, ajustes, ahora)
    fin = int(ahora)
    # `_seriesEntre` excluye el final: +1 para que entre el snapshot de este mismo segundo.
    series = _seriesEntre(getDb(), inicio, fin + 1, ajustes["cubeta"])
    return {"periodo": periodo, "inicio": inicio, "fin": fin, "segundosHueco": ajustes["hueco"], "series": series}


def _seriesEntre(conn, inicio: int, fin: int, cubeta: int) -> dict[str, list]:
    """Líneas de todos los activos entre `inicio` (incluido) y `fin` (excluido).

    Returns:
        `{asset_id: [[ts, valor], ...]}`, solo con los que tienen dos puntos.
    """
    snapshots = _leerSnapshotsDesde(conn, inicio, fin, cubeta)
    series: dict[str, list] = {}
    if snapshots:
        activos = {
            fila["id"]: fila
            for fila in conn.execute("SELECT id, type, currency FROM activos").fetchall()
        }
        posiciones = rendimiento_activo.cargarPosiciones(conn)
        tipo = tipoActualConMemo()
        vacio = {"filas": [], "operaciones": [], "ventas": [], "transacciones": [], "conversiones": []}
        for assetId, filas in snapshots.items():
            activo = activos.get(assetId)
            if activo is None:
                continue
            esCripto = str(activo["type"] or "").strip().lower() == "cripto"
            moneda = str(activo["currency"] or "EUR").strip().upper() or "EUR"
            try:
                tramos = construirTramos(posiciones.get(assetId) or vacio, esCripto, moneda, tipo, conn, assetId)
                linea = lineaDelDia(construirPuntos(filas, tramos, moneda))
            except Exception as error:
                # Un activo con datos raros no puede quitar el minigráfico a los demás.
                log.warning("[grafico] Serie del día de %s no calculable: %s", assetId, error)
                continue
            if linea:
                series[assetId] = linea

    for assetId, linea in _seriesDePrecios(conn, inicio, fin, cubeta).items():
        series.setdefault(assetId, linea)

    return series


def _seriesDePrecios(conn, desdeTs: int, hastaTs: int, cubeta: int) -> dict[str, list]:
    """Líneas del día de lo que no está en cartera, desde `asset_price_snapshots`.

    Ahí el precio ya es por participación y en euros, así que no hay posición
    que reconstruir. Si el activo también tiene serie de su posición (se vendió
    hoy), manda esa: es la que cuadra con el resto de su ficha.

    Returns:
        `{asset_id: [[ts, precio], ...]}`, solo con los que tienen dos puntos.
    """
    filas = conn.execute(
        "SELECT asset_id, MAX(ts) AS ts, price_eur FROM asset_price_snapshots "
        "WHERE ts >= ? AND ts < ? GROUP BY asset_id, ts / ? ORDER BY asset_id, ts",
        (desdeTs, hastaTs, cubeta),
    ).fetchall()
    porActivo: dict[str, list] = {}
    for fila in filas:
        porActivo.setdefault(fila["asset_id"], []).append([fila["ts"], fila["price_eur"]])
    return {assetId: linea for assetId, linea in porActivo.items() if len(linea) >= 2}
