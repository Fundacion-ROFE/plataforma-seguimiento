-- HU-04 · Importar participantes: quién importa, vista previa sin escritura, todo o nada, persona
-- existente reutilizada sin cambiar sus datos, monitor de ciudad y aliado válidos, duplicado de documento
-- en toda alta (pendiente #1 de HU-06), cohorte cerrada, límite de filas, traza y RLS de importaciones.
-- Usa sus propios usuarios, programas, cohortes y personas ficticios; las sedes y los tipos de documento
-- vienen de los datos iniciales. Todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(45);

-- ---------------------------------------------------------------------------------------------------
-- Datos ficticios
-- ---------------------------------------------------------------------------------------------------
-- 01 superadministrador · 02 admin del programa A · 03 coordinador A/BOG · 04 monitor de sede A/BOG
-- 05 admin del programa B · 06 monitor de sede A/MED · 07 monitor de sede A/BOG con el rol retirado
insert into auth.users (id, email, aud, role)
select ('66666666-0000-4000-a000-0000000000' || n)::uuid, 'u' || n || '@importacion.pgtap.test',
       'authenticated', 'authenticated'
from unnest(array['01', '02', '03', '04', '05', '06', '07']) as n;

insert into public.usuarios (id, correo, nombre)
select id, email, 'Prueba ' || split_part(email, '@', 1)
from auth.users where email like '%@importacion.pgtap.test';

insert into public.programas (id, codigo, nombre)
values
  ('77777777-0000-4000-a000-00000000000a', 'IMP-A', 'Programa de importación A'),
  ('77777777-0000-4000-a000-00000000000b', 'IMP-B', 'Programa de importación B');
-- a1: cohorte en curso del programa A · a2: cohorte del programa A que se cierra
insert into public.cohortes (id, programa_id, anio, fecha_inicio, fecha_fin)
values
  ('77777777-0000-4000-a000-0000000000a1', '77777777-0000-4000-a000-00000000000a', 2095, '2095-03-01', '2095-11-30'),
  ('77777777-0000-4000-a000-0000000000a2', '77777777-0000-4000-a000-00000000000a', 2096, '2096-03-01', '2096-11-30');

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
create function pg_temp.a1() returns uuid language sql as $$
  select '77777777-0000-4000-a000-0000000000a1'::uuid;
$$;
create function pg_temp.grupo(codigo text) returns uuid language sql as $$
  select id from public.grupos where cohorte_id = pg_temp.a1() and grupos.codigo = $1;
$$;
create function pg_temp.aliado(nombre text) returns uuid language sql as $$
  select id from public.aliados where aliados.nombre = $1;
$$;
-- Una fila de la importación, ya validada por la aplicación, en la Ciudad BOG con el monitor 04.
create function pg_temp.fila(
  n integer, numero text, correo text, celular text,
  tipo uuid default null, sede text default 'BOG', grupo text default 'BOG-01',
  monitor uuid default '66666666-0000-4000-a000-000000000004', aliado text default 'Aliado pgTAP',
  ruta text default 'basica', nombres text default 'Nombre'
) returns jsonb language sql as $$
  select jsonb_build_object(
    'fila', n, 'tipo_documento_id', coalesce(tipo, pg_temp.tipo('CO', 'cc')), 'numero_documento', numero,
    'nombres', nombres, 'apellidos', 'Prueba', 'correo', correo, 'celular', celular,
    'celular_alterno', null, 'fecha_nacimiento', '2008-05-04', 'genero', 'femenino',
    'situacion_escolar', 'colegio', 'grado', '10', 'institucion', 'Colegio de prueba',
    'sede_id', pg_temp.sede(sede), 'grupo_id', pg_temp.grupo(grupo), 'aliado_id', pg_temp.aliado(aliado),
    'ruta', ruta, 'monitor_sede_id', monitor
  );
$$;
grant execute on function pg_temp.sede(text), pg_temp.tipo(text, text), pg_temp.a1(), pg_temp.grupo(text),
  pg_temp.aliado(text), pg_temp.u(text),
  pg_temp.fila(integer, text, text, text, uuid, text, text, uuid, text, text, text)
  to authenticated;

insert into public.cohorte_sedes (cohorte_id, sede_id)
values
  (pg_temp.a1(), pg_temp.sede('BOG')),
  (pg_temp.a1(), pg_temp.sede('MED')),
  ('77777777-0000-4000-a000-0000000000a2', pg_temp.sede('BOG'));
insert into public.grupos (cohorte_id, sede_id, codigo)
values (pg_temp.a1(), pg_temp.sede('BOG'), 'BOG-01'), (pg_temp.a1(), pg_temp.sede('MED'), 'MED-01');

insert into public.aliados (nombre, activo) values ('Aliado pgTAP', true), ('Aliado pgTAP inactivo', false);

insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id)
values
  (pg_temp.u('01'), 'superadministrador', null, null, null),
  (pg_temp.u('02'), 'administrador_programa', '77777777-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('03'), 'coordinador', null, pg_temp.a1(), pg_temp.sede('BOG')),
  (pg_temp.u('04'), 'monitor_sede', null, pg_temp.a1(), pg_temp.sede('BOG')),
  (pg_temp.u('05'), 'administrador_programa', '77777777-0000-4000-a000-00000000000b', null, null),
  (pg_temp.u('06'), 'monitor_sede', null, pg_temp.a1(), pg_temp.sede('MED')),
  (pg_temp.u('07'), 'monitor_sede', null, pg_temp.a1(), pg_temp.sede('BOG'));
update public.roles_asignados set activo = false where usuario_id = pg_temp.u('07');

-- E1: persona que ya existe (cédula), sin inscripción en a1 · E2: ya inscrita en a1
insert into public.personas (id, tipo_documento_id, numero_documento, nombres, apellidos, correo, celular)
values
  ('88888888-0000-4000-a000-0000000000e1', pg_temp.tipo('CO', 'cc'), '7780000001', 'Existente', 'Uno',
   'e1@importacion.pgtap.test', '+573009990001'),
  ('88888888-0000-4000-a000-0000000000e2', pg_temp.tipo('CO', 'cc'), '7780000002', 'Existente', 'Dos',
   'e2@importacion.pgtap.test', '+573009990002');
insert into public.inscripciones (persona_id, cohorte_id, sede_id)
values ('88888888-0000-4000-a000-0000000000e2', pg_temp.a1(), pg_temp.sede('BOG'));

update public.cohortes set estado = 'en_curso' where id = '77777777-0000-4000-a000-0000000000a2';
update public.cohortes set estado = 'cerrada' where id = '77777777-0000-4000-a000-0000000000a2';

-- ---------------------------------------------------------------------------------------------------
-- Permisos declarados
-- ---------------------------------------------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'public.importar_participantes(uuid, jsonb)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.verificar_importacion(uuid, jsonb)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.contexto_importacion(uuid)', 'EXECUTE'),
  'Las funciones de la importación las ejecuta authenticated'
);
select ok(
  not has_function_privilege('anon', 'public.importar_participantes(uuid, jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.verificar_importacion(uuid, jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.contexto_importacion(uuid)', 'EXECUTE'),
  'anon no ejecuta las funciones de la importación'
);
select ok(
  not has_function_privilege('authenticated', 'privado.puede_importar(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.validar_documento_unico()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.validar_inscripcion()', 'EXECUTE'),
  'Las funciones de apoyo de la importación no se ejecutan desde la API'
);
select ok(
  not has_table_privilege('authenticated', 'public.importaciones', 'INSERT')
  and not has_table_privilege('authenticated', 'public.importaciones', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.importaciones', 'DELETE')
  and not has_table_privilege('anon', 'public.importaciones', 'SELECT'),
  'importaciones: authenticated solo lee; anon nada'
);
select ok(
  not has_any_column_privilege('authenticated', 'public.inscripciones', 'UPDATE')
  and not has_any_column_privilege('authenticated', 'public.inscripciones', 'INSERT'),
  'inscripciones: authenticated no escribe directo (solo por importar_participantes)'
);

-- ---------------------------------------------------------------------------------------------------
-- Quién importa
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('03');
set local role authenticated;
select throws_ok(
  $$ select public.contexto_importacion(pg_temp.a1()) $$,
  'P0002', null, 'Coordinador: no ve el contexto de la importación'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(),
       jsonb_build_array(pg_temp.fila(1, '7780000101', 'n101@importacion.pgtap.test', '+573009990101'))) $$,
  'P0002', null, 'Coordinador: no importa'
);
reset role;

