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

Después de levantar Supabase, copia `API_URL` y `PUBLISHABLE_KEY` de `npm run db:estado` a `.env.local` (como `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), junto con `NEXT_PUBLIC_APP_URL=http://localhost:3000`. El servidor usa también `SUPABASE_SECRET_KEY` (`SECRET_KEY` de `npm run db:estado`) para el límite de intentos de ingreso; nunca va al navegador. Las pruebas contra la base toman las claves de `supabase status`, y `npm run dev:local` también.

### Usuarios de prueba locales

`supabase/seed.sql` crea usuarios **ficticios** (dominio `.test`), uno por rol, más uno sin rol, uno con dos roles y uno desactivado; la tabla está al inicio del archivo, con la contraseña de prueba local. También puedes entrar con enlace: el correo llega a Mailpit (`http://127.0.0.1:54324`). Esa semilla es solo local: nunca la apliques en la nube. También crea la estructura ficticia de prueba: la cohorte Jóvenes creaTIvos 2026 (cerrada) y la 2027 (planeada), con sedes y grupos, y el alcance de cada usuario de prueba (por ejemplo, el administrador de programa administra Jóvenes creaTIvos). Y siete personas ficticias con sus inscripciones (documentos `10000000XX`, correos `@ejemplo.test`); la tabla está en el archivo.

## Ejecución local

```powershell
npm run db:iniciar
npm run dev
```

Atajo sin `.env.local`: `npm run dev:local` toma la URL y la clave publicable de Supabase local (`supabase status`) y arranca la app con ellas. Solo funciona contra Supabase local.

La app queda en http://localhost:3000. El superadministrador y el administrador de programa administran la estructura en `/estructura` (cohortes, sedes de cada cohorte y grupos); el superadministrador, además, los programas, sedes y aliados en `/estructura/catalogos`. Los usuarios y sus roles se administran en `/usuarios` (el superadministrador, todo; el administrador de programa, los roles de coordinación, monitoría y dirección de sus programas). En `/personas` se busca a alguien por documento, correo o celular, entre las personas inscritas en el alcance de cada rol; el superadministrador, el administrador de programa y el coordinador corrigen desde ahí el documento de una persona, con un motivo. En `/importar` el superadministrador y el administrador de programa cargan el Excel de participantes de una cohorte con el formato de la hoja «Plantilla importación» de la especificación: primero ven la vista previa (filas válidas, duplicadas y con error) y nada se guarda hasta confirmar. Son pantallas mínimas hasta que lleguen las aprobadas. Sin sesión, cualquier página lleva a `/ingresar`; al entrar, cada rol llega a su vista inicial (ver [`docs/decisiones/0004`](docs/decisiones/0004-autenticacion-y-roles.md)).

### Carga de los participantes del 2026 (solo Supabase local)

`scripts/importar-2026.ts` carga la hoja «Seguimiento» de la copia exportada del Google Sheets del 2026 con las mismas reglas de la importación (ruta y monitor de ciudad quedan vacíos para asignarlos después). Guarda el archivo **fuera del repositorio**. El script solo se conecta a Supabase local (se niega si `supabase status` no es localhost), descarta las columnas Usuario y Credencial sin leerlas e imprime solo conteos y números de fila. Por defecto simula; con `--aplicar` guarda las filas válidas, todo o nada. La cohorte tiene que estar abierta (en la semilla local, la 2026 está cerrada: reábrela antes en Estructura).

```powershell
npx tsx scripts/importar-2026.ts --archivo "C:
utauera-del-repo\copia-2026.xlsx" --programa "Jóvenes creaTIvos" --cohorte 2026
```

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

Los commits siguen [Conventional Commits](https://www.conventionalcommits.org/es/) y los valida un hook de `commit-msg` (husky + commitlint). En GitHub Actions cada pull request ejecuta lint, tipos, formato, pruebas, auditoría de dependencias, build y las pruebas de base de datos. Los trabajos se llaman `calidad`, `base-datos` y `validar-commits`; esos nombres son fijos porque la protección de `main` los exige por nombre.

## Conexión al proyecto de pruebas de Supabase

En el proyecto de pruebas de Supabase el acceso automático de la API a tablas nuevas está **desactivado** y RLS se activa **por defecto** (ver [`docs/decisiones/0002`](docs/decisiones/0002-supabase-grant-explicitos-y-rls-por-defecto.md)).

1. Inicia sesión en la CLI (abre el navegador): `npx supabase login`
2. Vincula el proyecto (el `project-ref` está en la URL del panel; pide la contraseña de la base, guárdala en el gestor de contraseñas): `npx supabase link --project-ref <project-ref>`
3. Revisa qué migraciones faltan: `npx supabase migration list`
4. Aplica las migraciones: `npx supabase db push`
5. Para que la app local use el proyecto de pruebas, en `.env.local` pon la URL del proyecto y su clave publicable (Project Settings > API Keys): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, y `NEXT_PUBLIC_APP_URL`. `SUPABASE_SECRET_KEY` (solo servidor), e `IP_CABECERA_CLIENTE` e `IP_PROXIES_CONFIABLES` según dónde se despliegue. **En producción `SUPABASE_SECRET_KEY` e `IP_CABECERA_CLIENTE` son obligatorias: sin ellas la app no arranca** (Vercel: `x-vercel-forwarded-for`; Nginx: `x-real-ip`; ver la decisión 0004).

### Configuración del panel (no viaja en las migraciones)

Detalle en [`docs/decisiones/0004`](docs/decisiones/0004-autenticacion-y-roles.md):

- **Auth Hook:** Authentication > Hooks > Customize Access Token (JWT) Claims → Postgres, función `privado.custom_access_token_hook`.
- **Sin registro abierto:** Authentication > Sign In / Providers → desactiva "Allow new users to sign up".
- **URLs:** Authentication > URL Configuration → Site URL con la URL de la app y `<URL>/auth/confirmar` en Redirect URLs.
- **Límites de Supabase Auth:** Authentication > Rate Limits → inicios de sesión y registros: **150** cada 5 minutos; verificaciones de enlaces y códigos: **150** cada 5 minutos; con SMTP propio, **100** correos por hora. El límite fino lo pone la app (por correo y por IP); estos solo deben ser altos para que nadie los agote. Lo hace quien administra el proyecto al vincular la nube (detalle en la decisión 0004).
- **SMTP propio antes del piloto:** el SMTP incluido en Supabase tiene límites de envío muy bajos y es solo para pruebas; sin SMTP propio los enlaces de ingreso dejan de llegar. Configura Authentication > Emails > SMTP Settings con un proveedor propio (por ejemplo, Brevo con el dominio `tocaunavida.org` ya autenticado). Las credenciales van al gestor de contraseñas, nunca al repositorio.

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
