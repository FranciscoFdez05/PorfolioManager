"""Normativa española aplicada a los resultados que devuelve `core.fifo`.

Separado del motor FIFO a propósito: el reparto en lotes es aritmética que no
caduca, mientras que lo de aquí (escala del ahorro, regla de los dos meses,
compensación de saldos negativos) cambia con cada reforma y conviene poder
tocarlo sin rozar el cálculo del coste de adquisición.

Qué implementa:

  * Escala de la base del ahorro por ejercicio (art. 66 LIRPF).
  * Regla de antiaplicación o "de los dos meses" (art. 33.5.f y 33.5.g LIRPF):
    la pérdida no se computa si se recompran valores homogéneos dentro de la
    ventana, y se integra más adelante, según se transmitan esos valores.
  * Integración y compensación del saldo de ganancias y pérdidas patrimoniales
    del ejercicio, con arrastre del saldo negativo a los cuatro ejercicios
    siguientes (art. 49.1.b LIRPF).

Qué **no** implementa, y hay que tener presente al leer los totales: la
compensación cruzada con rendimientos del capital mobiliario (el 25% del
art. 49.1), porque la aplicación no modela esos rendimientos en esta pantalla;
la exención por reinversión; ni los coeficientes de abatimiento de la DT 9ª
para adquisiciones anteriores a 31-12-1994. Todo eso queda fuera y el resumen
lo advierte.
"""

import logging
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal

from core.fifo import ADQUISICION, aplicarFifo

log = logging.getLogger(__name__)

# Escala del ahorro por ejercicio. Cada entrada es (límite superior del tramo,
# tipo). El último tramo es abierto.
#
# Ley 7/2024, de 20 de diciembre: desde el 1-1-2025 la base liquidable del
# ahorro que excede de 300.000 € tributa al 30 % (15 % estatal + 15 %
# autonómico), dos puntos más que en 2023-2024.
_ESCALA_2025 = (
    (Decimal("6000"), Decimal("0.19")),
    (Decimal("50000"), Decimal("0.21")),
    (Decimal("200000"), Decimal("0.23")),
    (Decimal("300000"), Decimal("0.27")),
    (None, Decimal("0.30")),
)

_ESCALA_2023 = (
    (Decimal("6000"), Decimal("0.19")),
    (Decimal("50000"), Decimal("0.21")),
    (Decimal("200000"), Decimal("0.23")),
    (Decimal("300000"), Decimal("0.27")),
    (None, Decimal("0.28")),
)

_ESCALA_2021 = (
    (Decimal("6000"), Decimal("0.19")),
    (Decimal("50000"), Decimal("0.21")),
    (Decimal("200000"), Decimal("0.23")),
    (None, Decimal("0.26")),
)

_ESCALA_2016 = (
    (Decimal("6000"), Decimal("0.19")),
    (Decimal("50000"), Decimal("0.21")),
    (None, Decimal("0.23")),
)

_ESCALA_2015 = (
    (Decimal("6000"), Decimal("0.20")),
    (Decimal("50000"), Decimal("0.22")),
    (None, Decimal("0.24")),
)

# La tabla se consulta por ejercicio para que un año antiguo no se recalcule
# con la escala vigente hoy. Ordenada de más reciente a más antigua.
_ESCALAS_POR_ANIO = (
    (2025, _ESCALA_2025),
    (2023, _ESCALA_2023),
    (2021, _ESCALA_2021),
    (2016, _ESCALA_2016),
    (2015, _ESCALA_2015),
)

# Primer ejercicio con escala en la tabla. Antes de 2015 la base del ahorro
# tenía otra estructura (gravamen complementario de 2012-2014) que no se modela.
PRIMER_EJERCICIO_CON_ESCALA = _ESCALAS_POR_ANIO[-1][0]

# Nombres de las columnas de la tabla de ventas. La escala vigente tiene cinco
# tramos; las antiguas rellenan solo los primeros.
CLAVES_TRAMOS = ("tramo1", "tramo2", "tramo3", "tramo4", "tramo5")

# Ventana de la regla de antiaplicación. Dos meses para valores admitidos a
# negociación en mercados regulados (art. 33.5.f) y un año para los que no lo
# están (art. 33.5.g). La DGT ha venido aplicando el supuesto de no cotizados a
# las monedas virtuales (entre otras, V1948-21), así que cripto usa un año.
#
# Se miden en meses naturales y no en días: "dos meses" desde el 31 de diciembre
# llega al 28 o 29 de febrero, no al 1 de marzo que daría una ventana de 60 días.
VENTANA_COTIZADOS = 2
VENTANA_NO_COTIZADOS = 12

