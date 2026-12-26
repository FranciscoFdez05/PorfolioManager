"""Wrapped de inversiones (`stores.wrapped_inversiones`): resultado de cada activo en un año."""

import datetime

import pytest

from core.db import getDb, transaction
from stores import wrapped_inversiones


def ts(anio, mes, dia, hora=12):
    return int(datetime.datetime(anio, mes, dia, hora).timestamp())


def activo(assetId, *filas, tipo="acciones"):
    """Activo con sus filas de ficha: `(fecha, tipo, participaciones, precio)`."""
    with transaction() as conn:
        conn.execute(
            "INSERT INTO activos (id, name, symbol, type, currency) VALUES (?, ?, ?, ?, 'EUR')",
            (assetId, assetId.title(), assetId, tipo),
        )
        for fecha, operacion, participaciones, precio in filas:
            conn.execute(
                "INSERT INTO activo_rows (asset_id, fecha_operacion, tipo_operacion, participaciones, "
                "precio_participacion, currency) VALUES (?, ?, ?, ?, ?, 'EUR')",
                (assetId, fecha, operacion, str(participaciones), str(precio)),
            )


def foto(momento, **posiciones):
    """Snapshot de cartera: `activo=(valor, coste)`."""
    with transaction() as conn:
        conn.execute(
            "INSERT INTO portfolio_snapshots (ts, total_value, total_invested, flujo) VALUES (?, ?, ?, NULL)",
            (momento, sum(v for v, _ in posiciones.values()), sum(c for _, c in posiciones.values())),
        )
        for assetId, (valor, coste) in posiciones.items():
            conn.execute(
                "INSERT INTO asset_snapshots (ts, asset_id, price_eur, cost_eur) VALUES (?, ?, ?, ?)",
                (momento, assetId, valor, coste),
            )


def porId(resumen):
    return {a["id"]: a for a in resumen["activos"]}


@pytest.mark.usefixtures("tempDb")
class TestResumen:
    def testSoloCuentaLoGanadoDentroDelAnio(self):
        activo("vieja", ("01-02-2025", "Compra", 10, 100))
        foto(ts(2025, 12, 31), vieja=(1500, 1000))
        foto(ts(2026, 12, 20), vieja=(1650, 1000))

        resumen = wrapped_inversiones.resumen(2026)

        # Los 500 € de 2025 no son de este año; el 10 % es sobre los 1.500 con los que empezó.
        assert porId(resumen)["vieja"]["rendimiento"] == 150
        assert porId(resumen)["vieja"]["rendimientoPct"] == 10
        assert resumen["desde"] is None
        assert resumen["hasta"] == "2026-12-20"

    def testLoCompradoEnElAnioCuentaEnteroYNoEsGanancia(self):
        activo("nueva", ("10-03-2026", "Compra", 10, 100))
        foto(ts(2025, 12, 31), otra=(1, 1))
        # El primer dato es posterior a la compra y ya ganaba: esa ganancia también es del año.
        foto(ts(2026, 5, 1), nueva=(1100, 1000))
        foto(ts(2026, 12, 20), nueva=(1200, 1000))

        fila = porId(wrapped_inversiones.resumen(2026))["nueva"]

        assert (fila["rendimiento"], fila["rendimientoPct"], fila["comprado"]) == (200, 20, 1000)

    def testUnaPosicionVendidaDaLoRealizado(self):
        activo("vendida", ("10-03-2026", "Compra", 10, 100), ("01-06-2026", "Venta", 10, 130))
        # Era lo único que había: tras vender no hubo más snapshots.
        foto(ts(2026, 4, 1), vendida=(1100, 1000))

        fila = porId(wrapped_inversiones.resumen(2026))["vendida"]

        assert (fila["rendimiento"], fila["realizado"], fila["valorFinal"]) == (300, 300, 0)
        assert fila["rendimientoPct"] == 30

    def testUnaVentaDeOtroAnioNoCuenta(self):
        activo("a", ("10-03-2025", "Compra", 10, 100), ("01-06-2025", "Venta", 5, 200))
        foto(ts(2025, 12, 31), a=(1000, 500))
        foto(ts(2026, 12, 20), a=(900, 500))

        assert porId(wrapped_inversiones.resumen(2026))["a"]["rendimiento"] == -100
        assert porId(wrapped_inversiones.resumen(2025))["a"]["rendimiento"] == 1000

    def testSinCierreAnteriorSeMideDesdeElPrimerDatoConCoste(self):
        activo("a", ("10-03-2024", "Compra", 10, 100))
        foto(ts(2026, 5, 1), a=(9999, 0))  # snapshot antiguo, sin coste guardado
        foto(ts(2026, 6, 1), a=(1500, 1000))
        foto(ts(2026, 12, 20), a=(1650, 1000))

        resumen = wrapped_inversiones.resumen(2026)

        assert porId(resumen)["a"]["rendimiento"] == 150
        assert resumen["desde"] == "2026-06-01"

    def testOrdenaPorRendimientoYSumaElTotal(self):
        activo("sube", ("10-03-2026", "Compra", 1, 100))
        activo("baja", ("10-03-2026", "Compra", 1, 300))
        foto(ts(2026, 12, 19), sube=(110, 100), baja=(300, 300))
        foto(ts(2026, 12, 20), sube=(150, 100), baja=(270, 300))

        resumen = wrapped_inversiones.resumen(2026)

        assert [a["id"] for a in resumen["activos"]] == ["sube", "baja"]
        assert resumen["total"]["rendimiento"] == 20
        assert resumen["total"]["rendimientoPct"] == 5
        assert resumen["meses"] == [{"mes": 12, "eur": 10}]
        assert resumen["mejorDia"]["dia"] == "2026-12-20"
        assert resumen["peorDia"] is None

    def testSinDatosNoHayResumen(self):
        assert wrapped_inversiones.aniosConDatos() == []
        assert wrapped_inversiones.resumen(2026) is None


