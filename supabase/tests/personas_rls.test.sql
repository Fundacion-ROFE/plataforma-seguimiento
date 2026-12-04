-- HU-05 · Personas, inscripciones y búsqueda: permisos de la API, datos normalizados, unicidad (el
-- celular se puede compartir), quién ve a quién según sus inscripciones y búsqueda con RLS (decisión
-- 0007). Usa sus propios usuarios, programas, cohortes y personas ficticios; las sedes BOG y MED y los
-- tipos de documento vienen de los datos iniciales. Todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(55);

-- ---------------------------------------------------------------------------------------------------
-- Datos ficticios
-- ---------------------------------------------------------------------------------------------------
-- 01 superadministrador · 02 admin del programa A · 03 consulta del programa A · 04 coordinador A/BOG
-- 05 monitor de sede A/MED · 06 monitor de sesión A · 07 sin rol · 08 coordinador A/BOG desactivado
-- 09 admin del programa B · 10 coordinador A/BOG con el rol retirado
insert into auth.users (id, email, aud, role)
select ('66666666-0000-4000-a000-0000000000' || n)::uuid, 'u' || n || '@personas.pgtap.test',
       'authenticated', 'authenticated'
from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']) as n;

insert into public.usuarios (id, correo, nombre, activo, desactivado_en)
select id, email, 'Prueba ' || split_part(email, '@', 1), email <> 'u08@personas.pgtap.test',
       case when email = 'u08@personas.pgtap.test' then now() end
from auth.users where email like '%@personas.pgtap.test';

insert into public.programas (id, codigo, nombre)
values
  ('77777777-0000-4000-a000-00000000000a', 'PER-A', 'Programa de personas A'),
  ('77777777-0000-4000-a000-00000000000b', 'PER-B', 'Programa de personas B');
insert into public.cohortes (id, programa_id, anio, fecha_inicio, fecha_fin)
values
  ('77777777-0000-4000-a000-0000000000a1', '77777777-0000-4000-a000-00000000000a', 2096, '2096-03-01', '2096-11-30'),
  ('77777777-0000-4000-a000-0000000000b1', '77777777-0000-4000-a000-00000000000b', 2096, '2096-03-01', '2096-11-30');

create function pg_temp.sede(codigo text) returns uuid language sql as $$
  select id from public.sedes where sedes.codigo = $1;
$$;
create function pg_temp.tipo(pais text, codigo text) returns uuid language sql as $$
  select t.id from public.tipos_documento t join public.paises p on p.id = t.pais_id
  where p.codigo = $1 and t.codigo = $2;
$$;
create function pg_temp.u(n text) returns uuid language sql as $$
  select ('66666666-0000-4000-a000-0000000000' || n)::uuid;
$$;
create function pg_temp.como(usuario text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '66666666-0000-4000-a000-0000000000' || usuario, 'role', 'authenticated')::text, true);
$$;
-- Nombres de las personas de esta prueba que ve la sesión, en orden.
create function pg_temp.vistas() returns text[] language sql as $$
  select coalesce(array_agg(nombres order by nombres), '{}')
  from public.personas where correo like '%@personas.pgtap.test';
$$;
create function pg_temp.halladas(documento text, correo text, celulares text[]) returns text[] language sql as $$
  select coalesce(array_agg(b.nombres order by b.nombres), '{}')
  from public.buscar_personas(documento, correo, celulares) b;
$$;
grant execute on function pg_temp.vistas() to authenticated;
grant execute on function pg_temp.halladas(text, text, text[]) to authenticated;

