-- HU-01 · Permisos por rol de usuarios y roles_asignados, funciones de apoyo y Auth Hook.
-- Usa sus propios usuarios ficticios (no depende de seed.sql). Todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(35);

-- ---------------------------------------------------------------------------------------------------
-- Datos ficticios
-- ---------------------------------------------------------------------------------------------------
insert into auth.users (id, email, aud, role)
values
  ('11111111-0000-4000-a000-000000000001', 'super.prueba@pgtap.test', 'authenticated', 'authenticated'),
  ('11111111-0000-4000-a000-000000000002', 'monitor.prueba@pgtap.test', 'authenticated', 'authenticated'),
  ('11111111-0000-4000-a000-000000000003', 'sinrol.prueba@pgtap.test', 'authenticated', 'authenticated'),
  ('11111111-0000-4000-a000-000000000004', 'inactivo.prueba@pgtap.test', 'authenticated', 'authenticated');

insert into public.usuarios (id, correo, nombre, activo, desactivado_en)
values
  ('11111111-0000-4000-a000-000000000001', 'super.prueba@pgtap.test', 'Super Prueba', true, null),
  ('11111111-0000-4000-a000-000000000002', 'monitor.prueba@pgtap.test', 'Monitor Prueba', true, null),
  ('11111111-0000-4000-a000-000000000003', 'sinrol.prueba@pgtap.test', 'Sin Rol Prueba', true, null),
  ('11111111-0000-4000-a000-000000000004', 'inactivo.prueba@pgtap.test', 'Inactivo Prueba', false, now());

insert into public.roles_asignados (usuario_id, rol)
values
  ('11111111-0000-4000-a000-000000000001', 'superadministrador'),
  ('11111111-0000-4000-a000-000000000002', 'monitor_sede'),
  ('11111111-0000-4000-a000-000000000004', 'superadministrador');

-- Rol retirado (activo = false) de un usuario activo: no debe contar.
insert into public.roles_asignados (usuario_id, rol, activo)
values ('11111111-0000-4000-a000-000000000002', 'coordinador', false);

