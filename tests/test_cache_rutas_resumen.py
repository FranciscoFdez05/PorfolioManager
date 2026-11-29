"""Caché por foto de `/api/portfolio/dias-extremos`, `/api/metricas/compras-anuales` e `/api/ingresos/todos`.

Cada ruta recorre mucho dato (todo el histórico de snapshots, todas las
posiciones, un año tras otro) y se pide al abrir el Resumen anual. La respuesta
tiene que salir de la caché mientras la base no cambie y recalcularse en cuanto
cambie la base o, en las compras, el tipo de cambio que no está en la base.
"""

from decimal import Decimal

import pytest

from core.db import getDb


@pytest.fixture
def clienteResumen(clienteAutenticado, datosAislados, tempDb, monkeypatch):
    from routes.activos import activosBp
    from routes.ingresos import ingresosBp
    from routes.snapshots import snapshotsBp

    monkeypatch.setenv("ESCRITURAS_POR_MINUTO", "0")
    monkeypatch.setenv("ESCRITURAS_PESADAS_POR_HORA", "0")
    client, cabeceras, _app = clienteAutenticado(snapshotsBp, activosBp, ingresosBp)
    return client, cabeceras


def insertarSnapshot(ts: int, valor: float, invertido: float) -> None:
    conn = getDb()
    conn.execute(
        "INSERT INTO portfolio_snapshots (ts, total_value, total_invested, flujo) VALUES (?, ?, ?, 0)",
        (ts, valor, invertido),
    )
    conn.commit()


def testDiasExtremosSeCalculaUnaVezMientrasLaBaseNoCambie(clienteResumen, monkeypatch):
    from core import dias_extremos

    client, _cabeceras = clienteResumen
    llamadas = []
    original = dias_extremos.extremos

    def contando(snaps, *args, **kwargs):
        llamadas.append(1)
        return original(snaps, *args, **kwargs)

    monkeypatch.setattr(dias_extremos, "extremos", contando)
    insertarSnapshot(1_700_000_000, 1000.0, 1000.0)

    primera = client.get("/api/portfolio/dias-extremos")
    segunda = client.get("/api/portfolio/dias-extremos")

    assert primera.status_code == 200
    assert segunda.get_data() == primera.get_data()
    assert segunda.mimetype == "application/json"
    assert primera.get_json()["ok"] is True
    assert len(llamadas) == 1


def testUnSnapshotNuevoInvalidaDiasExtremos(clienteResumen):
    client, _cabeceras = clienteResumen
    dia = 86400
    base = 1_700_000_000
    insertarSnapshot(base, 1000.0, 1000.0)
    insertarSnapshot(base + 3600, 1010.0, 1000.0)
    antes = client.get("/api/portfolio/dias-extremos").get_json()

    insertarSnapshot(base + dia, 900.0, 1000.0)
    insertarSnapshot(base + dia + 3600, 880.0, 1000.0)
    despues = client.get("/api/portfolio/dias-extremos").get_json()

    assert despues != antes
    assert len(despues["serie"]) > len(antes["serie"])


def testIngresosTodosSigueLosCambiosYNoRelee(clienteResumen, monkeypatch):
    client, cabeceras = clienteResumen

    def guardar(cantidad: str) -> None:
        respuesta = client.post(
            "/api/ingresos/2026",
            json={"year": "2026", "months": {"marzo": {"rows": [{"nombre": "Nomina", "cantidad": cantidad, "fecha": "01-03-2026"}]}}},
            headers=cabeceras,
        )
        assert respuesta.status_code == 200, respuesta.get_json()

    guardar("100")
    primera = client.get("/api/ingresos/todos")

    import routes.ingresos as rutaIngresos

    def noDeberiaLeer(year):
        raise AssertionError("la segunda petición debía salir de la caché")

    original = rutaIngresos.readIngresosYear
    monkeypatch.setattr(rutaIngresos, "readIngresosYear", noDeberiaLeer)
    segunda = client.get("/api/ingresos/todos")
    monkeypatch.setattr(rutaIngresos, "readIngresosYear", original)

    assert segunda.get_data() == primera.get_data()

    guardar("250")
    despues = client.get("/api/ingresos/todos").get_json()["years"]
    assert despues["2026"] == client.get("/api/ingresos/2026").get_json()
    assert despues["2026"] != primera.get_json()["years"]["2026"]


def testComprasAnualesSeRecalculanSoloSiCambiaLaBaseOElCambio(clienteResumen, monkeypatch):
    from stores import compras_anuales

    client, _cabeceras = clienteResumen
    llamadas = []
    original = compras_anuales.resumenComprasPorAnio
    cambio = {"valor": Decimal("1.1")}

    def contando(conn, tipo=None):
        llamadas.append(1)
        tipo("USD", "EUR")
        return original(conn, tipo)

    monkeypatch.setattr(compras_anuales, "resumenComprasPorAnio", contando)
    monkeypatch.setattr("routes.activos.tipoActualConMemo", lambda: (lambda desde, hacia: cambio["valor"]))

    primera = client.get("/api/metricas/compras-anuales")
    segunda = client.get("/api/metricas/compras-anuales")
    assert primera.status_code == 200
    assert segunda.get_data() == primera.get_data()
    assert len(llamadas) == 1

    cambio["valor"] = Decimal("1.2")
    client.get("/api/metricas/compras-anuales")
    assert len(llamadas) == 2

    conn = getDb()
    conn.execute("INSERT INTO gastos_tipos (label) VALUES ('x')")
    conn.commit()
    client.get("/api/metricas/compras-anuales")
    assert len(llamadas) == 3
