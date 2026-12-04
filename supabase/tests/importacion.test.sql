-- HU-04 · Importar participantes: quién importa, vista previa sin escritura, todo o nada, persona
-- existente reutilizada sin cambiar sus datos (y, fuera del alcance, solo si coincide), monitor de ciudad,
-- aliado y grupo válidos, duplicado de documento en toda alta (pendiente #1 de HU-06), filas repetidas,
-- límite de uso, cohorte cerrada, límite de filas, traza y RLS de importaciones.
-- Usa sus propios usuarios, programas, cohortes y personas ficticios; las sedes y los tipos de documento
-- vienen de los datos iniciales. Todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(75);

-- ---------------------------------------------------------------------------------------------------
-- Datos ficticios
-- ---------------------------------------------------------------------------------------------------
-- 01 superadministrador · 02 admin del programa A · 03 coordinador A/BOG · 04 monitor de sede A/BOG
-- 05 admin del programa B · 06 monitor de sede A/MED · 07 monitor de sede A/BOG con el rol retirado
-- 08 consulta del programa A · 09 admin del programa A con el usuario desactivado
insert into auth.users (id, email, aud, role)
select ('66666666-0000-4000-a000-0000000000' || n)::uuid, 'u' || n || '@importacion.pgtap.test',
       'authenticated', 'authenticated'
from unnest(array['01', '02', '03', '04', '05', '06', '07', '08', '09']) as n;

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
-- Resultado de la vista previa para una fila (en el orden de las claves de verificar_importacion).
create function pg_temp.v(
  n integer, existente boolean default false, inscrita boolean default false, otro_tipo boolean default false,
  correo_otra boolean default false, celular_otra boolean default false, difiere jsonb default '[]',
  fuera boolean default false, coincide boolean default false
) returns jsonb language sql as $$
  select jsonb_build_object('fila', n, 'personaExistente', existente, 'fueraDeAlcance', fuera,
    'coincide', coincide, 'yaInscrita', inscrita, 'documentoOtroTipo', otro_tipo,
    'correoDeOtra', correo_otra, 'celularDeOtra', celular_otra, 'difiere', difiere);
$$;
grant execute on function pg_temp.sede(text), pg_temp.tipo(text, text), pg_temp.a1(), pg_temp.grupo(text),
  pg_temp.aliado(text), pg_temp.u(text),
  pg_temp.fila(integer, text, text, text, uuid, text, text, uuid, text, text, text),
  pg_temp.v(integer, boolean, boolean, boolean, boolean, boolean, jsonb, boolean, boolean)
  to authenticated;

insert into public.cohorte_sedes (cohorte_id, sede_id)
values
  (pg_temp.a1(), pg_temp.sede('BOG')),
  (pg_temp.a1(), pg_temp.sede('MED')),
  ('77777777-0000-4000-a000-0000000000a2', pg_temp.sede('BOG'));
insert into public.grupos (cohorte_id, sede_id, codigo)
values (pg_temp.a1(), pg_temp.sede('BOG'), 'BOG-01'), (pg_temp.a1(), pg_temp.sede('MED'), 'MED-01'),
       (pg_temp.a1(), pg_temp.sede('BOG'), 'BOG-99');
update public.grupos set activo = false where codigo = 'BOG-99' and cohorte_id = pg_temp.a1();

insert into public.aliados (nombre, activo) values ('Aliado pgTAP', true), ('Aliado pgTAP inactivo', false);

insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id)
values
  (pg_temp.u('01'), 'superadministrador', null, null, null),
  (pg_temp.u('02'), 'administrador_programa', '77777777-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('03'), 'coordinador', null, pg_temp.a1(), pg_temp.sede('BOG')),
  (pg_temp.u('04'), 'monitor_sede', null, pg_temp.a1(), pg_temp.sede('BOG')),
  (pg_temp.u('05'), 'administrador_programa', '77777777-0000-4000-a000-00000000000b', null, null),
  (pg_temp.u('06'), 'monitor_sede', null, pg_temp.a1(), pg_temp.sede('MED')),
  (pg_temp.u('07'), 'monitor_sede', null, pg_temp.a1(), pg_temp.sede('BOG')),
  (pg_temp.u('08'), 'consulta', '77777777-0000-4000-a000-00000000000a', null, null),
  (pg_temp.u('09'), 'administrador_programa', '77777777-0000-4000-a000-00000000000a', null, null);
update public.roles_asignados set activo = false where usuario_id = pg_temp.u('07');
update public.usuarios set activo = false where id = pg_temp.u('09');

-- E1: ya existe, inscrita en a2 (en el alcance del programa A), sin inscripción en a1
-- E2: ya inscrita en a1 · E3, E4 y E5: sin inscripciones (fuera del alcance del admin del programa A);
-- E3 tiene los mismos nombres, apellidos y fecha de nacimiento que pg_temp.fila; E5 no; E6 tiene los
-- mismos nombres y apellidos, pero sin fecha de nacimiento; E7 es como E3 (para probar el Excel sin fecha).
insert into public.personas (id, tipo_documento_id, numero_documento, nombres, apellidos, correo, celular,
                             fecha_nacimiento)
values
  ('88888888-0000-4000-a000-0000000000e1', pg_temp.tipo('CO', 'cc'), '7780000001', 'Existente', 'Uno',
   'e1@importacion.pgtap.test', '+573009990001', null),
  ('88888888-0000-4000-a000-0000000000e2', pg_temp.tipo('CO', 'cc'), '7780000002', 'Existente', 'Dos',
   'e2@importacion.pgtap.test', '+573009990002', null),
  ('88888888-0000-4000-a000-0000000000e3', pg_temp.tipo('CO', 'cc'), '7780000003', 'Nombre', 'Prueba',
   'e3@importacion.pgtap.test', '+573009990003', '2008-05-04'),
  ('88888888-0000-4000-a000-0000000000e4', pg_temp.tipo('CO', 'cc'), '7780000004', 'Existente', 'Cuatro',
   'e4@importacion.pgtap.test', '+573009990004', null),
  ('88888888-0000-4000-a000-0000000000e5', pg_temp.tipo('CO', 'cc'), '7780000005', 'Ajena', 'Cinco',
   'e5@importacion.pgtap.test', '+573009990005', '2001-01-01'),
  ('88888888-0000-4000-a000-0000000000e6', pg_temp.tipo('CO', 'cc'), '7780000006', 'Nombre', 'Prueba',
   'e6@importacion.pgtap.test', '+573009990006', null),
  ('88888888-0000-4000-a000-0000000000e7', pg_temp.tipo('CO', 'cc'), '7780000007', 'Nombre', 'Prueba',
   'e7@importacion.pgtap.test', '+573009990007', '2008-05-04');
insert into public.inscripciones (persona_id, cohorte_id, sede_id)
values
  ('88888888-0000-4000-a000-0000000000e1', '77777777-0000-4000-a000-0000000000a2', pg_temp.sede('BOG')),
  ('88888888-0000-4000-a000-0000000000e2', pg_temp.a1(), pg_temp.sede('BOG'));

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
  and not has_function_privilege('anon', 'public.contexto_importacion(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.cohortes_para_importar()', 'EXECUTE'),
  'anon no ejecuta las funciones de la importación'
);
select ok(
  not has_function_privilege('authenticated', 'privado.puede_importar(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.validar_documento_unico()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.validar_inscripcion()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.persona_en_alcance_importacion(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.lote_importacion_invalido(jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.registrar_uso_importacion(uuid, integer)', 'EXECUTE'),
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
select is(
  (select count(*) from public.cohortes_para_importar()), 0::bigint,
  'Coordinador: no tiene cohortes para importar'
);
reset role;

select pg_temp.como('04');
set local role authenticated;
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(),
       jsonb_build_array(pg_temp.fila(1, '7780000001', 'n101@importacion.pgtap.test', '+573009990101'))) $$,
  'P0002', null, 'Monitor de sede: no verifica una importación'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(),
       jsonb_build_array(pg_temp.fila(1, '7780000101', 'n101@importacion.pgtap.test', '+573009990101'))) $$,
  'P0002', null, 'Monitor de sede: no importa'
);
reset role;

