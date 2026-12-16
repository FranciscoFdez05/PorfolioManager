"""Resumen de la posición de un activo: las cifras que pintan todas las pantallas.

Hasta la 6.3.0 estas cifras las calculaba el navegador (`buildOverviewRow`, en
coma flotante), repitiendo el FIFO del servidor: cada corrección había que
hacerla dos veces. Ahora se calculan solo aquí y viajan dentro de la propia
ficha del activo, en `resumen` (`GET /api/activos/<id>`, `/api/activos-lote` y
`/api/portfolios/<pid>/activo/<id>`). Así no hay una segunda petición ni una
caché que invalidar: quien lee la ficha lee sus cifras del mismo momento.

Mientras se edita una ficha sin guardar, la interfaz pide las mismas cifras con
sus filas en `POST /api/activos/<id>/resumen`, que no escribe nada.
"""

from collections.abc import Callable
from dataclasses import dataclass, replace
from decimal import Decimal

from core import dinero, posicion
from core.db import getDb
from stores import rendimiento_activo
from stores.eventos_posicion import Posicion, campo, numero
from stores.fx_historico import tipoActualConMemo

CERO = Decimal("0")

# Decimales con los que salen las cifras. Muchos más que los que se enseñan: la
# interfaz las convierte de divisa y las suma antes de redondear.
_DECIMALES = 12

# Orígenes en los que se reparte la posición, en el orden de la interfaz.
ORIGENES = (posicion.ORIGEN_FICHA, posicion.ORIGEN_OPERACION, posicion.ORIGEN_TRANSACCION,
            posicion.ORIGEN_CONVERSION, posicion.ORIGEN_CANJE)

# Columnas de `activo_rows` que leen los cálculos y su nombre en la API.
_COLUMNAS_FICHA = (
    ("fecha_operacion", "fechaOperacion"), ("tipo_operacion", "tipoOperacion"),
    ("participaciones", "participaciones"), ("precio_participacion", "precioParticipacion"),
    ("capital_invertido_bruto", "capitalInvertidoBruto"), ("comisiones", "comisiones"),
    ("comisiones_fiat", "comisionesFiat"), ("comisiones_cripto", "comisionesCripto"),
    ("currency", "currency"), ("fx_rate", "fxRate"), ("par", "par"),
)
_COLUMNAS_CONVERSION = (("fecha", "fecha"), ("par", "par"), ("tipo", "tipo"), ("cantidad", "cantidad"))


@dataclass(frozen=True)
class ResumenActivo:
    """Cifras de la posición de un activo, en su divisa.

    Attributes:
        participaciones: Las que siguen en cartera.
        invertidoBruto: Coste de lo que sigue en cartera.
        invertidoBrutoVisible: El anterior más el coste de la cripto perdida en
            comisiones, que sale por «Comisiones»: así el neto y el precio medio
            no cambian. Sin posición no la suma, para que un activo ya vaciado
            cuente como sin invertir.
        invertidoNeto: Coste sin comisiones en divisa.
        comisiones: Comisiones en divisa más el coste de las pagadas en cripto.
        comisionesCripto: Cantidad de cripto gastada en comisiones.
        costeComisionesCripto: Lo que costó esa cripto, por FIFO.
        promedioCompra: Invertido neto por participación; cero sin posición.
        valorActual: Último precio guardado.
        netoActual: Valor de la posición a ese precio.
        rendimiento: Valor menos invertido neto.
        porOrigen: Participaciones vivas según de dónde salieron (`ORIGENES`).
        sinCambio: Pares de divisas («GBP->EUR») sin tipo de cambio. Si hay
            alguno, los importes mezclan divisas y no se deben enseñar.
    """

    participaciones: Decimal
    invertidoBruto: Decimal
    invertidoBrutoVisible: Decimal
    invertidoNeto: Decimal
    comisiones: Decimal
    comisionesCripto: Decimal
    costeComisionesCripto: Decimal
    promedioCompra: Decimal
    valorActual: Decimal
    netoActual: Decimal
    rendimiento: Decimal
    porOrigen: dict[str, Decimal]
    sinCambio: tuple[str, ...] = ()

    def paraJson(self) -> dict:
        """Forma de la respuesta HTTP, con números."""
        cifras = {nombre: float(dinero.redondear(valor, _DECIMALES))
                  for nombre, valor in vars(self).items() if isinstance(valor, Decimal)}
        return {
            **cifras,
            "porOrigen": {origen: float(dinero.redondear(valor, _DECIMALES))
                          for origen, valor in self.porOrigen.items()},
            "sinCambio": list(self.sinCambio),
        }