select pg_temp.como('03');
set local role authenticated;
select is(
  (select count(*) from public.cohortes_para_importar()), 0::bigint,
  'Coordinador: no tiene cohortes para importar'
);
reset role;

select pg_temp.como('05');
set local role authenticated;
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), '[]'::jsonb) $$,
  'P0002', null, 'Admin de otro programa: no verifica una importación de la cohorte'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(),
       jsonb_build_array(pg_temp.fila(1, '7780000101', 'n101@importacion.pgtap.test', '+573009990101'))) $$,
  'P0002', null, 'Admin de otro programa: no importa en la cohorte'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Contexto y vista previa (admin del programa A)
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('02');
set local role authenticated;

select is(
  (select array_agg(c.anio::int order by c.anio) from public.cohortes_para_importar() c
   where c.programa = 'Programa de importación A'),
  array[2095],
  'Admin del programa: puede importar en su cohorte abierta, no en la cerrada'
);
select is(
  (select count(*) from public.cohortes_para_importar() c where c.programa = 'Programa de importación B'),
  0::bigint,
  'Admin del programa: no ve cohortes de otros programas para importar'
);
select is(
  (select jsonb_array_length(public.contexto_importacion(pg_temp.a1()) -> 'sedes')),
  2,
  'Contexto: las dos Ciudades de la cohorte'
);
select is(
  (select array_agg(m ->> 'correo' order by m ->> 'correo')
   from jsonb_array_elements(public.contexto_importacion(pg_temp.a1()) -> 'monitores') m),
  array['u04@importacion.pgtap.test', 'u06@importacion.pgtap.test'],
  'Contexto: solo los monitores de sede vigentes de la cohorte'
);
select ok(
  not exists (
    select 1 from jsonb_array_elements(public.contexto_importacion(pg_temp.a1()) -> 'aliados') a
    where a ->> 'nombre' = 'Aliado pgTAP inactivo'
  ),
  'Contexto: los aliados inactivos no se ofrecen'
);

