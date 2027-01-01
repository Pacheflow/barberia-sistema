#!/usr/bin/env bash
# Crea el archivo .env de esta carpeta con secretos nuevos, para un servidor.
#
# Uso: ./generar-env.sh turnos.tubarberia.com [correo-del-superadmin]
#
# No pisa un .env que ya existe: perder ENCRYPTION_KEY deja ilegibles los
# datos cifrados (tokens de WhatsApp, llaves de IA) y cambiar
# POSTGRES_PASSWORD desconecta la base. Guardá una copia del .env en un lugar
# seguro fuera del servidor (un gestor de contraseñas).
set -euo pipefail
cd "$(dirname "$0")"
dominio="${1:?Falta el dominio, p. ej. ./generar-env.sh turnos.tubarberia.com}"
[ -e .env ] && { echo ".env ya existe: no lo piso. Si de verdad querés uno nuevo, movelo antes."; exit 1; }
command -v openssl > /dev/null || { echo "Falta openssl (sudo apt install openssl)."; exit 1; }

hex() { openssl rand -hex "$1"; }
umask 077
cat > .env << EOF
# Generado el $(date -u '+%Y-%m-%d %H:%M') UTC por generar-env.sh. Secretos: no compartir ni subir a git.
DOMAIN=$dominio
POSTGRES_PASSWORD=$(hex 24)
BETTER_AUTH_SECRET=$(hex 32)
ENCRYPTION_KEY=$(openssl rand -base64 32)
META_WEBHOOK_VERIFY_TOKEN=$(hex 16)
BOT_API_KEY=$(hex 24)

# Correos que ven la pantalla Plataforma (planes y negocios), separados por coma.
SUPERADMIN_EMAILS=${2:-}

# Para la prueba con WhatsApp real (Fase 6B): el App Secret de la app de Meta.
# META_APP_SECRET=

# Copias de seguridad: cuántos días se guardan y en qué carpeta del servidor.
# COPIAS_DIAS=14
# COPIAS_DIR=./respaldos
EOF
echo "Listo: .env creado para https://$dominio (solo lo puede leer tu usuario)."
echo "Guardá una copia de este archivo en un lugar seguro fuera del servidor."