def resumir(datos: Posicion, precio, tipo: Callable | None = None, conn=None, assetId=None) -> ResumenActivo:
    """Calcula el resumen de una posición con el FIFO de cartera.

    Args:
        datos: Posición del activo.
        precio: Último precio, tal como está guardado.
        tipo: Función `(desde, hacia) -> Decimal | None` con el cambio de hoy.
        conn: Conexión de la que salieron las filas; con `assetId`, los eventos
            salen de la caché por activo.
        assetId: Id del activo, solo si `datos` es su posición completa y guardada.

    Returns:
        El resumen, sin redondear.
    """
    sinCambio: dict[str, None] = {}

    def tipoVigilado(desde, hacia):
        cambio = tipo(desde, hacia)
        if cambio is None:
            sinCambio[f"{desde}->{hacia}"] = None
        return cambio

    tipoUsado = None if tipo is None else tipoVigilado
    lotes: list[dict] = []
    for evento in rendimiento_activo.eventosDe(datos, tipoUsado, conn, assetId):
        aplicar = posicion.aplicarComision if evento.esComision else posicion.aplicarEvento
        aplicar(lotes, evento)
    vivos = [lote for lote in lotes if lote["cantidad"] > 0]

    participaciones = sum((lote["cantidad"] for lote in vivos), CERO)
    invertidoBruto = sum((lote["coste"] for lote in vivos), CERO)
    costeComisiones = sum((lote.get("costeComisiones", CERO) for lote in lotes), CERO)
    comisionesFiat = rendimiento_activo.comisionesFiat(datos, tipoUsado)
    invertidoNeto = invertidoBruto - comisionesFiat
    valorActual = numero(precio)
    netoActual = participaciones * valorActual
    return ResumenActivo(
        participaciones=participaciones,
        invertidoBruto=invertidoBruto,
        invertidoBrutoVisible=invertidoBruto + (costeComisiones if participaciones > 0 else CERO),
        invertidoNeto=invertidoNeto,
        comisiones=comisionesFiat + costeComisiones,
        comisionesCripto=_comisionesCripto(datos),
        costeComisionesCripto=costeComisiones,
        promedioCompra=invertidoNeto / participaciones if participaciones > 0 else CERO,
        valorActual=valorActual,
        netoActual=netoActual,
        rendimiento=netoActual - invertidoNeto,
        porOrigen={origen: sum((lote["cantidad"] for lote in vivos if lote["origen"] == origen), CERO)
                   for origen in ORIGENES},
        sinCambio=tuple(sinCambio),
    )


def _comisionesCripto(datos: Posicion) -> Decimal:
    """Cripto gastada en comisiones en toda la historia del activo, vendido o no."""
    if not datos.esCripto:
        return CERO
    deFicha = sum((numero(campo(fila, "comisiones_cripto")) for fila in datos.filas
                   if numero(fila["participaciones"]) > 0), CERO)
    deOperaciones = sum((numero(op["comisiones_cripto"]) for op in datos.operaciones
                         if numero(op["cantidad"]) > 0), CERO)
    deRed = sum((max(CERO, numero(campo(fila, "comision_red"))) for fila in datos.transacciones
                 if numero(fila["total"]) > 0
                 and str(fila["wallet_tipo"] or "").strip().lower() in ("enviada", "entre_wallet")), CERO)
    return deFicha + deOperaciones + deRed


def adjuntarResumenes(conn, fichas: list[dict]) -> None:
    """Añade `resumen` a cada ficha, con una sola carga de posiciones para todas.

    Args:
        conn: Conexión a la base de la que se leyeron las fichas.
        fichas: Fichas en el formato de la API. Se modifican.
    """
    if not fichas:
        return
    # La caché de eventos va por hilo y por id de activo, y solo distingue la
    # base activa: con la conexión de otro portfolio devolvería los eventos del
    # activo con el mismo id en el portfolio activo.
    esLaActiva = conn is getDb()
    posiciones = rendimiento_activo.cargarPosiciones(conn)
    tipo = tipoActualConMemo()
    for ficha in fichas:
        # En la vista de todos los portfolios `id` lleva el prefijo del portfolio.
        assetId = ficha.get("originalId") or ficha["id"]
        datos = Posicion.deActivo(posiciones.get(assetId), ficha["type"], ficha["currency"])
        ficha["resumen"] = resumir(datos, ficha["price"], tipo, *((conn, assetId) if esLaActiva else ())).paraJson()


def previsualizar(conn, assetId: str, ficha: dict) -> ResumenActivo:
    """Resumen de una ficha con cambios sin guardar. No escribe nada.

    Las filas de la ficha y las conversiones salen de lo que manda la interfaz;
    las operaciones, ventas, transacciones y canjes, de la base, que es donde se
    editan.

    Args:
        conn: Conexión activa del hilo.
        assetId: Id del activo.
        ficha: `rows`, `type`, `currency`, `price` y, si se quiere,
            `conversionRows`, en el formato de la API.

    Returns:
        El resumen que tendría el activo si se guardara así.
    """
    guardada = Posicion.deActivo(
        rendimiento_activo.cargarPosiciones(conn).get(assetId), ficha.get("type"), ficha.get("currency"))
    deCanje = [fila for fila in guardada.filas if campo(fila, "canje")]
    conversiones = guardada.conversiones
    if "conversionRows" in ficha:
        conversiones = _aColumnas(ficha["conversionRows"], _COLUMNAS_CONVERSION)
    datos = replace(guardada, filas=[*_aColumnas(ficha["rows"], _COLUMNAS_FICHA), *deCanje],
                    conversiones=conversiones)
    return resumir(datos, ficha.get("price"), tipoActualConMemo())


def _aColumnas(filas: list[dict], columnas: tuple) -> list[dict]:
    """Filas de la API con los nombres de columna de la base; lo que falta, vacío.

    Los números no se pasan a texto: `str()` escribe los muy pequeños en notación
    científica, que el lector de importes no admite.
    """
    return [{columna: "" if fila.get(nombre) is None else fila[nombre] for columna, nombre in columnas}
            for fila in filas]
