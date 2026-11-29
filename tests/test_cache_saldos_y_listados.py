"""Caché por foto de `saldos`, `listarMovimientos` (ahorro), `/api/hipotecas` y `/api/cuentas/gastos-categorias`.

Lo que no puede pasar es servir un dato viejo: tras una escritura en la base, tras
un cambio de tipo de cambio que no está en la base, ni al cambiar el día.
"""

import datetime
from decimal import Decimal

import pytest

from core.db import getDb
from stores import cuentas_store


def sembrarDividendoEnDolares(conn) -> None:
    conn.execute("UPDATE cuentas SET dividendos = 1 WHERE id = 'banco'")
    conn.execute(
        "INSERT INTO dividendos (fecha, instrumento, total, moneda_total, cuenta) "
        "VALUES ('05-01-2026', 'X', '10', 'USD', 'banco')"
    )
    conn.commit()


@pytest.mark.usefixtures("tempDb")
class TestSaldosCacheados:
    def testElCambioDeDivisaInvalidaYLoDemasSeReutiliza(self, monkeypatch):
        conn = getDb()
        sembrarDividendoEnDolares(conn)
        tipos = {"USD": Decimal("2")}
        llamadasAlCalculo = []
        original = cuentas_store._saldosEn

        def contando(*args, **kwargs):
            llamadasAlCalculo.append(1)
            return original(*args, **kwargs)

        monkeypatch.setattr(cuentas_store, "_saldosEn", contando)
        monkeypatch.setattr(
            cuentas_store, "_cambioAEuros",
            lambda: (lambda importe, moneda: importe * tipos.get(str(moneda).upper(), Decimal(1))),
        )

        antes = cuentas_store.saldos()["banco"]["saldo"]
        igual = cuentas_store.saldos()["banco"]["saldo"]
        assert igual == antes
        assert len(llamadasAlCalculo) == 1

        tipos["USD"] = Decimal("3")
        despues = cuentas_store.saldos()["banco"]["saldo"]
        assert despues - antes == Decimal("10")
        assert len(llamadasAlCalculo) == 2

    def testUnaEscrituraInvalida(self):
        conn = getDb()
        antes = cuentas_store.saldos()["banco"]["saldo"]

        conn.execute("UPDATE cuentas SET saldo_inicial = '100.00' WHERE id = 'banco'")
        conn.commit()

        assert cuentas_store.saldos()["banco"]["saldo"] == antes + Decimal("100")

    def testConUnaConversionPropiaNoSeUsaLaCache(self):
        conn = getDb()
        sembrarDividendoEnDolares(conn)

        doble = cuentas_store.saldos(aEuros=lambda importe, moneda: importe * 2)["banco"]["dividendos"]
        triple = cuentas_store.saldos(aEuros=lambda importe, moneda: importe * 3)["banco"]["dividendos"]

        assert (doble, triple) == (Decimal("20"), Decimal("30"))

    def testElDiaEsParteDeLaClave(self):
        conn = getDb()
        conn.execute("UPDATE cuentas SET saldo_inicial = '5.00' WHERE id = 'banco'")
        conn.commit()
        ayer = datetime.date.today() - datetime.timedelta(days=1)

        assert cuentas_store.saldos(hoy=ayer)["banco"]["saldo"] == cuentas_store.saldos()["banco"]["saldo"]
        assert cuentas_store.saldos(hoy=ayer)["banco"]["inicial"] == Decimal("5")


@pytest.fixture
def clienteListados(clienteAutenticado, datosAislados, tempDb, monkeypatch):
    from routes.cuentas import cuentasBp
    from routes.hipotecas import hipotecasBp

    monkeypatch.setenv("ESCRITURAS_POR_MINUTO", "0")
    monkeypatch.setenv("ESCRITURAS_PESADAS_POR_HORA", "0")
    client, cabeceras, _app = clienteAutenticado(cuentasBp, hipotecasBp)
    return client, cabeceras


def testGastosPorCategoriaSigueLosCambios(clienteListados):
    client, _cabeceras = clienteListados
    conn = getDb()
    hoy = datetime.date.today()
    anio = f"{hoy.year:04d}"

    def anadirGasto(cantidad: str) -> None:
        conn.execute(
            "INSERT INTO gastos_rows (year, month, fecha, nombre, tipo, cantidad) VALUES (?, 'enero', ?, 'x', 'Comida', ?)",
            (anio, f"01-01-{anio}", cantidad),
        )
        conn.commit()

    anadirGasto("10.00")
    primera = client.get("/api/cuentas/gastos-categorias")
    segunda = client.get("/api/cuentas/gastos-categorias")
    assert segunda.get_data() == primera.get_data()
    assert primera.get_json()["categorias"][0]["importe"] == "10.00"

    anadirGasto("5.00")
    assert client.get("/api/cuentas/gastos-categorias").get_json()["categorias"][0]["importe"] == "15.00"
    # Con otro parametro `desde` es otra entrada, no la anterior.
    futuro = f"{hoy.year + 1}-01-01"
    assert client.get(f"/api/cuentas/gastos-categorias?desde={futuro}").get_json()["categorias"] == []


def testListadoDeHipotecasSeRecalculaTrasGuardar(clienteListados):
    client, cabeceras = clienteListados
    assert client.get("/api/hipotecas").get_json()["rows"] == []

    fila = {
        "alias": "Casa", "tipo": "fija", "capital": "100000", "fechaInicio": "2024-01-01",
        "plazoMeses": 120, "tin": "3",
    }
    respuesta = client.post("/api/hipotecas", json={"rows": [fila]}, headers=cabeceras)
    assert respuesta.status_code == 200, respuesta.get_json()

    filas = client.get("/api/hipotecas").get_json()["rows"]
    assert [f["alias"] for f in filas] == ["Casa"]
    assert filas[0]["calculo"]["cuadro"]
    assert client.get("/api/hipotecas").get_data() == client.get("/api/hipotecas").get_data()


@pytest.mark.usefixtures("tempDb")
def testMovimientosDeAhorroSiguenLosCambios():
    from stores import cuenta_ahorro_store

    conn = getDb()
    conn.execute("UPDATE cuentas SET ahorro = 1 WHERE id = 'banco'")
    conn.commit()
    assert cuenta_ahorro_store.listarMovimientos() == []

    conn.execute(
        "INSERT INTO ingresos_rows (year, month, fecha, nombre, tipo, cantidad) VALUES ('2026', 'enero', '02-01-2026', 'n', 't', '50.00')"
    )
    conn.commit()
    movimientos = cuenta_ahorro_store.listarMovimientos()

    assert [m["cantidad"] for m in movimientos] == ["50.00"]
    assert cuenta_ahorro_store.listarMovimientos() == movimientos
