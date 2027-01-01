# Publicar Barberia System en un servidor

Cómo dejar el sistema funcionando en internet con HTTPS y copias de seguridad
automáticas. Todo vive en [`infra/servidor/`](../infra/servidor/).

Lo que levanta:

| Servicio | Qué es |
|---|---|
| `caddy` | La puerta de entrada. Saca y renueva solo el certificado HTTPS (Let's Encrypt). Es lo único con puertos abiertos (80 y 443) |
| `crm` | El panel, la página de reservas y la API |
| `nea` | La IA de WhatsApp |
| `postgres` | La base de datos (panel e IA) |
| `copias` | Las copias de seguridad de cada noche |

La base, el panel y la IA se hablan por una red interna: desde internet solo se
llega a Caddy.

## Lo que hace falta

- **Un servidor Linux** (VPS) con Ubuntu 24.04 o Debian 12. Alcanza con 2 GB de
  RAM, 1 o 2 núcleos y 40 GB de disco, por ejemplo Hetzner, DigitalOcean,
  Vultr o Contabo. Unos USD 5 a 10 por mes.
- **Un dominio o subdominio**, por ejemplo `turnos.tubarberia.com`.
- Unos 30 minutos.

## Paso a paso

### 1. El dominio

En el panel donde compraste el dominio, creá un registro **A** que apunte a la
IP del servidor:

| Tipo | Nombre | Valor |
|---|---|---|
| A | `turnos` | la IP del servidor |

Puede tardar unos minutos en propagarse. Para comprobarlo: `ping turnos.tubarberia.com`
tiene que responder desde esa IP.

### 2. Preparar el servidor

Entrá por SSH y corré:

```bash
# Docker
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # después salí y volvé a entrar

# Cortafuegos: solo SSH y web
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443
sudo ufw enable
```

### 3. Bajar el sistema y configurarlo

```bash
git clone https://github.com/Pacheflow/barberia-sistema.git
cd barberia-sistema/infra/servidor
./generar-env.sh turnos.tubarberia.com tu-correo@ejemplo.com
```

`generar-env.sh` crea el archivo `.env` con contraseñas y claves nuevas. **Guardá
una copia de ese `.env` fuera del servidor**, por ejemplo en un gestor de
contraseñas. Si se pierde `ENCRYPTION_KEY`, los datos cifrados (el token de
WhatsApp, la llave de la IA) no se pueden leer más, ni siquiera desde una copia
de seguridad.

El segundo dato (el correo) es quién ve la pantalla Plataforma de planes y
negocios. Es opcional.

### 4. Arrancar

```bash
docker compose up -d --build
```

La primera vez tarda unos minutos: arma las imágenes, aplica las migraciones de
la base y Caddy pide el certificado. Para ver cómo va:

```bash
docker compose ps          # todos tienen que decir "healthy" o "running"
docker compose logs -f caddy
```

### 5. Crear la cuenta del dueño, enseguida

Entrá a `https://turnos.tubarberia.com/register` y creá la cuenta del dueño.
**Hacelo apenas arranca**: la primera cuenta que se registra se queda con el
negocio, y después el registro se cierra solo. Las demás cuentas se crean desde
Configuración › Usuarios.

### 6. Comprobar

- `https://turnos.tubarberia.com` abre con el candado.
- `http://turnos.tubarberia.com` redirige a `https://`.
- `https://turnos.tubarberia.com/api/health` responde `ok`.
- `./copia-ahora.sh` hace una copia y la lista.

## Copias de seguridad

Cada noche a las **03:00 de Paraguay** el servicio `copias` guarda dos archivos
en `infra/servidor/respaldos/`:

- `barberia-AAAAMMDD-HHMM.dump`: la base de datos entera, del panel y de la IA;
- `archivos-AAAAMMDD-HHMM.tar.gz`: las fotos, los adjuntos y el logo.

La marca de tiempo va en hora UTC. Se guardan **14 días** (`COPIAS_DIAS` en
`.env`) y las más viejas se borran solas. Antes de dar una copia por buena se
comprueba que se pueda leer.

| Para… | Comando |
|---|---|
| Hacer una copia ahora (por ejemplo, antes de actualizar) | `./copia-ahora.sh antes-de-actualizar` |
| Ver las copias que hay | `./restaurar.sh` |
| Volver a la última | `./restaurar.sh ultima` |
| Volver a una en particular | `./restaurar.sh 20261223-0600` |

`restaurar.sh` pide escribir `RESTAURAR` para seguir. Después para el panel y
la IA, guarda una copia de cómo estaba todo («antes-de-restaurar»), reemplaza
la base y los archivos, y vuelve a arrancar. Si te equivocaste de copia, podés
volver a la «antes-de-restaurar».

### Una copia fuera del servidor

Las copias están en el mismo servidor. Si el servidor se pierde, se pierden con
él. Conviene bajar la carpeta `respaldos/` de vez en cuando a otro lado, por
ejemplo desde tu computadora:

```bash
scp -r usuario@IP-del-servidor:barberia-sistema/infra/servidor/respaldos ./copias-barberia
```

También se puede automatizar con `rclone` hacia Google Drive, Backblaze u otro
almacenamiento: se agrega cuando se decida dónde.

### Mudarse a otro servidor

1. En el servidor nuevo, pasos 1 a 3, pero **copiando el `.env` del viejo** en
   lugar de generar uno nuevo (las claves tienen que ser las mismas).
2. Copiá la última copia (los dos archivos) a `infra/servidor/respaldos/`.
3. `docker compose up -d --build` y después `./restaurar.sh ultima`.
4. Cambiá el registro A del dominio a la IP nueva.

## Actualizar a una versión nueva

```bash
cd barberia-sistema/infra/servidor
./copia-ahora.sh antes-de-actualizar
git pull
SOURCE_COMMIT=$(git rev-parse --short HEAD) docker compose up -d --build
```

Las migraciones de la base se aplican solas al arrancar el panel. Si algo sale
mal: `git checkout <versión anterior>`, `docker compose up -d --build` y
`./restaurar.sh <marca de antes-de-actualizar>`.

## Si algo no anda

| Qué pasa | Qué mirar |
|---|---|
| El navegador dice que el certificado no es válido | `docker compose logs caddy`. Casi siempre el registro A todavía no apunta al servidor, o el puerto 80 está cerrado (Let's Encrypt lo necesita) |
| No deja entrar: «origen no permitido» | `DOMAIN` en `.env` tiene que ser exactamente el dominio con el que entrás |
| Un servicio no arranca | `docker compose ps` y `docker compose logs <servicio>` |
| No se hacen las copias | `docker compose logs copias` |

## Probarlo en la computadora

Se puede levantar todo igual en una computadora con Docker, con un certificado
interno de Caddy (el navegador avisa que no es de confianza: es normal). En el
`.env`:

```bash
DOMAIN=localhost
HTTP_PORT=8088
HTTPS_PORT=8448
APP_BASE_URL=https://localhost:8448
```

y entrar por `https://localhost:8448`.

## Lo que queda para después

- **La prueba con WhatsApp real (Fase 6B).** Con el dominio ya publicado, el
  webhook de Meta va a `https://turnos.tubarberia.com/api/webhooks/wa/<META_WEBHOOK_VERIFY_TOKEN>`
  y `META_APP_SECRET` se carga en `.env`. Ver
  [barberia-whatsapp-meta.md](barberia-whatsapp-meta.md).
- **La copia automática fuera del servidor**, cuando se elija dónde guardarla.
