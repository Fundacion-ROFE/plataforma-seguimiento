@AGENTS.md

# Plataforma de Seguimiento · Fundación ROFÉ

App web que reemplaza el Google Sheets de seguimiento de Jóvenes creaTIvos y JC ON. El alcance, roles, requerimientos (RF/RNF), historias (HU), modelo de datos y fases están en `docs/plan.md` y `docs/Especificacion_Plataforma_Seguimiento.xlsx`. Esos documentos son la versión aprobada: trabaja siempre sobre ellos y, si algo no es claro, pregunta antes de suponer.

Responde siempre en español. Código, comentarios, mensajes de commit y documentación en español.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript estricto + Tailwind CSS 4.
- Supabase: PostgreSQL con JSONB, Auth, Realtime. Desarrollo en Supabase local (Docker); pruebas en un proyecto de Supabase de pruebas.
- Zod (validación compartida cliente/servidor/webhooks), TanStack Table y TanStack Query, Recharts, ExcelJS. Se instalan en la historia que los necesite.
- Pruebas: Vitest (unitarias y de permisos contra Supabase local), pgTAP (`supabase/tests`), Playwright más adelante.
- Next 16 cambia APIs: `middleware.ts` ahora es `proxy.ts`; `cookies()`, `headers()` y `params` son asíncronos. Antes de usar una API de Next, lee la guía en `node_modules/next/dist/docs/`. Para cualquier librería, consulta la documentación actual (Context7) en vez de confiar en la memoria.

## Estructura

```
src/
  app/                 rutas de Next.js: solo orquestan, sin lógica de negocio
  modules/<modulo>/    monolito modular; cada módulo aislado
    domain/            entidades, objetos de valor y reglas puras (sin Supabase, React ni Next)
    application/       casos de uso y puertos (interfaces)
    infrastructure/    implementación de puertos: acceso a Supabase
    ui/                componentes React del módulo
    index.ts           API pública: lo ÚNICO que otros módulos y src/app pueden importar
  shared/              utilidades, UI base, validación, configuración, tipos, clientes de Supabase
supabase/
  migrations/          TODO cambio de base de datos
  tests/               pruebas pgTAP (RLS, GRANT, funciones)
  seed.sql             datos de prueba ficticios
docs/                  plan, especificación, reutilizacion.md, decisiones/ (ADR)
tests/                 pruebas transversales (arquitectura, integración)
```

Módulos: personas, estructura, acceso, cursos, seguimiento, asistencia, comentarios, novedades, estados, casos, eventos, integraciones, formularios, proyecto-final, reportes, comunicaciones. `ejemplo` es la plantilla de capas (ver `src/modules/ejemplo/README.md`).

Reglas de importación (forzadas por ESLint con `eslint-plugin-boundaries`, ver `docs/decisiones/0001`):

- Desde otro módulo o desde `src/app`, solo `@/modules/<modulo>` (su `index.ts`).
- domain → shared. application → domain. infrastructure → domain, application. ui → domain, application. Nadie importa ui ni infrastructure de otro módulo.
- `@supabase/*` solo en `src/modules/*/infrastructure` y `src/shared/supabase`.
- Las pantallas y los webhooks nunca escriben directo en la base: siempre pasan por los casos de uso del módulo.

## Convenciones de nombres

- Archivos y carpetas: kebab-case en español (`registrar-persona.ts`). Componentes React: PascalCase en el código (`EtiquetaChip`), archivo en kebab-case.
- Funciones y variables: camelCase en español (`normalizarDocumento`). Tipos e interfaces: PascalCase (`RepositorioPersonas`).
- Base de datos: tablas y columnas en snake_case en español; tablas en plural (`personas`, `roles_asignados`); llaves foráneas `<entidad>_id`.
- Migraciones: `supabase/migrations/AAAAMMDDHHMMSS_descripcion_corta.sql` (créalas con `npx supabase migration new descripcion_corta`).
- Pruebas: `*.test.ts` junto al código o en `tests/`; las que usan Supabase local, `*.db.test.ts`.
- Ramas: `historia/HU-XX-descripcion-corta` (o `tarea/descripcion-corta` para trabajo que no es una historia).
- Commits: Conventional Commits en español (`feat(personas): normalizar documento al guardar`). Tipos: feat, fix, refactor, test, docs, chore, ci, perf, build.

