#!/usr/bin/env bash
# Hace una copia de seguridad en el momento (además de la automática de cada
# noche). Útil antes de actualizar el sistema.
#
# Uso: ./copia-ahora.sh [motivo]     (p. ej. ./copia-ahora.sh antes-de-actualizar)
set -euo pipefail
cd "$(dirname "$0")"
# En Git Bash (Windows), que no convierta /bin/sh en una ruta de Windows. En Linux no hace nada.
export MSYS_NO_PATHCONV=1
docker compose exec -T copias /bin/sh /scripts/respaldo.sh "${1:-manual}"
echo
echo "Copias guardadas:"
docker compose exec -T copias sh -c 'ls -lh /copias | tail -n +2'
