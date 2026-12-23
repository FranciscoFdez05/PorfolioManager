#!/usr/bin/env sh
# Actualiza la instalación en marcha y la deja comprobada.
#
# La actualización a mano era `git pull && ./docker-up.sh`, con tres cosas que
# solo se descubrían tarde:
#
#   1. `config.ini` está versionado y va dentro de la imagen. Si lo has editado
#      en el servidor, el pull da un conflicto en mitad de la actualización.
#      Aquí se comprueba ANTES de tocar nada y se explica que lo que hay que
#      editar en producción es `.env`.
#   2. Nada verificaba que la versión nueva arrancase. El contenedor se quedaba
#      arriba con `restart: unless-stopped` reiniciándose en bucle, y te
#      enterabas al abrir la web. Aquí se espera a que `/api/health` responda,
#      que es una comprobación de verdad: consulta la base de datos.
#   3. `docker compose build` sin etiqueta deja solo la imagen nueva, así que
#      volver atrás era reconstruir desde el código anterior, varios minutos con
#      la base de datos ya migrada. Ahora cada versión queda etiquetada y la
#      vuelta atrás es inmediata.
#   4. Este script se actualiza a sí mismo. El `git pull` reemplaza el fichero
#      que el intérprete está leyendo, y `sh` guarda un desplazamiento dentro de
#      él: si el fichero nuevo tiene otro tamaño, las órdenes que quedan por leer
#      se descolocan y la actualización se queda a medias por un error de
#      sintaxis absurdo. Por eso lo primero que hace es ejecutarse desde una
#      copia (ver abajo).
#
# Si el arranque no responde, se vuelve solo a la imagen anterior. Lo que este
# script NO deshace es la migración del esquema: para eso está la copia
# `data/backups/<portfolio>_pre-esquema-N-a-M_*.db`, cuya ruta se imprime.
#
# Uso: ./docker-update.sh [--sin-pull]
set -e

# El directorio del proyecto se fija antes que nada: la copia de la que se
# reejecuta vive en /tmp, así que allí `dirname "$0"` ya no sirve.
PM_PROYECTO="${PM_PROYECTO:-$(cd "$(dirname "$0")" && pwd)}"
export PM_PROYECTO
cd "$PM_PROYECTO"

# Reejecutarse desde una copia: lo que corre es una foto del script, y el pull
# de más abajo puede reemplazar el original sin descolocar esta ejecución. Si no
# se pudiera crear la copia se sigue igualmente: es una protección, no un
# requisito.
if [ -z "$PM_UPDATE_COPIA" ]; then
    copia=$(mktemp "${TMPDIR:-/tmp}/docker-update.XXXXXX" 2>/dev/null) || copia=""
    if [ -n "$copia" ] && cp "$0" "$copia" 2>/dev/null; then
        PM_UPDATE_COPIA="$copia"
        export PM_UPDATE_COPIA
        codigo=0
        sh "$copia" "$@" || codigo=$?
        rm -f "$copia"
        exit "$codigo"
    fi
fi

SIN_PULL=0
[ "$1" = "--sin-pull" ] && SIN_PULL=1

# Con sudo, el git pull deja los ficheros como root y —lo que de verdad duele—
# PUID/PGID saldrían 0:0, así que el contenedor escribiría en los volúmenes
# como root y el usuario del servidor perdería el acceso a sus propios datos.
# Docker no necesita sudo cuando el usuario pertenece al grupo docker.
if [ "$(id -u)" -eq 0 ]; then
    echo "ERROR: no ejecutes docker-update.sh con sudo." >&2
    echo "       Ejecútalo como tu usuario normal: ./docker-update.sh" >&2
    exit 1
fi

SERVICIO="porfoliomanager"
ESPERA_SALUD=90   # segundos que se le dan a la versión nueva para responder

# ── Intérprete Python ─────────────────────────────────────────────────────────
# Mismo criterio que docker-up.sh: si el servidor no lo tiene, se usa la imagen
# base, que hace falta igualmente para construir el contenedor.
if command -v python3 >/dev/null 2>&1; then
    PY_CMD="python3"
elif command -v python >/dev/null 2>&1; then
    PY_CMD="python"