insert into public.cohorte_sedes (cohorte_id, sede_id)
values
  ('77777777-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  ('77777777-0000-4000-a000-0000000000a1', pg_temp.sede('MED')),
  ('77777777-0000-4000-a000-0000000000b1', pg_temp.sede('BOG'));
insert into public.grupos (id, cohorte_id, sede_id, codigo)
values ('77777777-0000-4000-a000-0000000000f1', '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('BOG'), 'BOG-01');

insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id)
values
  (pg_temp.u('01'), 'superadministrador', null, null, null),
  (pg_temp.u('02'), 'administrador_programa', '77777777-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('03'), 'consulta', '77777777-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('04'), 'coordinador', null, '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  (pg_temp.u('05'), 'monitor_sede', null, '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('MED')),
  (pg_temp.u('06'), 'monitor_sesion', null, '77777777-0000-4000-a000-0000000000a1', null),
  (pg_temp.u('08'), 'coordinador', null, '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  (pg_temp.u('09'), 'administrador_programa', '77777777-0000-4000-a000-00000000000b', null, null),
  (pg_temp.u('10'), 'coordinador', null, '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('BOG'));
update public.roles_asignados set activo = false where usuario_id = pg_temp.u('10');

-- P1 A/BOG · P2 A/MED (comparte celular con P1) · P3 B/BOG · P4 sin inscripción · P5 A/BOG cédula de Panamá
insert into public.personas (id, tipo_documento_id, numero_documento, nombres, apellidos, correo, celular)
values
  ('88888888-0000-4000-a000-000000000001', pg_temp.tipo('CO', 'cc'), '9000000001', 'P1', 'Prueba', 'p1@personas.pgtap.test', '+573990000001'),
  ('88888888-0000-4000-a000-000000000002', pg_temp.tipo('CO', 'cc'), '9000000002', 'P2', 'Prueba', 'p2@personas.pgtap.test', '+573990000001'),
  ('88888888-0000-4000-a000-000000000003', pg_temp.tipo('CO', 'cc'), '9000000003', 'P3', 'Prueba', 'p3@personas.pgtap.test', '+573990000003'),
  ('88888888-0000-4000-a000-000000000004', pg_temp.tipo('CO', 'pasaporte'), 'AB900004', 'P4', 'Prueba', 'p4@personas.pgtap.test', null),
  ('88888888-0000-4000-a000-000000000005', pg_temp.tipo('PA', 'cedula'), '8-900-9005', 'P5', 'Prueba', 'p5@personas.pgtap.test', '+50760009005');
update public.personas set celular_alterno = '+573990000009' where id = '88888888-0000-4000-a000-000000000003';
-- P1 con todas las columnas llenas, para comprobar qué devuelve buscar_personas (más abajo).
update public.personas
set celular_alterno = '+573990000011', fecha_nacimiento = '2010-01-01', genero = 'femenino',
    situacion_escolar = 'colegio', grado = '9', institucion = 'Colegio Ficticio'
where id = '88888888-0000-4000-a000-000000000001';

insert into public.inscripciones (persona_id, cohorte_id, sede_id, grupo_id)
values
  ('88888888-0000-4000-a000-000000000001', '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('BOG'), '77777777-0000-4000-a000-0000000000f1'),
  ('88888888-0000-4000-a000-000000000002', '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('MED'), null),
  ('88888888-0000-4000-a000-000000000003', '77777777-0000-4000-a000-0000000000b1', pg_temp.sede('BOG'), null),
  ('88888888-0000-4000-a000-000000000005', '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('BOG'), null),
  -- P5 también está en el programa B: cada rol ve solo la inscripción de su alcance.
  ('88888888-0000-4000-a000-000000000005', '77777777-0000-4000-a000-0000000000b1', pg_temp.sede('BOG'), null);

-- ---------------------------------------------------------------------------------------------------
-- Permisos declarados
-- ---------------------------------------------------------------------------------------------------
select is_empty(
  $$ select r.rolname, t.tabla, p.privilegio
     from unnest(array['anon', 'authenticated', 'service_role']) as r(rolname)
     cross join unnest(array['public.personas', 'public.inscripciones']) as t(tabla)
     cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'])
       as p(privilegio)
     where has_table_privilege(r.rolname, t.tabla, p.privilegio)
       and not (r.rolname = 'authenticated' and p.privilegio = 'SELECT') $$,
  'personas e inscripciones: la API solo lee (HU-05), y en personas por columnas'
);
select ok(
  has_table_privilege('authenticated', 'public.inscripciones', 'SELECT')
  and has_column_privilege('authenticated', 'public.personas', 'numero_documento', 'SELECT')
  and has_column_privilege('authenticated', 'public.personas', 'celular_alterno', 'SELECT'),
  'authenticated lee las inscripciones y las columnas de personas que usa la búsqueda'
);
select is_empty(
  $$ select c.columna
     from unnest(array['fecha_nacimiento', 'genero', 'situacion_escolar', 'grado', 'institucion', 'creado_en'])
       as c(columna)
     where has_column_privilege('authenticated', 'public.personas', c.columna, 'SELECT') $$,
  'Los datos de menores (nacimiento, género, situación escolar, grado, institución) no se leen por la API'
);
select is_empty(
  $$ select n.nspname || '.' || p.proname
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'privado') and p.prosecdef
       and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%') $$,
  'Toda función security definer de public y privado fija su search_path'
);
select ok(
  has_function_privilege('authenticated', 'public.buscar_personas(text, text, text[])', 'EXECUTE')
  and not has_function_privilege('anon', 'public.buscar_personas(text, text, text[])', 'EXECUTE'),
  'buscar_personas: la ejecuta authenticated, no anon'
);
select ok(
  (select not prosecdef and proconfig @> array['search_path=""']
   from pg_proc where oid = 'public.buscar_personas(text, text, text[])'::regprocedure),
  'buscar_personas es security invoker (RLS decide qué devuelve) con search_path vacío'
);
select ok(
  not has_function_privilege('anon', 'privado.cohortes_con_acceso_por_programa()', 'EXECUTE')
  and not has_function_privilege('anon', 'privado.cohorte_sedes_con_acceso()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.validar_persona()', 'EXECUTE'),
  'Las funciones de apoyo no las ejecuta anon; el disparador de validación, nadie de la API'
);

set local role anon;
select throws_ok('select * from public.personas', '42501', null, 'anon: leer personas da permiso denegado');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Datos normalizados y unicidad (RF-02)
-- ---------------------------------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos)
     values (pg_temp.tipo('CO', 'cc'), '9000000001', 'Otra', 'Prueba') $$,
  '23505', null, 'El mismo tipo y número de documento no se repite'
);
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos, correo)
     values (pg_temp.tipo('CO', 'cc'), '9000000010', 'Otra', 'Prueba', 'p1@personas.pgtap.test') $$,
  '23505', null, 'El correo no se repite'
);
select is(
  (select count(*) from public.personas where celular = '+573990000001'),
  2::bigint,
  'El celular se puede compartir (familias): no es único'
);
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos)
     values (pg_temp.tipo('CO', 'cc'), '9.000.000.010', 'Otra', 'Prueba') $$,
  '23514', null, 'Un documento con puntos no se guarda (se guarda normalizado)'
);
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos)
     values (pg_temp.tipo('CO', 'cc'), '9000000AB1', 'Otra', 'Prueba') $$,
  '23514', null, 'Una cédula colombiana con letras no se guarda (formato numérico del tipo)'
);
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos)
     values (pg_temp.tipo('PA', 'cedula'), '89009006', 'Otra', 'Prueba') $$,
  '23514', null, 'Una cédula de Panamá sin sus guiones no se guarda'
);
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos, correo)
     values (pg_temp.tipo('CO', 'cc'), '9000000011', 'Otra', 'Prueba', 'Otra@Personas.pgtap.test') $$,
  '23514', null, 'Un correo con mayúsculas no se guarda'
);
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos, celular)
     values (pg_temp.tipo('CO', 'cc'), '9000000012', 'Otra', 'Prueba', '3990000012') $$,
  '23514', null, 'Un celular sin indicativo no se guarda'
);
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos, celular)
     values (pg_temp.tipo('CO', 'cc'), '9000000013', 'Otra', 'Prueba', '+19990000013') $$,
  '23514', null, 'Un celular de un país que no está en la plataforma no se guarda'
);
select is(
  (select documento_busqueda from public.personas where id = '88888888-0000-4000-a000-000000000005'),
  '89009005',
  'La clave de búsqueda quita los guiones de la cédula de Panamá'
);
select throws_ok(
  $$ insert into public.inscripciones (persona_id, cohorte_id, sede_id)
     values ('88888888-0000-4000-a000-000000000004', '77777777-0000-4000-a000-0000000000b1', pg_temp.sede('MED')) $$,
  '23503', null, 'La sede de una inscripción tiene que participar en su cohorte'
);
select throws_ok(
  $$ insert into public.inscripciones (persona_id, cohorte_id, sede_id, grupo_id)
     values ('88888888-0000-4000-a000-000000000004', '77777777-0000-4000-a000-0000000000a1', pg_temp.sede('MED'),
             '77777777-0000-4000-a000-0000000000f1') $$,
  '23503', null, 'El grupo de una inscripción tiene que ser de su misma sede'
);

