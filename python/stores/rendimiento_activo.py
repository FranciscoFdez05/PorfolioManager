"""Totales de un activo: participaciones vivas, invertido neto y rendimiento.

Había dos copias de este cálculo. `listAssets` (la lista de la barra lateral y
del resumen) sumaba en `float` con un lector de importes; la ruta
`/api/activos/rendimiento-batch` (la tabla principal) sumaba en `Decimal` con
otro. La fórmula era la misma, pero cada arreglo había que hacerlo dos veces, y
en coma flotante el error de cada suma se arrastra hasta el total que se enseña:
la barra lateral y la tabla podían diferir en un céntimo para el mismo activo.

Aquí queda una sola versión, en `Decimal` y con el lector de `core.dinero`. Los
importes están en la divisa del activo; el desglose entre efecto activo y efecto
divisa (con el tipo de cambio de cada compra) lo añade la ruta batch encima de
estos totales.

Es la fachada del motor de posición: lee las posiciones de la base, incorpora
los canjes, memoriza y calcula totales. Las filas se convierten en eventos en
`stores.eventos_posicion` y los lotes se ordenan y consumen en `core.posicion`.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from core import canjes as canjesFiscal, dinero, posicion
from core.cache_foto import CachePorFoto
from core.centimos import importeSql
from core.posicion import EventoPosicion
from stores import canjes_store, eventos_posicion

# `numero` es parte de la API de este módulo (la usan rutas y stores); vive en
# `eventos_posicion` junto con el resto de lectores de filas.
from stores.eventos_posicion import Posicion, admiteListas, campo, convertir, fechaOrden, monedaDeFila, numero

CERO = Decimal("0")


@dataclass(frozen=True)
class Totales:
    participaciones: Decimal
    invertidoBruto: Decimal
    invertidoNeto: Decimal
    netoActual: Decimal
    rendimiento: Decimal
    rendimientoPct: Decimal

    def paraJson(self) -> dict:
        """Las cifras que enseña la interfaz, redondeadas una sola vez al final."""
        return {
            "rendimiento": float(dinero.redondear(self.rendimiento)),
            "invertidoNeto": float(dinero.redondear(self.invertidoNeto)),
            "rendimientoPct": float(dinero.redondear(self.rendimientoPct)),
            "netoActual": float(dinero.redondear(self.netoActual)),
            # A 10 decimales y no a céntimos: una cripto puede quedarse en
            # 0,00000493 y eso sigue siendo una posición abierta.
            "participaciones": float(dinero.redondear(self.participaciones, 10)),
        }




@admiteListas("operaciones", "esCripto", "moneda", "tipo")
def comisionesFiat(datos: Posicion, tipo: Callable | None = None) -> Decimal:
    """Comisiones que el invertido neto descuenta del bruto, igual que la ficha.

    Una sola regla para todos los activos: el invertido neto es el importe sin
    comisiones, venga de la ficha o de Operaciones. De la ficha, la comisión en
    divisa de cada fila en cripto (en la divisa de cada una) y la columna de
    comisiones en el resto. De Operaciones, la comisión de las compras
    completadas, que va siempre en euros.

    Args:
        datos: Posición del activo.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy; sin ella los
            importes no se convierten.

    Returns:
        El total, en la divisa del activo.
    """
    moneda = datos.moneda
    if datos.esCripto:
        total = sum(
            (convertir(numero(campo(fila, "comisiones_fiat")), monedaDeFila(fila, moneda), moneda, tipo)
             for fila in datos.filas),
            CERO,
        )
    else:
        total = sum((numero(campo(fila, "comisiones")) for fila in datos.filas), CERO)
    for op in datos.operaciones:
        if str(op["orden"] or "").strip().lower() == "compra":
            total += convertir(max(CERO, numero(campo(op, "comisiones_fiat"))), "EUR", moneda, tipo)
    return total


_CONSULTAS_DE_POSICION = (
    ("filas", "SELECT asset_id, fecha_operacion, tipo_operacion, participaciones, precio_participacion, "
              f"{importeSql('capital_invertido_bruto')} AS capital_invertido_bruto, "
              f"{importeSql('comisiones')} AS comisiones, {importeSql('comisiones_fiat')} AS comisiones_fiat, "
              "comisiones_cripto, currency, fx_rate "
              "FROM activo_rows ORDER BY id"),
    ("operaciones", "SELECT asset_id, fecha_apertura, orden, cantidad, precio_orden, precio_currency, "
                    f"comisiones_cripto, {importeSql('comisiones_fiat')} AS comisiones_fiat, "
                    f"{importeSql('total')} AS total, currency, fx_rate "
                    "FROM activo_operation_rows WHERE estado = 'Completado' ORDER BY rowid"),
    ("ventas", "SELECT asset_id, fecha, cantidad FROM ventas ORDER BY year, rowid"),
    ("transacciones", "SELECT asset_id, fecha_operacion, total, comision_red, wallet_tipo "
                      "FROM transacciones ORDER BY rowid"),
    ("conversiones", "SELECT asset_id, fecha, par, tipo, cantidad FROM activo_conversion_rows ORDER BY rowid"),
)


def cargarPosiciones(conn) -> dict:
    """Todo lo que mueve las participaciones de cada activo, agrupado por `asset_id`.

    Son las mismas fuentes que usa el navegador para saber cuántas
    participaciones hay: la ficha, las operaciones completadas, las ventas, las
    transacciones entre wallets y las conversiones. Quien valore la cartera sin
    alguna de ellas da una cifra distinta de la que se ve en pantalla.

    Returns:
        `{asset_id: {"filas", "operaciones", "ventas", "transacciones", "conversiones"}}`.
    """
    posiciones = {}
    for clave, consulta in _CONSULTAS_DE_POSICION:
        for fila in conn.execute(consulta):
            datos = posiciones.setdefault(fila["asset_id"], _posicionVacia())
            datos[clave].append(fila)
    _incorporarCanjes(conn, posiciones)
    return posiciones


def _posicionVacia() -> dict:
    return {nombre: [] for nombre, _ in _CONSULTAS_DE_POSICION}


def _incorporarCanjes(conn, posiciones: dict) -> None:
    """Añade a la ficha de cada activo los movimientos de sus canjes.

    Un canje saca los títulos del activo entregado y mete los del recibido. Se
    representan como filas de la ficha (`Venta` y `Compra`) marcadas con la
    clave `canje`, para que todos los que leen `cargarPosiciones` (tabla
    principal, gráficos, valoración, snapshots) los vean sin cambiar nada. En
    régimen neutral el destino recibe un lote por cada lote vivo del origen, con
    su coste y su fecha de adquisición (`fecha_antiguedad`), menos la parte de
    compensación en dinero; en el general, un lote al valor de mercado.

    Los canjes se recorren en orden cronológico para que uno encadenado vea los
    lotes que el anterior dejó en su activo de origen.

    Args:
        conn: Conexión a la base.
        posiciones: Resultado parcial de `cargarPosiciones`; se modifica.
    """
    filas = canjes_store.leerFilas(conn)
    if not filas:
        return
    activos = {fila["id"]: fila for fila in conn.execute("SELECT id, type, currency FROM activos")}
    ordenados = sorted(filas, key=lambda fila: (fechaOrden(fila["fecha"]), fila["seq"]))
    for canje in ordenados:
        origen = activos.get(canje["activo_origen"])
        destino = activos.get(canje["activo_destino"])
        fecha = fechaOrden(canje["fecha"])
        entregadas = numero(canje["cantidad_entregada"])
        if origen is None or destino is None or fecha == date.max or entregadas <= 0:
            continue
        datosOrigen = posiciones.setdefault(origen["id"], _posicionVacia())
        datosDestino = posiciones.setdefault(destino["id"], _posicionVacia())
        if canje["regimen"] == canjesFiscal.GRAVADO:
            entradas = _entradasGravado(canje)
        else:
            entradas = _entradasNeutral(canje, datosOrigen, origen, fecha, entregadas)
        datosDestino["filas"].extend(entradas)
        datosOrigen["filas"].append(_filaCanje(canje, origen["id"], "Venta", entregadas))


def _entradasNeutral(canje, datosOrigen: dict, origen, fecha: date, entregadas: Decimal) -> list:
    """Filas `Compra` del destino que heredan los lotes del origen, y la venta de los picos."""
    moneda = str(origen["currency"] or "EUR").strip().upper() or "EUR"
    lotes = lotesVivos(Posicion.deActivo(datosOrigen, origen["type"], origen["currency"]), fecha)
    recibidas = numero(canje["cantidad_recibida"])
    picos = numero(canje["picos_cantidad"])
    factor = (recibidas + picos) / entregadas
    compensacion = numero(canje["compensacion"])

    entradas = []
    pendiente = entregadas
    for lote in lotes:
        if pendiente <= 0:
            break
        tomado = min(lote["cantidad"], pendiente)
        if tomado <= 0:
            continue
        pendiente -= tomado
        entradas.append(_filaCanje(
            canje, canje["activo_destino"], "Compra", tomado * factor,
            coste=lote["coste"] * tomado / lote["cantidad"], moneda=moneda, fx=lote["fx"],
            antiguedad=lote["fecha"], descuento=compensacion * tomado / entregadas,
        ))
    if entradas and picos > 0:
        entradas.append(_filaCanje(canje, canje["activo_destino"], "Venta", picos))
    return entradas


def _entradasGravado(canje) -> list:
    """Fila `Compra` del destino al valor de mercado, con la fecha del canje."""
    recibidas = numero(canje["cantidad_recibida"])
    if recibidas <= 0:
        return []
    return [_filaCanje(
        canje, canje["activo_destino"], "Compra", recibidas, coste=numero(canje["valor_mercado"]),
        moneda=str(canje["moneda"] or "EUR").strip().upper() or "EUR", fx=canje["fx_rate"] or "",
    )]


def _filaCanje(canje, assetId: str, tipo: str, cantidad: Decimal, *, coste: Decimal = CERO, moneda: str = "EUR",
               fx="", antiguedad: date | None = None, descuento: Decimal = CERO) -> dict:
    """Fila con las columnas de `activo_rows` que leen los cálculos de posición.

    `descuento` es la parte de compensación en dinero que rebaja el coste del
    lote, en la moneda del canje; se convierte junto con el coste en
    `eventos_posicion.eventoDeCanje`, que es donde está el tipo de cambio.
    """
    return {
        "asset_id": assetId,
        "fecha_operacion": canje["fecha"],
        "tipo_operacion": tipo,
        "participaciones": dinero.aTexto(cantidad),
        "precio_participacion": "",
        "capital_invertido_bruto": dinero.aTexto(coste),
        "comisiones": "",
        "comisiones_fiat": "",
        "comisiones_cripto": "",
        "currency": moneda,
        "fx_rate": fx,
        "canje": canje["id"],
        "fecha_antiguedad": antiguedad,
        "canje_descuento": descuento,
        "canje_moneda": str(canje["moneda"] or "EUR").strip().upper() or "EUR",
    }


@admiteListas("operaciones", "esCripto", "ventas", "hasta", "transacciones", "conversiones", "moneda", "tipo")
def lotesVivos(datos: Posicion, hasta: date | None = None, tipo: Callable | None = None) -> list:
    """Lotes de compra que siguen en cartera tras aplicar las ventas por FIFO.

    Cada lote es `{"cantidad", "coste", "fx", "fecha"}`: lo que queda de la
    compra, el coste bruto de esa parte, el tipo de cambio anotado en la compra
    (cadena vacía si no lo hay) y su fecha de adquisición (`date.max` si es
    ilegible). Las ventas consumen de los lotes más antiguos y, si
    piden más de lo que hay, solo se llevan lo disponible, igual que el
    navegador. En cripto, la comisión en cripto reduce lo comprado y aumenta lo
    vendido.

    Args:
        datos: Posición del activo.
        hasta: Si se indica, solo cuentan las operaciones hasta ese día incluido: la
            posición que había entonces.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy; sin ella los
            importes no se convierten.

    Returns:
        Lista de lotes vivos, de más antiguo a más reciente.
    """
    lotes = []
    for evento in eventos_posicion.construirEventos(datos, tipo):
        if hasta is not None and evento.fecha > hasta:
            continue
        posicion.aplicarEvento(lotes, evento)

    return [lote for lote in lotes if lote["cantidad"] > 0]


# Eventos ordenados por activo, para no rehacerlos en cada petición de gráficos y
# resumen anual (son lo más caro de /api/activos-serie-dia). Misma validez que
# `_cacheLotes`: mientras la foto de la base no cambie y los tipos de cambio
# consultados sigan igual. No depende de la hora: lo que sí (ventanas de tiempo)
# queda fuera, en quien los usa.
_cacheEventos = CachePorFoto(maxEntradas=5000)


def eventosDe(datos: Posicion, tipo: Callable | None = None, conn=None, assetId=None) -> list[EventoPosicion]:
    """Eventos ordenados de una posición, de la caché si se puede.

    Args:
        datos: Posición del activo.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy, o None.
        conn: Conexión de la que salieron las filas; sin ella se calcula siempre.
        assetId: Id del activo, solo si `datos` es su posición completa y guardada.

    Returns:
        La lista de eventos; puede ser compartida, no debe modificarse.
    """
    def construir(tipoUsado):
        return eventos_posicion.construirEventos(datos, tipoUsado)

    if conn is None or assetId is None:
        return construir(tipo)
    clave = (assetId, datos.esCripto, datos.moneda, tipo is None)
    return _memorizarConTipos(_cacheEventos, conn, clave, tipo, construir)


def _memorizarConTipos(cache: CachePorFoto, conn, clave: tuple, tipo: Callable | None,
                       calculo: Callable[[Callable | None], object]):
    """Resultado de `calculo`, memorizado por foto de la base y por los tipos de cambio que usó.

    Los tipos de cambio no están en la base que huella la caché (vienen de otra
    caché y del proveedor), así que cada entrada recuerda los pares que consultó
    y con qué valor; solo se reutiliza si `tipo` sigue dando lo mismo.

    Args:
        cache: Caché por foto donde se guarda.
        conn: Conexión cuya foto valida la entrada.
        clave: Clave de la entrada dentro de la caché.
        tipo: Función `(desde, hacia) -> Decimal | None`, o None si no se convierte.
        calculo: Recibe la función de cambio que debe usar (la de `tipo`,
            vigilada, o None) y devuelve el resultado.

    Returns:
        El resultado memorizado; el mismo objeto en cada acierto.
    """

    def calcular() -> tuple:
        cambios: dict = {}

        def tipoRegistrado(desde, hacia):
            cambio = tipo(desde, hacia)
            cambios[(desde, hacia)] = cambio
            return cambio

        return calculo(None if tipo is None else tipoRegistrado), cambios

    def sigueVigente(cambios: dict) -> bool:
        return all(tipo(*par) == cambio for par, cambio in cambios.items())

    return cache.obtener(conn, clave, calcular, sigueVigente)


@admiteListas("operaciones", "esCripto", "ventas", "dias", "transacciones", "conversiones", "moneda",
              "tipo", "conn", "assetId")
def posicionPorDias(datos: Posicion, dias: list, tipo: Callable | None = None, conn=None,
                    assetId=None) -> dict:
    """Cantidad y coste vivos de un activo en varios días, con una sola pasada FIFO.

    Equivale a llamar a `lotesVivos(..., hasta=dia)` por cada día y sumar sus
    lotes, pero ordena y aplica los eventos una vez en vez de rehacerlo entero
    por día: con N días y M eventos pasa de O(N·M) a O(N+M).

    Args:
        datos: Posición del activo.
        dias: Días a evaluar (`date`), en cualquier orden. `None` pide la
            posición completa, incluidas las operaciones con fecha ilegible, que
            ningún día alcanza (igual que `lotesVivos` con `hasta=None`).
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy; sin ella los
            importes no se convierten.
        conn: Conexión de la que salieron las filas; con `assetId`, los eventos salen
            de la caché por activo (ver `eventosDe`).
        assetId: Id del activo, solo si `datos` es su posición completa y guardada.

    Returns:
        `{dia: (cantidad, coste)}` con la suma de los lotes vivos ese día.
    """
    eventos = eventosDe(datos, tipo, conn, assetId)
    lotes: list = []
    resultado = {}
    siguiente = 0

    def resumen() -> tuple:
        vivos = [lote for lote in lotes if lote["cantidad"] > 0]
        return sum((lote["cantidad"] for lote in vivos), CERO), sum((lote["coste"] for lote in vivos), CERO)

    for dia in sorted({d for d in dias if d is not None}):
        while siguiente < len(eventos) and eventos[siguiente].fecha <= dia:
            posicion.aplicarEvento(lotes, eventos[siguiente])
            siguiente += 1
        resultado[dia] = resumen()
    if None in dias:
        for evento in eventos[siguiente:]:
            posicion.aplicarEvento(lotes, evento)
        resultado[None] = resumen()
    return resultado


@dataclass(frozen=True)
class SalidaSinExistencias:
    """Una salida que pedía más participaciones de las que quedaban.

    La posición de cartera se lleva lo que hay (no se puede tener menos de
    cero); el FIFO fiscal, en cambio, no consume nada y marca la venta con
    incidencia. Esto deja constancia del hueco para avisar en la Cartera.

    Attributes:
        fecha: Día de la salida; `date.max` si su fecha es ilegible.
        cantidad: Participaciones que pedía.
        faltan: Las que no había.
        esComision: Si la salida era una comisión (en cripto o de red).
    """

    fecha: date
    cantidad: Decimal
    faltan: Decimal
    esComision: bool

    def paraJson(self) -> dict:
        """Forma de la respuesta HTTP; fecha ISO o vacía si es ilegible."""
        return {
            "fecha": "" if self.fecha == date.max else self.fecha.isoformat(),
            "cantidad": float(dinero.redondear(self.cantidad, 10)),
            "faltan": float(dinero.redondear(self.faltan, 10)),
            "comision": self.esComision,
        }


@admiteListas("operaciones", "esCripto", "ventas", "transacciones", "conversiones", "conn", "assetId")
def salidasSinExistencias(datos: Posicion, conn=None, assetId=None) -> list[SalidaSinExistencias]:
    """Salidas de un activo que no se pudieron cubrir enteras con sus lotes.

    Las cantidades no dependen del tipo de cambio, así que los eventos se
    construyen sin él (y sin consultarlo).

    Args:
        datos: Posición del activo.
        conn: Conexión de la que salieron las filas; con `assetId`, los eventos salen
            de la caché por activo (ver `eventosDe`).
        assetId: Id del activo, solo si `datos` es su posición completa y guardada.

    Returns:
        Las salidas descubiertas, en el orden en que se aplican; vacía si todo cuadra.
    """
    lotes: list = []
    descubiertas = []
    for evento in eventosDe(datos, None, conn, assetId):
        faltan = posicion.aplicarEvento(lotes, evento)
        if faltan > 0:
            descubiertas.append(SalidaSinExistencias(evento.fecha, evento.cantidad, faltan, evento.esComision))
    return descubiertas


# Lotes vivos por activo, para no recalcular el FIFO de todos los activos en cada
# petición (/api/activos y rendimiento-batch lo hacían entero cada vez). Vale
# mientras la foto de la base no cambie: cualquier alta, baja o edición de
# operaciones, ventas, transacciones o conversiones la invalida (ver
# core/cache_foto.py), sin engancharse a cada ruta de escritura.
_cacheLotes = CachePorFoto(maxEntradas=5000)


@admiteListas("operaciones", "esCripto", "ventas", "transacciones", "conversiones", "moneda", "tipo", previos=2)
def lotesVivosCacheados(conn, assetId: str, datos: Posicion, tipo: Callable | None = None) -> list:
    """`lotesVivos` de la posición completa de un activo, memorizado mientras la base no cambie.

    Los tipos de cambio no están en la base que huella la caché (vienen de otra
    caché y del proveedor), así que cada entrada recuerda los pares que consultó
    y con qué valor; solo se reutiliza si `tipo` sigue dando lo mismo.

    Args:
        conn: Conexión de la que salieron las filas.
        assetId: Id del activo; con el tipo de activo y la divisa, la clave.
        datos: Posición completa del activo.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy; sin ella los
            importes no se convierten.

    Returns:
        Los lotes vivos; son copias, el llamador puede modificarlos.
    """

    def calcular(tipoUsado):
        # Por el nombre del módulo y no por una referencia guardada: los tests
        # sustituyen `lotesVivos` para contar cuántas veces se recalcula.
        return lotesVivos(datos, tipo=tipoUsado)

    clave = (assetId, datos.esCripto, datos.moneda, tipo is None)
    lotes = _memorizarConTipos(_cacheLotes, conn, clave, tipo, calcular)
    return [dict(lote) for lote in lotes]


@admiteListas("operaciones", "esCripto", "precio", "ventas", "transacciones", "conversiones", "moneda", "tipo", "vivos")
def calcular(datos: Posicion, precio, tipo: Callable | None = None, vivos: list | None = None) -> Totales:
    """Totales de la posición de un activo.

    El invertido es el coste de lo que sigue en cartera: las ventas retiran el
    coste FIFO de lo vendido, no solo las participaciones.

    Args:
        datos: Posición del activo.
        precio: Último precio, tal como está guardado.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy; sin ella los
            importes no se convierten.
        vivos: Los lotes ya calculados (ver `lotesVivosCacheados`); sin ellos se
            calculan aquí.

    Returns:
        Los totales, sin redondear.
    """
    if vivos is None:
        vivos = lotesVivos(datos, tipo=tipo)
    participaciones = sum((lote["cantidad"] for lote in vivos), CERO)
    invertidoBruto = sum((lote["coste"] for lote in vivos), CERO)
    # En cripto la comisión que resta del invertido es la de divisa; la de cripto
    # ya se descontó de las participaciones recibidas.
    comisiones = comisionesFiat(datos, tipo)

    invertidoNeto = invertidoBruto - comisiones
    netoActual = max(CERO, participaciones) * numero(precio)
    rendimiento = netoActual - invertidoNeto
    rendimientoPct = rendimiento / invertidoNeto * 100 if invertidoNeto > 0 else CERO

    return Totales(participaciones, invertidoBruto, invertidoNeto, netoActual, rendimiento, rendimientoPct)


@dataclass
class ComprasDelAnio:
    """Lo que entró en cartera un año y lo que queda de ello hoy, en la divisa del activo.

    Attributes:
        cantidadComprada: Participaciones que entraron ese año (netas de la
            comisión en cripto, como el lote que crean).
        costeComprado: Coste bruto de todo lo que entró ese año.
        cantidadViva: Participaciones de esas entradas que siguen en cartera.
        costeVivo: Coste bruto de la parte que sigue en cartera.
        entradas: Lotes que se abrieron ese año (compras, recepciones y los
            heredados de un canje con esa antigüedad).
        cantidadComisiones: Participaciones de esas entradas que se fueron en
            comisiones (en cripto de una venta o de red de una transferencia).
        costeComisiones: Coste bruto de esa parte.
    """

    cantidadComprada: Decimal = CERO
    costeComprado: Decimal = CERO
    cantidadViva: Decimal = CERO
    costeVivo: Decimal = CERO
    entradas: int = 0
    cantidadComisiones: Decimal = CERO
    costeComisiones: Decimal = CERO


@admiteListas("operaciones", "esCripto", "ventas", "transacciones", "conversiones", "moneda", "tipo", "conn", "assetId")
def comprasPorAnio(datos: Posicion, tipo: Callable | None = None, conn=None,
                   assetId=None) -> dict[int, ComprasDelAnio]:
    """Entradas de un activo agrupadas por su año de adquisición y lo que queda de cada una.

    Recorre los mismos eventos y el mismo FIFO que `lotesVivos`, así que la suma
    de `costeVivo` de todos los años es el invertido bruto de la ficha. El año es
    el de la antigüedad del lote: los títulos recibidos en un canje neutral
    cuentan en el año de los entregados, como en el FIFO fiscal.

    Args:
        datos: Posición del activo.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy; sin ella los
            importes no se convierten.
        conn: Conexión de la que salieron las filas; con `assetId`, los eventos salen
            de la caché por activo (ver `eventosDe`).
        assetId: Id del activo, solo si `datos` es su posición completa y guardada.

    Returns:
        `{anio: ComprasDelAnio}`. Las entradas con fecha ilegible se aplican al
        FIFO (consumen y son consumidas) pero no aparecen: no tienen año.
    """
    lotes: list = []
    for evento in eventosDe(datos, tipo, conn, assetId):
        if evento.esComision:
            posicion.aplicarComision(lotes, evento)
            continue
        posicion.aplicarEvento(lotes, evento)
        # `posicion.aplicarEvento` puede colocar el lote nuevo en cualquier posición (los
        # heredados van por antigüedad), así que se reconoce por no tener aún la
        # marca de lo comprado en lugar de por su índice.
        for lote in lotes:
            if "cantidadComprada" not in lote:
                lote["cantidadComprada"] = lote["cantidad"]
                lote["costeComprado"] = lote["coste"]

    porAnio: dict[int, ComprasDelAnio] = {}
    for lote in lotes:
        fecha = lote.get("fecha")
        if fecha is None or fecha == date.max:
            continue
        anio = porAnio.setdefault(fecha.year, ComprasDelAnio())
        anio.cantidadComprada += lote["cantidadComprada"]
        anio.costeComprado += lote["costeComprado"]
        anio.cantidadViva += max(CERO, lote["cantidad"])
        anio.costeVivo += max(CERO, lote["coste"]) if lote["cantidad"] > 0 else CERO
        anio.entradas += 1
        anio.cantidadComisiones += lote.get("cantidadComisiones", CERO)
        anio.costeComisiones += lote.get("costeComisiones", CERO)
    return porAnio