else
    PY_CMD=""
fi

run_py_file() {
    script="$1"
    shift
    if [ -n "$PY_CMD" ]; then
        "$PY_CMD" "$script" "$@"
    else
        docker run --rm -v "$PWD:/w" -w /w python:3.12-slim python "$script" "$@"
    fi
}

version_del_codigo() {
    sed -n 's/^__version__ = "\(.*\)"/\1/p' python/core/version.py | head -n 1
}

# «usuario/nombre» en GitHub, sacado del remoto del que se actualiza.
repositorio() {
    git remote get-url origin 2>/dev/null | sed -n 's#.*github\.com[:/]\(.*\)#\1#p' | sed 's#\.git$##; s#/$##'
}

# Etiqueta de la última release publicada, o nada si no la hay o no se sabe.
ultima_release() {
    repo=$(repositorio)
    [ -n "$repo" ] || return 0
    curl -fsS --max-time 15 "https://api.github.com/repos/$repo/releases/latest" 2>/dev/null \
        | sed -n 's/^ *"tag_name": *"\(v[0-9]*\.[0-9]*\.[0-9]*\)".*/\1/p' | head -n 1
}

# Deja la imagen que publicó GitHub con el nombre que usa docker-compose.yml.
# Solo si el código es exactamente el de esa release: con cambios propios, la
# imagen publicada no los llevaría y hay que construir.
usar_imagen_publicada() {
    repo=$(repositorio | tr '[:upper:]' '[:lower:]')
    [ -n "$repo" ] || return 1
    etiqueta=$(git rev-parse -q --verify "refs/tags/v$VERSION_NUEVA^{commit}" 2>/dev/null) || return 1
    [ "$(git rev-parse HEAD)" = "$etiqueta" ] || return 1
    git -c core.fileMode=false diff --quiet HEAD -- \
        python js css html index.html tools Dockerfile entrypoint.sh requirements.txt || return 1
    docker pull "ghcr.io/$repo:$VERSION_NUEVA" || return 1
    docker tag "ghcr.io/$repo:$VERSION_NUEVA" "porfoliomanager:$VERSION_NUEVA"
}

aviso()  { printf '\n\033[33m%s\033[0m\n' "$*"; }
error()  { printf '\n\033[31m%s\033[0m\n' "$*" >&2; }
paso()   { printf '\n\033[36m── %s\033[0m\n' "$*"; }

# Fase en curso, para la barra de progreso de Ajustes. Solo si la pide el
# vigilante (PM_FASE_ARCHIVO): a mano por SSH no hace falta. $1 es una clave fija
# que entiende la pantalla; $2, un texto opcional. Temporal y renombrado, como el
# estado: la aplicación lo lee cada pocos segundos. Si falla, se sigue.
fase() {
    [ -n "$PM_FASE_ARCHIVO" ] || return 0
    # mktemp: el directorio lo comparte el contenedor y un nombre predecible le
    # dejaría plantar un enlace simbólico que este `>` seguiría en el host.
    temporal=$(mktemp "$PM_FASE_ARCHIVO.tmp.XXXXXX" 2>/dev/null) || return 0
    # mktemp crea en 0600 y mv lo conserva: el contenedor debe poder leerlo.
    chmod 644 "$temporal" 2>/dev/null || true
    printf '{"fase": "%s", "momento": "%s", "detalle": "%s"}\n' "$1" "$(date -Is)" "${2:-}" \
        > "$temporal" 2>/dev/null && mv -f "$temporal" "$PM_FASE_ARCHIVO" 2>/dev/null \
        || rm -f "$temporal" 2>/dev/null
    return 0
}

# ── 1. Comprobaciones previas ─────────────────────────────────────────────────
paso "Comprobando el estado local"
fase comprobando

if [ ! -f .env ]; then
    error "No hay .env. Esto es una instalación nueva: usa ./docker-up.sh."
    exit 1
fi

