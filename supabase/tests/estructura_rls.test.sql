-- HU-03 · Estructura: permisos por rol, cierre y reapertura de cohortes, y auditoría.
-- Usa sus propios usuarios y programas ficticios (no depende de seed.sql). Todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(47);

-- ---------------------------------------------------------------------------------------------------
-- Datos ficticios
-- ---------------------------------------------------------------------------------------------------
insert into auth.users (id, email, aud, role)
values
  ('22222222-0000-4000-a000-000000000001', 'super.est@pgtap.test', 'authenticated', 'authenticated'),
  ('22222222-0000-4000-a000-000000000002', 'admin.a@pgtap.test', 'authenticated', 'authenticated'),
  ('22222222-0000-4000-a000-000000000003', 'admin.b@pgtap.test', 'authenticated', 'authenticated'),
  ('22222222-0000-4000-a000-000000000004', 'monitor.est@pgtap.test', 'authenticated', 'authenticated'),
  ('22222222-0000-4000-a000-000000000005', 'sinrol.est@pgtap.test', 'authenticated', 'authenticated');

insert into public.usuarios (id, correo, nombre)
select id, email, 'Prueba ' || split_part(email, '@', 1) from auth.users where email like '%.est@pgtap.test' or email like 'admin._@pgtap.test';

insert into public.programas (id, codigo, nombre)
values
  ('33333333-0000-4000-a000-00000000000a', 'PRUEBA-A', 'Programa de prueba A'),
  ('33333333-0000-4000-a000-00000000000b', 'PRUEBA-B', 'Programa de prueba B');
insert into public.programas (id, codigo, nombre, activo)
values ('33333333-0000-4000-a000-00000000000c', 'PRUEBA-C', 'Programa de prueba desactivado', false);

insert into public.roles_asignados (usuario_id, rol, programa_id)
values
  ('22222222-0000-4000-a000-000000000001', 'superadministrador', null),
  ('22222222-0000-4000-a000-000000000002', 'administrador_programa', '33333333-0000-4000-a000-00000000000a'),
  ('22222222-0000-4000-a000-000000000003', 'administrador_programa', '33333333-0000-4000-a000-00000000000b'),
  -- Lector con rol vigente: consulta del programa B (HU-02: cada rol exige su alcance).
  ('22222222-0000-4000-a000-000000000004', 'consulta', '33333333-0000-4000-a000-00000000000b');

