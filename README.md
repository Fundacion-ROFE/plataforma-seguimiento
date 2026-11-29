# Plataforma de Seguimiento · Fundación ROFÉ

App web en tiempo real que reemplaza el Google Sheets de seguimiento de participantes de **Jóvenes creaTIvos** y **JC ON**. Monolito modular en Next.js conectado a Supabase.

- Alcance, roles, requerimientos, historias, modelo de datos y fases: [`docs/plan.md`](docs/plan.md) y [`docs/Especificacion_Plataforma_Seguimiento.xlsx`](docs/Especificacion_Plataforma_Seguimiento.xlsx).
- Reglas del proyecto (para personas y para Claude Code): [`CLAUDE.md`](CLAUDE.md).
- Decisiones de arquitectura: [`docs/decisiones/`](docs/decisiones/). Cambios: [`CHANGELOG.md`](CHANGELOG.md).
- Utilidades que se reutilizan de otros proyectos: [`docs/reutilizacion.md`](docs/reutilizacion.md).

## Requisitos

- Node.js 22 (LTS). Hay un `.nvmrc`; `package.json` exige `>=22 <23`.
- Git.
- Docker Desktop abierto (para Supabase local). Supabase local necesita unos **10 GB libres** en disco para las imágenes.
- La CLI de Supabase **no se instala aparte**: es una dependencia de desarrollo del proyecto y se usa con `npx supabase` o con los scripts `db:*`.

## Instalación

```powershell
git clone https://github.com/Fundacion-ROFE/plataforma-seguimiento.git
cd plataforma-seguimiento
npm ci
Copy-Item .env.example .env.local
```

## Supabase local

| Acción              | Comando                | Qué hace                                                                   |
| ------------------- | ---------------------- | -------------------------------------------------------------------------- |
| Levantar            | `npm run db:iniciar`   | `supabase start` sin los servicios que aún no se usan (ver abajo)          |
| Ver estado y claves | `npm run db:estado`    | URLs y claves locales (`API_URL`, `PUBLISHABLE_KEY`, `SECRET_KEY`, Studio) |
| Detener             | `npm run db:detener`   | `supabase stop`; los datos locales se conservan para el próximo inicio     |
| Reconstruir         | `npm run db:reiniciar` | `supabase db reset`: borra la base local, aplica migraciones y `seed.sql`  |
| Probar la base      | `npm run db:probar`    | `supabase test db`: pruebas pgTAP de `supabase/tests/` (RLS, GRANT)        |
| Generar tipos       | `npm run db:tipos`     | Tipos TypeScript del esquema en `src/shared/tipos/base-datos.ts`           |

`db:iniciar` ejecuta:

```powershell
npx supabase start -x edge-runtime,logflare,vector,imgproxy,storage-api
```

Se excluyen para ahorrar disco y memoria: `edge-runtime` (Edge Functions), `logflare` y `vector` (registros y analítica), `imgproxy` y `storage-api` (almacenamiento de archivos). Siguen activos la base (Postgres 17), Auth, API REST, Realtime, Studio, Mailpit (correos de prueba de Auth), Kong y Supavisor. Cuando una historia necesite archivos (evidencias, formularios con adjuntos) se quita `storage-api` e `imgproxy` de la lista. Nota: aunque se excluya, la CLI descarga la imagen de `storage-api` la primera vez porque la usa para preparar el esquema inicial.

Para detener **todo** y borrar también los datos locales: `npx supabase stop --no-backup`.

Direcciones locales: API `http://127.0.0.1:54321`, Studio `http://127.0.0.1:54323`, Mailpit `http://127.0.0.1:54324`, Postgres `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.

Después de levantar Supabase, copia `API_URL`, `PUBLISHABLE_KEY` y `SECRET_KEY` de `npm run db:estado` a `.env.local`.

## Ejecución local

```powershell
npm run db:iniciar
npm run dev
```

La app queda en http://localhost:3000.

## Calidad y pruebas

| Comando             | Qué hace                                                |
| ------------------- | ------------------------------------------------------- |
| `npm run lint`      | ESLint, incluidos los límites entre módulos             |
| `npm run typecheck` | TypeScript estricto sin emitir                          |
| `npm run format`    | Prettier (`format:check` solo verifica)                 |
| `npm test`          | Vitest: unitarias y de arquitectura                     |
| `npm run test:db`   | Vitest contra Supabase local (`*.db.test.ts`), en serie |
| `npm run db:probar` | pgTAP contra Supabase local                             |
| `npm run build`     | Build de producción de Next.js                          |

Los commits siguen [Conventional Commits](https://www.conventionalcommits.org/es/) y los valida un hook de `commit-msg` (husky + commitlint). En GitHub Actions cada pull request ejecuta lint, tipos, formato, pruebas, auditoría de dependencias, build y las pruebas de base de datos.

## Conexión al proyecto de pruebas de Supabase

En el proyecto de pruebas de Supabase el acceso automático de la API a tablas nuevas está **desactivado** y RLS se activa **por defecto** (ver [`docs/decisiones/0002`](docs/decisiones/0002-supabase-grant-explicitos-y-rls-por-defecto.md)).

1. Inicia sesión en la CLI (abre el navegador): `npx supabase login`
2. Vincula el proyecto (el `project-ref` está en la URL del panel; pide la contraseña de la base, guárdala en el gestor de contraseñas): `npx supabase link --project-ref <project-ref>`
3. Revisa qué migraciones faltan: `npx supabase migration list`
4. Aplica las migraciones: `npx supabase db push`
5. Para que la app local use el proyecto de pruebas, en `.env.local` pon la URL del proyecto y sus claves (Project Settings > API Keys): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.

Nunca cambies el esquema desde el panel: todo cambio va en una migración de `supabase/migrations/`.

## Estructura

```
src/app/                rutas de Next.js (solo orquestan)
src/modules/<modulo>/   domain · application · infrastructure · ui · index.ts
src/shared/             utilidades, UI base, validación, configuración, tipos
supabase/               config.jsonc, migrations/, tests/ (pgTAP), seed.sql
docs/                   plan, especificación, reutilización, decisiones/
tests/                  pruebas transversales (arquitectura)
.claude/                agentes, comandos y permisos de Claude Code
```

## Problemas frecuentes (Windows)

- **`supabase start` falla o Docker no responde:** abre Docker Desktop y espera a que diga "Engine running". Comprueba con `docker info`.
- **Disco lleno:** las imágenes de Supabase ocupan varios GB. Si Docker se detiene por falta de espacio, libera espacio y reinicia Docker Desktop. `docker system df` muestra cuánto ocupa Docker.
- **Puertos ocupados (54321–54324):** otro proyecto de Supabase está corriendo; detenlo con `npx supabase stop` en su carpeta.
- **ESLint tarda en la primera pasada:** carga los plugins (puede tardar casi un minuto); las siguientes son más rápidas.

## Licencia

Código propiedad de la Fundación ROFÉ. Todos los derechos reservados.