## Forma de trabajo (obligatoria)

1. **Una historia por rama.** Cada sesión atiende una sola historia de usuario o tarea, en su propia rama creada desde `main`. Usa `/nueva-historia HU-XX`.
2. **Plan antes de programar.** Presenta un plan corto (migraciones, casos de uso, políticas RLS, pruebas) y espera la aprobación antes de escribir código.
3. **Una historia se cierra** solo si cumple sus criterios de aceptación de `docs/plan.md` y pasan todas las pruebas. Antes de cerrarla recorre la lista de verificación de abajo (usa `/cerrar-historia`).
4. No hagas push, no abras PR ni despliegues sin confirmación explícita.
5. Reutiliza antes de crear: revisa `docs/reutilizacion.md` (utilidades probadas de validation-jc, convocatoria-jc y proyecto-final-jc). Esos proyectos se leen, nunca se modifican.
6. No cambiar los nombres de los trabajos del CI sin avisar, porque la protección de main los exige por nombre (`calidad`, `base-datos` y `validar-commits` en `.github/workflows/ci.yml`).

## Base de datos y permisos

- **Todo cambio de base de datos va en una migración** versionada en `supabase/migrations/`. Nunca cambies el esquema desde el panel de Supabase. Verifica siempre con `npm run db:reiniciar` que todo se construye desde cero.
- **En el proyecto de Supabase el acceso automático de la API a tablas nuevas está desactivado y RLS se activa por defecto.** Por eso, **cada migración que cree una tabla debe incluir sus `GRANT` explícitos para `authenticated`** (y para `anon` solo si es estrictamente necesario, justificándolo en la migración) **y sus políticas RLS.** Sin GRANT la tabla no es accesible por la API; sin políticas, RLS niega todo. Antes de los GRANT, cada migración hace `revoke all on <tabla> from anon, authenticated, service_role`: Supabase concede por defecto TRUNCATE, REFERENCES, TRIGGER y MAINTAIN en las tablas nuevas de `public` aunque la API no las exponga. En local esto se reproduce con `"auto_expose_new_tables": false` en `supabase/config.jsonc` y la migración `seguridad_base` (ver `docs/decisiones/0002`).
- Los permisos se validan en la base de datos con RLS, no solo en la interfaz. Los roles viven en tablas propias (usuarios, roles_asignados) con alcance por programa, cohorte y sede; Supabase Auth solo identifica.
- Cada tabla nueva lleva pruebas de permisos por rol (pgTAP en `supabase/tests/` o `*.db.test.ts` contra Supabase local).
- **Patrón obligatorio en políticas RLS:** las funciones de apoyo (esquema `privado`) y `auth.uid()` se llaman **siempre envueltas en `select`**, por ejemplo `(select privado.es_superadministrador())`, `(select privado.roles_vigentes())` y `(select auth.uid())`, para que se evalúen una vez por consulta y no por fila. La prueba pgTAP `supabase/tests/acceso_rls.test.sql` falla si una política no lo cumple.
- La autorización se decide con las tablas de roles en cada consulta (vía las funciones de `privado`), nunca con el claim `roles_app` del token, que solo orienta la navegación (ver `docs/decisiones/0004`).
- Funciones de apoyo de RLS y hooks en el esquema `privado` (no expuesto por la API). Funciones `security definer`: con `set search_path` fijo y `revoke execute` a `public`, `anon` y `authenticated` salvo que deban llamarse desde la API o desde políticas.
- **Auditoría (RF-61):** toda tabla editable conecta el disparador `privado.registrar_auditoria()` (`after insert or update`). Los cambios de personas se hacen con su sesión, nunca con la clave secreta, para que la auditoría sepa quién fue. Un motivo se pasa con `set_config('plataforma.motivo', …, true)` dentro de una función. Ver `docs/decisiones/0005`.
- **Roles con alcance (HU-02):** cada rol exige su alcance (decisión 0006). Las pruebas y la semilla crean roles con programa, cohorte o sede según el rol; para preparar alcance en pruebas usa `tests/soporte/alcance-prueba.ts`.
- **Personas (HU-05):** documento, correo y celular se guardan y se buscan normalizados con `src/shared/validacion/` (la base rechaza lo que no lo esté). A una persona la ve cada rol por sus inscripciones en su alcance (decisión 0007). El celular no es único. En la interfaz la sede se llama siempre **"Ciudad"**.
- **Corrección del documento (HU-06):** solo con `public.corregir_documento` y un motivo; la persona conserva su `id`. Un número que ya es de otra persona del mismo país no se guarda (decisión 0008). El monitor de sede no edita datos personales: los propone con una novedad.
- **Importación (HU-04):** solo por `public.importar_participantes` (todo o nada, con vista previa confirmada); toda alta o cambio de documento pasa por `privado.validar_documento_unico` (decisión 0009). Las columnas de Q10 nunca se leen ni se guardan hasta su historia. `scripts/importar-2026.ts` solo corre contra Supabase local y no imprime datos personales.
- **Cohortes cerradas:** el cierre bloquea solo la estructura (cohorte, sus sedes y sus grupos). Cada historia que toque datos de una cohorte decide y deja escrito qué se puede editar después del cierre (`docs/decisiones/0005`).
- Después de cambiar el esquema, regenera los tipos con `npm run db:tipos`.

