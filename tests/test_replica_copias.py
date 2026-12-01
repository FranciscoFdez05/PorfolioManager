"""Réplica de las copias automáticas fuera del volumen de datos."""

import os
import sqlite3
import time
import zipfile
from contextlib import closing

import pytest

from admin import replica_copias
from tests import test_backup_http
from tests.test_backup_http import _crearDb

# Se reutiliza asignándola (ver test_backup_claves_telegram.py).
cliente = test_backup_http.cliente


def _baseSqlite(ruta):
    with closing(sqlite3.connect(ruta)) as conn:
        conn.execute("CREATE TABLE t (x INTEGER)")
        conn.execute("INSERT INTO t VALUES (1)")
        conn.commit()
    return ruta


def _zipCopia(ruta, contenidoDb=None, tmp_path=None):
    with zipfile.ZipFile(ruta, "w") as zf:
        if contenidoDb is None:
            zf.write(_baseSqlite(tmp_path / "principal.db"), "portfolios/principal.db")
        else:
            zf.writestr("portfolios/principal.db", contenidoDb)
        zf.writestr("manifest.json", "{}")
    return ruta


class TestVerificarCopia:
    def testUnaCopiaSanaPasa(self, tmp_path):
        replica_copias.verificarCopia(_zipCopia(tmp_path / "backup_01-01-2026_00-00-00_auto.zip", tmp_path=tmp_path))

    def testUnPortfolioQueNoEsSqliteFalla(self, tmp_path):
        ruta = _zipCopia(tmp_path / "c.zip", contenidoDb=b"esto no es una base de datos" * 200)
        with pytest.raises(replica_copias.ReplicaError, match=r"principal\.db"):
            replica_copias.verificarCopia(ruta)

    def testSinPortfoliosFalla(self, tmp_path):
        ruta = tmp_path / "vacio.zip"
        with zipfile.ZipFile(ruta, "w") as zf:
            zf.writestr("manifest.json", "{}")
        with pytest.raises(replica_copias.ReplicaError, match="ningún portfolio"):
            replica_copias.verificarCopia(ruta)

    def testUnFicheroQueNoEsZipFalla(self, tmp_path):
        ruta = tmp_path / "roto.zip"
        ruta.write_bytes(b"PK\x03\x04 cortado")
        with pytest.raises(replica_copias.ReplicaError):
            replica_copias.verificarCopia(ruta)


class TestReplicar:
    def testCopiaVerificaYDejaElMismoNombre(self, tmp_path):
        origen = _zipCopia(tmp_path / "backup_01-01-2026_00-00-00_auto.zip", tmp_path=tmp_path)
        destino = replica_copias.replicar(origen, tmp_path / "replica", maxCopias=5)

        assert destino.name == origen.name
        assert destino.read_bytes() == origen.read_bytes()
        assert not list((tmp_path / "replica").glob(".replicando-*"))

    def testUnaReplicaQueNoSeVerificaSeBorra(self, tmp_path):
        origen = _zipCopia(tmp_path / "backup_02-01-2026_00-00-00_auto.zip", contenidoDb=b"x" * 4096)
        with pytest.raises(replica_copias.ReplicaError):
            replica_copias.replicar(origen, tmp_path / "replica", maxCopias=5)
        assert not list((tmp_path / "replica").iterdir())

    def testRotaSoloSusPropiasReplicas(self, tmp_path):
        carpeta = tmp_path / "replica"
        carpeta.mkdir()
        ajeno = carpeta / "otra-cosa.zip"
        ajeno.write_bytes(b"no tocar")
        for indice in range(4):
            ruta = carpeta / f"backup_0{indice + 1}-01-2026_00-00-00_auto.zip"
            ruta.write_bytes(b"z")
            marca = time.time() - (10 - indice) * 60
            os.utime(ruta, (marca, marca))

        borradas = replica_copias.rotar(carpeta, maxCopias=2)

        assert [b.name for b in borradas] == [
            "backup_01-01-2026_00-00-00_auto.zip", "backup_02-01-2026_00-00-00_auto.zip",
        ]
        assert ajeno.exists()


class TestAjustes:
    def testSinCarpetaNoReplica(self, tmp_path, monkeypatch):
        monkeypatch.setenv("BACKUPS_REPLICA_DIR", "")
        origen = _zipCopia(tmp_path / "backup_01-01-2026_00-00-00_auto.zip", tmp_path=tmp_path)
        assert replica_copias.replicarSegunAjustes(origen, tmp_path) is None

    def testAvisaSiLaReplicaEstaEnElMismoDisco(self, tmp_path, monkeypatch, caplog):
        monkeypatch.setenv("BACKUPS_REPLICA_DIR", str(tmp_path / "replica"))
        origen = _zipCopia(tmp_path / "backup_01-01-2026_00-00-00_auto.zip", tmp_path=tmp_path)
        with caplog.at_level("WARNING", logger="admin.replica_copias"):
            destino = replica_copias.replicarSegunAjustes(origen, tmp_path)
        assert destino.exists()
        assert "mismo disco" in caplog.text


# ── Integración con la copia automática ──────────────────────────────────────

def _prepararPortfolio(rutas):
    _crearDb(rutas["portfolios"] / "principal.db", [("2026-01-01", 100.0, 90.0)])
    rutas["meta"].write_text('{"active": "principal"}', encoding="utf-8")


def testLaCopiaAutomaticaSeReplica(cliente, tmp_path, monkeypatch):
    from routes import backup

    _client, _cabeceras, rutas = cliente
    _prepararPortfolio(rutas)
    monkeypatch.setenv("BACKUPS_REPLICA_DIR", str(tmp_path / "replica"))

    nombre = backup.crearBackupAutomatico()

    assert (tmp_path / "replica" / nombre).exists()


def testUnFalloDeLaReplicaNoTumbaLaCopiaYAvisa(cliente, monkeypatch):
    from core import telegram_notifier
    from routes import backup

    _client, _cabeceras, rutas = cliente
    _prepararPortfolio(rutas)
    avisos = []
    monkeypatch.setattr(telegram_notifier, "notificar", lambda *a, **k: avisos.append(a[1]) or True)

    def falla(*_a):
        raise replica_copias.ReplicaError("disco lleno")

    monkeypatch.setattr(replica_copias, "replicarSegunAjustes", falla)

    nombre = backup.crearBackupAutomatico()

    assert (rutas["backups"] / nombre).exists()
    assert any("no se ha podido replicar" in a and "disco lleno" in a for a in avisos)
