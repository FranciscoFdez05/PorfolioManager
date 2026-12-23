"""El despliegue con el servicio worker: scripts, imagen y compose.

El worker depende de que la web esté sana, así que `docker compose up -d` da error
si no lo está. Con `set -e`, eso cortaba docker-update.sh antes de la vuelta atrás.
Aquí se ejecuta de verdad ese tramo del script, con un `docker` y un `curl` falsos.
"""

import os
import re
import shutil
import subprocess
import tarfile
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent

necesitaSh = pytest.mark.skipif(shutil.which("sh") is None, reason="hace falta un sh")

# Sustituyen a lo que el script define antes del tramo que se ejecuta.
_preparacion = """set -e
SERVICIO=porfoliomanager
ESPERA_SALUD=2
PORT=5050
VERSION_NUEVA=2.0.0
VERSION_ANTERIOR=1.0.0
aviso() { echo "AVISO: $*"; }
error() { echo "ERROR: $*"; }
paso() { echo "PASO: $*"; }
fase() { :; }
"""

# `up` falla las primeras $UP_FALLOS veces; cada llamada queda apuntada.
_dockerFalso = """#!/bin/sh
echo "$*" >> "$REGISTRO"
if [ "$1 $2" = "compose up" ]; then
    hechas=$(grep -c "^compose up" "$REGISTRO")
    [ "$hechas" -gt "$UP_FALLOS" ] || exit 1
fi
exit 0
"""


def _ejecutarUpdate(tmp_path: Path, upFallos: int, webResponde: bool) -> tuple[subprocess.CompletedProcess, list[str]]:
    """Ejecuta docker-update.sh desde el paso de levantar, con dobles de docker y curl."""
    falsos = tmp_path / "bin"
    falsos.mkdir()
    for nombre, contenido in (("docker", _dockerFalso), ("curl", f"#!/bin/sh\nexit {0 if webResponde else 1}\n")):
        doble = falsos / nombre
        doble.write_bytes(contenido.encode("utf-8"))
        doble.chmod(0o755)

    texto = (RAIZ / "docker-update.sh").read_text("utf-8")
    tramo = texto[texto.index("# ── 6. Construir"):]
    script = tmp_path / "tramo.sh"
    script.write_bytes((_preparacion + tramo).encode("utf-8"))
    registro = tmp_path / "docker.log"
    registro.touch()

    entorno = {**os.environ, "PATH": f"{falsos}{os.pathsep}{os.environ['PATH']}",
               "REGISTRO": registro.as_posix(), "UP_FALLOS": str(upFallos)}
    resultado = subprocess.run(["sh", str(script)], capture_output=True, text=True, encoding="utf-8",
                               env=entorno, timeout=60)
    return resultado, registro.read_text("utf-8").splitlines()


@necesitaSh
def testSiLaWebNoArrancaLlegaALaVueltaAtras(tmp_path):
    resultado, llamadas = _ejecutarUpdate(tmp_path, upFallos=1, webResponde=False)

    assert "Volviendo atrás" in resultado.stdout
    assert "compose up -d --no-build" in llamadas
    assert "Se ha vuelto a la 1.0.0" in resultado.stdout
    assert resultado.returncode == 1


@necesitaSh
def testSiLaVueltaAtrasFallaSiguenLasIndicaciones(tmp_path):
    resultado, _ = _ejecutarUpdate(tmp_path, upFallos=99, webResponde=False)

    assert "tampoco ha arrancado" in resultado.stdout
    assert "pre-esquema" in resultado.stdout


@necesitaSh
def testSiLaWebTardaPeroAcabaSanaSeLevantaLoQueFaltaba(tmp_path):
    resultado, llamadas = _ejecutarUpdate(tmp_path, upFallos=1, webResponde=True)

    assert llamadas.count("compose up -d") == 2
    assert "Actualización correcta" in resultado.stdout
    assert resultado.returncode == 0


@necesitaSh
def testActualizacionNormalLevantaUnaSolaVez(tmp_path):
    resultado, llamadas = _ejecutarUpdate(tmp_path, upFallos=0, webResponde=True)

    assert llamadas.count("compose up -d") == 1
    assert resultado.returncode == 0