create function pg_temp.como(usuario uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', usuario, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.sede(codigo text) returns uuid language sql as $$
  select id from public.sedes where sedes.codigo = $1;
$$;
grant execute on function pg_temp.sede(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Estructura y permisos declarados
-- ---------------------------------------------------------------------------------------------------
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname in ('paises', 'tipos_documento', 'programas', 'sedes', 'aliados', 'cohortes',
                         'cohorte_sedes', 'grupos', 'auditoria')
       and not c.relrowsecurity $$,
  'Todas las tablas de estructura tienen RLS'
);
select is_empty(
  $$ select r.rolname, t.tabla, p.privilegio
     from unnest(array['anon']) as r(rolname)
     cross join unnest(array['public.paises', 'public.tipos_documento', 'public.programas', 'public.sedes',
       'public.aliados', 'public.cohortes', 'public.cohorte_sedes', 'public.grupos', 'public.auditoria']) as t(tabla)
     cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'])
       as p(privilegio)
     where has_table_privilege(r.rolname, t.tabla, p.privilegio) $$,
  'anon no tiene ningún permiso sobre la estructura'
);
select is_empty(
  $$ select r.rolname, t.tabla, p.privilegio
     from unnest(array['authenticated', 'service_role']) as r(rolname)
     cross join unnest(array['public.paises', 'public.tipos_documento', 'public.programas', 'public.sedes',
       'public.aliados', 'public.cohortes', 'public.cohorte_sedes', 'public.grupos', 'public.auditoria']) as t(tabla)
     cross join unnest(array['DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']) as p(privilegio)
     where has_table_privilege(r.rolname, t.tabla, p.privilegio) $$,
  'Nadie de la API borra, vacía ni altera la estructura'
);
select ok(
  not has_table_privilege('authenticated', 'public.auditoria', 'INSERT')
  and not has_table_privilege('authenticated', 'public.auditoria', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.paises', 'INSERT')
  and not has_table_privilege('authenticated', 'public.tipos_documento', 'UPDATE'),
  'Nadie escribe la auditoría, los países ni los tipos de documento desde la API'
);
select ok(
  not has_column_privilege('authenticated', 'public.cohortes', 'programa_id', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.cohortes', 'anio', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.cohortes', 'estado', 'INSERT'),
  'El programa y el año no se actualizan, y el estado no se elige al crear'
);
select ok(
  not has_function_privilege('anon', 'public.crear_cohorte(uuid, smallint, date, date, uuid[], date)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.reabrir_cohorte(uuid, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'privado.programas_administrados()', 'EXECUTE'),
  'anon no ejecuta las funciones de estructura'
);
select is(
  (select count(*) from public.sedes where codigo in ('COL-UY', 'PAY-UY')),
  2::bigint,
  'Las sedes de Uruguay tienen sus códigos (COL-UY, PAY-UY)'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, programa_id)
     values ('22222222-0000-4000-a000-000000000004', 'consulta', gen_random_uuid()) $$,
  '23503', null, 'El alcance de un rol tiene que existir (llave foránea a programas)'
);

-- ---------------------------------------------------------------------------------------------------
-- Sin rol: no ve nada. Consulta (rol vigente sin administración): lee, no escribe.
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('22222222-0000-4000-a000-000000000005');
set local role authenticated;
select is_empty('select 1 from public.programas', 'Sin rol: no ve programas');
select is_empty('select 1 from public.sedes', 'Sin rol: no ve sedes');
reset role;

select pg_temp.como('22222222-0000-4000-a000-000000000004');
set local role authenticated;
select ok((select count(*) from public.sedes) >= 10, 'Consulta: lee las sedes');
select throws_ok(
  $$ select public.crear_cohorte('33333333-0000-4000-a000-00000000000a', 2030::smallint,
       '2030-03-01', '2030-11-30', array[pg_temp.sede('BOG')], null) $$,
  '42501', null, 'Consulta: no crea cohortes'
);
select throws_ok(
  $$ insert into public.programas (codigo, nombre) values ('PRUEBA-M', 'No') $$,
  '42501', null, 'Consulta: no crea programas'
);
select is_empty('select 1 from public.auditoria', 'Consulta: no lee la auditoría');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Administrador del programa A
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('22222222-0000-4000-a000-000000000002');
set local role authenticated;
select lives_ok(
  $$ select set_config('prueba.cohorte_a', public.crear_cohorte('33333333-0000-4000-a000-00000000000a',
       2030::smallint, '2030-03-01', '2030-11-30', array[pg_temp.sede('BOG'), pg_temp.sede('BAQ'), pg_temp.sede('BOG')], '2030-04-01')::text, true) $$,
  'Admin A: crea una cohorte de su programa con sus sedes'
);
select is(
  (select count(*) from public.cohorte_sedes where cohorte_id = current_setting('prueba.cohorte_a')::uuid),
  2::bigint,
  'La cohorte queda con sus sedes, sin repetir'
);
select is(
  (select estado::text from public.cohortes where id = current_setting('prueba.cohorte_a')::uuid),
  'planeada',
  'Una cohorte nueva nace planeada'
);

-- Programas y sedes desactivados (pendiente HU-03 #3): no se usan en cohortes nuevas ni se agregan,
-- pero lo que ya los usa no cambia. CTG queda desactivada; BAQ, que ya está en la cohorte, también.
reset role;
update public.sedes set activo = false where codigo in ('CTG', 'BAQ');
select pg_temp.como('22222222-0000-4000-a000-000000000002');
set local role authenticated;
select throws_ok(
  $$ insert into public.cohorte_sedes (cohorte_id, sede_id)
     values (current_setting('prueba.cohorte_a')::uuid, pg_temp.sede('CTG')) $$,
  '23514', null, 'Una sede desactivada no se agrega a una cohorte'
);
select throws_ok(
  $$ select public.crear_cohorte('33333333-0000-4000-a000-00000000000a', 2031::smallint,
       '2031-03-01', '2031-11-30', array[pg_temp.sede('BOG'), pg_temp.sede('CTG')], null) $$,
  '23514', null, 'Una cohorte nueva no usa sedes desactivadas'
);
select lives_ok(
  $$ insert into public.grupos (cohorte_id, sede_id, codigo)
     values (current_setting('prueba.cohorte_a')::uuid, pg_temp.sede('BAQ'), 'BAQ-01') $$,
  'Una cohorte que ya usa una sede desactivada sigue igual (se le crean grupos)'
);
select throws_ok(
  $$ select public.crear_cohorte('33333333-0000-4000-a000-00000000000b', 2030::smallint,
       '2030-03-01', '2030-11-30', array[pg_temp.sede('BOG')], null) $$,
  '42501', null, 'Admin A: no crea cohortes en otro programa'
);
select throws_ok(
  $$ select public.crear_cohorte('33333333-0000-4000-a000-00000000000a', 2030::smallint,
       '2030-03-01', '2030-11-30', array[pg_temp.sede('MED')], null) $$,
  '23505', null, 'No se repite la cohorte de un programa en el mismo año'
);
select throws_ok(
  $$ select public.crear_cohorte('33333333-0000-4000-a000-00000000000a', 2031::smallint,
       '2031-11-30', '2031-03-01', array[pg_temp.sede('MED')], null) $$,
  '23514', null, 'Las fechas tienen que ser coherentes'
);
select lives_ok(
  $$ insert into public.grupos (cohorte_id, sede_id, codigo)
     values (current_setting('prueba.cohorte_a')::uuid, pg_temp.sede('BOG'), 'BOG-01') $$,
  'Admin A: crea un grupo en una sede de la cohorte'
);
select throws_ok(
  $$ insert into public.grupos (cohorte_id, sede_id, codigo)
     values (current_setting('prueba.cohorte_a')::uuid, pg_temp.sede('BOG'), 'BAQ-02') $$,
  '23514', null, 'El código del grupo empieza por el código de su sede'
);
select throws_ok(
  $$ insert into public.grupos (cohorte_id, sede_id, codigo)
     values (current_setting('prueba.cohorte_a')::uuid, pg_temp.sede('MED'), 'MED-01') $$,
  '23503', null, 'Un grupo solo en una sede que participa en la cohorte'
);
select throws_ok(
  $$ update public.cohortes set estado = 'cerrada' where id = current_setting('prueba.cohorte_a')::uuid $$,
  '55000', null, 'No se salta de planeada a cerrada'
);
select lives_ok(
  $$ update public.cohortes set estado = 'en_curso' where id = current_setting('prueba.cohorte_a')::uuid;
     update public.cohortes set estado = 'cerrada' where id = current_setting('prueba.cohorte_a')::uuid $$,
  'Admin A: pasa su cohorte a en curso y la cierra'
);

-- Cohorte cerrada: su estructura no cambia.
select throws_ok(
  $$ update public.cohortes set fecha_fin = '2030-12-15' where id = current_setting('prueba.cohorte_a')::uuid $$,
  '55000', null, 'Cerrada: no se cambian sus fechas'
);
select throws_ok(
  $$ insert into public.cohorte_sedes (cohorte_id, sede_id)
     values (current_setting('prueba.cohorte_a')::uuid, pg_temp.sede('MED')) $$,
  '55000', null, 'Cerrada: no se agregan sedes'
);
select throws_ok(
  $$ insert into public.grupos (cohorte_id, sede_id, codigo)
     values (current_setting('prueba.cohorte_a')::uuid, pg_temp.sede('BOG'), 'BOG-02') $$,
  '55000', null, 'Cerrada: no se crean grupos'
);
select throws_ok(
  $$ update public.grupos set activo = false where cohorte_id = current_setting('prueba.cohorte_a')::uuid $$,
  '55000', null, 'Cerrada: no se desactivan sus grupos'
);
select throws_ok(
  $$ select public.reabrir_cohorte(current_setting('prueba.cohorte_a')::uuid, 'Motivo suficientemente largo') $$,
  '55000', null, 'Admin A: no puede reabrir una cohorte cerrada'
);
select is_empty('select 1 from public.auditoria', 'Admin A: no lee la auditoría');
reset role;

-- Otro administrador no toca la cohorte del programa A.
select pg_temp.como('22222222-0000-4000-a000-000000000003');
set local role authenticated;
select is_empty(
  $$ update public.cohortes set fecha_corte_inicio = null
     where id = current_setting('prueba.cohorte_a')::uuid returning id $$,
  'Admin B: no modifica cohortes de otro programa'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Superadministrador: reabre con motivo; la auditoría lo registra
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('22222222-0000-4000-a000-000000000001');
set local role authenticated;
select throws_ok(
  $$ select public.reabrir_cohorte(current_setting('prueba.cohorte_a')::uuid, 'corto') $$,
  '22023', null, 'Reabrir exige un motivo de al menos 10 caracteres'
);
select lives_ok(
  $$ select public.reabrir_cohorte(current_setting('prueba.cohorte_a')::uuid,
       'Se reabre para corregir el cierre anticipado') $$,
  'Superadmin: reabre la cohorte con motivo'
);
select is(
  (select estado::text from public.cohortes where id = current_setting('prueba.cohorte_a')::uuid),
  'en_curso',
  'La cohorte reabierta queda en curso'
);
select results_eq(
  $$ select usuario_id, motivo, antes ->> 'estado', despues ->> 'estado' from public.auditoria
     where tabla = 'cohortes' and registro_id = current_setting('prueba.cohorte_a') and motivo is not null $$,
  $$ values ('22222222-0000-4000-a000-000000000001'::uuid, 'Se reabre para corregir el cierre anticipado',
             'cerrada', 'en_curso') $$,
  'La auditoría guarda quién reabrió, el motivo y el cambio de estado'
);
select ok(
  exists (
    select 1 from public.auditoria
    where tabla = 'cohortes' and registro_id = current_setting('prueba.cohorte_a') and accion = 'insercion'
      and usuario_id = '22222222-0000-4000-a000-000000000002'
  ),
  'La auditoría guarda quién creó la cohorte'
);
select ok(
  not exists (
    select 1 from public.auditoria
    where tabla = 'cohortes' and registro_id = current_setting('prueba.cohorte_a')
      and accion = 'actualizacion' and (despues ? 'creado_en' or despues ? 'programa_id')
  ),
  'En una actualización solo se guardan los campos que cambiaron'
);
select lives_ok(
  $$ insert into public.programas (codigo, nombre) values ('PRUEBA-S', 'Programa del superadministrador') $$,
  'Superadmin: crea programas'
);
select throws_ok(
  $$ select public.crear_cohorte('33333333-0000-4000-a000-00000000000c', 2030::smallint,
       '2030-03-01', '2030-11-30', array[pg_temp.sede('BOG')], null) $$,
  '23514', null, 'Ni el superadministrador crea cohortes en un programa desactivado'
);
reset role;

-- Un programa desactivado conserva sus cohortes: su administrador las sigue gestionando.
update public.programas set activo = false where id = '33333333-0000-4000-a000-00000000000a';
select pg_temp.como('22222222-0000-4000-a000-000000000002');
set local role authenticated;
select lives_ok(
  $$ update public.cohortes set fecha_corte_inicio = '2030-04-15'
     where id = current_setting('prueba.cohorte_a')::uuid $$,
  'Una cohorte existente de un programa desactivado sigue editable'
);
reset role;

-- El historial no se toca, ni siquiera como postgres.
select throws_ok(
  $$ update public.auditoria set motivo = 'alterado' where tabla = 'cohortes' $$,
  '42501', null, 'La auditoría no se puede modificar'
);
select throws_ok(
  $$ delete from public.auditoria where tabla = 'cohortes' $$,
  '42501', null, 'La auditoría no se puede borrar'
);
select throws_ok(
  $$ truncate public.auditoria $$,
  '42501', null, 'La auditoría no se puede vaciar'
);

select * from finish();
rollback;