## Pruebas (obligatorias)

- Unitarias para cada caso de uso (con repositorios en memoria).
- De permisos por rol contra Supabase local para cada tabla y política.
- De extremo a extremo con Playwright para los flujos clave (cuando existan pantallas).
- Antes de decir "listo": `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`, `npm run db:probar` (y `npm run test:db` si hay pruebas de base) y `npm run build`, todo en verde. Informa la salida real; nunca afirmes que algo pasa sin haberlo corrido.

## Seguridad operativa

- Nunca leas ni muestres `.env`, `.env.local` ni otros archivos de secretos; solo `.env.example`.
- La clave secreta (`SUPABASE_SECRET_KEY`) solo se usa en el servidor, nunca en el navegador ni en el repositorio. Las variables `NEXT_PUBLIC_*` son públicas.
- Nada de datos personales reales en commits, pruebas, semillas ni capturas: solo datos ficticios.
- Las credenciales de Q10 se guardan cifradas y cada consulta queda registrada (RF-63).

## Lista de verificación obligatoria antes de cerrar cada historia

Normas y buenas prácticas de `docs/plan.md`. Marca cada punto o explica por qué no aplica:

- [ ] **Seguridad:** OWASP Top 10 revisado; RLS en todas las tablas tocadas, con GRANT explícitos y políticas; secretos solo en variables de entorno; credenciales de Q10 cifradas.
- [ ] **Privacidad:** cumple las leyes de datos de Colombia (Ley 1581 de 2012), Ecuador (LOPDP 2021), Panamá (Ley 81 de 2019) y Uruguay (Ley 18.331), con cuidado especial de datos de menores y contactos de acudientes.
- [ ] **Accesibilidad:** WCAG 2.1 nivel AA (contraste, teclado, etiquetas, foco).
- [ ] **Calidad:** revisada con los atributos de ISO/IEC 25010 (seguridad, mantenibilidad, usabilidad, rendimiento, fiabilidad).
- [ ] **Código:** TypeScript estricto, arquitectura limpia por módulos, principios SOLID, ESLint y Prettier sin errores, sin código muerto ni secretos en el repositorio.
- [ ] **Control de versiones:** una rama por historia, mensajes con Conventional Commits, pull request revisado antes de unir a `main`.
- [ ] **Integración continua:** GitHub Actions (lint, tipos, pruebas, build, auditoría) en verde; nada se une si falla.
- [ ] **Pruebas:** unitarias para casos de uso, de permisos por rol contra Supabase local y, si hay flujo clave, de extremo a extremo con Playwright.
- [ ] **Documentación:** README y `.env.example` al día, decisión de arquitectura en `docs/decisiones/` si se tomó una, y entrada en `CHANGELOG.md`.
- [ ] **Criterios de aceptación** de la historia cumplidos, uno por uno.

## Agentes y comandos del proyecto (`.claude/`)

- `revisor-pruebas`: corre todas las pruebas y resume fallos. Úsalo después de cada paso.
- `revisor-seguridad`: revisa RLS, GRANT, secretos y OWASP. Úsalo después de cada migración o ruta de API.
- `verificador-excel`: prueba importadores con libros inventados (HU-04).
- `constructor-ui`: construye pantallas desde los prototipos aprobados de `docs/prototipos/` (empieza por su README).
- `/nueva-historia HU-XX` y `/cerrar-historia`.
