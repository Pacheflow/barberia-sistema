#!/bin/sh
# Arranca el reloj de las copias: una por noche, a las 03:00 de Paraguay
# (06:00 UTC; Paraguay está en UTC-3 todo el año desde 2024).
set -eu
mkdir -p /copias /etc/crontabs
echo "0 6 * * * /bin/sh /scripts/respaldo.sh > /proc/1/fd/1 2>&1" > /etc/crontabs/root
echo "[copias] listo: copia diaria a las 03:00 (Paraguay), se guardan ${COPIAS_DIAS:-14} días en la carpeta de copias"
exec crond -f -l 8 -c /etc/crontabs
