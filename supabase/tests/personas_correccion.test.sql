-- HU-06 · Corregir el documento de una persona: permisos de la API, quién corrige a quién, motivo
-- obligatorio, posible duplicado (solo si el número es de OTRA persona), cohorte cerrada y auditoría con
-- el valor anterior y el nuevo (decisión 0008). Usa sus propios usuarios, programas, cohortes y personas
-- ficticios; las sedes y los tipos de documento vienen de los datos iniciales. Todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(47);

-- ---------------------------------------------------------------------------------------------------
-- Datos ficticios
-- ---------------------------------------------------------------------------------------------------
-- 01 superadministrador · 02 admin del programa A · 03 consulta del programa A · 04 coordinador A/BOG
-- 05 monitor de sede A/BOG · 06 monitor de sesión A · 07 sin rol · 08 coordinador A/BOG desactivado
-- 09 admin del programa B · 10 coordinador A/BOG con el rol retirado
insert into auth.users (id, email, aud, role)
select ('55555555-0000-4000-a000-0000000000' || n)::uuid, 'u' || n || '@correccion.pgtap.test',
       'authenticated', 'authenticated'
from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']) as n;

insert into public.usuarios (id, correo, nombre, activo, desactivado_en)
select id, email, 'Prueba ' || split_part(email, '@', 1), email <> 'u08@correccion.pgtap.test',
       case when email = 'u08@correccion.pgtap.test' then now() end
from auth.users where email like '%@correccion.pgtap.test';

insert into public.programas (id, codigo, nombre)
values
  ('44444444-0000-4000-a000-00000000000a', 'COR-A', 'Programa de corrección A'),
  ('44444444-0000-4000-a000-00000000000b', 'COR-B', 'Programa de corrección B');
-- a1: cohorte en curso del programa A · a2: cohorte del programa A que se cierra · b1: programa B
insert into public.cohortes (id, programa_id, anio, fecha_inicio, fecha_fin)
values
  ('44444444-0000-4000-a000-0000000000a1', '44444444-0000-4000-a000-00000000000a', 2097, '2097-03-01', '2097-11-30'),
  ('44444444-0000-4000-a000-0000000000a2', '44444444-0000-4000-a000-00000000000a', 2098, '2098-03-01', '2098-11-30'),
  ('44444444-0000-4000-a000-0000000000b1', '44444444-0000-4000-a000-00000000000b', 2097, '2097-03-01', '2097-11-30');

create function pg_temp.sede(codigo text) returns uuid language sql as $$
  select id from public.sedes where sedes.codigo = $1;
$$;
create function pg_temp.tipo(pais text, codigo text) returns uuid language sql as $$
  select t.id from public.tipos_documento t join public.paises p on p.id = t.pais_id
  where p.codigo = $1 and t.codigo = $2;
$$;
create function pg_temp.u(n text) returns uuid language sql as $$
  select ('55555555-0000-4000-a000-0000000000' || n)::uuid;
$$;
create function pg_temp.p(n text) returns uuid language sql as $$
  select ('33333333-0000-4000-a000-0000000000' || n)::uuid;
