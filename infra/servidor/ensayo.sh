#!/usr/bin/env bash
# Prueba con WhatsApp real (Fase 6B) desde esta PC: el sistema completo en
# Docker y un túnel gratis de Cloudflare que deja pasar solo el webhook.
#
#   ./ensayo.sh arrancar    # crea .env si falta, abre el túnel y levanta todo
#   ./ensayo.sh estado      # servicios y direcciones
#   ./ensayo.sh registros   # mirar lo que pasa (Ctrl+C para salir)
#   ./ensayo.sh parar       # apaga todo y cierra el túnel (los datos quedan)
#   ./ensayo.sh borrar      # apaga y BORRA los datos de la prueba
#
# Guía: docs/prueba-whatsapp-real.md
set -euo pipefail
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1
umask 077

dc() { docker compose -f docker-compose.yml -f docker-compose.ensayo.yml "$@"; }

# Cambia (o agrega) una línea CLAVE=valor del .env.
fijar() {
  local tmp
  tmp=$(mktemp ./.env.XXXXXX)
  grep -v "^$1=" .env > "$tmp" || true
  echo "$1=$2" >> "$tmp"
  mv "$tmp" .env
}

valor() { grep "^$1=" .env 2> /dev/null | tail -1 | cut -d= -f2- || true; }

direcciones() {
  local url
  url=$(valor TUNEL_URL)
  echo
  echo "Panel (solo en esta PC):  https://localhost:8448"
  echo "Webhook para Meta:        $url/api/webhooks/wa/<META_WEBHOOK_VERIFY_TOKEN del .env>"
  echo "                          (el panel lo muestra entero en Ajustes → WhatsApp)"
}

case "${1:-}" in
  arrancar)
    if [ ! -e .env ]; then
      ./generar-env.sh localhost
      {
        echo
        echo "# Prueba desde esta PC: puertos solo locales."
        echo "HTTP_PORT=127.0.0.1:8088"
        echo "HTTPS_PORT=127.0.0.1:8448"
        echo "APP_BASE_URL=https://localhost:8448"
        echo "# La IA contesta SOLO a estos números (el tuyo, con 595, sin + ni espacios)."
        echo "# ALLOWED_WA_IDS="
      } >> .env
    fi
    [ "$(valor DOMAIN)" = localhost ] || { echo "Este .env es de un servidor (DOMAIN no es localhost): no lo uso para la prueba."; exit 1; }
    [ -n "$(valor ALLOWED_WA_IDS)" ] || echo "Aviso: ALLOWED_WA_IDS está vacío en .env; antes de escribir por WhatsApp poné tu número ahí y volvé a correr arrancar."

    SOURCE_COMMIT=$(git rev-parse --short HEAD 2> /dev/null || true) dc up -d --build --wait
    # Caddy no relee su archivo solo: que tome las reglas del túnel vigentes.
    dc exec -T caddy caddy reload --config /etc/caddy/Caddyfile > /dev/null

    # La dirección que tiene el túnel AHORA (la última que anunció). Si cambió,
    # el panel la necesita para mostrar y registrar el webhook.
    url=""
    for _ in $(seq 1 60); do
      url=$(dc logs tunel 2> /dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)
      [ -n "$url" ] && break
      sleep 1
    done
    [ -n "$url" ] || { echo "El túnel no dio una dirección. Mirá: ./ensayo.sh registros"; exit 1; }
    if [ "$url" != "$(valor TUNEL_URL)" ]; then
      fijar TUNEL_URL "$url"
      dc up -d --wait crm
      echo "Dirección nueva del túnel: si Meta ya estaba conectado, actualizala allá (Webhook → Editar)."
    fi
    direcciones
    ;;
  estado)
    dc ps
    direcciones
    ;;
  registros)
    dc logs -f --tail 100 crm nea tunel
    ;;
  parar)
    dc down
    echo "Apagado. El túnel quedó cerrado; los datos de la prueba se conservan."
    ;;
  borrar)
    if [ "${CONFIRMAR:-}" != si ]; then
      printf 'Esto borra la base y los archivos de la prueba. Escribí BORRAR para seguir: '
      read -r r
      [ "$r" = BORRAR ] || { echo "Cancelado."; exit 1; }
    fi
    dc down -v
    echo "Borrado. El .env sigue (con las claves de Meta que hayas cargado): borralo a mano si ya no lo usás."
    ;;
  *)
    sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