select pg_temp.como('08');
set local role authenticated;
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(),
       jsonb_build_array(pg_temp.fila(1, '7780000001', 'n101@importacion.pgtap.test', '+573009990101'))) $$,
  'P0002', null, 'Consulta del programa: no verifica una importación'
);
select is(
  (select count(*) from public.cohortes_para_importar()), 0::bigint,
  'Consulta del programa: no tiene cohortes para importar'
);
reset role;

select pg_temp.como('09');
set local role authenticated;
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(),
       jsonb_build_array(pg_temp.fila(1, '7780000001', 'n101@importacion.pgtap.test', '+573009990101'))) $$,
  'P0002', null, 'Admin del programa con el usuario desactivado: no verifica una importación'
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
select ok(
  not exists (
    select 1 from jsonb_array_elements(public.contexto_importacion(pg_temp.a1()) -> 'grupos') g
    where g ->> 'codigo' = 'BOG-99'
  ),
  'Contexto: los grupos inactivos no se ofrecen'
);

select is(
  public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000101', 'n101@importacion.pgtap.test', '+573009990101'),
    pg_temp.fila(2, '7780000001', 'n102@importacion.pgtap.test', '+573009990001', nombres => 'Otro'),
    pg_temp.fila(3, '7780000002', 'e2@importacion.pgtap.test', '+573009990002'),
    pg_temp.fila(4, '7780000004', 'n104@importacion.pgtap.test', '+573009990104', tipo => pg_temp.tipo('CO', 'ti')),
    pg_temp.fila(5, '7780000105', 'e1@importacion.pgtap.test', '+573009990001')
  )),
  jsonb_build_array(
    pg_temp.v(1),
    pg_temp.v(2, existente => true, difiere => '["nombres", "apellidos", "correo", "fecha_nacimiento"]'),
    pg_temp.v(3, existente => true, inscrita => true, difiere => '["nombres", "apellidos", "fecha_nacimiento"]'),
    pg_temp.v(4, otro_tipo => true),
    pg_temp.v(5, correo_otra => true, celular_otra => true)
  ),
  'Vista previa: nueva, existente en el alcance con datos distintos, ya inscrita, mismo número con otro tipo y correo y celular de otra'
);
select is(
  public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000003', 'n103@importacion.pgtap.test', '+573009990103'),
    pg_temp.fila(2, '7780000005', 'n105@importacion.pgtap.test', '+573009990105')
  )),
  jsonb_build_array(
    pg_temp.v(1, existente => true, fuera => true, coincide => true),
    pg_temp.v(2, existente => true, fuera => true, coincide => false)
  ),
  'Vista previa: de una persona fuera del alcance no dice en qué difiere, solo si coincide'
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
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000301', 'n301@importacion.pgtap.test', '+573009990301'),
       pg_temp.fila(2, '7780000301', 'n302@importacion.pgtap.test', '+573009990302', tipo => pg_temp.tipo('CO', 'ti'))
     )) $$,
  '22023', null, 'Vista previa: un lote que repite el documento (con otro tipo) se rechaza'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000303', 'repetido@importacion.pgtap.test', '+573009990303'),
       pg_temp.fila(2, '7780000304', 'repetido@importacion.pgtap.test', '+573009990304')
     )) $$,
  '22023', null, 'Vista previa: un lote que repite el correo se rechaza'
);
reset role;
select is(
  (select count(*) || '/' || sum((a.despues ->> 'filas')::int) from public.auditoria a
   where a.accion = 'uso_importacion' and a.usuario_id = pg_temp.u('02')),
  '2/7',
  'Límite de uso: cada vista previa queda registrada con cuántas filas revisó'
);
select ok(
  not exists (
    select 1 from public.auditoria a
    where a.accion = 'uso_importacion' and (a.despues - 'filas') <> '{}'::jsonb
  ),
  'Límite de uso: el registro no guarda datos de las filas'
);