$$;
create function pg_temp.como(usuario text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '55555555-0000-4000-a000-0000000000' || usuario, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.sede(text), pg_temp.tipo(text, text), pg_temp.p(text) to authenticated;

insert into public.cohorte_sedes (cohorte_id, sede_id)
values
  ('44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  ('44444444-0000-4000-a000-0000000000a1', pg_temp.sede('MED')),
  ('44444444-0000-4000-a000-0000000000a2', pg_temp.sede('BOG')),
  ('44444444-0000-4000-a000-0000000000b1', pg_temp.sede('BOG'));

insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id)
values
  (pg_temp.u('01'), 'superadministrador', null, null, null),
  (pg_temp.u('02'), 'administrador_programa', '44444444-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('03'), 'consulta', '44444444-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('04'), 'coordinador', null, '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  (pg_temp.u('05'), 'monitor_sede', null, '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  (pg_temp.u('06'), 'monitor_sesion', null, '44444444-0000-4000-a000-0000000000a1', null),
  (pg_temp.u('08'), 'coordinador', null, '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  (pg_temp.u('09'), 'administrador_programa', '44444444-0000-4000-a000-00000000000b', null, null),
  (pg_temp.u('10'), 'coordinador', null, '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG'));
update public.roles_asignados set activo = false where usuario_id = pg_temp.u('10');

-- P1 TI A/BOG · P2 CC A/MED · P3 CC B/BOG · P4 CC sin inscripción · P5 cédula PA A/BOG
-- P6 CC en la cohorte cerrada a2/BOG · P7 cédula PA 81-2-3456 (misma clave de búsqueda que 8-1-23456)
insert into public.personas (id, tipo_documento_id, numero_documento, nombres, apellidos, correo)
values
  (pg_temp.p('01'), pg_temp.tipo('CO', 'ti'), '7770000001', 'P1', 'Prueba', 'p1@correccion.pgtap.test'),
  (pg_temp.p('02'), pg_temp.tipo('CO', 'cc'), '7770000002', 'P2', 'Prueba', 'p2@correccion.pgtap.test'),
  (pg_temp.p('03'), pg_temp.tipo('CO', 'cc'), '7770000003', 'P3', 'Prueba', 'p3@correccion.pgtap.test'),
  (pg_temp.p('04'), pg_temp.tipo('CO', 'cc'), '7770000004', 'P4', 'Prueba', 'p4@correccion.pgtap.test'),
  (pg_temp.p('05'), pg_temp.tipo('PA', 'cedula'), '8-12-3456', 'P5', 'Prueba', 'p5@correccion.pgtap.test'),
  (pg_temp.p('06'), pg_temp.tipo('CO', 'cc'), '7770000006', 'P6', 'Prueba', 'p6@correccion.pgtap.test'),
  (pg_temp.p('07'), pg_temp.tipo('PA', 'cedula'), '81-2-3456', 'P7', 'Prueba', 'p7@correccion.pgtap.test'),
  (pg_temp.p('08'), pg_temp.tipo('CO', 'cc'), '7770000008', 'P8', 'Prueba', 'p8@correccion.pgtap.test'),
  (pg_temp.p('09'), pg_temp.tipo('CO', 'cc'), '7770000009', 'P9', 'Prueba', 'p9@correccion.pgtap.test');

insert into public.inscripciones (persona_id, cohorte_id, sede_id)
values
  (pg_temp.p('01'), '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  (pg_temp.p('02'), '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('MED')),
  (pg_temp.p('03'), '44444444-0000-4000-a000-0000000000b1', pg_temp.sede('BOG')),
  (pg_temp.p('05'), '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG')),
  (pg_temp.p('06'), '44444444-0000-4000-a000-0000000000a2', pg_temp.sede('BOG'));
-- P8 egresada y P9 retirada en A/BOG: su inscripción ya no está vigente.
insert into public.inscripciones (persona_id, cohorte_id, sede_id, estado)
values
  (pg_temp.p('08'), '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG'), 'egresado'),
  (pg_temp.p('09'), '44444444-0000-4000-a000-0000000000a1', pg_temp.sede('BOG'), 'retirado');

update public.cohortes set estado = 'en_curso' where id = '44444444-0000-4000-a000-0000000000a2';
update public.cohortes set estado = 'cerrada' where id = '44444444-0000-4000-a000-0000000000a2';

-- Un tipo de documento desactivado.
insert into public.tipos_documento (pais_id, codigo, nombre, formato, minimo, maximo, activo)
select id, 'prueba_inactivo', 'Tipo inactivo de prueba', 'numerico', 1, 20, false
from public.paises where codigo = 'CO';

