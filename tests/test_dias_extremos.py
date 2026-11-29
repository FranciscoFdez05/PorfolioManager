"""Días y velas extremos de la cartera (`core.dias_extremos`) y su ruta."""

import datetime

from core import dias_extremos


def ts(anio, mes, dia, hora=12):
    """Timestamp de una hora local, como los agrupa el módulo."""
    return int(datetime.datetime(anio, mes, dia, hora).timestamp())


def snap(momento, valor, invertido, flujo=0.0):
    return {"ts": momento, "v": valor, "i": invertido, "f": flujo}


class TestVariacionesDiarias:
    def testCierreContraCierreSinLaAportacion(self):
        snaps = [
            snap(ts(2026, 3, 1), 1000, 1000),
            # Día 2: se compran 500 € y el mercado sube 50 €.
            snap(ts(2026, 3, 2), 1550, 1500, flujo=500),
        ]

        fila = dias_extremos.variacionesDiarias(snaps)[0]

        assert fila["dia"] == "2026-03-02"
        assert fila["eur"] == 50
        assert fila["pct"] == 5
        assert fila["dias"] == 1
        assert fila["estimado"] is False

    def testSinFlujoGuardadoSeEstimaConElInvertido(self):
        snaps = [snap(ts(2026, 3, 1), 1000, 1000), snap(ts(2026, 3, 2), 1480, 1500, flujo=None)]

        fila = dias_extremos.variacionesDiarias(snaps)[0]

        assert fila["eur"] == -20
        assert fila["estimado"] is True

    def testUnFlujoGuardadoQueNoCuadraSeCambiaPorElInvertido(self):
        # Se guardó 50 € de flujo pero se compraron 200 €: el invertido lo explica.
        snaps = [snap(ts(2026, 3, 1), 1000, 1000), snap(ts(2026, 3, 2), 1210, 1200, flujo=50)]

        fila = dias_extremos.variacionesDiarias(snaps)[0]

        assert fila["eur"] == 10
        assert fila["estimado"] is True

    def testUnaVentaUsaLoCobradoYNoElCoste(self):
        # Se vende por 600 lo que costó 400: el invertido baja 400, salen 600.
        snaps = [snap(ts(2026, 3, 1), 2000, 1000), snap(ts(2026, 3, 2), 1410, 600, flujo=-600)]

        fila = dias_extremos.variacionesDiarias(snaps)[0]

        assert fila["eur"] == 10
        assert fila["estimado"] is False

    def testUnSaltoConFlujoEstimadoNoCuentaComoMercado(self):
        # Primer flujo guardado a 0 tras comprar 1.604 €: queda un -14 % que no es mercado.
        snaps = [
            snap(ts(2026, 7, 27, 16), 2152, 2000, flujo=None),
            snap(ts(2026, 7, 27, 22), 3446, 3604, flujo=0.0),
            snap(ts(2026, 7, 28, 11), 2152, 2000, flujo=None),
        ]

        filas = dias_extremos.variacionesDiarias(snaps)

        assert filas[0]["eur"] == 0
        assert filas[0]["estimado"] is True

    def testUnMovimientoGrandeSinDineroDePorMedioEsMercado(self):
        snaps = [snap(ts(2026, 3, 1), 1000, 1000, flujo=None), snap(ts(2026, 3, 2), 800, 1000, flujo=None)]

        assert dias_extremos.variacionesDiarias(snaps)[0]["eur"] == -200

    def testUnHuecoDeVariosDiasSeMarca(self):
        snaps = [snap(ts(2026, 3, 1), 1000, 1000), snap(ts(2026, 3, 4), 1100, 1000)]

        assert dias_extremos.variacionesDiarias(snaps)[0]["dias"] == 3

    def testCarteraACeroNoTienePorcentaje(self):
        snaps = [snap(ts(2026, 3, 1), 0, 0), snap(ts(2026, 3, 2), 1000, 1000, flujo=1000)]

        assert dias_extremos.variacionesDiarias(snaps)[0]["pct"] is None


class TestVelasDiarias:
    def testAperturaMaximoMinimoYCierreCorregidos(self):
        snaps = [
            snap(ts(2026, 3, 2, 9), 1000, 1000),
            snap(ts(2026, 3, 2, 11), 1080, 1000),
            # Entran 1000 € a las 13: el valor salta, el mercado no.
            snap(ts(2026, 3, 2, 13), 2020, 2000, flujo=1000),
            snap(ts(2026, 3, 2, 18), 2050, 2000),
        ]

        vela = dias_extremos.velasDiarias(snaps)[0]

        assert vela["apertura"] == 1000
        assert vela["maximo"] == 1080
        assert vela["minimo"] == 1000
        assert vela["cierre"] == 1050
        assert vela["eur"] == 50
        assert vela["pct"] == 5
        assert vela["puntos"] == 4

    def testUnDiaConUnSoloSnapshotNoTieneVela(self):
        assert dias_extremos.velasDiarias([snap(ts(2026, 3, 2), 1000, 1000)]) == []


