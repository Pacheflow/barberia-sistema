#!/bin/sh
# Vuelve la base de datos y los archivos a una copia. El panel y la IA tienen
# que estar parados (lo hace ../restaurar.sh). Antes de tocar nada guarda una
# copia de cómo está todo ahora («antes-de-restaurar»), por si hay que volver.
#
# Uso: restaurar.sh AAAAMMDD-HHMM[-motivo] | ultima
set -eu
pedido="${1:?Decí qué copia: AAAAMMDD-HHMM o ultima}"
if [ "$pedido" = "ultima" ]; then
  db="$(ls -1 /copias/barberia-*.dump 2>/dev/null | grep -v -- '-antes-de-restaurar' | sort | tail -n 1 || true)"
else
  db="/copias/barberia-$pedido.dump"
fi
[ -n "$db" ] && [ -f "$db" ] || { echo "[copias] no encuentro la copia «$pedido». Las que hay:" >&2; ls -1 /copias >&2; exit 1; }
marca="${db#/copias/barberia-}"; marca="${marca%.dump}"
arch="/copias/archivos-$marca.tar.gz"

pg_restore --list "$db" > /dev/null || { echo "[copias] la copia $db está dañada: no se toca nada" >&2; exit 1; }

echo "[copias] primero, una copia de cómo está ahora"
/bin/sh /scripts/respaldo.sh antes-de-restaurar

echo "[copias] restaurando la base desde $(basename "$db")"
psql -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists barberia with (force)" -c "create database barberia"
pg_restore --no-owner --exit-on-error --dbname=barberia "$db"

if [ -f "$arch" ] && [ -d /datos-crm ]; then
  echo "[copias] restaurando los archivos desde $(basename "$arch")"
  find /datos-crm -mindepth 1 -delete
  tar -xzf "$arch" -C /datos-crm
fi
echo "[copias] listo: todo quedó como en la copia $marca"