create function pg_temp.como(usuario uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', usuario, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------------------------------------------
-- Estructura y permisos declarados
-- ---------------------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.usuarios'::regclass), 'usuarios tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.roles_asignados'::regclass), 'roles_asignados tiene RLS');

select ok(not has_table_privilege('anon', 'public.usuarios', 'SELECT'), 'anon no lee usuarios');
select ok(not has_table_privilege('anon', 'public.roles_asignados', 'SELECT'), 'anon no lee roles_asignados');
select ok(has_table_privilege('authenticated', 'public.usuarios', 'SELECT'), 'authenticated tiene SELECT explícito en usuarios');
select ok(
  not has_table_privilege('authenticated', 'public.usuarios', 'INSERT')
  and not has_table_privilege('authenticated', 'public.usuarios', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.usuarios', 'DELETE'),
  'authenticated no escribe en usuarios'
);
select ok(
  not has_table_privilege('authenticated', 'public.roles_asignados', 'INSERT')
  and not has_table_privilege('authenticated', 'public.roles_asignados', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.roles_asignados', 'DELETE'),
  'authenticated no escribe en roles_asignados'
);
select ok(
  not has_table_privilege('service_role', 'public.usuarios', 'DELETE')
  and not has_table_privilege('service_role', 'public.roles_asignados', 'DELETE'),
  'Ni service_role borra usuarios ni roles (se desactivan)'
);

select ok(
  not has_table_privilege('service_role', 'public.usuarios', 'TRUNCATE')
  and not has_table_privilege('service_role', 'public.roles_asignados', 'TRUNCATE')
  and not has_table_privilege('authenticated', 'public.usuarios', 'TRUNCATE'),
  'Nadie de la API puede vaciar (TRUNCATE) usuarios ni roles'
);

create function privado.prueba_privilegios_por_defecto() returns int language sql as 'select 1';
select ok(
  not has_function_privilege('authenticated', 'privado.prueba_privilegios_por_defecto()', 'EXECUTE')
  and not has_function_privilege('anon', 'privado.prueba_privilegios_por_defecto()', 'EXECUTE'),
  'Una función nueva en privado no es ejecutable por defecto'
);

select ok(not has_function_privilege('anon', 'privado.roles_vigentes()', 'EXECUTE'), 'anon no ejecuta roles_vigentes');
select ok(not has_function_privilege('anon', 'privado.es_superadministrador()', 'EXECUTE'), 'anon no ejecuta es_superadministrador');
select ok(
  not has_function_privilege('anon', 'privado.custom_access_token_hook(jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.custom_access_token_hook(jsonb)', 'EXECUTE'),
  'Ni anon ni authenticated ejecutan el Auth Hook'
);
select ok(
  has_function_privilege('supabase_auth_admin', 'privado.custom_access_token_hook(jsonb)', 'EXECUTE'),
  'supabase_auth_admin ejecuta el Auth Hook'
);

-- Patrón obligatorio: funciones de apoyo y auth.uid() envueltas en select dentro de las políticas.
select is_empty(
  $$ select policyname from pg_policies
     where schemaname = 'public'
       and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~ '(?<!SELECT )(privado\.|auth\.uid\()' $$,
  'Ninguna política llama a privado.* ni auth.uid() sin envolverla en select'
);

-- ---------------------------------------------------------------------------------------------------
-- anon (sin sesión)
-- ---------------------------------------------------------------------------------------------------
set local role anon;
select throws_ok('select * from public.usuarios', '42501', null, 'anon: leer usuarios da permiso denegado');
select throws_ok('select * from public.roles_asignados', '42501', null, 'anon: leer roles da permiso denegado');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Usuario sin rol (criterio 1 de HU-01: no ve datos)
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('11111111-0000-4000-a000-000000000003');
set local role authenticated;
select results_eq(
  'select id from public.usuarios',
  $$ values ('11111111-0000-4000-a000-000000000003'::uuid) $$,
  'Sin rol: solo ve su propia cuenta'
);
select is_empty('select 1 from public.roles_asignados', 'Sin rol: no ve roles');
select is((select privado.roles_vigentes()), '{}'::public.rol_plataforma[], 'Sin rol: roles_vigentes vacío');
select is((select privado.es_superadministrador()), false, 'Sin rol: no es superadministrador');
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol) values ('11111111-0000-4000-a000-000000000003', 'superadministrador') $$,
  '42501', null, 'Sin rol: no puede asignarse un rol'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Monitor de sede: solo lo suyo
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('11111111-0000-4000-a000-000000000002');
set local role authenticated;
select is((select count(*) from public.usuarios), 1::bigint, 'Monitor: solo ve su propia cuenta');
select results_eq(
  'select rol::text from public.roles_asignados where activo order by 1',
  $$ values ('monitor_sede') $$,
  'Monitor: solo ve su propio rol activo'
);
select is(
  (select count(*) from public.roles_asignados where usuario_id <> '11111111-0000-4000-a000-000000000002'),
  0::bigint,
  'Monitor: no ve roles de otras personas'
);
select is(
  (select privado.roles_vigentes()),
  '{monitor_sede}'::public.rol_plataforma[],
  'Monitor: roles_vigentes = {monitor_sede} (ignora su rol retirado)'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Superadministrador activo: ve todo
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('11111111-0000-4000-a000-000000000001');
set local role authenticated;
select is(
  (select count(*) from public.usuarios where correo like '%@pgtap.test'),
  4::bigint,
  'Superadministrador: ve todas las cuentas'
);
select is(
  (select count(*) from public.roles_asignados r join public.usuarios u on u.id = r.usuario_id where u.correo like '%@pgtap.test'),
  4::bigint,
  'Superadministrador: ve todos los roles'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Superadministrador desactivado: pierde el acceso aunque conserve el rol
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('11111111-0000-4000-a000-000000000004');
set local role authenticated;
select is((select privado.es_superadministrador()), false, 'Desactivado: deja de ser superadministrador');
select is((select count(*) from public.usuarios), 1::bigint, 'Desactivado: solo ve su propia cuenta');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Auth Hook
-- ---------------------------------------------------------------------------------------------------
select is(
  privado.custom_access_token_hook(
    '{"user_id": "11111111-0000-4000-a000-000000000002", "claims": {"role": "authenticated", "aal": "aal1"}}'
  ) -> 'claims' -> 'roles_app',
  '[{"rol": "monitor_sede", "sede_id": null, "cohorte_id": null, "programa_id": null}]'::jsonb,
  'Hook: roles_app con el rol activo y su alcance (sin el rol retirado)'
);
select is(
  privado.custom_access_token_hook(
    '{"user_id": "11111111-0000-4000-a000-000000000003", "claims": {"role": "authenticated"}}'
  ) -> 'claims' -> 'roles_app',
  '[]'::jsonb,
  'Hook: roles_app vacío para un usuario sin rol'
);
select is(
  privado.custom_access_token_hook(
    '{"user_id": "11111111-0000-4000-a000-000000000004", "claims": {"role": "authenticated"}}'
  ) -> 'claims' -> 'roles_app',
  '[]'::jsonb,
  'Hook: roles_app vacío para un usuario desactivado'
);
select is(
  privado.custom_access_token_hook(
    '{"user_id": "11111111-0000-4000-a000-000000000002", "claims": {"role": "authenticated", "aal": "aal1"}}'
  ) -> 'claims' ->> 'aal',
  'aal1',
  'Hook: conserva los demás claims'
);

-- ---------------------------------------------------------------------------------------------------
-- Integridad
-- ---------------------------------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol) values ('11111111-0000-4000-a000-000000000002', 'monitor_sede') $$,
  '23505', null, 'No se repite el mismo rol activo con el mismo alcance'
);

select * from finish();
rollback;