-- ---------------------------------------------------------------------------------------------------
-- Quién ve a quién (por sus inscripciones)
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('01');
set local role authenticated;
select is(pg_temp.vistas(), array['P1', 'P2', 'P3', 'P4', 'P5'], 'Superadministrador: ve a todas, también sin inscripción');
reset role;

select pg_temp.como('02');
set local role authenticated;
select is(pg_temp.vistas(), array['P1', 'P2', 'P5'], 'Administrador de programa: solo las inscritas en su programa');
reset role;

select pg_temp.como('03');
set local role authenticated;
select is(pg_temp.vistas(), array['P1', 'P2', 'P5'], 'Consulta: solo las inscritas en su programa');
reset role;

select pg_temp.como('04');
set local role authenticated;
select is(pg_temp.vistas(), array['P1', 'P5'], 'Coordinador: solo las de su cohorte y ciudad');
select is(
  (select count(*) from public.inscripciones where persona_id = '88888888-0000-4000-a000-000000000005'),
  1::bigint,
  'Coordinador: de una persona visible solo ve la inscripción de su alcance, no la de otro programa'
);
select throws_ok(
  $$ select fecha_nacimiento from public.personas $$,
  '42501', null, 'Coordinador: no lee la fecha de nacimiento (dato de menores) por la API'
);
select is(
  (select count(*) from public.inscripciones where cohorte_id = '77777777-0000-4000-a000-0000000000a1'),
  2::bigint,
  'Coordinador: de la cohorte solo ve las inscripciones de su ciudad'
);
select throws_ok(
  $$ update public.personas set nombres = 'Cambio' where id = '88888888-0000-4000-a000-000000000001' $$,
  '42501', null, 'Coordinador: no edita personas en HU-05 (sin permiso de escritura)'
);
reset role;