# `config.ini` se distribuye con el código y viaja dentro de la imagen, así que
# editarlo en el servidor choca con cada actualización. Todos los ajustes tienen
# variable de entorno equivalente, y ese es el canal que sobrevive a los pulls.
if [ "$SIN_PULL" -eq 0 ] && ! git diff --quiet -- config.ini 2>/dev/null; then
    error "config.ini tiene cambios locales y el pull chocaría con ellos."
    cat <<'FIN'

  config.ini son los valores de fábrica y se actualizan con el código. Para
  configurar esta instalación usa .env: los 45 ajustes tienen su variable de
  entorno, y .env no se versiona, así que sobrevive a las actualizaciones.

  Cada opción de config.ini lleva su nombre de variable en el comentario de
  encima, en la línea que empieza por «· env».

  Para ver qué has cambiado:      git diff config.ini
  Para descartarlo y actualizar:  git checkout -- config.ini && ./docker-update.sh

FIN
    exit 1
fi

VERSION_ANTERIOR=$(version_del_codigo)
[ -n "$VERSION_ANTERIOR" ] || VERSION_ANTERIOR="desconocida"
echo "Versión instalada: $VERSION_ANTERIOR"

# ── 2. Traer los cambios ──────────────────────────────────────────────────────
if [ "$SIN_PULL" -eq 0 ]; then
    paso "Descargando la versión nueva"
    fase descargando
    # Se va a la última release, no a lo último de main: es la que tiene imagen
    # publicada y la que anuncia Ajustes. `merge --ff-only` deja la rama puesta
    # (sin HEAD suelto) y no retrocede si el servidor ya va por delante. Sin
    # releases, sin respuesta o en otra rama, el git pull de siempre.
    RELEASE=""
    if [ "$(git rev-parse --abbrev-ref HEAD)" = main ]; then
        RELEASE=$(ultima_release)
    fi
    if [ -n "$RELEASE" ]; then
        echo "Última release: $RELEASE"
        git fetch --force origin "refs/tags/$RELEASE:refs/tags/$RELEASE"
        git merge --ff-only "$RELEASE"
    else
        git pull --ff-only
    fi
fi

VERSION_NUEVA=$(version_del_codigo)
[ -n "$VERSION_NUEVA" ] || VERSION_NUEVA="desconocida"

if [ "$VERSION_NUEVA" = "$VERSION_ANTERIOR" ]; then
    aviso "Ya estabas en la $VERSION_NUEVA. Se reconstruye igualmente."
else
    echo "Actualizando: $VERSION_ANTERIOR → $VERSION_NUEVA"
    if [ -f CHANGELOG.md ]; then
        paso "Novedades de la $VERSION_NUEVA"
        awk '/^## \[/{n++} n==1{print} n==2{exit}' CHANGELOG.md
    fi
fi

# ── 3. Puerto ─────────────────────────────────────────────────────────────────
# Igual que en docker-up.sh, y con la misma prioridad: primero el .env, que es
# donde deja el puerto la pregunta del arranque y lo único que sobrevive al pull
# de aquí arriba; si no está escrito ahí, la capa de configuración de la app.
# Sin mirar el .env, actualizar devolvía el mapeo al puerto de config.ini y la
# aplicación cambiaba de puerto sola.
PORT=$(sed -n 's/^PORT=//p' .env | head -n 1)
if [ -z "$PORT" ]; then
    PORT=$(run_py_file tools/leer_ajuste.py server.port) || PORT=""
fi
[ -n "$PORT" ] || PORT=5080

# ¿Escucha en ese puerto del host otro servicio que no es este stack? Los que ya
# publica nuestro propio proxy no cuentan: en una actualización están en uso por
# nosotros. Sin `ss` no se puede saber y se da por libre.
puerto_ajeno() {
    command -v ss >/dev/null 2>&1 || return 1
    ss -ltnH "( sport = :$1 )" 2>/dev/null | grep -q . || return 1
    docker compose port caddy "$1" >/dev/null 2>&1 && return 1
    return 0
}