select is(
  public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000101', 'n101@importacion.pgtap.test', '+573009990101'),
    pg_temp.fila(2, '7780000001', 'e1@importacion.pgtap.test', '+573009990001', nombres => 'Otro'),
    pg_temp.fila(3, '7780000002', 'e2@importacion.pgtap.test', '+573009990002'),
    pg_temp.fila(4, '7780000001', 'n104@importacion.pgtap.test', '+573009990104', tipo => pg_temp.tipo('CO', 'ti')),
    pg_temp.fila(5, '7780000105', 'e1@importacion.pgtap.test', '+573009990001')
  )),
  jsonb_build_array(
    jsonb_build_object('fila', 1, 'personaExistente', false, 'yaInscrita', false, 'documentoOtroTipo', false,
      'correoDeOtra', false, 'celularDeOtra', false, 'difiere', '[]'::jsonb),
    jsonb_build_object('fila', 2, 'personaExistente', true, 'yaInscrita', false, 'documentoOtroTipo', false,
      'correoDeOtra', false, 'celularDeOtra', false, 'difiere', '["nombres", "apellidos", "fecha_nacimiento"]'::jsonb),
    jsonb_build_object('fila', 3, 'personaExistente', true, 'yaInscrita', true, 'documentoOtroTipo', false,
      'correoDeOtra', false, 'celularDeOtra', false, 'difiere', '["nombres", "apellidos", "fecha_nacimiento"]'::jsonb),
    jsonb_build_object('fila', 4, 'personaExistente', false, 'yaInscrita', false, 'documentoOtroTipo', true,
      'correoDeOtra', false, 'celularDeOtra', false, 'difiere', '[]'::jsonb),
    jsonb_build_object('fila', 5, 'personaExistente', false, 'yaInscrita', false, 'documentoOtroTipo', false,
      'correoDeOtra', true, 'celularDeOtra', true, 'difiere', '[]'::jsonb)
  ),
  'Vista previa: nueva, existente con datos distintos, ya inscrita, mismo número con otro tipo y correo y celular de otra'
);
select is(
  (select count(*) from public.importaciones),
  0::bigint,
  'La vista previa no guarda nada'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(),
       (select jsonb_agg(jsonb_build_object('fila', n)) from generate_series(1, 5001) n)) $$,
  '54000', null, 'Vista previa: más de 5.000 filas se rechaza'
);

