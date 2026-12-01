"""Construcción de eventos de posición por fuente (stores/eventos_posicion.py).

El `orden` de cada evento desempata dentro de un día; estos tests fijan cómo lo
numera cada fuente, que es lo que más fácil se rompe al tocar el módulo.
"""

from datetime import date
from decimal import Decimal

from core.posicion import INDICE_CANJE
from stores import eventos_posicion

D = Decimal


def fila(tipo: str = "Compra", fecha: str = "01-01-2025", cantidad: str = "1", coste: str = "100", **extra) -> dict:
    return {"tipo_operacion": tipo, "fecha_operacion": fecha, "participaciones": cantidad,
            "capital_invertido_bruto": coste, "precio_participacion": "", "comisiones": "",
            "comisiones_fiat": "", "comisiones_cripto": "", "currency": "EUR", "fx_rate": "", **extra}


def operacion(orden: str = "compra", cantidad: str = "1", **extra) -> dict:
    return {"orden": orden, "fecha_apertura": "01-01-2025", "cantidad": cantidad, "precio_orden": "10",
            "precio_currency": "EUR", "comisiones_cripto": "", "comisiones_fiat": "", "total": "",
            "currency": "EUR", "fx_rate": "", **extra}


def transaccion(tipo: str, total: str = "1", comision: str = "0") -> dict:
    return {"fecha_operacion": "01-01-2025", "total": total, "comision_red": comision, "wallet_tipo": tipo}


class TestFicha:
    def testElOrdenEsLaPosicionDeLaFilaYLasConversionesSeApartan(self):
        filas = [fila(), fila(tipo="BTC convertidos", cantidad="2"), fila(tipo="Venta")]
        eventos, antiguas = eventos_posicion.eventosDeFicha(filas, True, "EUR", None)
        assert [e.orden for e in eventos] == [0, 2]
        assert antiguas == [{"fecha": "01-01-2025", "par": "", "tipo": "BTC convertidos", "cantidad": "2"}]

    def testLaComisionEnCriptoDeUnaVentaEsUnEventoAparte(self):
        eventos, _ = eventos_posicion.eventosDeFicha([fila(tipo="Venta", comisiones_cripto="0,1")], True, "EUR", None)
        assert [(e.orden, e.cantidad, e.esComision) for e in eventos] == [(0, D("1"), False), (0, D("0.1"), True)]

    def testLaComisionEnCriptoReduceLoComprado(self):
        eventos, _ = eventos_posicion.eventosDeFicha([fila(comisiones_cripto="0,1")], True, "EUR", None)
        assert eventos[0].cantidad == D("0.9")

    def testSinCosteSeUsaPrecioPorCantidad(self):
        eventos, _ = eventos_posicion.eventosDeFicha(
            [fila(cantidad="3", coste="", precio_participacion="5")], False, "EUR", None)
        assert eventos[0].coste == D("15")

    def testUnaFilaDeCanjeVaAlCierreYConservaSuAntiguedad(self):
        canje = fila(coste="100", canje="c1", fecha_antiguedad=date(2020, 5, 1), canje_descuento=D("10"),
                     canje_moneda="EUR")
        eventos, _ = eventos_posicion.eventosDeFicha([fila(), canje], False, "EUR", None)
        assert eventos[1].orden == INDICE_CANJE + 1
        assert (eventos[1].antiguedad, eventos[1].heredado, eventos[1].coste) == (date(2020, 5, 1), True, D("90"))

    def testUnaFechaIlegibleVaAlFinal(self):
        eventos, _ = eventos_posicion.eventosDeFicha([fila(fecha="31-02-2025")], False, "EUR", None)
        assert eventos[0].fecha == date.max