@pytest.mark.usefixtures("tempDb")
class TestAniosSiguientes:
    def testEl2026SigueIgualEn2027(self):
        activo("a", ("10-03-2026", "Compra", 10, 100))
        foto(ts(2026, 12, 31), a=(1200, 1000))
        antes = wrapped_inversiones.resumen(2026)
        foto(ts(2027, 12, 20), a=(600, 1000))

        assert wrapped_inversiones.aniosConDatos() == [2027, 2026]
        assert wrapped_inversiones.resumen(2026) == antes
        assert porId(wrapped_inversiones.resumen(2027))["a"]["rendimiento"] == -600

    def testUnaPurgaNoBorraElDeUnAnioCerrado(self):
        activo("a", ("10-03-2026", "Compra", 10, 100))
        foto(ts(2026, 6, 1), a=(1100, 1000))
        foto(ts(2026, 12, 31), a=(1200, 1000))
        foto(ts(2027, 12, 20), a=(600, 1000))
        antes = wrapped_inversiones.resumen(2026)
        corte = ts(2027, 6, 1)

        with transaction() as conn:
            wrapped_inversiones.guardarAntesDePurgar(conn, corte, hoy=datetime.date(2027, 12, 21))
            conn.execute("DELETE FROM asset_snapshots WHERE ts < ?", (corte,))
            conn.execute("DELETE FROM portfolio_snapshots WHERE ts < ?", (corte,))

        assert wrapped_inversiones.aniosConDatos() == [2027, 2026]
        assert wrapped_inversiones.resumen(2026) == antes
        # El año en curso no se congela a medias.
        assert [f["anio"] for f in getDb().execute("SELECT anio FROM wrapped_anual")] == [2026]


class TestRutas:
    def testAniosYResumen(self, clienteAutenticado, tempDb):
        from routes.snapshots import snapshotsBp

        activo("a", ("10-03-2026", "Compra", 10, 100))
        foto(ts(2026, 12, 20), a=(1200, 1000))
        client, _cabeceras, _app = clienteAutenticado(snapshotsBp)

        assert client.get("/api/portfolio/wrapped").get_json()["anios"] == [2026]
        assert client.get("/api/portfolio/wrapped/2026").get_json()["total"]["rendimiento"] == 200
        assert client.get("/api/portfolio/wrapped/2024").status_code == 404

    def testLaPurgaDeLaRutaGuardaYElBorradoTotalLimpia(self, clienteAutenticado, tempDb):
        from routes.snapshots import snapshotsBp

        anio = datetime.date.today().year - 2
        activo("a", (f"10-03-{anio}", "Compra", 10, 100))
        foto(ts(anio, 12, 20), a=(1200, 1000))
        client, cabeceras, _app = clienteAutenticado(snapshotsBp)

        assert client.post("/api/snapshots/purge", json={"days": 365}, headers=cabeceras).get_json()["deleted"] == 1
        assert client.get(f"/api/portfolio/wrapped/{anio}").get_json()["total"]["rendimiento"] == 200

        client.post("/api/snapshots/purge", json={"days": -1, "confirm": "BORRAR TODO"}, headers=cabeceras)
        assert client.get("/api/portfolio/wrapped").get_json()["anios"] == []