-- ---------------------------------------------------------------------------------------------------
-- Importar
-- ---------------------------------------------------------------------------------------------------
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000101', 'n101@importacion.pgtap.test', '+573009990101'),
    pg_temp.fila(2, '7780000001', 'cambiado@importacion.pgtap.test', '+573009990199', nombres => 'Otro'),
    pg_temp.fila(3, '7780000103', 'n103@importacion.pgtap.test', '+573009990002', ruta => null, monitor => null)
  )) - 'importacionId',
  jsonb_build_object('personasCreadas', 2, 'personasReutilizadas', 1, 'inscripcionesCreadas', 3),
  'Admin del programa: importa dos personas nuevas y reutiliza la existente'
);
select is(
  (select nombres || ' ' || apellidos || ' ' || correo from public.personas
   where id = '88888888-0000-4000-a000-0000000000e1'),
  'Existente Uno e1@importacion.pgtap.test',
  'La persona existente conserva sus datos (no se sobrescriben con el Excel)'
);
select is(
  (select count(*) from public.inscripciones i
   where i.cohorte_id = pg_temp.a1() and i.importacion_id is not null
     and i.aliado_id = pg_temp.aliado('Aliado pgTAP') and i.grupo_id = pg_temp.grupo('BOG-01')),
  3::bigint,
  'Las inscripciones quedan con su grupo, aliado y la importación'
);
select is(
  (select count(*) from public.inscripciones i
   where i.cohorte_id = pg_temp.a1() and i.importacion_id is not null
     and i.ruta = 'basica' and i.monitor_sede_id = pg_temp.u('04')),
  2::bigint,
  'La ruta y el monitor de ciudad quedan guardados'
);
select is(
  (select count(*) from public.inscripciones i
   join public.personas p on p.id = i.persona_id
   where p.numero_documento = '7780000103' and i.ruta is null and i.monitor_sede_id is null),
  1::bigint,
  'La ruta y el monitor de ciudad pueden quedar vacíos para asignarlos después'
);
select is(
  (select personas_creadas || '/' || personas_reutilizadas || '/' || inscripciones_creadas || '/' || usuario_id
   from public.importaciones),
  '2/1/3/' || pg_temp.u('02'),
  'La traza de la importación guarda quién y cuántas'
);
reset role;
select is(
  (select count(*) from public.auditoria a
   where a.tabla in ('personas', 'inscripciones') and a.accion = 'insercion'
     and a.usuario_id = pg_temp.u('02') and a.motivo like 'Importación de participantes (%'),
  5::bigint,
  'Auditoría: cada persona e inscripción creada queda con quién la importó y el motivo'
);
select pg_temp.como('02');
set local role authenticated;
select is(
  current_setting('plataforma.motivo', true),
  '',
  'El motivo de la importación no queda puesto para otros cambios de la transacción'
);