-- ---------------------------------------------------------------------------------------------------
-- Importar
-- ---------------------------------------------------------------------------------------------------
select pg_temp.como('02');
set local role authenticated;
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000101', 'n101@importacion.pgtap.test', '+573009990101'),
    pg_temp.fila(2, '7780000001', 'cambiado@importacion.pgtap.test', '+573009990199', nombres => 'Otro'),
    pg_temp.fila(3, '7780000103', 'n103@importacion.pgtap.test', '+573009990002', ruta => null, monitor => null),
    pg_temp.fila(4, '7780000003', 'n104@importacion.pgtap.test', '+573009990104')
  )) - 'importacionId',
  jsonb_build_object('personasCreadas', 2, 'personasReutilizadas', 2, 'inscripcionesCreadas', 4),
  'Admin del programa: importa dos personas nuevas y reutiliza la de su programa y la ajena que coincide'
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
  4::bigint,
  'Las inscripciones quedan con su grupo, aliado y la importación'
);
select is(
  (select count(*) from public.inscripciones i
   where i.cohorte_id = pg_temp.a1() and i.importacion_id is not null
     and i.ruta = 'basica' and i.monitor_sede_id = pg_temp.u('04')),
  3::bigint,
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
  '2/2/4/' || pg_temp.u('02'),
  'La traza de la importación guarda quién y cuántas'
);
reset role;
select is(
  (select count(*) from public.auditoria a
   where a.tabla in ('personas', 'inscripciones') and a.accion = 'insercion'
     and a.usuario_id = pg_temp.u('02') and a.motivo like 'Importación de participantes (%'),
  6::bigint,
  'Auditoría: cada persona e inscripción creada queda con quién la importó y el motivo'
);
select pg_temp.como('02');
set local role authenticated;
select is(
  current_setting('plataforma.motivo', true),
  '',
  'El motivo de la importación no queda puesto para otros cambios de la transacción'
);

