"""Réplica de las copias automáticas fuera del volumen de datos.

Las copias se escriben en `data/backups/`, en el mismo disco que las bases que
protegen: un fallo de disco o un borrado del volumen se llevaba datos y copias
a la vez. Este módulo copia cada ZIP automático a una carpeta configurable
(`[backups] replica_dir`), pensada para otro disco o un NAS montado en el host.

Cada réplica se **verifica** antes de darla por buena: una copia que no se puede
restaurar no protege de nada, y es justo lo que no se descubre hasta el día que
hace falta. La verificación abre el ZIP, comprueba su CRC y pasa
`PRAGMA integrity_check` a cada portfolio que contiene.

Las funciones reciben las rutas por parámetro (sin leer ajustes) para poder
probarlas; `replicarSegunAjustes` es la única que lee la configuración.
"""

import logging
import os
import shutil
import sqlite3
import tempfile
import zipfile
from contextlib import closing
from pathlib import Path

from core import paths, settings

log = logging.getLogger(__name__)

# Solo se rotan las réplicas que crea este módulo: la carpeta puede compartirse
# con otras cosas y nada ajeno debe borrarse.
_PATRON_REPLICA = "backup_*_auto.zip"
_PREFIJO_TEMPORAL = ".replicando-"
_TAMANO_BLOQUE = 1024 * 1024


class ReplicaError(RuntimeError):
    """La réplica no se pudo escribir o no supera la verificación."""


def directorioReplica() -> Path | None:
    """Carpeta de réplica configurada, o None si no hay ninguna.

    Una ruta relativa se resuelve contra la raíz del proyecto, como las de
    `[rutas]`.
    """
    texto = str(settings.backupsReplicaDir() or "").strip()
    if not texto:
        return None
    ruta = Path(texto).expanduser()
    return ruta if ruta.is_absolute() else paths.BASE_DIR / ruta


def mismoDisco(a: Path, b: Path) -> bool:
    """¿Están las dos rutas en el mismo sistema de ficheros?

    Args:
        a: Ruta existente.
        b: Ruta existente.

    Returns:
        True si comparten dispositivo, en cuyo caso la réplica no protege de un
        fallo de disco.
    """
    return os.stat(a).st_dev == os.stat(b).st_dev


def verificarCopia(rutaZip: Path) -> None:
    """Comprueba que una copia se puede restaurar.

    Args:
        rutaZip: ZIP de copia, con los portfolios en `portfolios/*.db`.

    Raises:
        ReplicaError: Si el ZIP está dañado, no trae ningún portfolio o alguno
            no pasa `integrity_check`.
    """
    try:
        with zipfile.ZipFile(rutaZip) as zf:
            danado = zf.testzip()
            if danado:
                raise ReplicaError(f"ZIP dañado: {danado}")
            bases = [n for n in zf.namelist() if n.startswith("portfolios/") and n.endswith(".db")]
            if not bases:
                raise ReplicaError("La copia no contiene ningún portfolio")
            with tempfile.TemporaryDirectory(prefix="verificar-copia-") as carpeta:
                for nombre in bases:
                    _comprobarBase(zf, nombre, Path(carpeta))
    except zipfile.BadZipFile as error:
        raise ReplicaError(f"No es un ZIP válido: {error}") from error


def _comprobarBase(zf: zipfile.ZipFile, nombre: str, carpeta: Path) -> None:
    # Se extrae con un nombre propio y no con el del ZIP: el contenido sale de
    # nuestra propia copia, pero no hay motivo para fiarse de sus rutas.
    destino = carpeta / "portfolio.db"
    with zf.open(nombre) as origen, destino.open("wb") as salida:
        shutil.copyfileobj(origen, salida, _TAMANO_BLOQUE)
    try:
        with closing(sqlite3.connect(f"file:{destino}?mode=ro", uri=True)) as conn:
            resultado = conn.execute("PRAGMA integrity_check").fetchone()[0]
    except sqlite3.DatabaseError as error:
        raise ReplicaError(f"{nombre} no es una base SQLite legible: {error}") from error
    finally:
        destino.unlink(missing_ok=True)
    if resultado != "ok":
        raise ReplicaError(f"{nombre} no pasa integrity_check: {resultado}")


def replicar(origen: Path, carpeta: Path, maxCopias: int) -> Path:
    """Copia `origen` a `carpeta`, la verifica y rota las réplicas antiguas.

    La copia se escribe con otro nombre y se renombra al final: un corte a
    mitad no deja en la carpeta un ZIP con nombre de réplica válida.

    Args:
        origen: ZIP de la copia automática recién creada.
        carpeta: Carpeta de réplica.
        maxCopias: Réplicas a conservar.

    Returns:
        Ruta de la réplica.

    Raises:
        ReplicaError: Si no se puede escribir o la réplica no se verifica. La
            réplica fallida se borra.
    """
    try:
        carpeta.mkdir(parents=True, exist_ok=True)
        temporal = carpeta / f"{_PREFIJO_TEMPORAL}{origen.name}"
        shutil.copyfile(origen, temporal)
        with temporal.open("rb+") as fichero:
            os.fsync(fichero.fileno())
        destino = carpeta / origen.name
        os.replace(temporal, destino)
    except OSError as error:
        raise ReplicaError(f"No se pudo escribir en {carpeta}: {error}") from error

    try:
        verificarCopia(destino)
    except ReplicaError:
        destino.unlink(missing_ok=True)
        raise

    rotar(carpeta, maxCopias)
    return destino


def rotar(carpeta: Path, maxCopias: int) -> list[Path]:
    """Borra las réplicas más antiguas por encima de `maxCopias`.

    El nombre lleva la fecha en formato dd-mm-aaaa, que no ordena
    alfabéticamente, así que se ordena por fecha de modificación.

    Args:
        carpeta: Carpeta de réplica.
        maxCopias: Réplicas a conservar (al menos una).

    Returns:
        Las réplicas borradas.
    """
    replicas = sorted(carpeta.glob(_PATRON_REPLICA), key=lambda r: r.stat().st_mtime)
    sobrantes = replicas[: max(0, len(replicas) - max(1, maxCopias))]
    for replica in sobrantes:
        try:
            replica.unlink()
        except OSError as error:
            log.warning("[replica] No se pudo borrar la réplica antigua %s: %s", replica.name, error)
    return sobrantes


def replicarSegunAjustes(origen: Path, carpetaDatos: Path) -> Path | None:
    """Replica `origen` si hay carpeta de réplica configurada.

    Args:
        origen: ZIP de la copia automática.
        carpetaDatos: Carpeta de las copias locales, para avisar si la réplica
            cae en el mismo disco.

    Returns:
        Ruta de la réplica, o None si no hay réplica configurada.

    Raises:
        ReplicaError: Si la réplica falla o no se verifica.
    """
    carpeta = directorioReplica()
    if carpeta is None:
        log.info("[replica] Sin carpeta de réplica: la copia queda solo en %s", carpetaDatos)
        return None
    destino = replicar(origen, carpeta, settings.backupsReplicaMaxCopias())
    if mismoDisco(destino, carpetaDatos):
        log.warning(
            "[replica] %s está en el mismo disco que los datos: no protege de un fallo de disco.",
            carpeta,
        )
    log.info("[replica] Copia replicada y verificada: %s", destino)
    return destino
