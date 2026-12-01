"""Aviso de ventas o salidas que piden más participaciones de las que hay.

La posición de cartera se lleva lo disponible (no cambia ninguna cifra); el
servidor deja constancia del hueco en `/api/activos/rendimiento-batch`
(`salidasSinExistencias`) para que la Cartera lo avise, igual que Ventas marca
esas ventas con incidencia.
"""

from datetime import date
from decimal import Decimal

import pytest

from core import posicion
from core.posicion import EventoPosicion
from stores import rendimiento_activo

D = Decimal


def _compra(fecha: str, cantidad: str, coste: str = "100") -> dict:
    return {"tipo_operacion": "Compra", "fecha_operacion": fecha, "participaciones": cantidad,
            "capital_invertido_bruto": coste, "precio_participacion": "", "comisiones": "",
            "comisiones_fiat": "", "comisiones_cripto": "", "currency": "EUR", "fx_rate": ""}


class TestNucleo:
    def _salida(self, cantidad: str) -> EventoPosicion:
        return EventoPosicion(date(2025, 1, 2), 0, True, D(cantidad), D("0"), "", date(2025, 1, 2))

    def _lotes(self) -> list:
        lotes = []
        posicion.aplicarEvento(lotes, EventoPosicion(date(2025, 1, 1), 0, False, D("2"), D("100"), "",
                                                     date(2025, 1, 1)))
        return lotes

    def testUnaSalidaCubiertaNoDejaFaltante(self):
        assert posicion.aplicarEvento(self._lotes(), self._salida("2")) == D("0")

    def testUnaSalidaMayorDevuelveLoQueFaltaYSeLlevaLoQueHay(self):
        lotes = self._lotes()
        assert posicion.aplicarEvento(lotes, self._salida("2.5")) == D("0.5")
        assert lotes[0]["cantidad"] == D("0")

    def testUnaEntradaNoDejaFaltante(self):
        assert posicion.aplicarEvento([], EventoPosicion(date(2025, 1, 1), 0, False, D("1"), D("1"), "",
                                                         date(2025, 1, 1))) == D("0")

    def testLaComisionTambienDevuelveLoQueFalta(self):
        comision = EventoPosicion(date(2025, 1, 2), 0, True, D("3"), D("0"), "", date(2025, 1, 2), False, True)
        assert posicion.aplicarComision(self._lotes(), comision) == D("1")


class TestSalidasSinExistencias:
    def testSiTodoCuadraNoHayNinguna(self):
        filas = [_compra("01-01-2025", "2")]
        ventas = [{"fecha": "02-01-2025", "cantidad": "2"}]
        assert rendimiento_activo.salidasSinExistencias(filas, [], False, ventas) == []

    def testUnaVentaMayorQueLoDisponibleSeListaConLoQueFalta(self):
        filas = [_compra("01-01-2025", "1")]
        ventas = [{"fecha": "02-01-2025", "cantidad": "5"}]
        salidas = rendimiento_activo.salidasSinExistencias(filas, [], False, ventas)
        assert salidas == [rendimiento_activo.SalidaSinExistencias(date(2025, 1, 2), D("5"), D("4"), False)]

    def testNoCambiaLaPosicion(self):
        # El aviso es informativo: la posición sigue llevándose lo disponible.
        filas = [_compra("01-01-2025", "1")]
        ventas = [{"fecha": "02-01-2025", "cantidad": "5"}]
        rendimiento_activo.salidasSinExistencias(filas, [], False, ventas)
        assert rendimiento_activo.lotesVivos(filas, [], False, ventas) == []

    def testUnaComisionDeRedSinExistenciasSeMarcaComoComision(self):
        filas = [_compra("01-01-2025", "0,5")]
        transacciones = [{"fecha_operacion": "02-01-2025", "total": "1", "comision_red": "1",
                          "wallet_tipo": "entre_wallet"}]
        salidas = rendimiento_activo.salidasSinExistencias(filas, [], True, (), transacciones)
        assert [(s.faltan, s.esComision) for s in salidas] == [(D("0.5"), True)]

    def testLaCompraDelMismoDiaCubreLaVenta(self):
        # Entradas antes que salidas dentro del día: no hay hueco.
        ventas = [{"fecha": "02-01-2025", "cantidad": "1"}]
        transacciones = [{"fecha_operacion": "02-01-2025", "total": "1", "comision_red": "0",
                          "wallet_tipo": "recibida"}]
        assert rendimiento_activo.salidasSinExistencias([], [], True, ventas, transacciones) == []

    @pytest.mark.parametrize(("fecha", "esperada"), [("02-01-2025", "2025-01-02"), ("31-02-2025", "")])
    def testParaJson(self, fecha, esperada):
        ventas = [{"fecha": fecha, "cantidad": "0,123456789012"}]
        (salida,) = rendimiento_activo.salidasSinExistencias([], [], False, ventas)
        assert salida.paraJson() == {"fecha": esperada, "cantidad": 0.123456789, "faltan": 0.123456789,
                                     "comision": False}


@pytest.fixture
def cliente(clienteAutenticado, tempDb, monkeypatch):
    from routes.activos import activosBp

    monkeypatch.setenv("ESCRITURAS_POR_MINUTO", "0")
    client, cabeceras, _app = clienteAutenticado(activosBp)
    return client, cabeceras


def _fichaConFilas(client, cabeceras, nombre: str, filas: list) -> str:
    client.post("/api/activos", json={"name": nombre, "type": "acciones"}, headers=cabeceras)
    assetId = nombre.lower()
    ficha = client.get(f"/api/activos/{assetId}").get_json()
    ficha["price"] = "100"
    ficha["rows"] = filas
    client.post(f"/api/activos/{assetId}", json=ficha, headers=cabeceras)
    return assetId


def testElBatchListaLasSalidasSinExistenciasSinTocarLasCifras(cliente):
    client, cabeceras = cliente
    assetId = _fichaConFilas(client, cabeceras, "Apple", [
        {"fechaOperacion": "10-01-2026", "tipoOperacion": "Compra", "participaciones": "2",
         "capitalInvertidoBruto": "200"},
        {"fechaOperacion": "11-01-2026", "tipoOperacion": "Venta", "participaciones": "3",
         "capitalInvertidoBruto": "300"},
    ])

    datos = client.get("/api/activos/rendimiento-batch").get_json()[assetId]

    assert datos["salidasSinExistencias"] == [
        {"fecha": "2026-01-11", "cantidad": 3.0, "faltan": 1.0, "comision": False}]
    assert datos["participaciones"] == 0.0
    assert datos["invertidoNeto"] == 0.0


def testElBatchDaUnaListaVaciaSiTodoCuadra(cliente):
    client, cabeceras = cliente
    assetId = _fichaConFilas(client, cabeceras, "Apple", [
        {"fechaOperacion": "10-01-2026", "tipoOperacion": "Compra", "participaciones": "2",
         "capitalInvertidoBruto": "200"},
    ])

    assert client.get("/api/activos/rendimiento-batch").get_json()[assetId]["salidasSinExistencias"] == []
