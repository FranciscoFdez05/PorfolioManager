#!/usr/bin/env sh
# Crea el .tar.gz para instalar con Docker sin clonar el repositorio.
#
# Uso: tools/paquete_docker.sh <versión> <imagen> [carpeta de salida]
#      tools/paquete_docker.sh 6.4.0 ghcr.io/franciscofdez05/porfoliomanager dist
#
# El compose sale del de siempre, cambiando `build` por la imagen publicada: con
# una copia aparte, los dos acabarían diciendo cosas distintas.
set -e
cd "$(dirname "$0")/.."

VERSION="$1"
IMAGEN="$2"
SALIDA="${3:-dist}"
[ -n "$VERSION" ] && [ -n "$IMAGEN" ] || { echo "Uso: $0 <versión> <imagen> [salida]" >&2; exit 2; }

# Sin la versión en la carpeta: descomprimir la siguiente encima es actualizar.
CARPETA="$SALIDA/porfoliomanager"
rm -rf "$CARPETA"
mkdir -p "$CARPETA"

{
    echo "# PorfolioManager $VERSION. Generado desde el docker-compose.yml del repositorio."
    echo "# Se configura en .env; este fichero se reemplaza al actualizar."
    sed -e '/^[[:space:]]*#/d' \
        -e '/^[[:space:]]*build: \.[[:space:]]*$/d' \
        -e '/^[[:space:]]*pull_policy: never[[:space:]]*$/d' \
        -e "s#^\([[:space:]]*image:\) porfoliomanager:.*#\1 $IMAGEN:$VERSION#" \
        docker-compose.yml
} > "$CARPETA/docker-compose.yml"
if grep -qE '^ *(build|pull_policy):' "$CARPETA/docker-compose.yml"; then
    echo "ERROR: el compose del paquete sigue construyendo la imagen." >&2
    exit 1
fi

cp Caddyfile config.ini .env.example LICENSE "$CARPETA/"
cp tools/paquete_docker_LEEME.md "$CARPETA/LEEME.md"

# Desde dentro: con una ruta «C:/…», tar cree que C es un servidor.
(cd "$SALIDA" && tar -czf "porfoliomanager-docker-$VERSION.tar.gz" porfoliomanager)
rm -rf "$CARPETA"
echo "$SALIDA/porfoliomanager-docker-$VERSION.tar.gz"