_TIPOS_NO_COTIZADOS = {"no cotizado", "private"}

# Cripto va aparte de los no cotizados porque el criterio no está asentado: hay
# lecturas según las cuales la regla, pensada para "valores o participaciones
# homogéneos", no alcanza a las monedas virtuales. Quien llama decide la
# ventana (ajuste `[fiscal] antiaplicacion_cripto_meses`); 0 la desactiva.
_TIPOS_CRIPTO = {"cripto", "criptomoneda", "crypto"}
VENTANA_CRIPTO_POR_DEFECTO = VENTANA_NO_COTIZADOS
VENTANAS_CRIPTO_PERMITIDAS = (0, VENTANA_COTIZADOS, VENTANA_NO_COTIZADOS)

# Variante de la letra e) del art. 33.5, la que parte de la doctrina aplica a
# las monedas virtuales: solo bloquea la recompra del mismo elemento dentro del
# año *siguiente* a la venta, no la del año anterior. Se elige con el valor
# `12-posterior` del ajuste.
SUFIJO_SOLO_POSTERIORES = "-posterior"

# Años durante los que un saldo negativo puede compensarse (art. 49.1.b).
EJERCICIOS_ARRASTRE = 4


def escalaDelEjercicio(anio):
    """Escala de la base del ahorro aplicable a un ejercicio.

    Args:
        anio: Ejercicio, como entero o texto.

    Returns:
        Tupla de tramos `(límite superior o None, tipo)`.

    Un ejercicio ilegible o anterior a la tabla no lanza, porque tumbaría la
    pantalla de Ventas entera por una fila, pero deja un aviso en el log: antes
    se sustituía en silencio por el año en curso o por la escala de 2016.
    """
    try:
        anioNumero = int(anio)
    except (TypeError, ValueError):
        anioNumero = date.today().year
        log.warning("[fiscal] Ejercicio ilegible %r: se usa la escala de %s", anio, anioNumero)
    if anioNumero < PRIMER_EJERCICIO_CON_ESCALA:
        log.warning(
            "[fiscal] Sin escala del ahorro para %s: se usa la de %s, la más antigua disponible",
            anioNumero, PRIMER_EJERCICIO_CON_ESCALA,
        )
    for desde, escala in _ESCALAS_POR_ANIO:
        if anioNumero >= desde:
            return escala
    return _ESCALAS_POR_ANIO[-1][1]


def ventanaAntiaplicacion(tipoActivo, ventanaCripto: int = VENTANA_CRIPTO_POR_DEFECTO) -> int:
    """Plazo de recompra, en meses naturales, que bloquea la pérdida según el tipo de activo.

    Args:
        tipoActivo: Tipo del activo tal como se guarda (`cripto`, `accion`…).
        ventanaCripto: Meses que se aplican a las criptomonedas. 0 desactiva
            la regla para ellas.

    Returns:
        Meses de la ventana; 0 si la regla no se aplica.
    """
    normalizado = str(tipoActivo or "").strip().lower()
    if normalizado in _TIPOS_CRIPTO:
        return ventanaCripto
    if normalizado in _TIPOS_NO_COTIZADOS:
        return VENTANA_NO_COTIZADOS
    return VENTANA_COTIZADOS


def descripcionCriterioCripto(ventanaCripto: int, soloPosteriores: bool = False) -> str:
    """Frase para el informe con el criterio de antiaplicación aplicado a cripto.

    Args:
        ventanaCripto: Meses configurados; 0 si la regla no se aplica.
        soloPosteriores: Si solo cuentan las recompras posteriores a la venta
            (variante de la letra e).

    Returns:
        Texto listo para mostrarse entre las advertencias del informe.
    """
    if ventanaCripto <= 0:
        return ("Criptomonedas: no se ha aplicado la regla de los dos meses "
                "(art. 33.5 LIRPF) a sus pérdidas. Es un criterio configurable; "
                "confírmalo con tu asesor.")
    if soloPosteriores:
        return (f"Criptomonedas: una pérdida no se computa si se recompra dentro de "
                f"los {ventanaCripto} meses siguientes a la venta (art. 33.5.e LIRPF). "
                f"Es un criterio configurable; confírmalo con tu asesor.")
    return (f"Criptomonedas: la regla de los dos meses (art. 33.5 LIRPF) se ha "
            f"aplicado con una ventana de {ventanaCripto} meses. Es un criterio "
            f"configurable; confírmalo con tu asesor.")


