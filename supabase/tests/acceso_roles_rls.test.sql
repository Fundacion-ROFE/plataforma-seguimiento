-- HU-02 · Asignación de roles por programa, cohorte y sede: alcance por rol, delegación al
-- administrador de programa, retiro, cohortes cerradas, último superadministrador, desactivación y
-- auditoría (decisión 0006). Usa sus propios usuarios, programas y cohortes ficticios; las sedes BOG y
-- MED vienen de los datos iniciales. Todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(53);

-- ---------------------------------------------------------------------------------------------------
-- Datos ficticios
-- ---------------------------------------------------------------------------------------------------
-- 01 S1 superadministrador · 02 S2 superadministrador · 03 A1 admin del programa A · 04 A2 admin del
-- programa B · 05 coordinador en A · 06 monitor de sede en B · 07 cuenta activa sin rol · 08 cuenta
-- desactivada sin rol · 09 cuenta nueva (solo Auth, la crea A1)
insert into auth.users (id, email, aud, role)
select ('44444444-0000-4000-a000-0000000000' || n)::uuid, 'u' || n || '@roles.pgtap.test', 'authenticated', 'authenticated'
from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09']) as n;

insert into public.usuarios (id, correo, nombre, activo, desactivado_en)
select id, email, 'Prueba ' || split_part(email, '@', 1), email <> 'u08@roles.pgtap.test',
       case when email = 'u08@roles.pgtap.test' then now() end
from auth.users where email like '%@roles.pgtap.test' and email <> 'u09@roles.pgtap.test';

insert into public.programas (id, codigo, nombre)
values
  ('55555555-0000-4000-a000-00000000000a', 'ROL-A', 'Programa de roles A'),
  ('55555555-0000-4000-a000-00000000000b', 'ROL-B', 'Programa de roles B');

-- c1: programa A en curso (BOG, MED) · c2: programa A cerrada (BOG) · c3: programa B en curso (BOG)
insert into public.cohortes (id, programa_id, anio, fecha_inicio, fecha_fin)
values
  ('55555555-0000-4000-a000-0000000000c1', '55555555-0000-4000-a000-00000000000a', 2098, '2098-03-01', '2098-11-30'),
  ('55555555-0000-4000-a000-0000000000c2', '55555555-0000-4000-a000-00000000000a', 2097, '2097-03-01', '2097-11-30'),
  ('55555555-0000-4000-a000-0000000000c3', '55555555-0000-4000-a000-00000000000b', 2098, '2098-03-01', '2098-11-30');
insert into public.cohorte_sedes (cohorte_id, sede_id)
select c, s.id from (values
  ('55555555-0000-4000-a000-0000000000c1'::uuid, 'BOG'), ('55555555-0000-4000-a000-0000000000c1'::uuid, 'MED'),
  ('55555555-0000-4000-a000-0000000000c2'::uuid, 'BOG'), ('55555555-0000-4000-a000-0000000000c3'::uuid, 'BOG')
) as v (c, codigo) join public.sedes s on s.codigo = v.codigo;
update public.cohortes set estado = 'en_curso' where id::text like '55555555-%';
update public.cohortes set estado = 'cerrada' where id = '55555555-0000-4000-a000-0000000000c2';

create function pg_temp.sede(codigo text) returns uuid language sql as $$
  select id from public.sedes where sedes.codigo = $1;