select pg_temp.como('05');
set local role authenticated;
select is(pg_temp.vistas(), array['P2'], 'Monitor de sede: solo las de su cohorte y ciudad');
reset role;

select pg_temp.como('06');
set local role authenticated;
select is(pg_temp.vistas(), '{}'::text[], 'Monitor de sesión: no ve personas hasta que existan las sesiones');
reset role;

select pg_temp.como('07');
set local role authenticated;
select is(pg_temp.vistas(), '{}'::text[], 'Cuenta sin rol: no ve personas');
reset role;

select pg_temp.como('08');
set local role authenticated;
select is(pg_temp.vistas(), '{}'::text[], 'Coordinador desactivado: no ve personas aunque conserve el rol');
select is(pg_temp.halladas('9000000001', null, null), '{}'::text[], 'Coordinador desactivado: la búsqueda no lo encuentra');
select is(
  (select privado.cohorte_sedes_con_acceso()),
  '{}'::text[],
  'Coordinador desactivado: la función de apoyo devuelve vacío'
);
reset role;

select pg_temp.como('10');
set local role authenticated;
select is(pg_temp.vistas(), '{}'::text[], 'Coordinador con el rol retirado: no ve personas');
select is(pg_temp.halladas('9000000001', null, null), '{}'::text[], 'Coordinador con el rol retirado: la búsqueda no lo encuentra');
reset role;