# ── Puerto principal: del 5050 al 5080 ────────────────────────────────────────
# Hasta la 5.6 el de fábrica era el 5050, y docker-up.sh lo dejaba escrito en el
# .env aunque nadie lo hubiera elegido. El de fábrica pasa a ser el 5080 y se
# migra una sola vez: la marca en el .env evita volver a moverlo si después
# alguien vuelve a poner el 5050 a propósito. Si el 5080 lo usa otro servicio,
# se queda donde estaba.
MARCA_PUERTO='# puerto-principal-migrado-a-5080'
if [ "$PORT" = 5050 ] && ! grep -qx "$MARCA_PUERTO" .env; then
    if puerto_ajeno 5080; then
        aviso "El puerto 5080 lo usa otro servicio del servidor: la aplicación sigue en el 5050."
    else
        if grep -q '^PORT=5050$' .env; then
            sed -i 's/^PORT=5050$/PORT=5080/' .env
        fi
        PORT=5080
        aviso "El puerto principal pasa del 5050 al 5080 (el nuevo de fábrica). Actualiza marcadores y el Atajo de iOS. Para volver al 5050, pon PORT=5050 en el .env."
    fi
    printf '%s\n' "$MARCA_PUERTO" >> .env
fi
export PORT
export PORTFOLIO_VERSION="$VERSION_NUEVA"

# ── Puerto del HTTPS ──────────────────────────────────────────────────────────
# El HTTPS va en su propio puerto; PORT sigue siempre en claro. El que se elige
# en Ajustes › HTTPS se guarda en data/tls/estado.json y gana al .env: Docker
# solo publica puertos al crear el contenedor, y esto es lo que aplica un
# cambio hecho en el panel. Si coincide con el principal o lo usa otro servicio
# del host, se busca el siguiente libre y se avisa.
CADDY_HTTPS_PORT=$(sed -n 's/.*"puertoHttps"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p' data/tls/estado.json 2>/dev/null | head -n 1)
[ -n "$CADDY_HTTPS_PORT" ] || CADDY_HTTPS_PORT=$(sed -n 's/^CADDY_HTTPS_PORT=//p' .env 2>/dev/null | head -n 1)
[ -n "$CADDY_HTTPS_PORT" ] && [ "$CADDY_HTTPS_PORT" != "$PORT" ] || CADDY_HTTPS_PORT=5443
PEDIDO_HTTPS=$CADDY_HTTPS_PORT
INTENTOS=0
while { [ "$CADDY_HTTPS_PORT" = "$PORT" ] || puerto_ajeno "$CADDY_HTTPS_PORT"; } && [ "$INTENTOS" -lt 20 ]; do
    CADDY_HTTPS_PORT=$((CADDY_HTTPS_PORT + 1))
    INTENTOS=$((INTENTOS + 1))
done
if [ "$CADDY_HTTPS_PORT" != "$PEDIDO_HTTPS" ]; then
    aviso "El puerto $PEDIDO_HTTPS lo usa otro servicio: el HTTPS irá en el $CADDY_HTTPS_PORT. Puedes elegir otro en Ajustes › HTTPS."
fi
export CADDY_HTTPS_PORT

# ── 4. Volúmenes y usuario ────────────────────────────────────────────────────
# Lo mismo que hace docker-up.sh. Los directorios ya existirán en una
# instalación en marcha, pero PUID/PGID sí hacen falta aquí: sin ellos, una
# instalación que venía de una versión anterior se queda con los datos a nombre
# del usuario de sistema de la imagen, y en el host hacen falta permisos de root
# hasta para copiar data/.
mkdir -p data logs API
PUID=$(id -u)
PGID=$(id -g)
export PUID PGID

# ── 5. Dirección en la LAN ────────────────────────────────────────────────────
# Lo mismo que docker-up.sh, y por lo mismo: dentro del contenedor solo se ve la
# red de Compose. Sin esto, la primera actualización dejaba el panel de HTTPS
# sin la IP por la que entran los demás aparatos, que es la que hay que declarar
# en el certificado.
LAN_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
[ -n "$LAN_IP" ] || LAN_IP=$(ip route get 1.1.1.1 2>/dev/null | awk '{print $7; exit}')
if [ -n "$LAN_IP" ]; then
    PORTFOLIO_LAN_IP=$LAN_IP
    export PORTFOLIO_LAN_IP
fi

