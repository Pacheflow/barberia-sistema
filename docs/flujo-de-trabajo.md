# Flujo de trabajo: ramas, versiones y entornos

## Ramas

| Rama | Para qué | Sale de | Entra a |
|---|---|---|---|
| `main` | Lo estable: lo que se prueba y se usa | — | — |
| `develop` | Integración de las partes terminadas | `main` | `main` |
| `feature/<nombre>` | Una funcionalidad nueva (p. ej. `feature/parte-4-planes`) | `develop` | `develop` |
| `chore/<nombre>` | Mantenimiento o poda, sin funcionalidad nueva | `develop` | `develop` |
| `fix/<nombre>` | Arreglo de algo que falla en `main` | `main` | `main` y `develop` |

Nunca se hace commit directo en `main` ni en `develop`: todo entra por pull request.

## Antes de juntar una rama

1. `pnpm typecheck`, `pnpm lint` y `pnpm test` en verde (en `crm/`).
2. Los e2e de la barbería que toque el cambio, contra el entorno de desarrollo.
3. Aprobación del dueño del proyecto.

## Versiones

Cada vez que `develop` pasa a `main` se crea una etiqueta: `v0.3`, `v0.4`… Si una versión falla, se vuelve a la etiqueta anterior (`git checkout v0.3` o se redespliega esa imagen) y el arreglo sigue en una rama `fix/`.

## Entornos

| Entorno | Qué corre | Dónde | Base de datos |
|---|---|---|---|
| Producción local | `main` | `infra/` → http://localhost:3800 | propia (volumen `pg_data` de `infra`) |
| Desarrollo | la rama en curso | `crm/` con `pnpm dev` o `next start -p 3600` | la de QA, separada |

Las migraciones nuevas se prueban primero en desarrollo; recién cuando la versión pasa a `main` llegan a la base de producción.
