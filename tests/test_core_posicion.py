"""FIFO de la posición de cartera (core/posicion.py)."""

from datetime import date
from decimal import Decimal

import pytest

from core import posicion
from core.posicion import INDICE_CANJE, EventoPosicion

D = Decimal


def entrada(dia: int, cantidad: str, coste: str, orden: int = 0, *, antiguedad: date | None = None,
            heredado: bool = False) -> EventoPosicion:
    fecha = date(2025, 1, dia)
    return EventoPosicion(fecha, orden, False, D(cantidad), D(coste), "", antiguedad or fecha, heredado)


def salida(dia: int, cantidad: str, orden: int = 0, *, esComision: bool = False) -> EventoPosicion:
    fecha = date(2025, 1, dia)
    return EventoPosicion(fecha, orden, True, D(cantidad), D("0"), "", fecha, False, esComision)


class TestEsConversion:
    @pytest.mark.parametrize(("tipo", "esperado"), [
        ("BTC convertidos", True), ("convertidos", True), ("Convertidos a ETH", False),
        ("Compra", False), (None, False), ("", False),
    ])
    def testSalida(self, tipo, esperado):
        assert posicion.esConversionDeSalida(tipo) is esperado

    @pytest.mark.parametrize(("tipo", "esperado"), [
        ("BTC convertidos", True), ("  Convertidos a ETH ", True), ("Venta", False), (None, False),
    ])
    def testCualquierSentido(self, tipo, esperado):
        assert posicion.esConversion(tipo) is esperado


class TestAplicarEvento:
    def testUnaCompraAbreUnLoteConSuAntiguedad(self):
        lotes = []
        posicion.aplicarEvento(lotes, entrada(1, "2", "200"))
        assert lotes == [{"cantidad": D("2"), "coste": D("200"), "fx": "", "fecha": date(2025, 1, 1), "origen": ""}]

    def testUnaCompraSinCantidadNoAbreLote(self):
        lotes = []
        posicion.aplicarEvento(lotes, entrada(1, "0", "100"))
        assert lotes == []

    def testUnaVentaConsumeDelMasAntiguoConSuCosteProporcional(self):
        lotes = []
        for evento in (entrada(1, "4", "100"), entrada(2, "1", "50"), salida(3, "3")):
            posicion.aplicarEvento(lotes, evento)
        assert [(lote["cantidad"], lote["coste"]) for lote in lotes] == [(D("1"), D("25")), (D("1"), D("50"))]

    def testUnaVentaMayorQueLoDisponibleSeLlevaLoQueHay(self):
        # A diferencia de `core.fifo`, que no consumiría nada.
        lotes = []
        for evento in (entrada(1, "1", "100"), salida(2, "5")):
            posicion.aplicarEvento(lotes, evento)
        assert lotes[0]["cantidad"] == D("0") and lotes[0]["coste"] == D("0")

    def testUnLoteHeredadoSeColocaPorAntiguedad(self):
        lotes = []
        posicion.aplicarEvento(lotes, entrada(1, "1", "10"))
        posicion.aplicarEvento(lotes, entrada(10, "1", "20"))
        posicion.aplicarEvento(lotes, entrada(15, "1", "5", antiguedad=date(2025, 1, 5), heredado=True))
        assert [lote["coste"] for lote in lotes] == [D("10"), D("5"), D("20")]

    def testUnLoteHeredadoConLaMismaFechaVaDetras(self):
        lotes = []
        posicion.aplicarEvento(lotes, entrada(5, "1", "10"))
        posicion.aplicarEvento(lotes, entrada(9, "1", "5", antiguedad=date(2025, 1, 5), heredado=True))
        assert [lote["coste"] for lote in lotes] == [D("10"), D("5")]


def testAplicarComisionApuntaLoQueSeLlevoDeCadaLote():
    lotes = []
    posicion.aplicarEvento(lotes, entrada(1, "1", "100"))
    posicion.aplicarEvento(lotes, entrada(2, "1", "300"))
    posicion.aplicarComision(lotes, salida(3, "1,5".replace(",", "."), esComision=True))
    assert lotes[0]["cantidadComisiones"] == D("1") and lotes[0]["costeComisiones"] == D("100")
    assert lotes[1]["cantidadComisiones"] == D("0.5") and lotes[1]["costeComisiones"] == D("150")


class TestOrden:
    def testEnElMismoDiaLasEntradasVanAntesQueLasSalidas(self):
        venta = salida(2, "1", orden=0)
        compra = entrada(2, "1", "10", orden=5)
        assert posicion.ordenarEventos([venta, compra]) == [compra, venta]

    def testLosCanjesVanAlCierreAunqueSeanSalidas(self):
        canje = salida(2, "1", orden=INDICE_CANJE)
        venta = salida(2, "1", orden=3)
        compra = entrada(2, "1", "10", orden=9)
        assert posicion.ordenarEventos([canje, venta, compra]) == [compra, venta, canje]

    def testLaComisionQuedaDetrasDeSuVenta(self):
        # Misma clave: decide el orden de llegada (sort estable).
        venta = salida(2, "1", orden=4)
        comision = salida(2, "0.1", orden=4, esComision=True)
        assert posicion.ordenarEventos([venta, comision]) == [venta, comision]

    def testLaFechaMandaSobreTodo(self):
        tarde = entrada(3, "1", "10", orden=0)
        pronto = salida(1, "1", orden=INDICE_CANJE)
        assert posicion.ordenarEventos([tarde, pronto]) == [pronto, tarde]
