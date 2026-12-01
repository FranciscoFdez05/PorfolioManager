"""Tipos de cambio históricos: fecha de cada vela y cierres anómalos.

Las marcas de tiempo son las que devuelve Yahoo para `USDEUR=X` (capturadas
el 2026-12-01): en verano la vela de un día llega fechada a las 23:00 UTC del
día anterior.
"""

import sqlite3
from contextlib import closing
from datetime import UTC, date, datetime
from decimal import Decimal

import pytest

from core import db
from stores import fx_historico


def _ts(texto):
    return int(datetime.fromisoformat(texto).replace(tzinfo=UTC).timestamp())


class TestDiaDeLaVela:
    @pytest.mark.parametrize(("marca", "dia"), [
        ("2025-07-14T23:00:00", date(2025, 7, 15)),  # verano: sesión del martes
        ("2025-01-13T00:00:00", date(2025, 1, 13)),  # invierno: medianoche UTC
        ("2025-07-15T14:37:00", date(2025, 7, 15)),  # vela del día en curso
        ("2025-07-15T22:30:00", date(2025, 7, 15)),  # tarde, aún del mismo día
        ("2025-12-31T23:00:00", date(2026, 1, 1)),   # cambio de año
    ])
    def testFechaDeLaSesion(self, marca, dia):
        assert fx_historico.diaDeLaVela(_ts(marca)) == dia


class TestDescarga:
    def _serie(self, monkeypatch, puntos):
        monkeypatch.setattr(
            fx_historico, "fetchPriceSeries",
            lambda simbolo, inicio, fin: ([{"ts": _ts(m), "close": c} for m, c in puntos], None),
        )
        return fx_historico._descargar("USD", date(2025, 7, 10), date(2025, 7, 20))

    def testLaVelaDeVeranoSeGuardaConSuDia(self, monkeypatch):
        puntos, error = self._serie(monkeypatch, [
            ("2025-07-13T23:00:00", 0.8560100197792053),
            ("2025-07-14T23:00:00", 0.8571699857711792),
        ])

        assert error is None
        assert puntos == [("2025-07-14", "0.85601002"), ("2025-07-15", "0.85716999")]

    def testDescartaCerosYCierresImposibles(self, monkeypatch, caplog):
        with caplog.at_level("WARNING", logger="stores.fx_historico"):
            puntos, _ = self._serie(monkeypatch, [
                ("2025-07-13T23:00:00", 0.856),
                ("2025-07-14T23:00:00", 0.0),     # cero
                ("2025-07-15T23:00:00", 85.7),    # coma desplazada
                ("2025-07-16T23:00:00", 0.859),
                ("2025-07-17T23:00:00", 0.861),
            ])

        assert [dia for dia, _ in puntos] == ["2025-07-14", "2025-07-17", "2025-07-18"]
        assert "anómalo" in caplog.text

    def testUnMovimientoNormalNoSeDescarta(self):
        puntos = [("2025-07-14", Decimal("1.00")), ("2025-07-15", Decimal("1.15")),
                  ("2025-07-16", Decimal("0.90"))]
        assert fx_historico._descartarCierresAnomalos(puntos, "XXXEUR=X") == puntos


# ── Migración 44: tipos guardados con desfase ────────────────────────────────

def testLaMigracion44SoloVaciaLosTiposDeYahoo():
    with closing(sqlite3.connect(":memory:")) as conn:
        conn.execute("CREATE TABLE ventas (id TEXT, fx_rate TEXT, fx_fecha TEXT, fx_origen TEXT)")
        conn.execute("CREATE TABLE fx_rates (par TEXT, fecha TEXT, rate TEXT, origen TEXT)")
        conn.executemany("INSERT INTO ventas VALUES (?, ?, ?, ?)", [
            ("a", "0.85", "2025-07-14", "yahoo"),
            ("b", "0.90", "2025-07-14", "manual"),
            ("c", "0.95", "2025-07-14", "conversion"),
        ])
        conn.executemany("INSERT INTO fx_rates VALUES (?, ?, ?, ?)", [
            ("USD/EUR", "2025-07-14", "0.85", "yahoo"),
            ("USD/EUR", "2025-07-15", "0.86", "manual"),
        ])

        db._esquema44(conn)
        db._esquema44(conn)  # idempotente

        assert conn.execute("SELECT id, fx_rate, fx_origen FROM ventas ORDER BY id").fetchall() == [
            ("a", "", ""), ("b", "0.90", "manual"), ("c", "0.95", "conversion"),
        ]
        assert conn.execute("SELECT origen FROM fx_rates").fetchall() == [("manual",)]


def testLaMigracion44ToleraTablasQueNoExisten():
    with closing(sqlite3.connect(":memory:")) as conn:
        db._esquema44(conn)


def testUnaBaseNuevaLlegaALaVersion44(tempDb):
    assert db.getDb().execute("PRAGMA user_version").fetchone()[0] == db.ESQUEMA_VERSION >= 44
