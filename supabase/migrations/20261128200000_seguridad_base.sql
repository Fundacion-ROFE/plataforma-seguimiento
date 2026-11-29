-- Seguridad base: RLS activo por defecto en cada tabla nueva del esquema public.
--
-- En el proyecto de la nube ya está activada la opción "Enable RLS on new tables automatically",
-- que instala el disparador de evento `ensure_rls` con la función `public.rls_auto_enable()`
-- (receta oficial de Supabase: guides/database/postgres/event-triggers). En local no existe.
--
-- Esta migración instala ese mismo disparador SOLO si no hay uno equivalente (por nombre o por
-- función), así en la nube no hace nada y en local deja el mismo comportamiento.
-- Ver docs/decisiones/0002-supabase-grant-explicitos-y-rls-por-defecto.md.
--
-- Los permisos automáticos de la API (GRANT a anon/authenticated en tablas nuevas) se controlan en
-- supabase/config.jsonc con "auto_expose_new_tables": false, igual que en la nube.

do $migracion$
begin
  if exists (
    select 1
    from pg_event_trigger
    where evtname = 'ensure_rls'
       or evtfoid = to_regprocedure('public.rls_auto_enable()')
  ) then
    raise notice 'seguridad_base: ya existe un disparador equivalente (ensure_rls); no se cambia nada.';
    return;
  end if;

  execute $funcion$
    create function public.rls_auto_enable()
    returns event_trigger
    language plpgsql
    security definer
    set search_path = pg_catalog
    as $cuerpo$
    declare
      cmd record;
    begin
      for cmd in
        select *
        from pg_event_trigger_ddl_commands()
        where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
          and object_type in ('table', 'partitioned table')
      loop
        if cmd.schema_name = 'public' then
          execute format('alter table if exists %s enable row level security', cmd.object_identity);
          raise log 'rls_auto_enable: RLS activado en %', cmd.object_identity;
        end if;
      end loop;
    end;
    $cuerpo$
  $funcion$;

  execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';

  execute $disparador$
    create event trigger ensure_rls
    on ddl_command_end
    when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
    execute function public.rls_auto_enable()
  $disparador$;
end;
$migracion$;