select pg_temp.como('09');
set local role authenticated;
select is(pg_temp.vistas(), array['P3', 'P5'], 'Administrador de otro programa: solo las de su programa');
select throws_ok(
  $$ insert into public.inscripciones (persona_id, cohorte_id, sede_id)
     values ('88888888-0000-4000-a000-000000000004', '77777777-0000-4000-a000-0000000000b1', pg_temp.sede('BOG')) $$,
  '42501', null, 'Administrador de programa: no crea inscripciones en HU-05'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Búsqueda (HU-05): datos ya normalizados por el servidor, coincidencia exacta y RLS
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('04');
set local role authenticated;
select is(pg_temp.halladas('9000000001', null, null), array['P1'], 'Coordinador: encuentra por documento');
select is(pg_temp.halladas('89009005', null, null), array['P5'], 'Coordinador: encuentra la cédula de Panamá sin guiones');
select is(pg_temp.halladas(null, 'p1@personas.pgtap.test', null), array['P1'], 'Coordinador: encuentra por correo');
select is(
  pg_temp.halladas(null, null, array['+573990000001']),
  array['P1'],
  'Coordinador: por un celular compartido solo encuentra a quien está en su ciudad'
);
select is(pg_temp.halladas('9000000003', null, null), '{}'::text[], 'Coordinador: no encuentra a una persona de otro programa');
select is(pg_temp.halladas(null, null, null), '{}'::text[], 'Sin datos no devuelve a nadie');
select is(
  pg_temp.halladas(null, null, array['+573990000001', '+573990000002', '+573990000003', '+573990000004',
                                     '+573990000005', '+573990000006']),
  '{}'::text[],
  'Más de 5 celulares en una búsqueda no devuelve a nadie (no sirve para recorrer la base)'
);
select is(
  (select fecha_nacimiento from public.buscar_personas('9000000001', null, null)),
  null::date,
  'La búsqueda devuelve vacías las columnas que la API no puede leer'
);
reset role;

select pg_temp.como('01');
set local role authenticated;
select is(
  pg_temp.halladas(null, null, array['+573990000001']),
  array['P1', 'P2'],
  'Superadministrador: un celular compartido devuelve a las dos personas'
);
reset role;

select pg_temp.como('03');
set local role authenticated;
select is(pg_temp.halladas('9000000001', null, null), array['P1'], 'Consulta: encuentra en su programa');
select is(pg_temp.halladas('9000000003', null, null), '{}'::text[], 'Consulta: no encuentra fuera de su programa');
reset role;

select pg_temp.como('07');
set local role authenticated;
select is(pg_temp.halladas('9000000001', null, null), '{}'::text[], 'Cuenta sin rol: la búsqueda no encuentra a nadie');
reset role;

select pg_temp.como('09');
set local role authenticated;
select is(pg_temp.halladas(null, null, array['+573990000009']), array['P3'], 'También encuentra por el celular alterno');
reset role;

select pg_temp.como('05');
set local role authenticated;
select is(pg_temp.halladas('9000000001', null, null), '{}'::text[], 'Monitor de sede de otra ciudad: no encuentra a P1');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- buscar_personas devuelve las columnas por posición (setof personas): solo deben llegar llenas, y en su
-- lugar, las que authenticated puede leer. Si se agrega una columna a personas, llénala en P1 arriba.
-- ---------------------------------------------------------------------------------------------------
select is(
  (select array_agg(e.key order by e.key)
   from public.personas p, jsonb_each(to_jsonb(p)) e
   where p.id = '88888888-0000-4000-a000-000000000001' and e.value = 'null'::jsonb),
  null::text[],
  'La persona de prueba P1 tiene todas las columnas llenas'
);
select is(
  (select jsonb_strip_nulls(to_jsonb(b)) from public.buscar_personas('9000000001', null, null) b),
  (select jsonb_object_agg(e.key, e.value)
   from public.personas p, jsonb_each(to_jsonb(p)) e
   where p.id = '88888888-0000-4000-a000-000000000001'
     and has_column_privilege('authenticated', 'public.personas', e.key, 'SELECT')),
  'buscar_personas devuelve llenas, en su lugar, exactamente las columnas que authenticated puede leer'
);

-- ---------------------------------------------------------------------------------------------------
-- Auditoría (RF-61)
-- ---------------------------------------------------------------------------------------------------
select is(
  (select count(*) from public.auditoria
   where tabla = 'personas' and accion = 'insercion' and registro_id like '88888888-%'),
  5::bigint,
  'Auditoría: cada persona creada queda en el historial'
);

select * from finish();
rollback;