-- Persona fuera del alcance que no coincide: no se inscribe (no sirve para traerla al programa).
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000005', 'n105@importacion.pgtap.test', '+573009990105'))),
  jsonb_build_object('error', '23505', 'fila', 1),
  'Una persona de otro programa con otros datos no se inscribe'
);
select is(
  (select count(*) from public.inscripciones where persona_id = '88888888-0000-4000-a000-0000000000e5'),
  0::bigint,
  'La persona de otro programa sigue sin inscripción'
);
select is(
  public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000006', 'n106@importacion.pgtap.test', '+573009990106'),
    pg_temp.fila(2, '7780000007', 'n107@importacion.pgtap.test', '+573009990107')
      || '{"fecha_nacimiento": null}'::jsonb
  )),
  jsonb_build_array(
    pg_temp.v(1, existente => true, fuera => true, coincide => false),
    pg_temp.v(2, existente => true, fuera => true, coincide => false)
  ),
  'Sin fecha de nacimiento (en la persona o en el Excel) no coincide: no bastan los nombres'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000006', 'n106@importacion.pgtap.test', '+573009990106')
      || '{"fecha_nacimiento": null}'::jsonb)),
  jsonb_build_object('error', '23505', 'fila', 1),
  'Una persona de otro programa sin fecha de nacimiento no se inscribe solo con los nombres'
);

-- Forma del lote: cada fila lleva su número, sin repetirlo (antes de registrar el uso).
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000601', 'n601@importacion.pgtap.test', '+573009990601') - 'fila',
       pg_temp.fila(2, '7780000602', 'n602@importacion.pgtap.test', '+573009990602', sede => 'XXX')
     )) $$,
  '22023', null, 'Una fila sin número se rechaza antes de tocar nada'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000603', 'n603@importacion.pgtap.test', '+573009990603'),
       pg_temp.fila(1, '7780000604', 'n604@importacion.pgtap.test', '+573009990604')
     )) $$,
  '22023', null, 'Un número de fila repetido se rechaza'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000605', 'n605@importacion.pgtap.test', '+573009990605')
         || '{"fila": 1.5}'::jsonb)) $$,
  '22023', null, 'Un número de fila que no es entero se rechaza'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000605', 'n605@importacion.pgtap.test', '+573009990605'),
       '"texto"'::jsonb)) $$,
  '22023', null, 'Un elemento que no es una fila se rechaza'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), '[]'::jsonb) $$,
  '54000', null, 'Una vista previa vacía se rechaza (no deja registros de uso vacíos)'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), null) $$,
  '54000', null, 'Una vista previa sin lote (null) se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), null) $$,
  '54000', null, 'Una importación sin lote (null) se rechaza y no deja traza vacía'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1048577, '7780000606', 'n606@importacion.pgtap.test', '+573009990606')
     )) $$,
  '22023', null, 'Un número de fila mayor que 1.048.576 se rechaza'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(2, '7780000607', 'n607@importacion.pgtap.test', '+573009990607') || '{"fila": 2.0}'::jsonb
     )) $$,
  '22023', null, 'Un número de fila escrito con decimales (2.0) se rechaza'
);

