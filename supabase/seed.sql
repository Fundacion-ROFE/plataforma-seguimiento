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
-- El alcance (programa, cohorte, sede) queda vacío hasta HU-03, cuando existan esas tablas.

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

  insert into public.roles_asignados (usuario_id, rol, creado_por)
  values
    ('00000000-0000-4000-a000-000000000001', 'superadministrador', null),
    ('00000000-0000-4000-a000-000000000002', 'administrador_programa', '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000003', 'coordinador', '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000004', 'consulta', '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000005', 'monitor_sede', '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000006', 'monitor_sesion', '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000007', 'monitor_sede', '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000007', 'monitor_sesion', '00000000-0000-4000-a000-000000000001'),
    ('00000000-0000-4000-a000-000000000009', 'coordinador', '00000000-0000-4000-a000-000000000001');
end;
$semilla$;