-- ---------------------------------------------------------------------------------------------------
-- Permisos declarados
-- ---------------------------------------------------------------------------------------------------
select is(
  (select array_agg(a.attname::text order by a.attname)
   from pg_attribute a
   where a.attrelid = 'public.personas'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', a.attrelid, a.attnum, 'UPDATE')),
  array['numero_documento', 'tipo_documento_id'],
  'authenticated solo puede cambiar el tipo y el número del documento'
);
select ok(
  not has_table_privilege('anon', 'public.personas', 'UPDATE')
  and not has_any_column_privilege('anon', 'public.personas', 'UPDATE'),
  'anon no cambia personas'
);
select ok(
  has_function_privilege('authenticated', 'public.corregir_documento(uuid, uuid, text, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.corregir_documento(uuid, uuid, text, text)', 'EXECUTE'),
  'corregir_documento: la ejecuta authenticated, no anon'
);
select ok(
  not has_function_privilege('authenticated', 'privado.validar_correccion_documento()', 'EXECUTE'),
  'El disparador de la corrección no se ejecuta desde la API'
);
select ok(
  not has_function_privilege('anon', 'privado.registrar_correccion_rechazada(uuid, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'privado.correcciones_rechazadas_recientes()', 'EXECUTE'),
  'anon no ejecuta las funciones de los intentos rechazados'
);

-- ---------------------------------------------------------------------------------------------------
-- Coordinador de A/BOG
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('04');
set local role authenticated;
select lives_ok(
  $$ select public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'cc'), '7770000001',
       'Cumplió 18 años y ya tiene cédula') $$,
  'Coordinador: pasa a P1 de tarjeta de identidad a cédula con el mismo número, sin aviso'
);
select throws_ok(
  $$ update public.personas set numero_documento = '7770000099' where id = pg_temp.p('01') $$,
  '22023', null, 'Un cambio directo por la API, sin motivo, se rechaza'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'cc'), '7770000098', 'corto') $$,
  '22023', null, 'Un motivo de menos de 10 caracteres se rechaza'
);
select throws_ok(
  $$ update public.personas set nombres = 'Cambio' where id = pg_temp.p('01') $$,
  '42501', null, 'Coordinador: no cambia otros datos personales'
);
select is(
  public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'cc'), '7770000002',
    'Número mal digitado en el Excel'),
  'posible_duplicado',
  'Posible duplicado: el número ya es de otra persona con el mismo tipo'
);
select is(
  current_setting('plataforma.motivo', true) || '|' || current_setting('plataforma.correccion_documento', true),
  '|',
  'Después de un posible duplicado no quedan puestos ni el motivo ni la señal de la corrección'
);
select is(
  public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'ti'), '7770000003',
    'Número mal digitado en el Excel'),
  'posible_duplicado',
  'Posible duplicado: el número ya es de otra persona con otro tipo del mismo país'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'prueba_inactivo'), '7770000097',
       'Tipo equivocado en el Excel') $$,
  '22023', null, 'Un tipo de documento desactivado no se usa'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'cc'), 'ABC123',
       'Número mal digitado en el Excel') $$,
  '23514', null, 'Un número que no tiene el formato de su tipo se rechaza'
);
select lives_ok(
  $$ select public.corregir_documento(pg_temp.p('05'), pg_temp.tipo('PA', 'cedula'), '8-1-23456',
       'Guiones mal ubicados en la cédula') $$,
  'Cédula de Panamá: 8-1-23456 no es duplicado de 81-2-3456 aunque sin guiones coincidan'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('02'), pg_temp.tipo('CO', 'cc'), '7770000092',
       'Número mal digitado en el Excel') $$,
  'P0002', null, 'Coordinador: no corrige a una persona de otra Ciudad'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('03'), pg_temp.tipo('CO', 'cc'), '7770000093',
       'Número mal digitado en el Excel') $$,
  'P0002', null, 'Coordinador: no corrige a una persona de otro programa'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('04'), pg_temp.tipo('CO', 'cc'), '7770000094',
       'Número mal digitado en el Excel') $$,
  'P0002', null, 'Coordinador: no corrige a una persona sin inscripción'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('08'), pg_temp.tipo('CO', 'cc'), '7770000088',
       'Número mal digitado en el Excel') $$,
  'P0002', null, 'Coordinador: no corrige a una persona egresada (inscripción no vigente)'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('09'), pg_temp.tipo('CO', 'cc'), '7770000089',
       'Número mal digitado en el Excel') $$,
  'P0002', null, 'Coordinador: no corrige a una persona retirada (inscripción no vigente)'
);
do $$ begin perform set_config('plataforma.motivo', 'Un motivo puesto por otra función', true); end $$;
select throws_ok(
  $$ update public.personas set numero_documento = '7770000095' where id = pg_temp.p('01') $$,
  '22023', null, 'Tampoco basta poner un motivo: el cambio tiene que venir de corregir_documento'
);
do $$ begin perform set_config('plataforma.motivo', '', true); end $$;

