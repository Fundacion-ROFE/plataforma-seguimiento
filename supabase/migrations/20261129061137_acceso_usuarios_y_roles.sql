-- HU-01 · Acceso: usuarios de la plataforma, roles asignados con alcance y Auth Hook.
--
-- Supabase Auth solo identifica (auth.users). Quién usa la app y con qué rol vive en tablas propias.
-- La autorización la hace RLS leyendo estas tablas en cada consulta, así un cambio de rol aplica en la
-- siguiente acción del usuario (criterio de HU-02). El claim roles_app del token solo orienta la
-- navegación. Ver docs/decisiones/0004-autenticacion-y-roles.md.
--
-- Patrón obligatorio: en las políticas, las funciones de apoyo se llaman envueltas en select, por ejemplo
-- (select privado.es_superadministrador()), para que se evalúen una vez por consulta y no por fila.

-- ---------------------------------------------------------------------------------------------------
-- Esquema privado: funciones de apoyo de RLS y Auth Hook. No está entre los esquemas que expone la API.
-- ---------------------------------------------------------------------------------------------------
create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, supabase_auth_admin;
-- Ninguna función nueva creada por postgres queda ejecutable por PUBLIC (y por tanto por anon o
-- authenticated) por defecto: cada una da su EXECUTE explícito. Tiene que ser global: en Postgres los
-- privilegios por defecto "in schema" solo agregan permisos, no quitan el EXECUTE de PUBLIC.
alter default privileges for role postgres revoke execute on functions from public;

-- ---------------------------------------------------------------------------------------------------
-- Roles de la plataforma (docs/plan.md, Roles y permisos). "Participante" llega en una fase posterior;
-- la cuenta de integración no es un usuario (usa claves por integración).
-- ---------------------------------------------------------------------------------------------------
create type public.rol_plataforma as enum (
  'superadministrador',
  'administrador_programa',
  'coordinador',
  'monitor_sede',
  'monitor_sesion',
  'consulta'
);

-- ---------------------------------------------------------------------------------------------------
-- usuarios: quién usa la app. Una fila por cuenta de Supabase Auth. No se borra: se desactiva (RF-12).
-- ---------------------------------------------------------------------------------------------------
create table public.usuarios (
  id uuid primary key references auth.users (id) on delete restrict,
  correo text not null,
  nombre text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  desactivado_en timestamptz,
  constraint usuarios_correo_normalizado check (correo = lower(btrim(correo)) and correo <> ''),
  constraint usuarios_nombre_no_vacio check (btrim(nombre) <> ''),
  constraint usuarios_desactivacion_coherente check (activo = (desactivado_en is null))
);

create unique index usuarios_correo_unico on public.usuarios (correo);

comment on table public.usuarios is 'Usuarios de la plataforma (equipo de la Fundación). Supabase Auth solo identifica.';

-- ---------------------------------------------------------------------------------------------------
-- roles_asignados: rol con alcance por programa, cohorte y sede. Un usuario puede tener varios.
-- programa_id, cohorte_id y sede_id se vuelven llaves foráneas en HU-03, cuando existan esas tablas.
-- ---------------------------------------------------------------------------------------------------
create table public.roles_asignados (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuarios (id) on delete restrict,
  rol public.rol_plataforma not null,
  programa_id uuid,
  cohorte_id uuid,
  sede_id uuid,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  creado_por uuid references public.usuarios (id) on delete restrict
);

-- Un mismo rol con el mismo alcance no se asigna dos veces mientras esté activo.
create unique index roles_asignados_unico
  on public.roles_asignados (usuario_id, rol, programa_id, cohorte_id, sede_id)
  nulls not distinct
  where activo;

create index roles_asignados_usuario_activo on public.roles_asignados (usuario_id) where activo;

comment on table public.roles_asignados is 'Roles de cada usuario con su alcance (programa, cohorte, sede).';