def testDockerUpNoMuereSiUpFalla():
    """Un `docker compose up` a secas cortaría antes del diagnóstico de la web."""
    texto = (RAIZ / "docker-up.sh").read_text("utf-8")

    assert 'docker compose up -d "$@" || upFallido=1' in texto
    assert not re.search(r"^docker compose up -d[^|\n]*$", texto, re.MULTILINE)


def testLaImagenNoLlevaNadaDeApi():
    lineas = (RAIZ / ".dockerignore").read_text("utf-8").splitlines()

    assert "API/*" in lineas


def testElWorkerTieneBuildYElVigilanteLoVigila():
    compose = (RAIZ / "docker-compose.yml").read_text("utf-8")
    bloqueWorker = compose[compose.index("\n  worker:"):compose.index("\n  # ── Proxy")]

    assert "build: ." in bloqueWorker
    assert "/app/data/tmp/worker.latido" in bloqueWorker
    assert "El worker=latido:/app/data/tmp/worker.latido" in compose


def testLaSondaDeCaddyNoAcumulaProcesos():
    """Sin init, los huérfanos de la sonda agotaban el pids_limit del proxy."""
    compose = (RAIZ / "docker-compose.yml").read_text("utf-8")
    bloqueCaddy = compose[compose.index("\n  caddy:"):compose.index("\n  # ── Vigilante")]
    sonda = next(linea for linea in bloqueCaddy.splitlines() if linea.strip().startswith("test:"))

    assert "\n    init: true\n" in bloqueCaddy
    assert "https://" not in sonda


# ── El script entero, contra un repositorio de verdad ─────────────────────────

_curlFalso = """#!/bin/sh
case "$*" in
    *api.github.com*) [ -n "$RELEASE_FALSA" ] || exit 22
        printf '{\\n  "tag_name": "%s",\\n  "body": "x"\\n}\\n' "$RELEASE_FALSA" ;;
esac
exit 0
"""

_dockerConRegistro = """#!/bin/sh
echo "$*" >> "$REGISTRO"
[ "$1" != pull ] || exit "$PULL_CODIGO"
exit 0
"""


def _git(carpeta: Path, *args: str) -> str:
    return subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false",
         "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", *args],
        cwd=carpeta, check=True, capture_output=True, text=True, encoding="utf-8").stdout.strip()


def _publicar(origen: Path, version: str, etiquetar: bool = True) -> None:
    (origen / "python" / "core").mkdir(parents=True, exist_ok=True)
    (origen / "python" / "core" / "version.py").write_text(f'__version__ = "{version}"\n', "utf-8")
    _git(origen, "add", "-A")
    _git(origen, "commit", "-qm", version)
    if etiquetar:
        _git(origen, "tag", f"v{version}")


def _actualizar(tmp_path: Path, release: str, pullCodigo: int = 0, tocar: bool = False):
    """Un servidor en la 1.0.0; publicada la 1.1.0 y, en main sin publicar, la 1.2.0."""
    origen = tmp_path / "github.com" / "Alguien" / "Proyecto"
    origen.mkdir(parents=True)
    _git(origen, "init", "-q", "-b", "main")
    (origen / "docker-update.sh").write_bytes((RAIZ / "docker-update.sh").read_bytes())
    (origen / ".gitignore").write_text(".env\ndata/\nlogs/\nAPI/\n", "utf-8")
    (origen / "config.ini").write_text("", "utf-8")
    _publicar(origen, "1.0.0")
    servidor = tmp_path / "servidor"
    _git(tmp_path, "clone", "-q", origen.as_posix(), servidor.as_posix())
    _publicar(origen, "1.1.0")
    _publicar(origen, "1.2.0", etiquetar=False)

    (servidor / ".env").write_text("PORT=5099\n", "utf-8")
    if tocar:
        (servidor / "Dockerfile").write_text("FROM x\n", "utf-8")
        _git(servidor, "add", "Dockerfile")

    falsos = tmp_path / "bin"
    falsos.mkdir()
    for nombre, contenido in (("docker", _dockerConRegistro), ("curl", _curlFalso)):
        (falsos / nombre).write_bytes(contenido.encode("utf-8"))
        (falsos / nombre).chmod(0o755)
    registro = tmp_path / "docker.log"
    registro.touch()
    entorno = {**os.environ, "PATH": f"{falsos}{os.pathsep}{os.environ['PATH']}", "REGISTRO": registro.as_posix(),
               "RELEASE_FALSA": release, "PULL_CODIGO": str(pullCodigo), "PM_PROYECTO": servidor.as_posix()}
    resultado = subprocess.run(["sh", "docker-update.sh"], cwd=servidor, capture_output=True, text=True,
                               encoding="utf-8", env=entorno, timeout=60)
    version = (servidor / "python" / "core" / "version.py").read_text("utf-8")
    return resultado, registro.read_text("utf-8").splitlines(), re.search(r'"(.*)"', version)[1]


