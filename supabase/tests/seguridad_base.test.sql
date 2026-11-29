-- Comprueba que una tabla nueva en public nace con RLS activo y sin permisos para la API,
-- igual que en el proyecto de la nube. Se ejecuta con `npm run db:probar` (supabase test db).
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

select isnt_empty(
  $$ select 1 from pg_event_trigger where evtname = 'ensure_rls' and evtenabled <> 'D' $$,
  'El disparador ensure_rls existe y está activo'
);

create table public.prueba_seguridad_base (id bigint generated always as identity primary key);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.prueba_seguridad_base'::regclass),
  'Una tabla nueva en public nace con RLS activo'
);

select ok(
  not has_table_privilege('anon', 'public.prueba_seguridad_base', 'SELECT'),
  'anon no recibe SELECT automático'
);
select ok(
  not has_table_privilege('anon', 'public.prueba_seguridad_base', 'INSERT'),
  'anon no recibe INSERT automático'
);
select ok(
  not has_table_privilege('authenticated', 'public.prueba_seguridad_base', 'SELECT'),
  'authenticated no recibe SELECT automático'
);
select ok(
  not has_table_privilege('authenticated', 'public.prueba_seguridad_base', 'UPDATE'),
  'authenticated no recibe UPDATE automático'
);
select ok(
  not has_table_privilege('authenticated', 'public.prueba_seguridad_base', 'DELETE'),
  'authenticated no recibe DELETE automático'
);
select ok(
  not has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE'),
  'anon no puede ejecutar la función del disparador'
);

select * from finish();
rollback;