-- ---------------------------------------------------------------------------------------------------
-- Funciones de apoyo de RLS. security definer para leer roles sin depender de las políticas de las
-- propias tablas (evita recursión). search_path vacío: todo va calificado.
-- ---------------------------------------------------------------------------------------------------
create function privado.roles_vigentes()
returns public.rol_plataforma[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct r.rol order by r.rol), '{}')
  from public.roles_asignados r
  join public.usuarios u on u.id = r.usuario_id
  where r.usuario_id = (select auth.uid())
    and r.activo
    and u.activo;
$$;

comment on function privado.roles_vigentes() is
  'Roles activos del usuario de la sesión (vacío si no tiene o está desactivado). Úsala como (select privado.roles_vigentes()).';

create function privado.es_superadministrador()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select 'superadministrador'::public.rol_plataforma = any (privado.roles_vigentes());
$$;

comment on function privado.es_superadministrador() is
  'true si el usuario de la sesión es superadministrador activo. Úsala como (select privado.es_superadministrador()).';

revoke all on function privado.roles_vigentes() from public, anon;
revoke all on function privado.es_superadministrador() from public, anon;
grant execute on function privado.roles_vigentes() to authenticated;
grant execute on function privado.es_superadministrador() to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Permisos de la API (en el proyecto no hay permisos automáticos: docs/decisiones/0002).
-- authenticated: solo lectura, filtrada por RLS. La gestión de usuarios y roles llega en HU-02.
-- anon: ningún permiso (sin sesión no se ve nada).
-- service_role: lectura y escritura sin borrado, solo desde el servidor (creación de cuentas en HU-02 y
-- preparación de pruebas). Nunca se expone al navegador.
-- ---------------------------------------------------------------------------------------------------
-- revoke all también quita TRUNCATE, REFERENCES, TRIGGER y MAINTAIN, que Supabase concede por defecto
-- a estos roles en las tablas nuevas de public aunque la API no las exponga.
revoke all on public.usuarios, public.roles_asignados from anon, authenticated, service_role;
grant select on public.usuarios, public.roles_asignados to authenticated;
grant select, insert, update on public.usuarios, public.roles_asignados to service_role;

-- ---------------------------------------------------------------------------------------------------
-- RLS (el disparador ensure_rls ya la activa; se deja explícito).
-- ---------------------------------------------------------------------------------------------------
alter table public.usuarios enable row level security;
alter table public.roles_asignados enable row level security;

create policy "usuarios: ver la propia cuenta o todas si es superadministrador"
  on public.usuarios
  for select
  to authenticated
  using (id = (select auth.uid()) or (select privado.es_superadministrador()));

create policy "roles_asignados: ver los propios o todos si es superadministrador"
  on public.roles_asignados
  for select
  to authenticated
  using (usuario_id = (select auth.uid()) or (select privado.es_superadministrador()));

-- ---------------------------------------------------------------------------------------------------
-- Auth Hook (Custom Access Token): agrega roles_app al token. Solo orienta la navegación.
-- security definer: lee las tablas como su dueño, sin dar permisos de tabla a supabase_auth_admin.
-- ---------------------------------------------------------------------------------------------------
create function privado.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  roles jsonb;
begin
  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'rol', r.rol,
               'programa_id', r.programa_id,
               'cohorte_id', r.cohorte_id,
               'sede_id', r.sede_id
             )
             order by r.rol, r.programa_id, r.cohorte_id, r.sede_id
           ),
           '[]'::jsonb
         )
    into roles
  from public.roles_asignados r
  join public.usuarios u on u.id = r.usuario_id
  where r.usuario_id = (event ->> 'user_id')::uuid
    and r.activo
    and u.activo;

  return jsonb_set(event, '{claims,roles_app}', roles);
end;
$$;

comment on function privado.custom_access_token_hook(jsonb) is
  'Auth Hook: agrega el claim roles_app (roles activos con su alcance). La autorización la hace RLS.';

revoke all on function privado.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function privado.custom_access_token_hook(jsonb) to supabase_auth_admin;
