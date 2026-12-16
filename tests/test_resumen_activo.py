"""Resumen de la posición de un activo (stores/resumen_activo.py).

Son las cifras que pintan todas las pantallas. Buena parte de los casos viene
de Vitest, de cuando las calculaba el navegador (`asset-comision-cripto`,
`operaciones-coste`, `canjes-posicion`, `contrato-lotes` y
`posicion-servidor-navegador`): mismas entradas y mismas cifras esperadas.
"""

import json
from decimal import Decimal
from pathlib import Path

import pytest

from core.db import getDb
from stores import canjes_store, fx_historico, rendimiento_activo
from stores.asset_store import readAssetFile, writeAssetFile
from stores.eventos_posicion import Posicion
from stores.resumen_activo import resumir
from stores.ventas_store import writeVentasYear

_CASOS_JS = Path(__file__).resolve().parent.parent / "tests-js"
COMISION_RED = 0.00002213


@pytest.fixture(autouse=True)
def cambioFijo(monkeypatch):
    """1 USD = 0,9 EUR sin salir a la red; las demás divisas, sin cambio."""
    def fetchExchangeRate(moneda, _destino, timeout=None):
        return (0.9, None) if moneda == "USD" else (None, "sin cambio")

    monkeypatch.setattr(fx_historico, "tasaActual", lambda moneda, permitirDescarga=True: (None, "prueba", ""))
    monkeypatch.setattr(fx_historico, "fetchExchangeRate", fetchExchangeRate)


@pytest.fixture
def cliente(clienteAutenticado, tempDb, monkeypatch):
    from routes.activos import activosBp

    monkeypatch.setenv("ESCRITURAS_POR_MINUTO", "0")
    client, cabeceras, _app = clienteAutenticado(activosBp)
    return client, cabeceras


def _resumen(cliente, assetId: str) -> dict:
    return cliente[0].get(f"/api/activos/{assetId}").get_json()["resumen"]


