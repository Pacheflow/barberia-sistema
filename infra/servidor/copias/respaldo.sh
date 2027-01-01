#!/bin/sh
# Una copia de seguridad: la base de datos entera (panel e IA) y los archivos
# del panel (fotos, adjuntos, logo). Deja dos archivos con la misma marca:
#   barberia-AAAAMMDD-HHMM[-motivo].dump     (pg_dump, formato propio)
#   archivos-AAAAMMDD-HHMM[-motivo].tar.gz
# Se escriben con otro nombre y se renombran al final: una copia a medias
# nunca queda con el nombre bueno. Después borra las de más de COPIAS_DIAS días.
#
# Uso: respaldo.sh [motivo]     (motivo: letras y guiones, p. ej. antes-de-restaurar)
set -eu
motivo="${1:-}"
case "$motivo" in *[!a-z0-9-]*) echo "[copias] motivo inválido: $motivo" >&2; exit 2 ;; esac
marca="$(date -u +%Y%m%d-%H%M)${motivo:+-$motivo}"
db="/copias/barberia-$marca.dump"
arch="/copias/archivos-$marca.tar.gz"

echo "[copias] $(date -u '+%Y-%m-%d %H:%M') UTC: empieza la copia $marca"
pg_dump --format=custom --compress=6 --no-owner --file="$db.parcial"
# Que se pueda leer antes de darla por buena.
pg_restore --list "$db.parcial" > /dev/null
mv "$db.parcial" "$db"

if [ -d /datos-crm ]; then
  tar -czf "$arch.parcial" -C /datos-crm .
  mv "$arch.parcial" "$arch"
fi

dias="${COPIAS_DIAS:-14}"
find /copias -maxdepth 1 \( -name 'barberia-*.dump' -o -name 'archivos-*.tar.gz' \) -mtime +"$dias" -print -delete | sed 's/^/[copias] borrada por vieja: /'
rm -f /copias/*.parcial

# El tamaño del archivo (no los bloques de disco: en algunos discos montados du da 0).
tam() { [ -f "$1" ] && ls -lh "$1" | awk '{print $5}' || echo 0; }
echo "[copias] lista: $(tam "$db") de base de datos, $(tam "$arch") de archivos"