$$;
grant execute on function pg_temp.sede(text) to authenticated;
create function pg_temp.como(usuario text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '44444444-0000-4000-a000-0000000000' || usuario, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.u(n text) returns uuid language sql as $$
  select ('44444444-0000-4000-a000-0000000000' || n)::uuid;
$$;
grant execute on function pg_temp.u(text) to authenticated;

insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id)
values
  (pg_temp.u('01'), 'superadministrador', null, null, null),
  (pg_temp.u('02'), 'superadministrador', null, null, null),
  (pg_temp.u('03'), 'administrador_programa', '55555555-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('04'), 'administrador_programa', '55555555-0000-4000-a000-00000000000b', null, null),
  (pg_temp.u('05'), 'coordinador', null, '55555555-0000-4000-a000-0000000000c1', pg_temp.sede('BOG')),
  (pg_temp.u('06'), 'monitor_sede', null, '55555555-0000-4000-a000-0000000000c3', pg_temp.sede('BOG'));

-- ---------------------------------------------------------------------------------------------------
-- Permisos declarados
-- ---------------------------------------------------------------------------------------------------
select ok(
  has_column_privilege('authenticated', 'public.usuarios', 'id', 'INSERT')
  and has_column_privilege('authenticated', 'public.usuarios', 'correo', 'INSERT')
  and has_column_privilege('authenticated', 'public.usuarios', 'nombre', 'INSERT')
  and not has_column_privilege('authenticated', 'public.usuarios', 'activo', 'INSERT')
  and not has_column_privilege('authenticated', 'public.usuarios', 'desactivado_en', 'INSERT'),
  'usuarios: al crear solo se envían id, correo y nombre'
);
select ok(
  has_column_privilege('authenticated', 'public.usuarios', 'nombre', 'UPDATE')
  and has_column_privilege('authenticated', 'public.usuarios', 'activo', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.usuarios', 'correo', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.usuarios', 'desactivado_en', 'UPDATE'),
  'usuarios: solo se editan el nombre y el estado'
);
select ok(
  has_column_privilege('authenticated', 'public.roles_asignados', 'rol', 'INSERT')
  and not has_column_privilege('authenticated', 'public.roles_asignados', 'creado_por', 'INSERT')
  and not has_column_privilege('authenticated', 'public.roles_asignados', 'activo', 'INSERT')
  and not has_column_privilege('authenticated', 'public.roles_asignados', 'retirado_por', 'INSERT'),
  'roles_asignados: al asignar no se elige quién asignó ni el estado'
);
select ok(
  has_column_privilege('authenticated', 'public.roles_asignados', 'activo', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.roles_asignados', 'rol', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.roles_asignados', 'sede_id', 'UPDATE')
  and not has_column_privilege('authenticated', 'public.roles_asignados', 'retirado_por', 'UPDATE'),
  'roles_asignados: solo se cambia el estado (retirar)'
);
select is_empty(
  $$ select r.rolname, t.tabla, p.privilegio
     from unnest(array['anon', 'authenticated', 'service_role']) as r(rolname)
     cross join unnest(array['public.usuarios', 'public.roles_asignados']) as t(tabla)
     cross join unnest(array['DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']) as p(privilegio)
     where has_table_privilege(r.rolname, t.tabla, p.privilegio) $$,
  'Nadie de la API borra, vacía ni altera usuarios y roles'
);
select ok(
  not has_function_privilege('authenticated', 'privado.queda_otro_superadministrador(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'privado.usuarios_administrables()', 'EXECUTE')
  and has_function_privilege('authenticated', 'privado.usuarios_administrables()', 'EXECUTE'),
  'Funciones de apoyo: la del último superadministrador no se llama desde la API'
);

-- ---------------------------------------------------------------------------------------------------
-- Alcance que exige cada rol
-- ---------------------------------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id)
     values (pg_temp.u('07'), 'coordinador', '55555555-0000-4000-a000-0000000000c1') $$,
  '23514', null, 'El coordinador exige cohorte y sede'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id)
     values (pg_temp.u('07'), 'administrador_programa', '55555555-0000-4000-a000-00000000000a',
             '55555555-0000-4000-a000-0000000000c1') $$,
  '23514', null, 'El administrador de programa es por programa, sin cohorte'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, programa_id)
     values (pg_temp.u('07'), 'superadministrador', '55555555-0000-4000-a000-00000000000a') $$,
  '23514', null, 'El superadministrador no lleva alcance'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id)
     values (pg_temp.u('07'), 'monitor_sede', '55555555-0000-4000-a000-0000000000c3', pg_temp.sede('MED')) $$,
  '23503', null, 'La sede del rol tiene que participar en la cohorte'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id)
     values (pg_temp.u('07'), 'monitor_sesion', '55555555-0000-4000-a000-0000000000c1', pg_temp.sede('BOG')) $$,
  '23514', null, 'El monitor de sesión es por cohorte, sin sede'
);

-- ---------------------------------------------------------------------------------------------------
-- Administrador del programa A (A1)
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('03');
set local role authenticated;
select results_eq(
  $$ select correo from public.usuarios where correo like '%@roles.pgtap.test' order by 1 $$,
  $$ values ('u03@roles.pgtap.test'), ('u05@roles.pgtap.test'), ('u07@roles.pgtap.test') $$,
  'A1: ve su cuenta, a quien tiene roles en su programa y a las cuentas activas sin rol; no al equipo de B'
);
select is_empty(
  $$ select 1 from public.roles_asignados where programa_id is distinct from '55555555-0000-4000-a000-00000000000a' $$,
  'A1: solo ve roles de su programa'
);
select lives_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id)
     values (pg_temp.u('07'), 'monitor_sede', '55555555-0000-4000-a000-00000000000b',
             '55555555-0000-4000-a000-0000000000c1', pg_temp.sede('MED')) $$,
  'A1: asigna monitor de sede en una cohorte de su programa a una cuenta sin rol'
);
reset role;
select results_eq(
  $$ select programa_id, creado_por from public.roles_asignados
     where usuario_id = pg_temp.u('07') and rol = 'monitor_sede' $$,
  $$ values ('55555555-0000-4000-a000-00000000000a'::uuid, pg_temp.u('03')) $$,
  'El programa sale de la cohorte (aunque se envíe otro) y creado_por es la sesión'
);
select set_config('prueba.rol_asignado',
  (select id::text from public.roles_asignados where usuario_id = pg_temp.u('07') and rol = 'monitor_sede'), true);