-- Todo o nada: la fila que falla devuelve su código y su número, sin el detalle de Postgres.
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000201', 'n201@importacion.pgtap.test', '+573009990201'),
    pg_temp.fila(2, '7780000202', 'n202@importacion.pgtap.test', '+573009990202', monitor => pg_temp.u('06'))
  )),
  jsonb_build_object('error', '23514', 'fila', 2),
  'El monitor de otra Ciudad se rechaza y el error dice solo el código y la fila'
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
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000203', 'n203@importacion.pgtap.test', '+573009990203', monitor => pg_temp.u('07')))) ->> 'error',
  '23514', 'Un monitor con el rol retirado se rechaza'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000204', 'n204@importacion.pgtap.test', '+573009990204', aliado => 'Aliado pgTAP inactivo'))) ->> 'error',
  '23514', 'Un aliado inactivo se rechaza'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000210', 'n210@importacion.pgtap.test', '+573009990210', grupo => 'BOG-99'))) ->> 'error',
  '23514', 'Un grupo inactivo se rechaza'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000205', 'n205@importacion.pgtap.test', '+573009990205', sede => 'MED', monitor => pg_temp.u('06')))) ->> 'error',
  '23503', 'Un grupo de otra Ciudad se rechaza'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000002', 'e2@importacion.pgtap.test', '+573009990002'))) ->> 'error',
  '23505', 'Una persona ya inscrita en la cohorte no se inscribe dos veces'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000004', 'n206@importacion.pgtap.test', '+573009990206', tipo => pg_temp.tipo('CO', 'ti')))) ->> 'error',
  '23505', 'Pendiente #1 de HU-06: el mismo número con otro tipo del mismo país no crea otra persona'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000207', 'e2@importacion.pgtap.test', '+573009990207'))) ->> 'error',
  '23505', 'El correo de otra persona se rechaza'
);
select is(
  public.importar_participantes(pg_temp.a1(), jsonb_build_array(
    pg_temp.fila(1, '7780000208', 'n208@importacion.pgtap.test', '+573009990208', tipo => gen_random_uuid()))) ->> 'error',
  '22023', 'Un tipo de documento que no existe se rechaza'
);
select throws_ok(
  $$ select public.importar_participantes(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000211', 'n211@importacion.pgtap.test', '+573009990211'),
       pg_temp.fila(2, '7780000211', 'n212@importacion.pgtap.test', '+573009990212')
     )) $$,
  '22023', null, 'Un lote que repite el documento se rechaza'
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

-- Límite de uso: 50.000 filas por hora por persona (el superadministrador también lo tiene).
insert into public.auditoria (tabla, registro_id, accion, usuario_id, despues)
values ('importaciones', pg_temp.a1()::text, 'uso_importacion', pg_temp.u('01'), '{"filas": 49999}');
select pg_temp.como('01');
set local role authenticated;
select lives_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000401', 'n401@importacion.pgtap.test', '+573009990401'))) $$,
  'Límite de uso: hasta 50.000 filas por hora se revisan'
);
select throws_ok(
  $$ select public.verificar_importacion(pg_temp.a1(), jsonb_build_array(
       pg_temp.fila(1, '7780000401', 'n401@importacion.pgtap.test', '+573009990401'))) $$,
  '54000', null, 'Límite de uso: pasadas las 50.000 filas en la hora, se rechaza'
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
select pg_temp.como('02');
set local role authenticated;
select is((select count(*) from public.importaciones), 1::bigint, 'Admin del programa: ve la importación de su cohorte');
reset role;
select pg_temp.como('01');
set local role authenticated;
select is((select count(*) from public.importaciones), 1::bigint, 'Superadministrador: ve la importación');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Reglas de la tabla personas que aplican a toda alta, aun fuera de la importación (postgres)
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
select throws_ok(
  $$ insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos)
     values (pg_temp.tipo('CO', 'cc'), '7780000501', repeat('a', 121), 'Prueba') $$,
  '23514', null, 'Alta directa: unos nombres de más de 120 caracteres se rechazan'
);

select * from finish();
rollback;
