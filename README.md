# Barberia System

Sistema de turnos para barberías (y después otros rubros): agenda por profesional, clientes, cobros, equipo con roles y WhatsApp con IA. Cada negocio maneja su agenda y sus clientes; los clientes reservan por WhatsApp (y más adelante por una página web).

Versión actual: **v0.3**, con las Partes 1 a 3 del plan (diseño Piedra, rendimiento, roles) sobre la base de agenda, reservas, atenciones y cobros.

## Qué hay en este repo

| Carpeta | Qué es |
|---|---|
| [`crm/`](crm/) | El panel web: agenda, clientes, cobros, Inicio, WhatsApp (bandeja), configuración y equipo. Next.js + PostgreSQL. |
| [`nea/`](nea/) | La IA que atiende por WhatsApp y opera la agenda con el contrato `barberia_agenda_v1`. Python + FastAPI. |
| [`infra/`](infra/) | Docker Compose del entorno «producción local» (panel + IA + base propia en el puerto 3800). |
| [`docs/`](docs/) | Estado del proyecto, decisiones, roles y accesos, [planes y módulos](docs/planes.md), contrato entre el panel y Nea. |
| [`scripts/qa/`](scripts/qa/) | Ayudantes de prueba (datos, capturas, mediciones, e2e en navegador). Sin credenciales. |

## Probar la versión estable (producción local)

Requisitos: Docker Desktop.

```sh
cd infra
cp .env.example .env        # completar los secretos (ver comentarios del archivo)
docker compose up -d --build
```

Abrir **http://localhost:3800** (no `127.0.0.1`: el login valida el origen). La primera cuenta que se crea es la del dueño. Después: Configuración → Barberos, Servicios y Horarios, y ya se puede reservar.

Esta instalación usa su propia base de datos (volumen `pg_data`): lo que se haga en desarrollo no la toca.

## Desarrollar

```sh
cd crm
corepack enable             # o: npx pnpm@11.5.0 …
pnpm install --frozen-lockfile
pnpm init-env               # genera crm/.env con secretos propios
pnpm dev
```

Antes de proponer un cambio: `pnpm typecheck`, `pnpm lint` y `pnpm test` (los tres en verde). Los e2e de la barbería están en `crm/scripts/e2e-barberia-*.mjs` y en [`scripts/qa/`](scripts/qa/LEEME.md).

Reglas del código (ver [`crm/AGENTS.md`](crm/AGENTS.md)): sin colores literales en la interfaz, sin modificador de opacidad sobre tokens `var(--x)`, y las migraciones de base de datos siempre nuevas (nunca editar una existente).

## Cómo se trabaja (ramas)

Ver [docs/flujo-de-trabajo.md](docs/flujo-de-trabajo.md). En corto:

- `main`: lo estable, lo que se prueba y se usa. Cada versión lleva una etiqueta (`v0.3`, `v0.4`…) para poder volver atrás.
- `develop`: donde se juntan las partes terminadas antes de pasar a `main`.
- `feature/…`, `fix/…`, `chore/…`: una rama por cambio, que sale de `develop` (los arreglos urgentes, de `main`).

## Qué se quitó del Vocero original

Este sistema nació del Vocero CRM y del agente Nea (ambos con licencia MIT, de Kevin Belier; ver `crm/LICENSE` y `nea/LICENSE`). Para la v0.3 se podó lo que no se usa: Instagram, Messenger, TikTok y Zernio; la API de Conversiones de Meta y la pantalla Anuncios; la agenda vieja con Google Calendar y Zoom; el Embudo (Pipeline), Resultados y la guía de inicio. La nota de «llegó por tal anuncio» de WhatsApp se conserva. Las tablas viejas siguen en la base (vacías e inertes) porque las migraciones no se reescriben.

El historial anterior está en los repos `barberia-vocero` y `barberia-nea`.