def _transaccion(assetId: str, **campos) -> None:
    fila = {"id": "t1", "fecha_operacion": "01-11-2026", "total": "0.0029", "comision_red": "0.00002213",
            "wallet_tipo": "entre_wallet", **campos}
    # Una sola conexión: cada getDb() deshace lo que la anterior dejó sin confirmar.
    conn = getDb()
    conn.execute(
        "INSERT INTO transacciones (id, asset_id, fecha_operacion, total, comision_red, wallet_tipo) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (fila["id"], assetId, fila["fecha_operacion"], fila["total"], fila["comision_red"], fila["wallet_tipo"]))
    conn.commit()


def _venta(assetId: str, fecha: str, cantidad: str) -> None:
    anio = fecha[-4:]
    writeVentasYear(anio, {"year": anio, "rows": [
        {"id": "v1", "fecha": fecha, "assetId": assetId, "cantidad": cantidad, "valorVenta": "1"}]})


# ── Comisiones en cripto (antes asset-comision-cripto.test.js) ───────────────

def _compraBtc(fecha: str, cantidad: float, importe: float, comisionFiat: float) -> dict:
    return {"fechaOperacion": fecha, "tipoOperacion": "Compra", "participaciones": str(cantidad),
            "precioParticipacion": str((importe - comisionFiat) / cantidad), "currency": "EUR",
            "capitalInvertidoBruto": str(importe), "comisionesFiat": str(comisionFiat)}


def _bitcoin(**campos) -> dict:
    return {"id": "bitcoin", "name": "Bitcoin", "symbol": "BTC", "type": "cripto", "price": "68000",
            "currency": "EUR", "operationRows": [],
            "rows": [_compraBtc("01-09-2026", 0.002, 130, 0.5), _compraBtc("01-10-2026", 0.001, 70, 0.25)], **campos}


class TestComisionesEnCripto:
    @pytest.fixture(autouse=True)
    def activo(self, tempDb):
        writeAssetFile("bitcoin", _bitcoin())

    def testSinComisionDeRedElBrutoYLasComisionesSiguenIgual(self, cliente):
        resumen = _resumen(cliente, "bitcoin")
        assert resumen["invertidoBrutoVisible"] == pytest.approx(200, abs=1e-8)
        assert resumen["comisiones"] == pytest.approx(0.75, abs=1e-8)
        assert resumen["invertidoNeto"] == pytest.approx(199.25, abs=1e-8)

    def testLaCriptoPerdidaSumaAComisionesYAlBrutoYElNetoNoCambia(self, cliente):
        sinComision = _resumen(cliente, "bitcoin")
        _transaccion("bitcoin")
        resumen = _resumen(cliente, "bitcoin")
        coste = COMISION_RED * (130 / 0.002)
        assert resumen["costeComisionesCripto"] == pytest.approx(coste, abs=1e-8)
        assert resumen["comisiones"] == pytest.approx(0.75 + coste, abs=1e-8)
        assert resumen["invertidoBrutoVisible"] == pytest.approx(200, abs=1e-8)
        assert resumen["invertidoBrutoVisible"] - resumen["comisiones"] == pytest.approx(
            resumen["invertidoNeto"], abs=1e-8)
        assert resumen["invertidoBruto"] == pytest.approx(200 - coste, abs=1e-8)
        assert resumen["invertidoNeto"] == pytest.approx(sinComision["invertidoNeto"] - coste, abs=1e-8)
        assert resumen["participaciones"] == pytest.approx(0.003 - COMISION_RED, abs=1e-10)

    def testEnUnEnvioSoloLaComisionCuentaComoPerdida(self, cliente):
        _transaccion("bitcoin", wallet_tipo="enviada", total="0.001")
        resumen = _resumen(cliente, "bitcoin")
        assert resumen["costeComisionesCripto"] == pytest.approx(COMISION_RED * (130 / 0.002), abs=1e-8)
        assert resumen["participaciones"] == pytest.approx(0.002 - COMISION_RED, abs=1e-10)

    def testUnaTransaccionSinComisionNoApuntaCoste(self, cliente):
        _transaccion("bitcoin", comision_red="")
        assert _resumen(cliente, "bitcoin")["costeComisionesCripto"] == 0

    def testSinPosicionLaComisionNoDejaBrutoColgando(self, cliente):
        # Un bruto mayor que cero dejaría visible en la Vista general un activo vaciado.
        _transaccion("bitcoin", wallet_tipo="enviada", total="0.00297787")
        resumen = _resumen(cliente, "bitcoin")
        assert resumen["participaciones"] == pytest.approx(0, abs=1e-10)
        assert resumen["invertidoBrutoVisible"] == pytest.approx(0, abs=1e-8)
        assert resumen["comisiones"] > 0.75

    def testElRepartoPorOrigenDescuentaLaComisionDeRed(self, cliente):
        _transaccion("bitcoin")
        resumen = _resumen(cliente, "bitcoin")
        assert resumen["comisionesCripto"] == pytest.approx(COMISION_RED, abs=1e-12)
        assert sum(resumen["porOrigen"].values()) == pytest.approx(resumen["participaciones"], abs=1e-12)

    def testElRepartoPorOrigenDescuentaLasVentas(self, cliente):
        _venta("bitcoin", "02-11-2026", "0.0005")
        assert sum(_resumen(cliente, "bitcoin")["porOrigen"].values()) == pytest.approx(0.0025, abs=1e-12)

    def testLoRecibidoVaEnSuPropiaPorcion(self, cliente):
        _transaccion("bitcoin", wallet_tipo="recibida", total="0.001", comision_red="")
        porOrigen = _resumen(cliente, "bitcoin")["porOrigen"]
        assert porOrigen["transaccion"] == pytest.approx(0.001, abs=1e-12)
        assert porOrigen["conversion"] == 0
        assert sum(porOrigen.values()) == pytest.approx(0.004, abs=1e-12)

    def testLoConvertidoVaEnUnaPorcionDistintaDeLoRecibido(self, cliente):
        _transaccion("bitcoin", wallet_tipo="recibida", total="0.001", comision_red="")
        writeAssetFile("bitcoin", _bitcoin(conversionRows=[
            {"id": "c1", "fecha": "03-11-2026", "par": "BTC/ETH", "tipo": "Convertidos a BTC", "cantidad": "0.0005"}]))
        porOrigen = _resumen(cliente, "bitcoin")["porOrigen"]
        assert porOrigen["transaccion"] == pytest.approx(0.001, abs=1e-12)
        assert porOrigen["conversion"] == pytest.approx(0.0005, abs=1e-12)
        assert sum(porOrigen.values()) == pytest.approx(0.0045, abs=1e-12)


# ── Coste de una operación spot (antes operaciones-coste.test.js) ────────────

def _operacion(**campos) -> dict:
    # El Total lleva aquí la comisión dentro (65000 × 0,00460385 + 0,45); otras
    # veces no, y por eso solo cuenta si no hay precio.
    return {"id": "op-1", "assetId": "bitcoin", "fechaApertura": "31-08-2026", "par": "BTC/EUR", "orden": "Compra",
            "precioOrden": "65000", "precioCurrency": "EUR", "cantidad": "0,00460385", "comisionesCripto": "",
            "comisionesFiat": "0,45", "total": "299,70", "currency": "EUR", "estado": "Completado",
            "fechaCierre": "15-09-2026", **campos}


def testLaOperacionSeValoraAPrecioPorCantidadYElMedioQuedaEnElDeEjecucion(cliente):
    writeAssetFile("bitcoin", _bitcoin(rows=[], operationRows=[_operacion()]))
    resumen = _resumen(cliente, "bitcoin")
    assert resumen["invertidoBruto"] == pytest.approx(65000 * 0.00460385 + 0.45, abs=0.005)
    assert resumen["comisiones"] == pytest.approx(0.45, abs=0.005)
    assert resumen["invertidoNeto"] == pytest.approx(65000 * 0.00460385, abs=0.005)
    assert resumen["participaciones"] == pytest.approx(0.00460385, abs=1e-8)
    assert resumen["promedioCompra"] == pytest.approx(65000, abs=0.005)


def testLaOperacionSinPrecioRecurreAlTotalMasLaComision(cliente):
    writeAssetFile("bitcoin", _bitcoin(rows=[], operationRows=[_operacion(precioOrden="")]))
    resumen = _resumen(cliente, "bitcoin")
    assert resumen["invertidoBruto"] == pytest.approx(299.7 + 0.45, abs=0.005)
    assert resumen["invertidoNeto"] == pytest.approx(299.7, abs=0.005)


# ── Canjes de valores (antes canjes-posicion.test.js) ────────────────────────

def _compra(fecha: str, participaciones: str, precio: str) -> dict:
    return {"fechaOperacion": fecha, "tipoOperacion": "Compra", "participaciones": participaciones,
            "precioParticipacion": precio}


def _accion(assetId: str, filas: list) -> None:
    writeAssetFile(assetId, {"name": assetId.upper(), "symbol": assetId.upper(), "type": "accion",
                             "currency": "EUR", "price": "100", "rows": filas})


@pytest.fixture
def canje(tempDb):
    """TSLA (10 a 100 € en 2020 y 10 a 200 € en 2022) canjeada por 40 SPACEX con 100 € de compensación."""
    _accion("tsla", [_compra("01-01-2020", "10", "100"), _compra("01-01-2022", "10", "200")])
    _accion("spacex", [])
    canjes_store.guardar({"fecha": "01-06-2026", "activoOrigen": "tsla", "activoDestino": "spacex",
                          "cantidadEntregada": "20", "cantidadRecibida": "40", "regimen": "neutral",
                          "compensacion": "100"})


def testElCanjeVaciaElActivoEntregado(cliente, canje):
    assert _resumen(cliente, "tsla")["participaciones"] == 0


def testElRecibidoHeredaElCosteConLaCompensacionDescontada(cliente, canje):
    resumen = _resumen(cliente, "spacex")
    assert resumen["porOrigen"]["canje"] == 40
    assert resumen["invertidoBruto"] == pytest.approx(950 + 1950, abs=1e-8)


def testUnaVentaConsumePrimeroLosHeredadosMasAntiguos(cliente, canje):
    _accion("spacex", [_compra("01-03-2025", "10", "500"),
                       {"fechaOperacion": "01-09-2026", "tipoOperacion": "Venta", "participaciones": "25"}])
    # 20 del lote de 2020 y 5 del de 2022: queda la compra propia de 2025 entera
    # y 15 del lote de 2022.
    porOrigen = _resumen(cliente, "spacex")["porOrigen"]
    assert (porOrigen["canje"], porOrigen["spot"]) == (15, 10)


# ── Casos compartidos (antes contrato-lotes y posicion-servidor-navegador) ───

def testLaCompraSeAplicaAntesQueLaVentaDelMismoDia(cliente):
    caso = json.loads((_CASOS_JS / "lotes-mismo-dia.json").read_text(encoding="utf-8"))
    writeAssetFile("acme", caso["asset"])
    resumen = _resumen(cliente, "acme")
    assert resumen["participaciones"] == pytest.approx(float(caso["cantidadEsperada"]), abs=1e-8)
    assert resumen["invertidoBruto"] == pytest.approx(float(caso["costeEsperado"]), abs=1e-6)


def testTodasLasFuentesDeUnaCarteraCripto(cliente):
    caso = json.loads((_CASOS_JS / "posicion-casos.json").read_text(encoding="utf-8"))
    writeAssetFile("btc", caso["asset"])
    _venta("btc", caso["ventas"][0]["fecha"], caso["ventas"][0]["cantidad"])
    for t in caso["transacciones"]:
        _transaccion("btc", id=t["id"], fecha_operacion=t["fechaOperacion"], total=t["total"],
                     comision_red=t["comisionRed"], wallet_tipo=t["walletTipo"])
    resumen = _resumen(cliente, "btc")
    assert resumen["participaciones"] == pytest.approx(float(caso["cantidadEsperada"]), abs=1e-8)
    assert resumen["invertidoBruto"] == pytest.approx(float(caso["invertidoBrutoEsperado"]), abs=1e-5)
    assert resumen["invertidoNeto"] == pytest.approx(float(caso["invertidoNetoEsperado"]), abs=1e-5)


def testElNetoDeUnActivoNoCriptoDescuentaLasComisionesDeFichaYOperaciones(cliente):
    caso = json.loads((_CASOS_JS / "posicion-casos.json").read_text(encoding="utf-8"))["acciones"]
    writeAssetFile("etf", caso["asset"])
    resumen = _resumen(cliente, "etf")
    assert resumen["invertidoBruto"] == pytest.approx(float(caso["invertidoBrutoEsperado"]), abs=1e-5)
    assert resumen["invertidoNeto"] == pytest.approx(float(caso["invertidoNetoEsperado"]), abs=1e-5)
    assert resumen["comisiones"] == pytest.approx(3.5, abs=1e-5)


# ── Lo nuevo del servidor ────────────────────────────────────────────────────

def testElLoteYLaFichaTraenElMismoResumen(cliente):
    writeAssetFile("bitcoin", _bitcoin())
    _accion("acme", [_compra("01-01-2025", "2", "10")])
    lote = cliente[0].get("/api/activos-lote?ids=bitcoin,acme").get_json()["assets"]
    assert lote["bitcoin"]["resumen"] == _resumen(cliente, "bitcoin")
    assert lote["acme"]["resumen"]["participaciones"] == 2


def testUnActivoSinMovimientosDaTodoACero(cliente):
    _accion("vacio", [])
    resumen = _resumen(cliente, "vacio")
    assert resumen["participaciones"] == resumen["invertidoNeto"] == resumen["promedioCompra"] == 0
    assert resumen["valorActual"] == 100
    assert resumen["sinCambio"] == []


def testUnParSinCambioSeDeclaraTambienConLosEventosEnCache(cliente):
    writeAssetFile("bitcoin", _bitcoin(rows=[], operationRows=[_operacion(precioCurrency="GBP", currency="GBP")]))
    assert _resumen(cliente, "bitcoin")["sinCambio"] == ["GBP->EUR"]
    assert _resumen(cliente, "bitcoin")["sinCambio"] == ["GBP->EUR"]


def testUnaFilaSinCantidadNoDescuentaSuComision():
    fila = {"tipo_operacion": "Compra", "fecha_operacion": "01-01-2025", "participaciones": "2",
            "capital_invertido_bruto": "200", "comisiones_cripto": "", "currency": "EUR"}
    sinCantidad = {**fila, "tipo_operacion": "Venta", "participaciones": "", "comisiones_cripto": "0,5"}
    resumen = resumir(Posicion([fila, sinCantidad], esCripto=True), "100")
    assert (resumen.participaciones, resumen.comisionesCripto) == (Decimal("2"), Decimal("0"))


class TestPrevisualizar:
    def _pedir(self, cliente, assetId, ficha):
        client, cabeceras = cliente
        return client.post(f"/api/activos/{assetId}/resumen", json=ficha, headers=cabeceras)

    def testConLasFilasGuardadasDaElMismoResumen(self, cliente):
        writeAssetFile("bitcoin", _bitcoin(operationRows=[_operacion()]))
        _transaccion("bitcoin")
        _venta("bitcoin", "02-11-2026", "0.0005")
        ficha = cliente[0].get("/api/activos/bitcoin").get_json()
        respuesta = self._pedir(cliente, "bitcoin", ficha)
        assert respuesta.status_code == 200
        assert respuesta.get_json()["resumen"] == ficha["resumen"]

    def testUnaFilaNuevaCuentaYNoSeGuardaNada(self, cliente):
        _accion("acme", [_compra("01-01-2025", "2", "10")])
        ficha = readAssetFile("acme")
        cuerpo = {**ficha, "rows": [*ficha["rows"], _compra("01-02-2025", "3", "20")]}
        resumen = self._pedir(cliente, "acme", cuerpo).get_json()["resumen"]
        assert (resumen["participaciones"], resumen["invertidoBruto"]) == (5, 80)
        assert readAssetFile("acme") == ficha
        assert _resumen(cliente, "acme")["participaciones"] == 2

    def testConservaLosTitulosDeUnCanje(self, cliente, canje):
        resumen = self._pedir(cliente, "spacex", {"type": "accion", "currency": "EUR", "price": "100", "rows": []})
        assert resumen.get_json()["resumen"]["participaciones"] == 40

    def testUnaCantidadMuyPequenaMandadaComoNumeroNoSePierde(self, cliente):
        # str(0.00002213) es «2.213e-05», que el lector de importes no admite.
        writeAssetFile("bitcoin", _bitcoin())
        fila = {**_compra("01-01-2025", "", "10"), "participaciones": COMISION_RED}
        respuesta = self._pedir(cliente, "bitcoin", {"type": "cripto", "currency": "EUR", "price": "1", "rows": [fila]})
        assert respuesta.get_json()["resumen"]["participaciones"] == pytest.approx(COMISION_RED, abs=1e-12)

    @pytest.mark.parametrize("rows", ["x", [1], [{}] * 501])
    def testUnCuerpoMalFormadoEs400(self, cliente, rows):
        assert self._pedir(cliente, "acme", {"rows": rows}).status_code == 400


def testLosCanjesSeLeenDeLaConexionRecibidaYNoDeLaActiva(canje, tempDb):
    """La vista de todos los portfolios carga posiciones de bases que no son la activa."""
    import sqlite3

    otra = sqlite3.connect(":memory:")
    otra.row_factory = sqlite3.Row
    conn = getDb()
    conn.backup(otra)
    conn.execute("DELETE FROM canjes")
    conn.commit()
    try:
        filas = rendimiento_activo.cargarPosiciones(otra)["spacex"]["filas"]
        assert [fila["tipo_operacion"] for fila in filas] == ["Compra", "Compra"]
    finally:
        otra.close()


def testEnTodosLosPortfoliosSeDescuentanVentasYEnvios(clienteAutenticado, tempDb, tmp_path, monkeypatch):
    """Antes la vista contaba solo la ficha: lo vendido en Ventas seguía en cartera."""
    import sqlite3

    from routes import portfolios

    writeAssetFile("bitcoin", _bitcoin())
    _transaccion("bitcoin", wallet_tipo="enviada", total="0.0005", comision_red="")
    _venta("bitcoin", "02-11-2026", "0.0005")
    with sqlite3.connect(tmp_path / "otro.db") as copia:
        getDb().backup(copia)
    copia.close()
    # En el portfolio activo hay un activo con el mismo id y otra posición.
    writeAssetFile("bitcoin", _bitcoin(rows=[_compraBtc("01-09-2026", 9, 130, 0)]))
    monkeypatch.setattr(portfolios, "_PORTFOLIOS_DIR", tmp_path)
    monkeypatch.setattr(portfolios, "getPortfolios", lambda: {"portfolios": [{"id": "otro", "name": "Otro"}]})
    client, _cabeceras, _app = clienteAutenticado(portfolios.portfoliosBp)

    ficha = client.get("/api/portfolios/otro/activo/bitcoin").get_json()

    assert ficha["id"] == "otro__bitcoin"
    assert ficha["resumen"]["participaciones"] == pytest.approx(0.002, abs=1e-12)