_imagen = "ghcr.io/alguien/proyecto:1.1.0"


@necesitaSh
def testActualizaALaReleaseConSuImagenYNoALoUltimoDeMain(tmp_path):
    resultado, llamadas, version = _actualizar(tmp_path, "v1.1.0")

    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert version == "1.1.0"
    assert f"pull {_imagen}" in llamadas
    assert f"tag {_imagen} porfoliomanager:1.1.0" in llamadas
    assert "compose build" not in llamadas
    assert _git(tmp_path / "servidor", "rev-parse", "--abbrev-ref", "HEAD") == "main"


@necesitaSh
def testSiLaImagenNoSeDescargaSeConstruye(tmp_path):
    resultado, llamadas, version = _actualizar(tmp_path, "v1.1.0", pullCodigo=1)

    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert version == "1.1.0"
    assert "compose build" in llamadas


@necesitaSh
def testConCambiosPropiosNoSeUsaLaImagenPublicada(tmp_path):
    resultado, llamadas, _ = _actualizar(tmp_path, "v1.1.0", tocar=True)

    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert f"pull {_imagen}" not in llamadas
    assert "compose build" in llamadas


@necesitaSh
def testSinReleasesSigueMainYConstruye(tmp_path):
    resultado, llamadas, version = _actualizar(tmp_path, "")

    assert resultado.returncode == 0, resultado.stdout + resultado.stderr
    assert version == "1.2.0"
    assert "compose build" in llamadas


@necesitaSh
def testLasNotasDeLaReleaseSonSoloLasDeSuVersion():
    notas = subprocess.run(["sh", str(RAIZ / "tools" / "notas_version.sh"), "6.3.1"],
                           capture_output=True, text=True, encoding="utf-8", check=True).stdout

    assert "502 esporádicos" in notas
    assert "## [" not in notas
    assert "Vista patrimonio" not in notas


@necesitaSh
def testElPaqueteDeLaReleaseUsaLaImagenPublicadaYNoLlevaSecretos(tmp_path):
    subprocess.run(["sh", str(RAIZ / "tools" / "paquete_docker.sh"), "9.8.7", "ghcr.io/alguien/proyecto",
                    tmp_path.as_posix()],
                   capture_output=True, text=True, encoding="utf-8", check=True)

    with tarfile.open(tmp_path / "porfoliomanager-docker-9.8.7.tar.gz") as paquete:
        ficheros = {m.name.removeprefix("porfoliomanager/") for m in paquete.getmembers() if m.isfile()}
        compose = paquete.extractfile("porfoliomanager/docker-compose.yml").read().decode("utf-8")

    assert ficheros == {"docker-compose.yml", "Caddyfile", "config.ini", ".env.example", "LICENSE", "LEEME.md"}
    imagenes = re.findall(r"^ *image: (\S+)$", compose, re.MULTILINE)
    assert imagenes.count("ghcr.io/alguien/proyecto:9.8.7") == 3
    assert [i.split(":")[0] for i in imagenes if "alguien" not in i] == ["caddy"]
    assert "build:" not in compose
    # Todo lo que se monta desde el host con nombre de fichero tiene que ir dentro.
    for montado in re.findall(r"- \./([^:]+):", compose):
        assert montado in ficheros