class TestNumeracionEntreFuentes:
    def testCadaBloqueEmpiezaDondeAcabaElAnterior(self):
        eventos = eventos_posicion.construirEventos(
            filas=[fila(), fila(tipo="Venta", comisiones_cripto="0,1")],  # 3 eventos: órdenes 0, 1, 1
            operaciones=[operacion()],  # orden 3
            esCripto=True,
            ventas=[{"fecha": "01-01-2025", "cantidad": "1"}],  # orden 4
            transacciones=[transaccion("otra"), transaccion("recibida")],  # 5 se salta, 6
            # Empieza en el número de eventos (6), no en la siguiente fila (7):
            # coincide con la recepción. Es la numeración de siempre y desempatan
            # la clave de orden y la llegada; cambiarla movería cifras.
            conversiones=[{"fecha": "01-01-2025", "par": "", "tipo": "Convertidos a BTC", "cantidad": "1"}] * 2,
            moneda="EUR",
            tipo=None,
        )
        assert sorted(e.orden for e in eventos) == [0, 1, 1, 3, 4, 6, 6]

    def testLasConversionesRepetidasCuentanUnaVez(self):
        conversion = {"fecha": "01-01-2025", "par": "", "tipo": "BTC convertidos", "cantidad": "1"}
        eventos = eventos_posicion.eventosDeConversiones([conversion, dict(conversion), {**conversion, "cantidad": "2"}], 10)
        assert [(e.orden, e.cantidad, e.esVenta) for e in eventos] == [(10, D("1"), True), (11, D("2"), True)]


class TestTransacciones:
    def testEntreWalletsSoloPierdeLaComisionAunqueSeaCero(self):
        eventos = eventos_posicion.eventosDeTransacciones([transaccion("entre_wallet", comision="0")], 0)
        assert [(e.esVenta, e.cantidad, e.esComision) for e in eventos] == [(True, D("0"), True)]

    def testUnaEnviadaRestaCantidadYComision(self):
        eventos = eventos_posicion.eventosDeTransacciones([transaccion("enviada", "2", "0,01")], 0)
        assert [(e.cantidad, e.esComision) for e in eventos] == [(D("2"), False), (D("0.01"), True)]

    def testUnaRecibidaSumaSinCoste(self):
        eventos = eventos_posicion.eventosDeTransacciones([transaccion("recibida", "2")], 0)
        assert [(e.esVenta, e.cantidad, e.coste) for e in eventos] == [(False, D("2"), D("0"))]

    def testSinCantidadOTipoDesconocidoNoHayEvento(self):
        assert eventos_posicion.eventosDeTransacciones([transaccion("recibida", "0"), transaccion("otra")], 0) == []


class TestOperaciones:
    def testElCosteUsaElPrecioDeLaOrdenMasLaComisionEnEuros(self):
        op = operacion(cantidad="2", precio_orden="10", total="999", comisiones_fiat="1")
        assert eventos_posicion.costeDeOperacion(op, D("2"), "EUR", None) == D("21")

    def testSinPrecioSeUsaElTotal(self):
        op = operacion(precio_orden="", total="50")
        assert eventos_posicion.costeDeOperacion(op, D("2"), "EUR", None) == D("50")

    def testElPrecioSeConvierteALaDivisaDelActivo(self):
        op = operacion(precio_orden="10", precio_currency="USD")
        coste = eventos_posicion.costeDeOperacion(op, D("1"), "EUR", lambda desde, hacia: D("0.9"))
        assert coste == D("9.0")

    def testUnaVentaConComisionEnCriptoGeneraDosSalidasSinCoste(self):
        eventos = eventos_posicion.eventosDeOperaciones([operacion("venta", "1", comisiones_cripto="0,2")], 7, "EUR",
                                                        None)
        assert [(e.orden, e.cantidad, e.coste, e.esComision) for e in eventos] == [
            (7, D("1"), D("0"), False), (7, D("0.2"), D("0"), True)]


def testSinTipoDeCambioNoSeConvierte():
    assert eventos_posicion.convertir(D("10"), "USD", "EUR", None) == D("10")
    assert eventos_posicion.convertir(D("10"), "GBP", "EUR", lambda desde, hacia: None) == D("10")
