#!/usr/bin/env bash
# Vuelve todo (base de datos y archivos) a una copia de seguridad.
#
#   ./restaurar.sh                 lista las copias que hay
#   ./restaurar.sh ultima          vuelve a la más reciente
#   ./restaurar.sh 20261223-0600   vuelve a esa
#
# Para el panel y la IA mientras restaura, y guarda antes una copia de cómo
# estaba todo («antes-de-restaurar»), por si hay que deshacer.
set -euo pipefail
cd "$(dirname "$0")"
# En Git Bash (Windows), que no convierta /bin/sh en una ruta de Windows. En Linux no hace nada.
export MSYS_NO_PATHCONV=1

if [ $# -eq 0 ]; then
  echo "Copias que hay (la marca es AAAAMMDD-HHMM, en hora UTC):"
  docker compose exec -T copias sh -c 'ls -1 /copias | grep "^barberia-" | sed "s/^barberia-//; s/\.dump$//"'
  echo
  echo "Para restaurar una: ./restaurar.sh <marca>   o   ./restaurar.sh ultima"
  exit 0
fi

if [ "${CONFIRMAR:-}" != "si" ]; then
  echo "Esto reemplaza TODOS los datos actuales por los de la copia «$1»."
  echo "(Antes se guarda una copia de cómo está todo ahora.)"
  read -r -p "Escribí RESTAURAR para seguir: " r
  [ "$r" = "RESTAURAR" ] || { echo "Cancelado: no se tocó nada."; exit 1; }
fi

echo "Parando el panel y la IA…"
docker compose stop caddy nea crm
trap 'echo "Volviendo a arrancar…"; docker compose start crm nea caddy' EXIT
docker compose exec -T copias /bin/sh /scripts/restaurar.sh "$1"
