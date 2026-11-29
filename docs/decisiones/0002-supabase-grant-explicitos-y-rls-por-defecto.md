# 0002. Supabase: GRANT explícitos y RLS por defecto, igual en local y en la nube

- **Estado:** aceptada
- **Fecha:** 2026-11-28
- **Historia o tarea:** configuración inicial (fase 0)

## Contexto

En el proyecto de pruebas de Supabase (nube):

- El acceso automático de la API a tablas nuevas está **desactivado**: una tabla nueva no recibe `GRANT` para `anon` ni `authenticated`.
- Está activada la opción **"Enable RLS on new tables automatically"**, que instala el disparador de evento `ensure_rls` con la función `public.rls_auto_enable()` (receta oficial: _guides/database/postgres/event-triggers_).

Supabase local, por defecto, hace lo contrario: concede permisos automáticos y no activa RLS. Así, una migración sin `GRANT` o sin políticas podría pasar las pruebas en local y fallar en la nube, o al revés, exponer datos.

## Decisión

1. **Permisos automáticos desactivados en local:** `supabase/config.jsonc` → `"api": { "auto_expose_new_tables": false }`.
2. **RLS por defecto en local:** la migración `supabase/migrations/20261128200000_seguridad_base.sql` instala el mismo disparador `ensure_rls` → `public.rls_auto_enable()`, **solo si no existe uno equivalente** (por nombre `ensure_rls` o por la función `public.rls_auto_enable()`). La función es `security definer`, con `search_path = pg_catalog` y sin `EXECUTE` para `public`, `anon` ni `authenticated`.
3. **Regla para cada migración** (en `CLAUDE.md`): toda tabla nueva incluye sus `GRANT` explícitos para `authenticated` (`anon` solo si es estrictamente necesario, justificado) y sus políticas RLS.
4. **Prueba:** `supabase/tests/seguridad_base.test.sql` (pgTAP) crea una tabla dentro de una transacción y comprueba que nace con RLS activo y sin permisos para `anon` ni `authenticated`. Corre en local (`npm run db:probar`) y en CI.

## Cómo se comporta en cada entorno

| Aspecto                    | Local (Supabase CLI)                                             | Nube (proyecto de pruebas)                                        |
| -------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| GRANT automáticos a la API | Desactivados por `auto_expose_new_tables: false`                 | Desactivados en la configuración del proyecto                     |
| RLS en tablas nuevas       | Disparador `ensure_rls` creado por la migración `seguridad_base` | Disparador `ensure_rls` creado por la opción del panel            |
| Efecto de la migración     | Crea la función y el disparador                                  | Detecta el disparador existente y no cambia nada (`raise notice`) |
| Tablas existentes          | No aplica (base vacía)                                           | No aplica: el disparador solo afecta tablas creadas después       |

Para comprobarlo en la nube antes del primer `db push`, en el SQL Editor:

```sql
select evtname, evtenabled, evtfoid::regprocedure from pg_event_trigger;
```

Debe aparecer `ensure_rls` con `public.rls_auto_enable()`. Si el panel usara otro nombre o función, la migración crearía un segundo disparador: no rompe nada (activar RLS dos veces es inocuo), pero conviene ajustar la condición de la migración para mantener un solo disparador.

### Verificación en la nube (2026-11-28)

Resultado de la consulta en el proyecto de pruebas: 7 disparadores de evento, todos con `evtenabled = O` (activo).

| `evtname`                   | `evtfoid::regprocedure`     |
| --------------------------- | --------------------------- |
| `issue_graphql_placeholder` | `set_graphql_placeholder()` |
| `pgrst_ddl_watch`           | `pgrst_ddl_watch()`         |
| `pgrst_drop_watch`          | `pgrst_drop_watch()`        |
| `issue_pg_cron_access`      | `grant_pg_cron_access()`    |
| `issue_pg_net_access`       | `grant_pg_net_access()`     |
| `issue_pg_graphql_access`   | `grant_pg_graphql_access()` |
| `ensure_rls`                | `rls_auto_enable()`         |

Conclusión: coincide con la condición de `20261128200000_seguridad_base.sql`, que busca `evtname = 'ensure_rls'` (o un disparador que use `public.rls_auto_enable()`). La función aparece sin esquema porque `regprocedure` lo omite cuando está en el `search_path`; la condición por nombre basta por sí sola. Al aplicar la migración en la nube, detecta `ensure_rls`, emite el aviso y **no crea un segundo disparador**. No fue necesario ajustar la migración. Los otros 6 disparadores son propios de Supabase (GraphQL, PostgREST, pg_cron, pg_net) y no interfieren.

## Alternativas consideradas

- **`ALTER DEFAULT PRIVILEGES ... REVOKE` en una migración:** la CLI 3.x ya trae `auto_expose_new_tables`, que reproduce exactamente el comportamiento de la nube sin SQL extra.
- **Dejar local con los valores por defecto:** las pruebas de permisos no detectarían migraciones sin `GRANT` o sin políticas.
- **Escribir `enable row level security` a mano en cada migración sin disparador:** se sigue recomendando hacerlo explícito, pero el disparador evita que un olvido deje una tabla abierta.

## Consecuencias

- Una tabla nueva sin `GRANT` no es visible por la API, y sin políticas RLS lo niega todo: los olvidos fallan "cerrados".
- Cada historia que crea tablas debe incluir `GRANT`, políticas y pruebas por rol.
- Si Supabase cambia el nombre del disparador del panel, revisar la condición de la migración.