-- Todo o nada
select throws_like(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000201', 'n201@importacion.pgtap.test', '+573009990201'),
       pg_temp.fila(2, '7780000202', 'n202@importacion.pgtap.test', '+573009990202', monitor => pg_temp.u('06'))
     )) $$,
  'Fila 2: %',
  'El monitor de otra Ciudad se rechaza y el error dice la fila'
);
select is(
  (select count(*) from public.personas where numero_documento in ('7780000201', '7780000202')),
  0::bigint,
  'Todo o nada: si una fila falla no se guarda ninguna'
);
select is(
  (select count(*) from public.importaciones),
  1::bigint,
  'Todo o nada: la importación fallida no deja traza a medias'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000203', 'n203@importacion.pgtap.test', '+573009990203', monitor => pg_temp.u('07')))) $$,
  '23514', null, 'Un monitor con el rol retirado se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000204', 'n204@importacion.pgtap.test', '+573009990204', aliado => 'Aliado pgTAP inactivo'))) $$,
  '23514', null, 'Un aliado inactivo se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000205', 'n205@importacion.pgtap.test', '+573009990205', sede => 'MED', monitor => pg_temp.u('06')))) $$,
  '23503', null, 'Un grupo de otra Ciudad se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000002', 'e2@importacion.pgtap.test', '+573009990002'))) $$,
  '23505', null, 'Una persona ya inscrita en la cohorte no se inscribe dos veces'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000001', 'n206@importacion.pgtap.test', '+573009990206', tipo => pg_temp.tipo('CO', 'ti')))) $$,
  '23505', null, 'Pendiente #1 de HU-06: el mismo número con otro tipo del mismo país no crea otra persona'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000207', 'e2@importacion.pgtap.test', '+573009990207'))) $$,
  '23505', null, 'El correo de otra persona se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000208', 'n208@importacion.pgtap.test', '+573009990208', tipo => gen_random_uuid()))) $$,
  '22023', null, 'Un tipo de documento que no existe se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes('77777777-0000-4000-a000-0000000000a2', jsonb_build_array(
       pg_temp.fila(1, '7780000209', 'n209@importacion.pgtap.test', '+573009990209'))) $$,
  '55000', null, 'Una cohorte cerrada no recibe participantes'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), '[]'::jsonb) $$,
  '54000', null, 'Una importación vacía se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(),
       (select jsonb_agg(jsonb_build_object('fila', n)) from generate_series(1, 5001) n)) $$,
  '54000', null, 'Más de 5.000 filas se rechaza'
);
select throws_ok(
  $$ insert into public.importaciones (cohorte_id) values (pg_temp.a1()) $$,
  '42501', null, 'importaciones no se escribe directo por la API'
);
reset role;

-- RLS de importaciones
select pg_temp.como('05');
set local role authenticated;
select is((select count(*) from public.importaciones), 0::bigint, 'Admin de otro programa: no ve la importación');
reset role;
select pg_temp.como('03');
set local role authenticated;
select is((select count(*) from public.importaciones), 0::bigint, 'Coordinador: no ve las importaciones');
reset role;
select pg_temp.como('01');
set local role authenticated;
select is((select count(*) from public.importaciones), 1::bigint, 'Superadministrador: ve la importación');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- El duplicado de documento aplica a toda alta, aun fuera de la importación (postgres)
-- ---------------------------------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos)
     values (pg_temp.tipo('CO', 'ti'), '7780000002', 'Directo', 'Prueba') $$,
  '23505', null, 'Alta directa: el mismo número con otro tipo del mismo país se rechaza'
);
select lives_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos)
     values (pg_temp.tipo('PA', 'pasaporte'), '7780000002', 'Directo', 'Prueba') $$,
  'Alta directa: el mismo número en otro país no es duplicado'
);

select * from finish();
rollback;