class TestExtremos:
    def _serie(self):
        # Cierres: 1000, 1100 (+100, +10 %), 1045 (-55, -5 %), 1254 (+209, +20 %),
        # 1200 (-54, -4,3 %) y el último día de otro año.
        return [
            snap(ts(2025, 12, 30), 1000, 1000),
            snap(ts(2025, 12, 31), 1100, 1000),
            snap(ts(2026, 1, 1), 1045, 1000),
            snap(ts(2026, 1, 2), 1254, 1000),
            snap(ts(2026, 1, 3), 1200, 1000),
        ]

    def testClasificaPorEurosYPorcentajePorAnio(self):
        resultado = dias_extremos.extremos(self._serie())

        assert list(resultado["anios"]) == ["2026", "2025"]
        dias2026 = resultado["anios"]["2026"]["dias"]
        assert [f["dia"] for f in dias2026["mejoresEur"]] == ["2026-01-02"]
        assert [f["dia"] for f in dias2026["peoresEur"]] == ["2026-01-01", "2026-01-03"]
        assert [f["dia"] for f in dias2026["peoresPct"]] == ["2026-01-01", "2026-01-03"]
        assert resultado["anios"]["2026"]["numDias"] == 3

    def testElHistoricoJuntaTodosLosAnios(self):
        mejores = dias_extremos.extremos(self._serie())["todo"]["dias"]["mejoresEur"]

        assert [f["dia"] for f in mejores] == ["2026-01-02", "2025-12-31"]
        assert "anio" not in mejores[0]

    def testRespetaElLimite(self):
        mejores = dias_extremos.extremos(self._serie(), limite=1)["todo"]["dias"]["mejoresEur"]

        assert len(mejores) == 1

    def testSinSubidasNoHayMejores(self):
        snaps = [snap(ts(2026, 3, 1), 1000, 1000), snap(ts(2026, 3, 2), 900, 1000)]

        dias = dias_extremos.extremos(snaps)["todo"]["dias"]

        assert dias["mejoresEur"] == []
        assert dias["mejoresPct"] == []
        assert dias["peoresEur"][0]["eur"] == -100

    def testIgnoraPuntosCorruptos(self):
        snaps = [snap(ts(2026, 3, 1), 1000, 1000), {"ts": ts(2026, 3, 2), "v": "nan", "i": 0}, {"v": 5}]

        assert dias_extremos.extremos(snaps) == {"anios": {}, "todo": dias_extremos._bloque([], [], 5), "serie": []}

    def testLaSerieTraeTodasLasVelasEnOrden(self):
        snaps = [
            snap(ts(2026, 3, 1, 9), 1000, 1000),
            snap(ts(2026, 3, 1, 18), 1010.123, 1000),
            snap(ts(2026, 3, 2, 9), 1010, 1000),
            snap(ts(2026, 3, 2, 18), 990, 1000),
        ]

        serie = dias_extremos.extremos(snaps)["serie"]

        assert [v["dia"] for v in serie] == ["2026-03-01", "2026-03-02"]
        assert serie[0] == {
            "dia": "2026-03-01", "apertura": 1000, "maximo": 1010.12, "minimo": 1000, "cierre": 1010.12,
            "estimado": False, "flujoPrevio": 0,
        }

    def testElFlujoPrevioAcumulaLasAportacionesHastaLaApertura(self):
        snaps = [
            snap(ts(2026, 3, 1, 9), 1000, 1000),
            snap(ts(2026, 3, 1, 18), 1500, 1500, flujo=500),
            snap(ts(2026, 3, 2, 9), 1800, 1800, flujo=300),
            snap(ts(2026, 3, 2, 18), 1810, 1800),
        ]

        serie = dias_extremos.extremos(snaps)["serie"]

        assert [v["flujoPrevio"] for v in serie] == [0, 800]

    def testSinSnapshots(self):
        resultado = dias_extremos.extremos([])

        assert resultado["anios"] == {}
        assert resultado["todo"]["numDias"] == 0


# ── Ruta ─────────────────────────────────────────────────────────────────────

def testLaRutaDevuelveLosExtremos(clienteAutenticado, tempDb, monkeypatch):
    from core.db import getDb
    from routes.snapshots import snapshotsBp

    monkeypatch.setenv("ESCRITURAS_POR_MINUTO", "0")
    client, _cabeceras, _app = clienteAutenticado(snapshotsBp)
    conn = getDb()
    conn.executemany(
        "INSERT INTO portfolio_snapshots (ts, total_value, total_invested) VALUES (?, ?, ?)",
        [(ts(2026, 3, 1), 1000, 1000), (ts(2026, 3, 2), 1100, 1000)],
    )
    conn.commit()

    respuesta = client.get("/api/portfolio/dias-extremos")

    assert respuesta.status_code == 200
    datos = respuesta.get_json()
    assert datos["ok"] is True
    assert datos["anios"]["2026"]["dias"]["mejoresEur"][0]["eur"] == 100.0


def testLaRutaPideSesion(crearApp, tempDb):
    from routes.snapshots import snapshotsBp

    client = crearApp(snapshotsBp).test_client()

    assert client.get("/api/portfolio/dias-extremos").status_code == 401
