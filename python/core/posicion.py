"""FIFO de la posición de cartera: el núcleo puro, sin SQL ni Flask.

Lo usa `stores.rendimiento_activo` para saber cuántas participaciones quedan de
cada activo y a qué coste (tabla principal, ficha, gráficos, valoración,
resumen anual). Los eventos los construye `stores.eventos_posicion` a partir de
las filas de la base; aquí solo se ordenan y se aplican a los lotes.

Dentro de un mismo día sigue la regla del FIFO fiscal (`core.fifo`): entradas
antes que salidas. **No es el FIFO fiscal**, y queda una diferencia deliberada
mientras no se decida otra cosa, porque cambiarla mueve cifras que el usuario
ya ve: una venta mayor que lo disponible se lleva lo que hay, y en `core.fifo`
no consume nada y sale con incidencia. `tests/test_posicion_contrato_fiscal.py`
deja escritas la coincidencia y la diferencia.

Los lotes son diccionarios `{"cantidad", "coste", "fx", "fecha", "origen"}` y no una
clase porque media docena de consumidores los leen por clave y algunos les
añaden campos (`comprasPorAnio`).
"""

from datetime import date
from decimal import Decimal
from typing import NamedTuple

# Base del `orden` de los eventos de canje: un canje se ejecuta al cierre del
# día, detrás de lo que se compró o vendió ese día (la misma regla que
# `core.canjes.ORDEN_BASE` en el cálculo fiscal).
INDICE_CANJE = 10**9


# Fuentes de las que puede salir un lote, con el nombre que usa la interfaz.
ORIGEN_FICHA = "spot"
ORIGEN_OPERACION = "operacion"
ORIGEN_VENTA = "venta"
ORIGEN_TRANSACCION = "transaccion"
ORIGEN_CONVERSION = "conversion"
ORIGEN_CANJE = "canje"


class EventoPosicion(NamedTuple):
    """Un movimiento que cambia la posición de un activo, ya normalizado.

    Es una tupla con nombre y no una dataclass para conservar la comparación,
    el orden y el coste en memoria de las tuplas que había antes.

    Attributes:
        fecha: Día del movimiento; `date.max` si la fecha es ilegible.
        orden: Desempate dentro del día (posición en su fuente; ver
            `stores.eventos_posicion.construirEventos`).
        esVenta: Si saca participaciones (venta, envío, conversión de salida,
            comisión) en vez de meterlas.
        cantidad: Participaciones que mueve.
        coste: Coste bruto del lote que crea, en la divisa del activo; cero en
            las salidas.
        fx: Tipo de cambio anotado en la compra, tal como está guardado.
        antiguedad: Fecha de adquisición del lote que crea: la del evento salvo
            en los heredados de un canje neutral.
        heredado: Si es uno de esos lotes heredados, que se colocan por
            antigüedad delante de los adquiridos después.
        esComision: Si la salida es una comisión (en cripto de una venta o de
            red de una transferencia), para no contarla como vendido.
        origen: Fuente del movimiento (`ORIGENES`); la hereda el lote que crea,
            para repartir la posición por origen.
    """

    fecha: date
    orden: int
    esVenta: bool
    cantidad: Decimal
    coste: Decimal
    fx: object
    antiguedad: date
    heredado: bool = False
    esComision: bool = False
    origen: str = ""


def esConversionDeSalida(tipo) -> bool:
    """Si un tipo de conversión cripto saca participaciones del activo.

    Args:
        tipo: Tipo guardado («BTC convertidos», «Convertidos a ETH»…).

    Returns:
        True para «X convertidos» y «convertidos».
    """
    normalizado = str(tipo or "").strip().lower()
    return " convertidos" in normalizado or normalizado == "convertidos"


def esConversion(tipo) -> bool:
    """Si un tipo de fila es una conversión cripto, de salida o de entrada.

    Las conversiones antiguas vivían en la ficha con estos tipos; no son
    compras ni ventas.

    Args:
        tipo: Tipo guardado de la fila.

    Returns:
        True para «X convertidos» y «Convertidos a X».
    """
    normalizado = str(tipo or "").strip().lower()
    return esConversionDeSalida(normalizado) or "convertidos a" in normalizado