# ── 6. Construir y levantar ───────────────────────────────────────────────────
paso "Preparando la imagen $VERSION_NUEVA"
fase construyendo "$VERSION_NUEVA"
if usar_imagen_publicada; then
    echo "Imagen descargada de la release."
else
    echo "Sin imagen publicada para este código: se construye aquí."
    docker compose build
fi

paso "Levantando"
fase levantando "$VERSION_NUEVA"
# `up` da error si la web no está sana a tiempo, porque el worker depende de
# ello. No puede cortar el script (`set -e`): quien decide es la espera de
# abajo, y si la versión no responde hay que llegar a la vuelta atrás.
upFallido=0
docker compose up -d || upFallido=1

# ── 7. Comprobar que arranca de verdad ────────────────────────────────────────
# /api/health consulta la base de datos activa y devuelve 503 si falla, así que
# esperar aquí distingue «el contenedor está arriba» de «la aplicación funciona».
paso "Esperando a que responda (hasta ${ESPERA_SALUD}s)"
fase esperando "$VERSION_NUEVA"

# Se prueban los dos esquemas porque el puerto es el mismo en ambos casos: el
# HTTPS se activa desde Ajustes y este script no sabe —ni tiene por qué saber—
# en qué estado quedó. Comprobando solo `http://`, una instalación con HTTPS
# activo daría siempre por fallida la actualización y volvería atrás sola.
# La `-k` no baja la seguridad de nada: es una llamada a localhost contra un
# certificado emitido por la CA interna, que curl no tiene por qué conocer.
salud() {
    curl -fsSk "https://localhost:${PORT}/api/health" 2>/dev/null \
        || curl -fsS "http://localhost:${PORT}/api/health" 2>/dev/null
}

sano=0
i=0
while [ "$i" -lt "$ESPERA_SALUD" ]; do
    if salud >/dev/null 2>&1; then
        sano=1
        break
    fi
    i=$((i + 1))
    printf '.'
    sleep 1
done
printf '\n'

if [ "$sano" -eq 1 ]; then
    # La web tardó más de lo que `up` esperaba: falta lo que dependía de ella.
    if [ "$upFallido" -eq 1 ]; then
        docker compose up -d || aviso "La web responde, pero algún servicio no ha arrancado: mira  docker compose ps"
    fi
    paso "Actualización correcta"
    fase correcta "$VERSION_NUEVA"
    salud || true
    printf '\n\nVersión %s en marcha en el puerto %s.\n' "$VERSION_NUEVA" "$PORT"
    exit 0
fi

# ── 8. Vuelta atrás ───────────────────────────────────────────────────────────
error "La versión $VERSION_NUEVA no responde tras ${ESPERA_SALUD}s. Volviendo atrás."
fase volviendo "$VERSION_ANTERIOR"

echo
echo "Últimas líneas del log:"
docker compose logs --tail 40 "$SERVICIO" 2>&1 || true

if [ "$VERSION_ANTERIOR" != "desconocida" ] \
   && docker image inspect "porfoliomanager:${VERSION_ANTERIOR}" >/dev/null 2>&1; then
    paso "Levantando de nuevo la $VERSION_ANTERIOR"
    # Con `if` para que un fallo aquí no se lleve las indicaciones de más abajo.
    if PORTFOLIO_VERSION="$VERSION_ANTERIOR" docker compose up -d --no-build; then
        aviso "Se ha vuelto a la $VERSION_ANTERIOR. El código del repositorio SÍ está actualizado:
para dejarlo también como estaba, ejecuta  git checkout v${VERSION_ANTERIOR}"
    else
        error "La $VERSION_ANTERIOR tampoco ha arrancado del todo: mira  docker compose ps"
    fi
else
    error "No hay imagen etiquetada de la $VERSION_ANTERIOR; no se puede volver sola."
fi

cat <<'FIN'

  Si la versión nueva llegó a migrar el esquema, los datos ya están migrados y
  volver a la imagen anterior no basta. La copia previa a la migración está en:

      data/backups/<portfolio>_pre-esquema-N-a-M_*.db

  Esa copia no entra en la rotación de backups, así que sigue ahí. Para
  restaurarla, para el contenedor y sustituye el fichero de data/portfolios/.

FIN
exit 1
