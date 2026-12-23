# PorfolioManager con Docker

Hace falta Docker con Compose v2 en Linux (PC o Raspberry Pi de 64 bits). La
aplicación va en la imagen, que se descarga sola.

## Instalar

Dentro de esta carpeta, con tu usuario normal y sin `sudo`:

```sh
cp .env.example .env
chmod 600 .env
sed -i "s/^SECRET_KEY=.*/SECRET_KEY=$(openssl rand -hex 32)/" .env
mkdir -p data logs API
docker compose up -d --wait
cat data/tmp/alta-inicial.txt
```

La última orden muestra un código de un solo uso. Abre
`http://<IP_DEL_SERVIDOR>:5080/setup`, escríbelo y crea tu cuenta.

Guarda una copia de `.env`: sin su `SECRET_KEY` no se pueden leer las claves de
API guardadas.

- **Otro puerto:** pon `PORT=8080` en `.env` y repite `docker compose up -d`.
- **HTTPS:** se activa en Ajustes › Seguridad › HTTPS. Si eliges un puerto
  distinto del 5443, ponlo también en `.env` como `CADDY_HTTPS_PORT` y repite
  `docker compose up -d`.

## Actualizar

Haz antes una copia de seguridad desde Ajustes. Descarga el `.tar.gz` de la
versión nueva en la carpeta que contiene a esta y descomprímelo encima:

```sh
tar -xzf porfoliomanager-docker-<versión>.tar.gz
cd porfoliomanager
docker compose up -d --wait
```

Tus datos (`data/`, `logs/`, `API/`) y tu `.env` no van en el paquete, así que no
se tocan. `config.ini` sí se reemplaza: pon tus ajustes en `.env`.

El botón «Actualizar» de Ajustes y `docker-update.sh` son para la instalación
con `git clone`; con este paquete se actualiza como se explica aquí.

## Volver atrás

Descomprime encima el paquete de la versión anterior y repite
`docker compose up -d --wait`. Si el CHANGELOG dice que la versión nueva sube el
esquema de la base de datos, restaura además la copia
`data/backups/auto/<portfolio>_pre-esquema-*.db`.
