# crm — panel web

Agenda por profesional, clientes, atenciones y cobros, Inicio con indicadores, bandeja de WhatsApp, configuración y equipo con roles (Dueño, Admin, Recepción, Profesional).

Stack: Next.js 15 (App Router), React 19, TypeScript estricto, Tailwind con tokens, Drizzle + PostgreSQL, Better Auth.

## Comandos

```sh
pnpm install --frozen-lockfile
pnpm init-env       # crea .env con secretos propios
pnpm dev            # desarrollo
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm start
pnpm doctor         # revisa el entorno
```

## Variables clave

- `BARBERIA_CATALOGO=on`: enciende el modo agendamiento (agenda, profesionales, servicios, horarios). Sin ella, la agenda no existe.
- `BARBERIA_AGENT=on`: Nea puede operar la agenda por WhatsApp.
- El resto está documentado en [`.env.example`](.env.example).

## Dónde está cada cosa

- `src/server/barberia/`: la lógica de la agenda (reservas, disponibilidad, bloqueos, horarios, atenciones, cobros).
- `src/lib/auth/permisos.ts`: qué puede hacer cada rol.
- `src/app/api/bot/barberia/v1/`: el contrato con Nea.
- `drizzle/`: migraciones (nunca editar una existente; siempre una nueva).
- `scripts/e2e-barberia-*.mjs`: pruebas de punta a punta.

Reglas de diseño y código: [AGENTS.md](AGENTS.md).