def sumarMeses(fecha: date, meses: int) -> date:
    """Desplaza `fecha` un número de meses naturales (negativo hacia atrás).

    Si el día no existe en el mes de destino se queda en el último de ese mes:
    el 31 de diciembre más dos meses es el 28 o 29 de febrero.

    Args:
        fecha: Fecha de partida.
        meses: Meses a sumar; puede ser negativo.

    Returns:
        La fecha desplazada.

    Example:
        >>> sumarMeses(date(2025, 12, 31), 2)
        datetime.date(2026, 2, 28)
    """
    indice = fecha.year * 12 + (fecha.month - 1) + meses
    anio, mes = divmod(indice, 12)
    mes += 1
    siguiente = date(anio + (mes // 12), mes % 12 + 1, 1)
    ultimoDia = (siguiente - timedelta(days=1)).day
    return date(anio, mes, min(fecha.day, ultimoDia))


@dataclass
class Liquidacion:
    """Cierre fiscal de un ejercicio sobre la base del ahorro."""

    anio: str
    ganancias: Decimal = Decimal("0")
    perdidas: Decimal = Decimal("0")
    saldo: Decimal = Decimal("0")
    compensadoAnteriores: Decimal = Decimal("0")
    base: Decimal = Decimal("0")
    cuota: Decimal = Decimal("0")
    tramos: dict = field(default_factory=dict)
    saldoNegativoGenerado: Decimal = Decimal("0")
    pendienteCompensar: Decimal = Decimal("0")
    perdidasNoComputables: Decimal = Decimal("0")
    perdidasDiferidasLiberadas: Decimal = Decimal("0")
    # Desglose de `pendiente_compensar`, que como total no sirve para
    # declarar: Renta Web pide los saldos negativos separados por el ejercicio
    # en que se generaron, porque cada uno caduca por su cuenta a los cuatro
    # años. Cada entrada es
    # {"anio_origen": int, "importe": Decimal, "ultimo_ejercicio": int}.
    arrastres: list = field(default_factory=list)
    # Detalle de lo que compensó este ejercicio, con el mismo formato. Sin
    # esto no se puede justificar de dónde sale `compensado_anteriores`.
    compensacionesAplicadas: list = field(default_factory=list)


def calcularConNormativa(operaciones, tipoActivo="", ventanaCripto: int = VENTANA_CRIPTO_POR_DEFECTO,
                         criptoSoloPosteriores: bool = False):
    """FIFO + regla de los dos meses sobre el histórico de **un** activo.

    `ventanaCripto` son los meses de la regla para criptomonedas (0 = no se
    aplica) y `criptoSoloPosteriores` si solo cuentan las recompras posteriores
    a la venta (letra e); lo decide quien llama a partir del ajuste.

    Va en dos pasadas porque la regla mira hacia adelante: para saber si una
    pérdida está bloqueada hay que conocer las recompras posteriores, y para
    liberar esa pérdida aplazada hay que volver a recorrer la línea temporal
    con el importe ya adherido al lote de la recompra. Una sola pasada no puede
    hacer las dos cosas.
    """
    resultados, lotes = aplicarFifo(operaciones)
    ventana = ventanaAntiaplicacion(tipoActivo, ventanaCripto)
    # Con ventana 0 la regla no se aplica. Hay que cortar aquí: una ventana de
    # cero meses sigue cubriendo el propio día de la venta y bloquearía la
    # pérdida de quien recompra ese mismo día.
    if ventana <= 0:
        return resultados, lotes
    esCripto = str(tipoActivo or "").strip().lower() in _TIPOS_CRIPTO
    bloqueos, diferidasPorLote = _detectarAntiaplicacion(
        resultados, operaciones, ventana, soloPosteriores=esCripto and criptoSoloPosteriores,
    )

    if not diferidasPorLote:
        return resultados, lotes

    resultados, lotes = aplicarFifo(operaciones, diferidasPorLote)
    for resultado in resultados:
        bloqueo = bloqueos.get(resultado.ref)
        if bloqueo:
            resultado.perdidaNoComputable = bloqueo["importe"]
            resultado.notaAntiaplicacion = bloqueo["nota"]
    return resultados, lotes


def _detectarAntiaplicacion(resultados, operaciones, ventana, soloPosteriores=False):
    """Marca las pérdidas bloqueadas por recompra y a qué lote se aplazan.

    Devuelve `(bloqueos_por_transmision, importe_diferido_por_lote)`.

    Con `soloPosteriores` (letra e del art. 33.5) solo cuentan las recompras
    "dentro del año siguiente a la fecha de dicha transmisión": desde el día
    siguiente a la venta. Las del mismo día no, que el FIFO ya coloca delante
    de la venta.

    Una recompra solo puede bloquear una vez: se lleva la cuenta de la
    capacidad ya gastada, para que dos minusvalías consecutivas no se apoyen en
    la misma compra. Tampoco cuenta como recompra la parte de una adquisición
    que la propia venta consumió: esas participaciones ya no están en cartera y
    la finalidad de la norma (penalizar el lavado de la pérdida manteniendo la
    posición) no se cumple.
    """
    # Los títulos recibidos en un canje neutral no son una adquisición nueva:
    # sustituyen a los entregados y conservan su fecha (art. 81.1 LIS), así que
    # no pueden ser la "recompra" que bloquea una pérdida.
    adquisiciones = [
        op for op in operaciones
        if op.tipo == ADQUISICION and op.cantidad > 0 and op.fechaAntiguedad is None
    ]
    if not adquisiciones:
        return {}, {}

    capacidad = {op.ref: op.cantidad for op in adquisiciones}
    consumido = {op.ref: Decimal("0") for op in adquisiciones}
    bloqueos = {}
    diferidas = {}

    for resultado in resultados:
        # Las participaciones que esta venta se llevó dejan de estar en cartera
        # y dejan de poder bloquear nada de aquí en adelante.
        for consumo in resultado.lotes:
            if consumo.loteRef in consumido:
                consumido[consumo.loteRef] += consumo.cantidad

        if resultado.incidencia or not resultado.fiscal:
            continue
        if resultado.ganancia >= 0 or resultado.cantidad <= 0:
            continue

        perdida = -resultado.ganancia
        if soloPosteriores:
            inicio = resultado.fecha + timedelta(days=1)
        else:
            inicio = sumarMeses(resultado.fecha, -ventana)
        fin = sumarMeses(resultado.fecha, ventana)

        candidatas = [
            op for op in adquisiciones
            if inicio <= op.fecha <= fin
            and capacidad[op.ref] - consumido[op.ref] > 0
        ]
        if not candidatas:
            continue

        bloqueable = min(
            sum((capacidad[op.ref] - consumido[op.ref] for op in candidatas), Decimal("0")),
            resultado.cantidad,
        )
        if bloqueable <= 0:
            continue

        importeBloqueado = perdida * bloqueable / resultado.cantidad
        bloqueos[resultado.ref] = {
            "importe": importeBloqueado,
            "nota": (
                f"Pérdida no computable por recompra de {_num(bloqueable)} "
                f"participaciones dentro de los {ventana} meses "
                + ("siguientes a la venta (art. 33.5.e LIRPF)." if soloPosteriores
                   else "anteriores o posteriores a la venta (art. 33.5 LIRPF).")
            ),
        }

        # El importe aplazado se reparte entre las recompras que lo bloquearon,
        # en proporción a lo que aporta cada una, y se libera cuando esas
        # participaciones se transmitan.
        pendiente = bloqueable
        for op in candidatas:
            if pendiente <= 0:
                break
            disponible = capacidad[op.ref] - consumido[op.ref]
            usado = min(disponible, pendiente)
            consumido[op.ref] += usado
            pendiente -= usado
            diferidas[op.ref] = diferidas.get(op.ref, Decimal("0")) + (
                importeBloqueado * usado / bloqueable
            )

    return bloqueos, diferidas


def liquidarEjercicios(resultadosPorAnio):
    """Cierra cada ejercicio en orden y arrastra los saldos negativos.

    `resultados_por_anio` es un dict `{anio: [Resultado, …]}`. Se procesan de
    más antiguo a más reciente porque una pérdida de 2024 solo puede compensar
    ganancias de 2024 en adelante, nunca hacia atrás.
    """
    liquidaciones = {}
    # Cola de saldos negativos vivos: (ejercicio de origen, importe pendiente).
    pendientes = []

    for anio in sorted(resultadosPorAnio, key=_anioInt):
        resultados = resultadosPorAnio[anio]
        liquidacion = Liquidacion(anio=str(anio))

        computables = [
            r for r in resultados if r.fiscal and not r.incidencia
        ]
        for resultado in computables:
            valor = resultado.gananciaComputable
            if valor >= 0:
                liquidacion.ganancias += valor
            else:
                liquidacion.perdidas += -valor
            liquidacion.perdidasNoComputables += resultado.perdidaNoComputable
            liquidacion.perdidasDiferidasLiberadas += resultado.perdidaDiferidaLiberada

        liquidacion.saldo = liquidacion.ganancias - liquidacion.perdidas

        if liquidacion.saldo > 0:
            disponible = liquidacion.saldo
            anioActual = _anioInt(anio)
            for pendiente in pendientes:
                if disponible <= 0:
                    break
                if anioActual - pendiente["anio"] > EJERCICIOS_ARRASTRE:
                    continue  # caducado
                aplicado = min(pendiente["importe"], disponible)
                pendiente["importe"] -= aplicado
                disponible -= aplicado
                liquidacion.compensadoAnteriores += aplicado
                liquidacion.compensacionesAplicadas.append({
                    "anio_origen": pendiente["anio"],
                    "importe": aplicado,
                    "ultimo_ejercicio": pendiente["anio"] + EJERCICIOS_ARRASTRE,
                })
            liquidacion.base = disponible
        else:
            liquidacion.base = Decimal("0")
            liquidacion.saldoNegativoGenerado = -liquidacion.saldo
            if liquidacion.saldoNegativoGenerado > 0:
                pendientes.append({
                    "anio": _anioInt(anio),
                    "importe": liquidacion.saldoNegativoGenerado,
                })

        pendientes = [p for p in pendientes if p["importe"] > 0]
        vivos = [
            p for p in pendientes
            if _anioInt(anio) - p["anio"] <= EJERCICIOS_ARRASTRE
        ]
        liquidacion.pendienteCompensar = sum(
            (p["importe"] for p in vivos), Decimal("0"),
        )
        liquidacion.arrastres = [
            {
                "anio_origen": p["anio"],
                "importe": p["importe"],
                # Último ejercicio en el que se puede aplicar: art. 49.1.b da
                # los cuatro siguientes al de generación.
                "ultimo_ejercicio": p["anio"] + EJERCICIOS_ARRASTRE,
            }
            for p in sorted(vivos, key=lambda p: p["anio"])
        ]

        liquidacion.tramos = repartirEnTramos(liquidacion.base, escalaDelEjercicio(anio))
        liquidacion.cuota = sum(liquidacion.tramos.values(), Decimal("0"))
        liquidaciones[str(anio)] = liquidacion

    return liquidaciones


def repartirEnTramos(base, escala):
    """Cuota de cada tramo para una base dada."""
    tramos = {clave: Decimal("0") for clave in CLAVES_TRAMOS}
    restante = max(base, Decimal("0"))
    limiteAnterior = Decimal("0")

    for indice, (limite, tipo) in enumerate(escala):
        if restante <= 0:
            break
        if limite is None:
            porcion = restante
        else:
            porcion = min(restante, limite - limiteAnterior)
            limiteAnterior = limite
        tramos[CLAVES_TRAMOS[indice]] = porcion * tipo
        restante -= porcion

    return tramos


def repartirCuotaPorVenta(resultados, liquidacion, escala):
    """Imputa a cada venta su parte de la cuota anual.

    La escala del ahorro es anual y progresiva: no existe "el impuesto de esta
    venta" hasta que se suman todas. Aplicarla venta a venta —lo que hacía la
    versión anterior— cobraba el primer tramo tantas veces como filas hubiera e
    inflaba la factura. Aquí se calcula la cuota una sola vez sobre la base
    anual y se reparte apilando las ventas en orden cronológico, de modo que la
    suma de las columnas coincide exactamente con la cuota del ejercicio.

    Las ventas en pérdida no reciben cuota; su papel ya está en la
    compensación que redujo la base.
    """
    reparto = {}
    positivas = [
        r for r in resultados
        if r.fiscal and not r.incidencia and r.gananciaComputable > 0
    ]
    totalPositivo = sum((r.gananciaComputable for r in positivas), Decimal("0"))

    if totalPositivo <= 0 or liquidacion.base <= 0:
        return {r.ref: {clave: Decimal("0") for clave in CLAVES_TRAMOS} for r in resultados}

    # La base gravada puede ser menor que la suma de ganancias si se
    # compensaron pérdidas del propio año o de ejercicios anteriores: cada
    # venta cede parte de su ganancia en la misma proporción.
    factor = liquidacion.base / totalPositivo

    acumulado = Decimal("0")
    for resultado in sorted(positivas, key=lambda r: (r.fecha, r.ref)):
        porcion = resultado.gananciaComputable * factor
        tramosHasta = repartirEnTramos(acumulado + porcion, escala)
        tramosPrevios = repartirEnTramos(acumulado, escala)
        reparto[resultado.ref] = {
            clave: tramosHasta[clave] - tramosPrevios[clave]
            for clave in CLAVES_TRAMOS
        }
        acumulado += porcion

    for resultado in resultados:
        reparto.setdefault(
            resultado.ref, {clave: Decimal("0") for clave in CLAVES_TRAMOS}
        )

    return reparto


# ── Integración de la base del ahorro (art. 49 LIRPF) ────────────────────────
# Lo que `liquidarEjercicios` deja fuera a propósito: los rendimientos del
# capital mobiliario (dividendos, intereses) y su compensación cruzada con las
# ganancias y pérdidas patrimoniales. Va en una función aparte, que solo usa la
# previsión de la herramienta, para que la pantalla de Ventas y el informe de
# la Renta sigan dando exactamente las mismas cifras que antes.

# Tope de la compensación cruzada entre los dos saldos (art. 49.1.a y 49.1.b).
LIMITE_COMPENSACION_CRUZADA = Decimal("0.25")


@dataclass
class IntegracionAhorro:
    """Base del ahorro de un ejercicio con rendimientos y ganancias integrados.

    Attributes:
        anio: Ejercicio.
        rcm: Saldo de rendimientos del capital mobiliario del ejercicio.
        saldoGyp: Saldo de ganancias y pérdidas patrimoniales del ejercicio,
            antes de aplicar saldos negativos de ejercicios anteriores.
        cruzadoGypContraRcm: Pérdida patrimonial del ejercicio compensada con
            rendimientos (como mucho, el 25 % de estos).
        cruzadoRcmContraGyp: Rendimiento negativo del ejercicio compensado con
            ganancias (como mucho, el 25 % de estas).
        arrastresAplicadosGyp: Saldos negativos de ejercicios anteriores
            aplicados contra ganancias.
        arrastresAplicadosRcm: Saldos negativos de ejercicios anteriores
            aplicados contra rendimientos, dentro del 25 % que quede libre.
        baseGyp: Parte de la base que sale de ganancias patrimoniales.
        baseRcm: Parte de la base que sale de rendimientos.
        base: Base liquidable del ahorro.
        tramos: Cuota por tramo de la escala del ejercicio.
        cuota: Cuota íntegra del ahorro.
        perdidaArrastrable: Pérdida patrimonial del ejercicio que queda para
            los cuatro siguientes.
        rcmNegativoArrastrable: Rendimiento negativo del ejercicio que queda
            para los cuatro siguientes.
        detalleArrastres: Qué se aplicó de cada ejercicio de origen.
    """

    anio: int
    rcm: Decimal
    saldoGyp: Decimal
    cruzadoGypContraRcm: Decimal = Decimal("0")
    cruzadoRcmContraGyp: Decimal = Decimal("0")
    arrastresAplicadosGyp: Decimal = Decimal("0")
    arrastresAplicadosRcm: Decimal = Decimal("0")
    baseGyp: Decimal = Decimal("0")
    baseRcm: Decimal = Decimal("0")
    base: Decimal = Decimal("0")
    tramos: dict = field(default_factory=dict)
    cuota: Decimal = Decimal("0")
    perdidaArrastrable: Decimal = Decimal("0")
    rcmNegativoArrastrable: Decimal = Decimal("0")
    detalleArrastres: list = field(default_factory=list)


def integrarBaseAhorro(rcm, saldoGyp, arrastresPrevios, anio) -> IntegracionAhorro:
    """Integra y compensa la base del ahorro de un ejercicio (art. 49 LIRPF).

    El orden es el de la ley: primero se cruzan los saldos negativos del
    propio ejercicio con el positivo del otro grupo, con el tope del 25 %; luego
    se aplican los saldos negativos de ejercicios anteriores, primero contra
    ganancias y lo que sobre contra rendimientos, dentro del 25 % que no haya
    gastado ya el cruce del propio año.

    Solo se arrastran pérdidas patrimoniales de ejercicios anteriores: los
    rendimientos negativos son raros en esta aplicación (no modela gastos de
    administración ni cesión de capitales con pérdida) y no se guardan.

    Args:
        rcm: Saldo de rendimientos del capital mobiliario del ejercicio
            (dividendos e intereses brutos). Puede ser negativo.
        saldoGyp: Ganancias menos pérdidas patrimoniales computables del
            ejercicio, sin aplicar todavía saldos de años anteriores.
        arrastresPrevios: Saldos negativos pendientes al empezar el ejercicio,
            como `[{"anio_origen": int, "importe": Decimal}]`. Los caducados
            (más de cuatro ejercicios) se ignoran.
        anio: Ejercicio que se integra; elige la escala.

    Returns:
        La integración completa, con la cuota por tramos.

    Example:
        >>> r = integrarBaseAhorro(Decimal("1000"), Decimal("-600"), [], 2026)
        >>> r.cruzadoGypContraRcm, r.base, r.perdidaArrastrable
        (Decimal('250.00'), Decimal('750.00'), Decimal('350.00'))
    """
    anio = _anioInt(anio)
    rcm = Decimal(rcm)
    saldoGyp = Decimal(saldoGyp)
    resultado = IntegracionAhorro(anio=anio, rcm=rcm, saldoGyp=saldoGyp)

    rcmPositivo = max(rcm, Decimal("0"))
    gypPositivo = max(saldoGyp, Decimal("0"))
    limiteRcm = rcmPositivo * LIMITE_COMPENSACION_CRUZADA
    limiteGyp = gypPositivo * LIMITE_COMPENSACION_CRUZADA

    resultado.cruzadoGypContraRcm = min(max(-saldoGyp, Decimal("0")), limiteRcm)
    resultado.cruzadoRcmContraGyp = min(max(-rcm, Decimal("0")), limiteGyp)
    resultado.perdidaArrastrable = max(-saldoGyp, Decimal("0")) - resultado.cruzadoGypContraRcm
    resultado.rcmNegativoArrastrable = max(-rcm, Decimal("0")) - resultado.cruzadoRcmContraGyp

    baseRcm = rcmPositivo - resultado.cruzadoGypContraRcm
    baseGyp = gypPositivo - resultado.cruzadoRcmContraGyp
    limiteRcmLibre = limiteRcm - resultado.cruzadoGypContraRcm

    for arrastre in sorted(arrastresPrevios, key=lambda a: int(a["anio_origen"])):
        origen = int(arrastre["anio_origen"])
        pendiente = Decimal(arrastre["importe"])
        if pendiente <= 0 or anio - origen > EJERCICIOS_ARRASTRE or origen >= anio:
            continue
        contraGyp = min(pendiente, baseGyp)
        baseGyp -= contraGyp
        pendiente -= contraGyp
        contraRcm = min(pendiente, limiteRcmLibre, baseRcm)
        baseRcm -= contraRcm
        limiteRcmLibre -= contraRcm
        resultado.arrastresAplicadosGyp += contraGyp
        resultado.arrastresAplicadosRcm += contraRcm
        if contraGyp > 0 or contraRcm > 0:
            resultado.detalleArrastres.append({
                "anio_origen": origen,
                "contraGyp": contraGyp,
                "contraRcm": contraRcm,
                "restante": pendiente - contraRcm,
                "ultimo_ejercicio": origen + EJERCICIOS_ARRASTRE,
            })

    resultado.baseGyp = baseGyp
    resultado.baseRcm = baseRcm
    resultado.base = baseGyp + baseRcm
    resultado.tramos = repartirEnTramos(resultado.base, escalaDelEjercicio(anio))
    resultado.cuota = sum(resultado.tramos.values(), Decimal("0"))
    return resultado


def _anioInt(value):
    try:
        return int(str(value)[:4])
    except (TypeError, ValueError):
        return 0


def _num(value):
    texto = f"{Decimal(value).normalize():f}"
    return texto