select throws_ok(
  $$ select privado.registrar_correccion_rechazada(pg_temp.p('01'), 'Un intento rechazado falso') $$,
  '42501', null, 'Nadie registra intentos rechazados fuera de corregir_documento'
);

-- Límite: con 5 intentos rechazados en una hora, la sesión no corrige más (el aviso de duplicado
-- responde si un número existe, también fuera de su alcance).
select is(
  (select array_agg(public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'cc'), '7770000003',
     'Número mal digitado en el Excel')) from generate_series(1, 3)),
  array['posible_duplicado', 'posible_duplicado', 'posible_duplicado'],
  'Tres intentos más con números de otras personas: 5 rechazados en total'
);
select throws_ok(
  $$ select public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'cc'), '7770000090',
       'Número mal digitado en el Excel') $$,
  '54000', null, 'Con 5 intentos rechazados en una hora, la sesión no corrige más documentos'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Roles que no corrigen
-- ---------------------------------------------------------------------------------------------------
create function pg_temp.intento_p1() returns text language sql as $$
  select $q$ select public.corregir_documento(pg_temp.p('01'), pg_temp.tipo('CO', 'cc'), '7770000091',
           'Número mal digitado en el Excel') $q$;
$$;
grant execute on function pg_temp.intento_p1() to authenticated;

select pg_temp.como('05');
set local role authenticated;
select throws_ok(pg_temp.intento_p1(), 'P0002', null, 'Monitor de sede de la misma Ciudad: no corrige (lo hará con una novedad)');
reset role;

select pg_temp.como('03');
set local role authenticated;
select throws_ok(pg_temp.intento_p1(), 'P0002', null, 'Consulta: no corrige');
reset role;

select pg_temp.como('06');
set local role authenticated;
select throws_ok(pg_temp.intento_p1(), 'P0002', null, 'Monitor de sesión: no corrige');
reset role;

select pg_temp.como('07');
set local role authenticated;
select throws_ok(pg_temp.intento_p1(), 'P0002', null, 'Cuenta sin rol: no corrige');
reset role;

select pg_temp.como('08');
set local role authenticated;
select throws_ok(pg_temp.intento_p1(), 'P0002', null, 'Coordinador desactivado: no corrige');
select is((select privado.cohorte_sedes_que_coordina()), '{}'::text[], 'Coordinador desactivado: la función de apoyo devuelve vacío');
reset role;

select pg_temp.como('10');
set local role authenticated;
select throws_ok(pg_temp.intento_p1(), 'P0002', null, 'Coordinador con el rol retirado: no corrige');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Administradores y superadministrador
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('09');
set local role authenticated;
select throws_ok(pg_temp.intento_p1(), 'P0002', null, 'Administrador de otro programa: no corrige');
select lives_ok(
  $$ select public.corregir_documento(pg_temp.p('03'), pg_temp.tipo('CO', 'cc'), '7770000033',
       'Número mal digitado en el Excel') $$,
  'Administrador de programa: corrige a una persona de su programa'
);
reset role;

select pg_temp.como('02');
set local role authenticated;
select is((select privado.cohortes_que_administra()) @> array['44444444-0000-4000-a000-0000000000a2'::uuid], true,
  'Administrador de programa: la función de apoyo incluye la cohorte cerrada de su programa');
select lives_ok(
  $$ select public.corregir_documento(pg_temp.p('06'), pg_temp.tipo('CO', 'cc'), '7770000066',
       'Número mal digitado en el Excel') $$,
  'Cohorte cerrada: el documento se corrige igual (es un dato de identidad, no de la estructura)'
);
select lives_ok(
  $$ select public.corregir_documento(pg_temp.p('08'), pg_temp.tipo('CO', 'cc'), '7770000080',
       'Número mal digitado en el Excel') $$,
  'Administrador de programa: corrige también a una persona egresada de su programa'
);
reset role;

