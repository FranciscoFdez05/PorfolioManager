"""Contrato entre la posición de cartera y el FIFO fiscal.

Hay dos motores de lotes en el servidor: `stores.rendimiento_activo` (posición
de cartera: tabla principal, ficha, gráficos, valoración) y `core.fifo` (Ventas
e informe de la Renta). Los dos colocan las entradas de un día antes que sus
salidas, así que dan la misma cantidad y el mismo coste vivo. Estos tests lo
comprueban llamando a los dos motores directamente, sin base de datos;
`tests/test_contrato_lotes.py` hace lo mismo de extremo a extremo.

Queda una diferencia deliberada: una venta mayor que lo disponible se lleva lo
que hay en la cartera, y en el FIFO fiscal no consume nada y sale con
incidencia. Se deja escrita para que nadie la cambie sin querer: unificarla
mueve cifras que el usuario ya ve y es una decisión de negocio pendiente (ver
auditoria/PROPUESTA_REFACTORIZACION.md, apartado 9).
"""

from datetime import date
from decimal import Decimal

from core.fifo import ADQUISICION, INCIDENCIA_STOCK, TRANSMISION, Operacion, aplicarFifo
from stores import rendimiento_activo

_PRECISION = Decimal("0.0000000001")


def _compraFicha(fecha: str, cantidad: str, coste: str) -> dict:
    return {"tipo_operacion": "Compra", "fecha_operacion": fecha, "participaciones": cantidad,
            "capital_invertido_bruto": coste, "precio_participacion": "", "comisiones": "",
            "comisiones_fiat": "", "comisiones_cripto": "", "currency": "EUR", "fx_rate": ""}


def _adquisicion(ref: str, fecha: date, cantidad: str, coste: str, orden: int) -> Operacion:
    return Operacion(ref, "a", fecha, ADQUISICION, Decimal(cantidad), Decimal(coste), orden=orden)


def _transmision(ref: str, fecha: date, cantidad: str, orden: int) -> Operacion:
    return Operacion(ref, "a", fecha, TRANSMISION, Decimal(cantidad), Decimal("0"), orden=orden)


def _vivoCartera(lotes: list) -> tuple[Decimal, Decimal]:
    return (sum((lote["cantidad"] for lote in lotes), Decimal("0")),
            sum((lote["coste"] for lote in lotes), Decimal("0")).quantize(_PRECISION))


def _vivoFiscal(lotes: list) -> tuple[Decimal, Decimal]:
    return (sum((lote.restante for lote in lotes), Decimal("0")),
            sum((lote.costeUnitario * lote.restante for lote in lotes), Decimal("0")).quantize(_PRECISION))


def testComprasYVentasEnDiasDistintosDanElMismoVivo():
    filas = [_compraFicha("01-01-2025", "3", "300"), _compraFicha("01-02-2025", "2", "260")]
    ventas = [{"fecha": "01-03-2025", "cantidad": "4"}]
    cartera = rendimiento_activo.lotesVivos(filas, [], False, ventas)
    _resultados, fiscal = aplicarFifo([
        _adquisicion("c1", date(2025, 1, 1), "3", "300", 0),
        _adquisicion("c2", date(2025, 2, 1), "2", "260", 1),
        _transmision("v1", date(2025, 3, 1), "4", 2),
    ])

    assert _vivoCartera(cartera) == _vivoFiscal(fiscal) == (Decimal("1"), Decimal("130"))


def testVentaParcialDeUnLoteDejaElMismoCosteUnitario():
    filas = [_compraFicha("01-01-2025", "3", "100")]
    ventas = [{"fecha": "02-01-2025", "cantidad": "1"}]
    cartera = rendimiento_activo.lotesVivos(filas, [], False, ventas)
    _resultados, fiscal = aplicarFifo([
        _adquisicion("c1", date(2025, 1, 1), "3", "100", 0),
        _transmision("v1", date(2025, 1, 2), "1", 1),
    ])

    assert _vivoCartera(cartera) == _vivoFiscal(fiscal)


def testVentaYRecepcionElMismoDiaDanElMismoVivo():
    """Las dos aplican la recepción antes que la venta del mismo día."""
    filas = [_compraFicha("01-01-2025", "1", "100")]
    ventas = [{"fecha": "02-01-2025", "cantidad": "2"}]
    transacciones = [{"fecha_operacion": "02-01-2025", "total": "1", "comision_red": "0",
                      "wallet_tipo": "recibida"}]
    cartera = rendimiento_activo.lotesVivos(filas, [], True, ventas, None, transacciones)
    resultados, fiscal = aplicarFifo([
        _adquisicion("c1", date(2025, 1, 1), "1", "100", 0),
        _transmision("v1", date(2025, 1, 2), "2", 1),
        _adquisicion("t1", date(2025, 1, 2), "1", "0", 2),
    ])

    assert _vivoCartera(cartera) == _vivoFiscal(fiscal) == (Decimal("0"), Decimal("0"))
    assert resultados[0].incidencia == ""


def testDivergenciaVentaMayorQueLoDisponible():
    """La cartera consume lo que hay; el FIFO fiscal no consume nada y marca incidencia."""
    filas = [_compraFicha("01-01-2025", "1", "100")]
    ventas = [{"fecha": "02-01-2025", "cantidad": "5"}]
    cartera = rendimiento_activo.lotesVivos(filas, [], False, ventas)
    resultados, fiscal = aplicarFifo([
        _adquisicion("c1", date(2025, 1, 1), "1", "100", 0),
        _transmision("v1", date(2025, 1, 2), "5", 1),
    ])

    assert _vivoCartera(cartera) == (Decimal("0"), Decimal("0"))
    assert _vivoFiscal(fiscal) == (Decimal("1"), Decimal("100"))
    assert resultados[0].incidencia == INCIDENCIA_STOCK
