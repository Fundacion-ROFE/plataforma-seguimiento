-- Datos de prueba para Supabase LOCAL. Se cargan con `npm run db:reiniciar`.
-- Solo datos ficticios: nunca datos reales de participantes ni del equipo.
-- NUNCA se aplica en la nube (no uses `supabase db push --include-seed`): la contraseña es pública.
--
-- Usuarios ficticios para entrar a la app en local (dominio reservado .test). Todos usan la contraseña
-- de prueba local definida abajo; también pueden entrar con enlace (el correo llega a Mailpit,
-- http://127.0.0.1:54324).
--
-- | Correo                          | Rol(es)                          | Vista inicial |
-- | superadmin@plataforma.test      | superadministrador               | /plataforma   |
-- | admin.programa@plataforma.test  | administrador_programa           | /programa     |
-- | coordinacion@plataforma.test    | coordinador                      | /sedes        |
-- | direccion@plataforma.test       | consulta                         | /indicadores  |
-- | monitor.sede@plataforma.test    | monitor_sede                     | /pendientes   |
-- | monitor.sesion@plataforma.test  | monitor_sesion                   | /sesiones     |
-- | monitor.doble@plataforma.test   | monitor_sede + monitor_sesion    | /pendientes   |
-- | sin.rol@plataforma.test         | (ninguno)                        | /sin-acceso   |
-- | desactivado@plataforma.test     | coordinador, usuario desactivado | /sin-acceso   |
--
-- Roles y alcance (HU-02 y HU-03): ver el bloque de estructura al final del archivo.

do $semilla$
declare
  clave_prueba constant text := 'Prueba-Local-2026!';
  u record;
begin
  for u in
    select *
    from (values
      ('00000000-0000-4000-a000-000000000001'::uuid, 'superadmin@plataforma.test', 'Superadministración Ficticia', true),
      ('00000000-0000-4000-a000-000000000002'::uuid, 'admin.programa@plataforma.test', 'Administración Ficticia', true),
      ('00000000-0000-4000-a000-000000000003'::uuid, 'coordinacion@plataforma.test', 'Coordinación Ficticia', true),
      ('00000000-0000-4000-a000-000000000004'::uuid, 'direccion@plataforma.test', 'Dirección Ficticia', true),
      ('00000000-0000-4000-a000-000000000005'::uuid, 'monitor.sede@plataforma.test', 'Monitor de Sede Ficticio', true),
      ('00000000-0000-4000-a000-000000000006'::uuid, 'monitor.sesion@plataforma.test', 'Monitor de Sesión Ficticio', true),
      ('00000000-0000-4000-a000-000000000007'::uuid, 'monitor.doble@plataforma.test', 'Monitor Doble Ficticio', true),
      ('00000000-0000-4000-a000-000000000008'::uuid, 'sin.rol@plataforma.test', 'Persona Sin Rol Ficticia', true),
      ('00000000-0000-4000-a000-000000000009'::uuid, 'desactivado@plataforma.test', 'Persona Desactivada Ficticia', false)
    ) as t (id, correo, nombre, activo)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.correo,
      extensions.crypt(clave_prueba, extensions.gen_salt('bf')), now(),
      '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
      '', '', '', ''
    );

    insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
    values (
      gen_random_uuid(), u.id, u.id::text,
      jsonb_build_object('sub', u.id::text, 'email', u.correo, 'email_verified', true),
      'email', now(), now()
    );

    insert into public.usuarios (id, correo, nombre, activo, desactivado_en)
    values (u.id, u.correo, u.nombre, u.activo, case when u.activo then null else now() end);
  end loop;

  -- Los roles se asignan en el bloque de estructura (HU-02: cada rol exige su alcance).
end;
$semilla$;

-- ---------------------------------------------------------------------------------------------------
-- Estructura ficticia (HU-03): cohorte JC 2026 cerrada y JC 2027 planeada, con sedes y grupos, y el
-- alcance de los usuarios de prueba. Los países, programas, sedes y aliados vienen de la migración.
-- ---------------------------------------------------------------------------------------------------
do $estructura$
declare
  jc uuid := (select id from public.programas where codigo = 'JC');
  c2026 uuid;
  c2027 uuid;
  sede record;
begin
  insert into public.cohortes (programa_id, anio, fecha_inicio, fecha_fin, fecha_corte_inicio, estado)
  values (jc, 2026, '2026-03-02', '2026-11-27', '2026-04-06', 'en_curso')
  returning id into c2026;
  insert into public.cohorte_sedes (cohorte_id, sede_id)
  select c2026, id from public.sedes where codigo in ('BOG', 'BAQ', 'MED', 'PAN', 'COL-UY');
  insert into public.grupos (cohorte_id, sede_id, codigo)
  select c2026, s.id, g.codigo
  from (values ('BOG', 'BOG-01'), ('BOG', 'BOG-02'), ('MED', 'MED-01'), ('PAN', 'PAN-01')) as g (sede, codigo)
  join public.sedes s on s.codigo = g.sede;
  select id into sede from public.sedes where codigo = 'BOG';

  -- Coordinación desactivada: su rol es de la cohorte 2026 (se asigna antes de cerrarla).
  insert into public.roles_asignados (usuario_id, rol, cohorte_id, sede_id, creado_por)
  values ('00000000-0000-4000-a000-000000000009', 'coordinador', c2026, sede.id,
          '00000000-0000-4000-a000-000000000001');
  update public.cohortes set estado = 'cerrada' where id = c2026;

  insert into public.cohortes (programa_id, anio, fecha_inicio, fecha_fin, fecha_corte_inicio)
  values (jc, 2027, '2027-03-01', '2027-11-26', '2027-04-05')
  returning id into c2027;
  insert into public.cohorte_sedes (cohorte_id, sede_id)
  select c2027, id from public.sedes where codigo in ('BOG', 'BAQ', 'CTG', 'GYL', 'PAY-UY');
  insert into public.grupos (cohorte_id, sede_id, codigo)
  select c2027, s.id, g.codigo
  from (values ('BOG', 'BOG-01'), ('BAQ', 'BAQ-01')) as g (sede, codigo)
  join public.sedes s on s.codigo = g.sede;

  -- Roles de los usuarios de prueba con su alcance (el programa de los roles por cohorte lo pone la base).
  insert into public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id, creado_por)
  values
    ('00000000-0000-4000-a000-000000000001', 'superadministrador', null, null, null, null),
    ('00000000-0000-4000-a000-000000000002', 'administrador_programa', jc, null, null, '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000003', 'coordinador', null, c2027, sede.id, '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000004', 'consulta', jc, null, null, '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000005', 'monitor_sede', null, c2027, sede.id, '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000006', 'monitor_sesion', null, c2027, null, '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000007', 'monitor_sede', null, c2027, sede.id, '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000007', 'monitor_sesion', null, c2027, null, '00000000-0000-4000-a000-000000000001');
end;
$estructura$;
