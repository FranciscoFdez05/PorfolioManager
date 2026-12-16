"""De filas de la base a eventos de posición (`core.posicion.EventoPosicion`).

Adaptador entre las tablas que mueven participaciones (ficha, operaciones,
ventas, transacciones, conversiones y los canjes que `rendimiento_activo`
incorpora a la ficha) y el FIFO de cartera de `core.posicion`. Conoce los
nombres de columna y las reglas de cada fuente; el orden de aplicación y el
consumo de lotes son cosa del núcleo.

Hay una función por fuente. `construirEventos` las encadena siempre en el mismo
orden y le pasa a cada una el número de eventos ya construidos (`inicio`): de
ahí sale el `orden` que desempata dentro de un día, y cambiar el encadenado o la
numeración cambia cifras de la cartera. `tests/test_posicion_caracterizacion.py`
lo vigila con igualdad exacta.

Los importes salen en la divisa del activo; para convertir se recibe una
función `tipo(desde, hacia) -> Decimal | None` con el cambio de hoy (o None, y
entonces no se convierte nada).
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from functools import wraps

from core import dinero, posicion
from core.fifo import FifoError, parseFecha
from core.posicion import EventoPosicion

CERO = Decimal("0")

# Movimientos de wallet que cambian la posición; el resto se ignora.
_MOVIMIENTOS_WALLET = ("entre_wallet", "enviada", "recibida")


@dataclass(frozen=True)
class Posicion:
    """Todo lo que mueve las participaciones de un activo, más lo que hace falta para leerlo.

    Attributes:
        filas: Filas de `activo_rows`, con las de canje que añade `rendimiento_activo`.
        operaciones: Filas de `activo_operation_rows` en estado Completado.
        esCripto: Si el activo es de tipo cripto.
        ventas: Filas de `ventas` (fecha, cantidad).
        transacciones: Filas de `transacciones` entre wallets.
        conversiones: Filas de `activo_conversion_rows`.
        moneda: Divisa del activo, en la que salen los costes.
    """

    filas: list
    operaciones: list | tuple = ()
    esCripto: bool = False
    ventas: list | tuple = ()
    transacciones: list | tuple = ()
    conversiones: list | tuple = ()
    moneda: str = "EUR"

    @classmethod
    def deActivo(cls, datos: dict | None, tipoActivo, moneda) -> "Posicion":
        """Posición de un activo a partir de su entrada en `rendimiento_activo.cargarPosiciones`.

        Args:
            datos: Filas por fuente, o None si el activo no tiene movimientos.
            tipoActivo: Columna `type` del activo.
            moneda: Columna `currency` del activo.

        Returns:
            La posición, vacía si no hay datos.
        """
        datos = datos or {}
        return cls(
            filas=datos.get("filas", []), operaciones=datos.get("operaciones", []),
            esCripto=str(tipoActivo or "").strip().lower() == "cripto", ventas=datos.get("ventas", []),
            transacciones=datos.get("transacciones", []), conversiones=datos.get("conversiones", []),
            moneda=str(moneda or "EUR").strip().upper() or "EUR",
        )


_CAMPOS_POSICION = ("operaciones", "esCripto", "ventas", "transacciones", "conversiones", "moneda")


def admiteListas(*nombres: str, previos: int = 0) -> Callable:
    """Deja llamar a una función de posición también con las fuentes sueltas.

    Las funciones del motor recibían cinco listas y varios datos más por
    posición; ahora reciben una `Posicion`. Los tests que fijan su resultado
    siguen llamándolas como antes, y así no hubo que tocarlos para demostrar que
    nada cambiaba. El código de la aplicación usa `Posicion`.

    Args:
        nombres: Parámetros de la firma antigua que van detrás de `filas`, en orden.
        previos: Parámetros que van delante de la posición.

    Returns:
        Decorador para una función `(…previos, datos: Posicion, …)`.

    Example:
        @admiteListas("operaciones", "esCripto", "ventas", "dias")
        def posicionPorDias(datos: Posicion, dias): ...

        posicionPorDias(Posicion(filas, ventas=ventas), dias)
        posicionPorDias(filas, operaciones, False, ventas, dias)
    """
    def decorar(funcion: Callable) -> Callable:
        @wraps(funcion)
        def adaptada(*args, **kwargs):
            if "filas" in kwargs:
                args = (*args, kwargs.pop("filas"))
            delante, datos, resto = args[:previos], args[previos], args[previos + 1:]
            if isinstance(datos, Posicion):
                return funcion(*args, **kwargs)
            valores = {**dict(zip(nombres, resto, strict=False)), **kwargs}
            campos = {nombre: valores.pop(nombre) for nombre in _CAMPOS_POSICION if nombre in valores}
            return funcion(*delante, Posicion(datos, **campos), **valores)
        return adaptada
    return decorar


def numero(valor) -> Decimal:
    """Importe de una columna TEXT; vacío o ilegible cuenta como cero."""
    return dinero.aDecimalONulo(valor) or CERO


def campo(fila, nombre: str):
    """Valor de una columna que puede no venir en la fila (dict o `sqlite3.Row`)."""
    try:
        return fila[nombre]
    except (IndexError, KeyError):
        return None


def convertir(importe, desde, hacia, tipo):
    """`importe` pasado de `desde` a `hacia` con el cambio de hoy; igual si no se sabe."""
    if tipo is None or desde == hacia:
        return importe
    cambio = tipo(desde, hacia)
    return importe * cambio if cambio is not None else importe


def monedaDeFila(fila, moneda) -> str:
    """Divisa de una compra de cripto; el navegador solo distingue USD de EUR."""
    return "USD" if str(campo(fila, "currency") or moneda).strip().upper() == "USD" else "EUR"


def fechaOrden(texto) -> date:
    """Fecha de una operación; las ilegibles van al final de la línea temporal."""
    try:
        return parseFecha(texto)
    except FifoError:
        return date.max


def costeDeOperacion(op, cantidad, moneda, tipo):
    """Coste del lote de una compra de Operaciones, como lo calcula el navegador.

    Precio de la orden por cantidad (el Total se teclea a mano y a veces lleva la
    comisión dentro, así que solo se usa si no hay precio), más la comisión en
    euros: esa comisión se descuenta luego del invertido neto.
    """
    divisaOrden = str(campo(op, "precio_currency") or campo(op, "currency") or moneda).strip().upper()
    precio = convertir(numero(campo(op, "precio_orden")), divisaOrden, moneda, tipo)
    if precio > 0:
        base = precio * cantidad
    else:
        divisaTotal = str(campo(op, "currency") or campo(op, "precio_currency") or moneda).strip().upper()
        base = convertir(numero(campo(op, "total")), divisaTotal, moneda, tipo)
    comision = convertir(max(CERO, numero(campo(op, "comisiones_fiat"))), "EUR", moneda, tipo)
    return base + comision


def _comisionCripto(valor, cantidad: Decimal) -> Decimal:
    """Comisión en cripto de un movimiento; cero si el movimiento no tiene cantidad.

    Una fila sin cantidad no es un movimiento, aunque tenga la comisión rellena:
    no descuenta nada, igual que en el FIFO fiscal (`ventas_fifo`).
    """
    return numero(valor) if cantidad > 0 else CERO


def _evento(fecha: date, orden: int, esVenta: bool, cantidad: Decimal, coste: Decimal, fx="",
            esComision: bool = False, *, origen: str) -> EventoPosicion:
    """Evento que no es de canje: su antigüedad es su fecha y no es heredado."""
    return EventoPosicion(fecha, orden, esVenta, cantidad, coste, fx, fecha, False, esComision, origen)


def _salidaConComision(fecha: date, orden: int, cantidad: Decimal, coste: Decimal, comision: Decimal,
                       fx, origen: str) -> list[EventoPosicion]:
    """Una venta y su comisión en cripto como dos eventos seguidos con la misma clave.

    Para los lotes da igual consumir las dos juntas o por separado; va aparte
    para que el resumen anual no cuente como vendido lo que se fue en comisión.
    """
    return [_evento(fecha, orden, True, cantidad, coste, fx, origen=origen),
            _evento(fecha, orden, True, comision, CERO, fx, esComision=True, origen=origen)]


def eventoDeCanje(fila, indice: int, fecha: date, esVenta: bool, cantidad: Decimal, moneda: str,
                  tipo) -> EventoPosicion:
    """Evento de una fila generada por `rendimiento_activo._incorporarCanjes`.

    Va detrás de todo lo demás de su día (`posicion.INDICE_CANJE`). El coste del
    lote, en la moneda en que se generó, y la compensación que lo rebaja, en la
    del canje, se pasan a la del activo con el cambio de hoy, como las compras de
    cripto en otra divisa.

    Args:
        fila: Fila de canje con `fecha_antiguedad`, `canje_descuento` y `canje_moneda`.
        indice: Posición de la fila en la ficha.
        fecha: Fecha del canje ya interpretada.
        esVenta: Si la fila saca títulos (el activo entregado).
        cantidad: Títulos que mueve.
        moneda: Divisa del activo.
        tipo: Función de cambio, o None.

    Returns:
        El evento, heredado si la fila conserva la antigüedad de los entregados.
    """
    antiguedad = campo(fila, "fecha_antiguedad")
    coste = CERO
    if not esVenta:
        coste = convertir(numero(fila["capital_invertido_bruto"]), campo(fila, "currency") or moneda, moneda, tipo)
        descuento = convertir(campo(fila, "canje_descuento") or CERO, campo(fila, "canje_moneda") or moneda,
                              moneda, tipo)
        coste = max(CERO, coste - descuento)
    return EventoPosicion(
        fecha, posicion.INDICE_CANJE + indice, esVenta, cantidad, coste, campo(fila, "fx_rate") or "",
        antiguedad or fecha, antiguedad is not None, False, posicion.ORIGEN_CANJE,
    )


def _eventosDeFilaFicha(fila, indice: int, esCripto: bool, moneda: str, tipo) -> list[EventoPosicion]:
    """Eventos de una fila de la ficha que no es una conversión antigua.

    En cripto, la comisión en cripto reduce lo comprado y aumenta lo vendido; el
    coste se pasa a la divisa del activo.
    """
    tipoFila = str(fila["tipo_operacion"] or "").strip()
    cantidad = numero(fila["participaciones"])
    comisionCripto = _comisionCripto(campo(fila, "comisiones_cripto"), cantidad) if esCripto else CERO
    esVenta = tipoFila.lower() == "venta"
    coste = numero(fila["capital_invertido_bruto"])
    if coste <= 0:
        coste = numero(campo(fila, "precio_participacion")) * cantidad
    if esCripto:
        coste = convertir(coste, monedaDeFila(fila, moneda), moneda, tipo)
    fecha = fechaOrden(campo(fila, "fecha_operacion"))
    if campo(fila, "canje"):
        return [eventoDeCanje(fila, indice, fecha, esVenta, cantidad, moneda, tipo)]
    fx = campo(fila, "fx_rate") or ""
    if esVenta and comisionCripto > 0:
        return _salidaConComision(fecha, indice, cantidad, coste, comisionCripto, fx, posicion.ORIGEN_FICHA)
    neta = cantidad + comisionCripto if esVenta else max(CERO, cantidad - comisionCripto)
    return [_evento(fecha, indice, esVenta, neta, coste, fx, origen=posicion.ORIGEN_FICHA)]


def eventosDeFicha(filas, esCripto: bool, moneda: str, tipo) -> tuple[list[EventoPosicion], list[dict]]:
    """Eventos de las filas de `activo_rows` (incluidas las de canje).

    Las conversiones antiguas vivían en la ficha como filas con un tipo
    «X convertidos» o «Convertidos a X»: no son compras ni ventas. Se apartan
    para tratarlas con las de la tabla de conversiones.

    Args:
        filas: Filas de `activo_rows` del activo.
        esCripto: Si el activo es de tipo cripto.
        moneda: Divisa del activo.
        tipo: Función de cambio, o None.

    Returns:
        `(eventos, conversionesAntiguas)`. El `orden` de cada evento es la
        posición de su fila en `filas`.
    """
    eventos = []
    conversionesAntiguas = []
    for indice, fila in enumerate(filas):
        tipoFila = str(fila["tipo_operacion"] or "").strip()
        if posicion.esConversion(tipoFila):
            conversionesAntiguas.append({
                "fecha": campo(fila, "fecha_operacion"), "par": campo(fila, "par") or "",
                "tipo": tipoFila, "cantidad": fila["participaciones"],
            })
            continue
        eventos.extend(_eventosDeFilaFicha(fila, indice, esCripto, moneda, tipo))
    return eventos, conversionesAntiguas


def eventosDeOperaciones(operaciones, inicio: int, moneda: str, tipo) -> list[EventoPosicion]:
    """Eventos de `activo_operation_rows` en estado Completado.

    Args:
        operaciones: Filas de operaciones del activo.
        inicio: Eventos ya construidos; el `orden` es `inicio` más la posición.
        moneda: Divisa del activo.
        tipo: Función de cambio, o None.

    Returns:
        Lista de eventos, en el orden de las filas.
    """
    eventos = []
    for indice, op in enumerate(operaciones, start=inicio):
        cantidad = numero(op["cantidad"])
        comisionCripto = _comisionCripto(op["comisiones_cripto"], cantidad)
        esVenta = str(op["orden"] or "").strip().lower() == "venta"
        fecha = fechaOrden(campo(op, "fecha_apertura"))
        fx = campo(op, "fx_rate") or ""
        if esVenta and comisionCripto > 0:
            eventos.extend(_salidaConComision(fecha, indice, cantidad, CERO, comisionCripto, fx,
                                              posicion.ORIGEN_OPERACION))
            continue
        eventos.append(_evento(
            fecha, indice, esVenta,
            cantidad + comisionCripto if esVenta else max(CERO, cantidad - comisionCripto),
            CERO if esVenta else costeDeOperacion(op, cantidad, moneda, tipo), fx,
            origen=posicion.ORIGEN_OPERACION,
        ))
    return eventos


def eventosDeVentas(ventas, inicio: int) -> list[EventoPosicion]:
    """Salidas de la tabla `ventas`, que también sacan participaciones de la cartera.

    Args:
        ventas: Filas de `ventas` del activo (fecha, cantidad).
        inicio: Eventos ya construidos; el `orden` es `inicio` más la posición.

    Returns:
        Un evento por venta.
    """
    return [_evento(fechaOrden(campo(venta, "fecha")), indice, True, numero(venta["cantidad"]), CERO,
                    origen=posicion.ORIGEN_VENTA)
            for indice, venta in enumerate(ventas, start=inicio)]


def _eventosDeTransaccion(fila, indice: int) -> list[EventoPosicion]:
    """Eventos de una transacción de wallet; ninguno si no mueve la posición."""
    cantidad = numero(fila["total"])
    comisionRed = max(CERO, numero(campo(fila, "comision_red")))
    movimiento = str(fila["wallet_tipo"] or "").strip().lower()
    if cantidad <= 0 or movimiento not in _MOVIMIENTOS_WALLET:
        return []
    fecha = fechaOrden(campo(fila, "fecha_operacion"))
    origen = posicion.ORIGEN_TRANSACCION
    if movimiento == "entre_wallet":
        return [_evento(fecha, indice, True, comisionRed, CERO, esComision=True, origen=origen)]
    if movimiento == "enviada":
        enviada = [_evento(fecha, indice, True, cantidad, CERO, origen=origen)]
        if comisionRed > 0:
            enviada.append(_evento(fecha, indice, True, comisionRed, CERO, esComision=True, origen=origen))
        return enviada
    return [_evento(fecha, indice, False, cantidad, CERO, origen=origen)]


def eventosDeTransacciones(transacciones, inicio: int) -> list[EventoPosicion]:
    """Eventos de `transacciones` entre wallets.

    Las recibidas suman participaciones sin coste, las enviadas las restan con
    su comisión de red y las que van entre wallets propias solo pierden la
    comisión.

    Args:
        transacciones: Filas de `transacciones` del activo.
        inicio: Eventos ya construidos; el `orden` es `inicio` más la posición,
            también para las filas que no generan evento.

    Returns:
        Lista de eventos, en el orden de las filas.
    """
    eventos = []
    for indice, fila in enumerate(transacciones, start=inicio):
        eventos.extend(_eventosDeTransaccion(fila, indice))
    return eventos


def eventosDeConversiones(conversiones, inicio: int) -> list[EventoPosicion]:
    """Eventos de conversiones cripto, sin repetir las que están en dos sitios.

    Las de `activo_conversion_rows` y las antiguas de la ficha son las mismas
    conversiones en dos formatos; las repetidas (misma fecha, par, sentido y
    cantidad) cuentan una vez.

    Args:
        conversiones: Conversiones de la tabla seguidas de las antiguas de la ficha.
        inicio: Eventos ya construidos; el `orden` es `inicio` más los eventos
            de conversión ya añadidos (las repetidas no cuentan).

    Returns:
        Lista de eventos sin repetidos.
    """
    eventos = []
    vistas = set()
    for fila in conversiones:
        esSalida = posicion.esConversionDeSalida(fila["tipo"])
        clave = (str(fila["fecha"] or "").strip(), str(fila["par"] or "").strip(), esSalida,
                 str(fila["cantidad"] or "").strip())
        if clave in vistas:
            continue
        vistas.add(clave)
        eventos.append(_evento(fechaOrden(fila["fecha"]), inicio + len(eventos), esSalida,
                               numero(fila["cantidad"]), CERO, origen=posicion.ORIGEN_CONVERSION))
    return eventos


@admiteListas("operaciones", "esCripto", "ventas", "transacciones", "conversiones", "moneda", "tipo")
def construirEventos(datos: Posicion, tipo: Callable | None = None) -> list[EventoPosicion]:
    """Todos los movimientos de un activo como eventos, en el orden en que se aplican.

    Encadena las fuentes en un orden fijo (ficha, operaciones, ventas,
    transacciones, conversiones) y numera cada bloque a partir de los eventos
    ya construidos. No cambiar ese orden: el `orden` resultante desempata
    dentro de un día.

    Args:
        datos: Posición del activo, con las filas de canje en la ficha.
        tipo: Función de cambio, o None si no se convierte.

    Returns:
        Eventos ordenados con `posicion.ordenarEventos`.
    """
    eventos, conversionesAntiguas = eventosDeFicha(datos.filas, datos.esCripto, datos.moneda, tipo)
    eventos += eventosDeOperaciones(datos.operaciones, len(eventos), datos.moneda, tipo)
    eventos += eventosDeVentas(datos.ventas, len(eventos))
    eventos += eventosDeTransacciones(datos.transacciones, len(eventos))
    eventos += eventosDeConversiones([*datos.conversiones, *conversionesAntiguas], len(eventos))
    return posicion.ordenarEventos(eventos)