select pg_temp.como('01');
set local role authenticated;
select lives_ok(
  $$ select public.corregir_documento(pg_temp.p('04'), pg_temp.tipo('CO', 'cc'), '7770000044',
       'Número mal digitado en el Excel') $$,
  'Superadministrador: corrige también a una persona sin inscripción'
);
select throws_ok(
  $$ select public.corregir_documento('33333333-0000-4000-a000-0000000000ff', pg_temp.tipo('CO', 'cc'),
       '7770000045', 'Número mal digitado en el Excel') $$,
  'P0002', null, 'Una persona que no existe responde igual que una sin permiso'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- El historial queda igual y el cambio queda auditado
-- ---------------------------------------------------------------------------------------------------
select is(
  (select t.codigo || ' ' || p.numero_documento
   from public.personas p join public.tipos_documento t on t.id = p.tipo_documento_id
   where p.id = pg_temp.p('01')),
  'cc 7770000001',
  'P1 conserva su id y ahora tiene cédula con el mismo número'
);
select is(
  (select count(*) from public.inscripciones where persona_id = pg_temp.p('01')),
  1::bigint,
  'La inscripción de P1 sigue conectada'
);
select is(
  (select count(*) from public.auditoria
   where tabla = 'personas' and registro_id = pg_temp.p('01')::text and accion in ('insercion', 'actualizacion')),
  2::bigint,
  'P1 tiene su alta y una sola corrección en el historial: los rechazos no cambian sus datos'
);
select is(
  (select array_agg(distinct jsonb_build_object('usuario', usuario_id, 'motivo', motivo, 'despues', despues)::text)
   from public.auditoria
   where tabla = 'personas' and registro_id = pg_temp.p('01')::text and accion = 'correccion_rechazada'),
  array[jsonb_build_object('usuario', pg_temp.u('04'), 'motivo', 'Número mal digitado en el Excel',
                           'despues', jsonb_build_object('causa', 'posible_duplicado'))::text],
  'Cada intento rechazado queda en la auditoría con quién y el motivo, sin el número probado'
);
select is(
  (select count(*) from public.auditoria
   where tabla = 'personas' and registro_id = pg_temp.p('01')::text and accion = 'correccion_rechazada'),
  5::bigint,
  'Los 5 intentos rechazados quedan registrados'
);
select is(
  (select jsonb_build_object('antes', antes, 'despues', despues, 'motivo', motivo, 'usuario', usuario_id)
   from public.auditoria
   where tabla = 'personas' and registro_id = pg_temp.p('01')::text and accion = 'actualizacion'),
  jsonb_build_object(
    'antes', jsonb_build_object('tipo_documento_id', pg_temp.tipo('CO', 'ti')),
    'despues', jsonb_build_object('tipo_documento_id', pg_temp.tipo('CO', 'cc')),
    'motivo', 'Cumplió 18 años y ya tiene cédula',
    'usuario', pg_temp.u('04')
  ),
  'Auditoría: tipo anterior y nuevo, motivo y quién lo corrigió'
);
select is(
  (select jsonb_build_object('antes', antes ->> 'numero_documento', 'despues', despues ->> 'numero_documento',
                             'clave', despues ->> 'documento_busqueda', 'usuario', usuario_id)
   from public.auditoria
   where tabla = 'personas' and registro_id = pg_temp.p('04')::text and accion = 'actualizacion'),
  jsonb_build_object('antes', '7770000004', 'despues', '7770000044', 'clave', '7770000044',
                     'usuario', pg_temp.u('01')),
  'Auditoría: número anterior y nuevo (también la clave de búsqueda) y quién lo corrigió'
);
select is(
  (select count(*) from public.auditoria
   where tabla = 'personas' and registro_id like '33333333-%' and accion = 'actualizacion'
     and coalesce(motivo, '') = ''),
  0::bigint,
  'Toda corrección del documento queda con su motivo'
);
select is(
  current_setting('plataforma.motivo', true),
  '',
  'El motivo no queda puesto para otros cambios de la misma transacción'
);

select * from finish();
rollback;
