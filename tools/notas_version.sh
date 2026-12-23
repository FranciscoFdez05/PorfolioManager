#!/usr/bin/env sh
# Escribe la sección del CHANGELOG de una versión: son las notas de la release.
#
# Uso: tools/notas_version.sh 6.4.0
set -e
cd "$(dirname "$0")/.."
awk -v cabecera="## [$1]" '
    index($0, "## [") == 1 { dentro = (index($0, cabecera) == 1); next }
    dentro && !/^---[ \t\r]*$/ { print }
' CHANGELOG.md