select pg_temp.como('03');
set local role authenticated;
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, programa_id)
     values (pg_temp.u('07'), 'administrador_programa', '55555555-0000-4000-a000-00000000000a') $$,
  '42501', null, 'A1: no asigna el rol de administrador de programa'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol) values (pg_temp.u('07'), 'superadministrador') $$,
  '42501', null, 'A1: no asigna el rol de superadministrador'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id)
     values (pg_temp.u('07'), 'coordinador', '55555555-0000-4000-a000-0000000000c3', pg_temp.sede('BOG')) $$,
  '42501', null, 'A1: no asigna roles en cohortes de otro programa'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id)
     values (pg_temp.u('06'), 'coordinador', '55555555-0000-4000-a000-0000000000c1', pg_temp.sede('BOG')) $$,
  '42501', null, 'A1: no asigna roles a personas del equipo de otro programa'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id)
     values (pg_temp.u('07'), 'coordinador', '55555555-0000-4000-a000-0000000000c2', pg_temp.sede('BOG')) $$,
  '55000', null, 'Nadie asigna roles nuevos en una cohorte cerrada'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id, creado_por)
     values (pg_temp.u('07'), 'coordinador', '55555555-0000-4000-a000-0000000000c1', pg_temp.sede('BOG'),
             pg_temp.u('01')) $$,
  '42501', null, 'A1: no puede decir que otro asignó el rol'
);
select is_empty(
  $$ update public.roles_asignados set activo = false where usuario_id = pg_temp.u('06') returning 1 $$,
  'A1: no retira roles de otro programa'
);
select lives_ok(
  $$ update public.roles_asignados set activo = false where usuario_id = pg_temp.u('05') $$,
  'A1: retira el rol de coordinador de su programa'
);
select results_eq(
  $$ select retirado_por, retirado_en is not null from public.roles_asignados where usuario_id = pg_temp.u('05') $$,
  $$ values (pg_temp.u('03'), true) $$,
  'El retiro anota quién (la sesión) y cuándo'
);
select throws_ok(
  $$ update public.roles_asignados set activo = true where usuario_id = pg_temp.u('05') $$,
  '55000', null, 'Un rol retirado no se reactiva'
);
select throws_ok(
  $$ update public.roles_asignados set sede_id = pg_temp.sede('MED') where usuario_id = pg_temp.u('07') $$,
  '42501', null, 'El alcance de un rol no se edita (se retira y se asigna otro)'
);
select is_empty(
  $$ update public.usuarios set activo = false where id = pg_temp.u('07') returning 1 $$,
  'A1: no desactiva cuentas'
);
select lives_ok(
  $$ insert into public.usuarios (id, correo, nombre) values (pg_temp.u('09'), 'u09@roles.pgtap.test', 'Cuenta nueva') $$,
  'A1: crea la fila de una cuenta nueva'
);
select ok(
  exists (select 1 from public.usuarios where id = pg_temp.u('09')),
  'A1: ve la cuenta nueva (activa y sin rol) para asignarle uno'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Rol sin administración (monitor de sede de B): solo lo suyo y no escribe
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('06');
set local role authenticated;
select is((select count(*) from public.usuarios), 1::bigint, 'Monitor: solo ve su cuenta');
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id)
     values (pg_temp.u('07'), 'monitor_sede', '55555555-0000-4000-a000-0000000000c3', pg_temp.sede('BOG')) $$,
  '42501', null, 'Monitor: no asigna roles'
);
select throws_ok(
  $$ insert into public.usuarios (id, correo, nombre) values (gen_random_uuid(), 'x@roles.pgtap.test', 'X') $$,
  '42501', null, 'Monitor: no crea usuarios'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Superadministrador (S1): ve todo, desactiva y reactiva
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('01');
set local role authenticated;
select is(
  (select count(*) from public.usuarios where correo like '%@roles.pgtap.test'),
  9::bigint,
  'S1: ve todas las cuentas'
);
select lives_ok(
  $$ update public.usuarios set activo = false where id = pg_temp.u('04') $$,
  'S1: desactiva al administrador del programa B'
);
select ok(
  (select desactivado_en is not null from public.usuarios where id = pg_temp.u('04')),
  'La fecha de desactivación la pone la base'
);
reset role;

-- Una persona desactivada pierde el acceso en su siguiente consulta, aunque conserve sus roles: todas
-- las funciones de apoyo la excluyen.
select pg_temp.como('04');
set local role authenticated;
select is((select privado.roles_vigentes()), '{}'::public.rol_plataforma[], 'Desactivado: roles_vigentes vacío');
select is((select privado.programas_administrados()), '{}'::uuid[], 'Desactivado: no administra programas');
select is((select privado.cohortes_administradas()), '{}'::uuid[], 'Desactivado: no administra cohortes');
select is((select privado.usuarios_administrables()), '{}'::uuid[], 'Desactivado: no ve usuarios administrables');
select is_empty(
  $$ select 1 from public.cohortes where id = '55555555-0000-4000-a000-0000000000c3' $$,
  'Desactivado: ya no ve la estructura'
);
select throws_ok(
  $$ insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id)
     values (pg_temp.u('07'), 'monitor_sede', '55555555-0000-4000-a000-0000000000c3', pg_temp.sede('BOG')) $$,
  '42501', null, 'Desactivado: ya no asigna roles en su programa'
);
reset role;