def claveOrdenEvento(evento: EventoPosicion) -> tuple:
    """Orden de aplicación de un evento a los lotes.

    Dentro de un mismo día, las entradas van antes que las salidas, como en el
    FIFO fiscal (`core.fifo.Operacion.claveOrden`): no se puede vender por la
    mañana lo que se compra por la tarde, pero sí al revés. Antes mandaba el
    origen de la fila (ficha, operaciones, ventas, transacciones…), y una venta
    apuntada en la ficha antes que la compra del mismo día dejaba en Cartera
    una posición distinta de la de Ventas (`tests-js/lotes-mismo-dia.json`).
    Los canjes siguen al cierre del día, entre ellos en su orden.

    Args:
        evento: Evento que se ordena.

    Returns:
        Clave de ordenación.
    """
    esCanje = evento.orden >= INDICE_CANJE
    return (evento.fecha, esCanje, evento.esVenta and not esCanje, evento.orden)


def ordenarEventos(eventos: list[EventoPosicion]) -> list[EventoPosicion]:
    """Eventos en el orden en que se aplican a los lotes (ver `claveOrdenEvento`).

    `sorted` es estable: a igual clave se respeta el orden de llegada, que es lo
    que deja una comisión justo detrás de su evento y lo que desempata dos
    fuentes que asignan el mismo número.

    Args:
        eventos: Eventos en el orden en que se construyeron.

    Returns:
        Lista nueva ordenada.
    """
    return sorted(eventos, key=claveOrdenEvento)


def aplicarEvento(lotes: list[dict], evento: EventoPosicion) -> Decimal:
    """Añade una compra a los lotes o consume de los más antiguos una salida (FIFO).

    Un lote heredado de un canje neutral se coloca por su antigüedad, delante de
    los adquiridos después, igual que en el FIFO fiscal (`core.fifo`). Una
    salida mayor que lo disponible se lleva solo lo que hay, y lo que no pudo
    cubrir se devuelve para que quien llama lo avise.

    Args:
        lotes: Cola de lotes, de más antiguo a más reciente. Se modifica.
        evento: Movimiento que se aplica.

    Returns:
        Participaciones de la salida que no había en los lotes; cero si se
        cubrió entera o si el evento es una entrada.
    """
    if not evento.esVenta:
        if evento.cantidad > 0:
            lote = {"cantidad": evento.cantidad, "coste": evento.coste, "fx": evento.fx,
                    "fecha": evento.antiguedad, "origen": evento.origen}
            posicion = len(lotes)
            if evento.heredado:
                posicion = next(
                    (i for i, existente in enumerate(lotes)
                     if existente.get("fecha") is not None and existente["fecha"] > evento.antiguedad),
                    len(lotes),
                )
            lotes.insert(posicion, lote)
        return Decimal("0")
    pendiente = evento.cantidad
    for lote in lotes:
        if pendiente <= 0:
            break
        tomado = min(lote["cantidad"], pendiente)
        if tomado <= 0:
            continue
        lote["coste"] -= lote["coste"] * tomado / lote["cantidad"]
        lote["cantidad"] -= tomado
        pendiente -= tomado
    return max(Decimal("0"), pendiente)


def aplicarComision(lotes: list[dict], evento: EventoPosicion) -> Decimal:
    """Consume una comisión por FIFO y apunta en cada lote lo que se llevó.

    Args:
        lotes: Cola de lotes. Se modifica: los lotes tocados acumulan
            `cantidadComisiones` y `costeComisiones`.
        evento: La comisión, una salida.

    Returns:
        Lo que no se pudo cubrir, como en `aplicarEvento`.
    """
    antes = [(lote["cantidad"], lote["coste"]) for lote in lotes]
    faltan = aplicarEvento(lotes, evento)
    for lote, (cantidad, coste) in zip(lotes, antes, strict=True):
        if lote["cantidad"] == cantidad:
            continue
        lote["cantidadComisiones"] = lote.get("cantidadComisiones", Decimal("0")) + cantidad - lote["cantidad"]
        lote["costeComisiones"] = lote.get("costeComisiones", Decimal("0")) + coste - lote["coste"]
    return faltan