select pg_temp.como('01');
set local role authenticated;
select lives_ok(
  $$ update public.usuarios set activo = true where id = pg_temp.u('04') $$,
  'S1: reactiva la cuenta'
);
select is(
  (select desactivado_en from public.usuarios where id = pg_temp.u('04')),
  null,
  'Al reactivar se limpia la fecha de desactivación'
);
select throws_ok(
  $$ update public.usuarios set activo = false where id = pg_temp.u('01') $$,
  '55000', null, 'Nadie desactiva su propia cuenta'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- La plataforma nunca se queda sin superadministrador activo
-- ---------------------------------------------------------------------------------------------------
-- Se retiran los superadministradores de la semilla: quedan S1 y S2.
update public.roles_asignados set activo = false
where rol = 'superadministrador' and activo and usuario_id not in (pg_temp.u('01'), pg_temp.u('02'));

select pg_temp.como('01');
set local role authenticated;
select lives_ok(
  $$ update public.roles_asignados set activo = false where usuario_id = pg_temp.u('02') and rol = 'superadministrador' $$,
  'S1: retira a otro superadministrador si queda uno'
);
select throws_ok(
  $$ update public.roles_asignados set activo = false where usuario_id = pg_temp.u('01') and rol = 'superadministrador' $$,
  '55000', null, 'No se retira el último superadministrador activo'
);
reset role;
select throws_ok(
  $$ update public.usuarios set activo = false where id = pg_temp.u('01') $$,
  '55000', null, 'Ni desde el servidor se desactiva al último superadministrador'
);

-- ---------------------------------------------------------------------------------------------------
-- Historial (criterio 2): quién asignó, quién retiró, quién desactivó y qué cambió
-- ---------------------------------------------------------------------------------------------------
select results_eq(
  $$ select usuario_id, despues ->> 'rol', despues ->> 'activo' from public.auditoria
     where tabla = 'roles_asignados' and registro_id = current_setting('prueba.rol_asignado')
       and accion = 'insercion' $$,
  $$ values (pg_temp.u('03'), 'monitor_sede', 'true') $$,
  'La auditoría guarda la asignación y quién la hizo'
);
select results_eq(
  $$ select a.usuario_id, a.antes ->> 'activo', a.despues ->> 'activo', a.despues ->> 'retirado_por'
     from public.auditoria a join public.roles_asignados r on r.id::text = a.registro_id
     where a.tabla = 'roles_asignados' and r.usuario_id = pg_temp.u('05') and a.accion = 'actualizacion' $$,
  $$ values (pg_temp.u('03'), 'true', 'false', pg_temp.u('03')::text) $$,
  'La auditoría guarda el retiro: quién, antes y después'
);
select results_eq(
  $$ select usuario_id, despues ->> 'activo' from public.auditoria
     where tabla = 'usuarios' and registro_id = pg_temp.u('04')::text and accion = 'actualizacion'
     order by fecha, id $$,
  $$ values (pg_temp.u('01'), 'false'), (pg_temp.u('01'), 'true') $$,
  'La auditoría guarda la desactivación y la reactivación, con quién las hizo'
);
select ok(
  exists (
    select 1 from public.auditoria
    where tabla = 'usuarios' and registro_id = pg_temp.u('09')::text and accion = 'insercion'
      and usuario_id = pg_temp.u('03')
  ),
  'La auditoría guarda quién creó una cuenta'
);

-- ---------------------------------------------------------------------------------------------------
-- Integridad
-- ---------------------------------------------------------------------------------------------------
select throws_ok(
  $$ update public.roles_asignados set retirado_en = null where usuario_id = pg_temp.u('05') $$,
  '55000', null, 'Ni desde el servidor se reescribe el retiro de un rol'
);
select throws_ok(
  $$ update public.usuarios set correo = 'otro@roles.pgtap.test' where id = pg_temp.u('07') $$,
  '55000', null, 'El correo de un usuario no cambia'
);

select * from finish();
rollback;
