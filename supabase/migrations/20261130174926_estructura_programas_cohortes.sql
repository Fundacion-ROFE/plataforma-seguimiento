-- HU-03 · Estructura: países, tipos de documento, programas, sedes, aliados, cohortes por año, sedes de
-- cada cohorte y grupos. Más la auditoría genérica (RF-61, RNF-09) y el cierre y reapertura de cohortes.
-- Ver docs/decisiones/0005-estructura-y-cierre-de-cohortes.md.
--
-- Permisos: leer la estructura, cualquier usuario con un rol vigente (no tiene datos personales);
-- escribir, el superadministrador (todo) y el administrador de programa (cohortes, sedes de la cohorte y
-- grupos de sus programas). Nadie borra: se desactiva (activo) o se cierra (estado).
-- Patrón obligatorio: funciones de apoyo envueltas en (select ...) en las políticas.

-- ===================================================================================================
-- Tablas
-- ===================================================================================================
create table public.paises (
  id uuid primary key default gen_random_uuid(),
  codigo char(2) not null unique,
  nombre text not null,
  indicativo text not null,
  digitos_celular smallint not null,
  constraint paises_codigo_valido check (codigo ~ '^[A-Z]{2}$'),
  constraint paises_indicativo_valido check (indicativo ~ '^[0-9]{1,3}$'),
  constraint paises_digitos_validos check (digitos_celular between 6 and 12)
);

create table public.tipos_documento (
  id uuid primary key default gen_random_uuid(),
  pais_id uuid not null references public.paises (id),
  codigo text not null,
  nombre text not null,
  formato text not null,
  minimo smallint not null,
  maximo smallint not null,
  activo boolean not null default true,
  constraint tipos_documento_unico unique (pais_id, codigo),
  constraint tipos_documento_codigo_valido check (codigo ~ '^[a-z][a-z0-9_]*$'),
  constraint tipos_documento_formato_valido check (formato in ('numerico', 'alfanumerico', 'cedula_pa')),
  constraint tipos_documento_longitud_valida check (minimo > 0 and maximo >= minimo)
);

create table public.programas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nombre text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  constraint programas_codigo_valido check (codigo ~ '^[A-Z][A-Z0-9-]{1,19}$'),
  constraint programas_nombre_no_vacio check (btrim(nombre) <> '')
);

create table public.sedes (
  id uuid primary key default gen_random_uuid(),
  pais_id uuid not null references public.paises (id),
  codigo text not null unique,
  nombre text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  -- BOG, BAQ… o con sufijo de país cuando hace falta distinguir (COL-UY, PAY-UY).
  constraint sedes_codigo_valido check (codigo ~ '^[A-Z]{3}(-[A-Z]{2})?$'),
  constraint sedes_nombre_no_vacio check (btrim(nombre) <> '')
);

create table public.aliados (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  constraint aliados_nombre_no_vacio check (btrim(nombre) <> '')
);

create type public.estado_cohorte as enum ('planeada', 'en_curso', 'cerrada');

create table public.cohortes (
  id uuid primary key default gen_random_uuid(),
  programa_id uuid not null references public.programas (id),
  anio smallint not null,
  fecha_inicio date not null,
  fecha_fin date not null,
  fecha_corte_inicio date,
  estado public.estado_cohorte not null default 'planeada',
  creado_en timestamptz not null default now(),
  constraint cohortes_unica_por_programa_y_anio unique (programa_id, anio),
  constraint cohortes_anio_valido check (anio between 2020 and 2100),
  constraint cohortes_fechas_coherentes check (fecha_inicio < fecha_fin),
  constraint cohortes_corte_dentro check (
    fecha_corte_inicio is null or fecha_corte_inicio between fecha_inicio and fecha_fin
  )
);

create table public.cohorte_sedes (
  id uuid primary key default gen_random_uuid(),
  cohorte_id uuid not null references public.cohortes (id),
  sede_id uuid not null references public.sedes (id),
  creado_en timestamptz not null default now(),
  constraint cohorte_sedes_unica unique (cohorte_id, sede_id)
);

create table public.grupos (
  id uuid primary key default gen_random_uuid(),
  cohorte_id uuid not null references public.cohortes (id),
  sede_id uuid not null references public.sedes (id),
  codigo text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  constraint grupos_unico_en_cohorte unique (cohorte_id, codigo),
  -- La sede del grupo tiene que participar en la cohorte.
  constraint grupos_sede_de_la_cohorte foreign key (cohorte_id, sede_id)
    references public.cohorte_sedes (cohorte_id, sede_id),
  constraint grupos_codigo_valido check (codigo ~ '^[A-Z]{3}(-[A-Z]{2})?-[0-9]{2}$')
);

create index cohortes_programa on public.cohortes (programa_id);
create index cohorte_sedes_sede on public.cohorte_sedes (sede_id);
create index grupos_sede on public.grupos (cohorte_id, sede_id);
create index tipos_documento_pais on public.tipos_documento (pais_id);
create index sedes_pais on public.sedes (pais_id);

-- Alcance de los roles (pendiente desde HU-01): ahora que existen las tablas, llaves foráneas.
alter table public.roles_asignados
  add constraint roles_asignados_programa_fk foreign key (programa_id) references public.programas (id),
  add constraint roles_asignados_cohorte_fk foreign key (cohorte_id) references public.cohortes (id),
  add constraint roles_asignados_sede_fk foreign key (sede_id) references public.sedes (id);

-- ===================================================================================================
-- Datos iniciales (también en la nube; después se editan desde la app). Se cargan antes de conectar
-- la auditoría para no llenarla con la carga inicial.
-- ===================================================================================================
insert into public.paises (codigo, nombre, indicativo, digitos_celular)
values
  ('CO', 'Colombia', '57', 10),
  ('EC', 'Ecuador', '593', 9),
  ('PA', 'Panamá', '507', 8),
  ('UY', 'Uruguay', '598', 8);

-- Tipos de documento oficiales por país, los mismos de la app de convocatoria
-- (convocatoria-jc src/modules/inscripcion/paises/*.ts). Los validadores llegan en HU-05.
insert into public.tipos_documento (pais_id, codigo, nombre, formato, minimo, maximo)
select p.id, t.codigo, t.nombre, t.formato, t.minimo, t.maximo
from (values
  ('CO', 'cc', 'Cédula de Ciudadanía', 'numerico', 6, 10),
  ('CO', 'ti', 'Tarjeta de identidad', 'numerico', 10, 11),
  ('CO', 'ce', 'Cédula de Extranjería', 'numerico', 6, 12),
  ('CO', 'pasaporte', 'Pasaporte', 'alfanumerico', 5, 15),
  ('CO', 'ppt', 'PPT', 'numerico', 6, 12),
  ('EC', 'cedula', 'Cédula de Ciudadanía', 'numerico', 10, 10),
  ('EC', 'cedula_ext', 'Cédula de Identidad para Extranjeros', 'numerico', 10, 10),
  ('EC', 'pasaporte', 'Pasaporte', 'alfanumerico', 5, 15),
  ('EC', 'refugiado', 'Tarjeta de Refugiado', 'alfanumerico', 5, 15),
  ('PA', 'cedula_juvenil', 'Cédula juvenil', 'cedula_pa', 5, 15),
  ('PA', 'cedula', 'Cédula de Identidad', 'cedula_pa', 5, 15),
  ('PA', 'pasaporte', 'Pasaporte', 'alfanumerico', 5, 15),
  ('PA', 'residente', 'Permiso de Residencia', 'alfanumerico', 5, 15),
  ('PA', 'otro', 'Otro', 'alfanumerico', 5, 20),
  ('UY', 'ci', 'Cédula de identidad', 'numerico', 6, 8),
  ('UY', 'pasaporte', 'Pasaporte', 'alfanumerico', 5, 15),
  ('UY', 'residencia', 'Carné de residencia', 'numerico', 5, 15),
  ('UY', 'dni_ar', 'DNI argentino', 'numerico', 7, 8),
  ('UY', 'otro', 'Otro', 'alfanumerico', 5, 20)
) as t (pais, codigo, nombre, formato, minimo, maximo)
join public.paises p on p.codigo = t.pais;

insert into public.programas (codigo, nombre)
values ('JC', 'Jóvenes creaTIvos'), ('JC-ON', 'JC ON');

insert into public.sedes (pais_id, codigo, nombre)
select p.id, s.codigo, s.nombre
from (values
  ('CO', 'BOG', 'Bogotá'),
  ('CO', 'BAQ', 'Barranquilla'),
  ('CO', 'CTG', 'Cartagena'),
  ('CO', 'MED', 'Medellín'),
  ('CO', 'CAL', 'Cali'),
  ('EC', 'GYL', 'Guayaquil'),
  ('EC', 'QTO', 'Quito'),
  ('UY', 'COL-UY', 'Colonia'),
  ('UY', 'PAY-UY', 'Paysandú'),
  ('PA', 'PAN', 'Panamá')
) as s (pais, codigo, nombre)
join public.paises p on p.codigo = s.pais;

insert into public.aliados (nombre)
values ('Visa'), ('PriceSmart'), ('Empower'), ('DPS');

-- ===================================================================================================
-- Auditoría genérica (RF-61, RNF-09): quién, qué, cuándo, valor anterior y nuevo, y motivo.
-- Solo la escribe la función disparadora; nadie la edita ni la borra.
-- ===================================================================================================
create table public.auditoria (
  id bigint generated always as identity primary key,
  tabla text not null,
  registro_id text not null,
  accion text not null,
  usuario_id uuid,
  motivo text,
  antes jsonb,
  despues jsonb,
  fecha timestamptz not null default now(),
  constraint auditoria_accion_valida check (accion in ('insercion', 'actualizacion'))
);

create index auditoria_registro on public.auditoria (tabla, registro_id, fecha);
create index auditoria_fecha on public.auditoria (fecha);

comment on table public.auditoria is
  'Historial de cambios (RF-61). Solo inserta privado.registrar_auditoria; no se edita ni se borra (RNF-09).';

-- Registra la inserción (fila completa) o, en una actualización, solo los campos que cambiaron.
-- El motivo sale de la variable de transacción plataforma.motivo (la pone, por ejemplo, reabrir_cohorte).
create function privado.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  nuevo jsonb := to_jsonb(new);
  anterior jsonb;
  antes jsonb := '{}';
  despues jsonb := '{}';
  campo text;
begin
  if tg_op = 'INSERT' then
    insert into public.auditoria (tabla, registro_id, accion, usuario_id, motivo, despues)
    values (
      tg_table_name, nuevo ->> 'id', 'insercion', auth.uid(),
      nullif(current_setting('plataforma.motivo', true), ''), nuevo
    );
    return new;
  end if;

  anterior := to_jsonb(old);
  for campo in select jsonb_object_keys(nuevo) loop
    if (nuevo -> campo) is distinct from (anterior -> campo) then
      antes := antes || jsonb_build_object(campo, anterior -> campo);
      despues := despues || jsonb_build_object(campo, nuevo -> campo);
    end if;
  end loop;
  if despues <> '{}' then
    insert into public.auditoria (tabla, registro_id, accion, usuario_id, motivo, antes, despues)
    values (
      tg_table_name, nuevo ->> 'id', 'actualizacion', auth.uid(),
      nullif(current_setting('plataforma.motivo', true), ''), antes, despues
    );
  end if;
  return new;
end;
$$;

-- Nadie (ni postgres desde la app) modifica, borra ni vacía el historial.
create function privado.auditoria_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'El historial de cambios no se puede modificar ni borrar.'
    using errcode = '42501';
end;
$$;

create trigger auditoria_sin_cambios
  before update or delete on public.auditoria
  for each row execute function privado.auditoria_inmutable();
create trigger auditoria_sin_vaciar
  before truncate on public.auditoria
  for each statement execute function privado.auditoria_inmutable();

-- ===================================================================================================
-- Funciones de apoyo del alcance (usadas en políticas como (select ...)).
-- ===================================================================================================
create function privado.programas_administrados()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct r.programa_id), '{}')
  from public.roles_asignados r
  join public.usuarios u on u.id = r.usuario_id
  where r.usuario_id = (select auth.uid())
    and r.rol = 'administrador_programa'
    and r.programa_id is not null
    and r.activo
    and u.activo;
$$;

create function privado.cohortes_administradas()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.id), '{}')
  from public.cohortes c
  where c.programa_id = any (privado.programas_administrados());
$$;

comment on function privado.programas_administrados() is
  'Programas que el usuario de la sesión administra (rol administrador_programa activo).';
comment on function privado.cohortes_administradas() is
  'Cohortes de los programas que el usuario de la sesión administra.';

revoke all on function privado.programas_administrados() from public, anon;
revoke all on function privado.cohortes_administradas() from public, anon;
grant execute on function privado.programas_administrados() to authenticated;
grant execute on function privado.cohortes_administradas() to authenticated;

-- ===================================================================================================
-- Cierre de cohortes: una cohorte cerrada no cambia su estructura (ella, sus sedes, sus grupos). Solo
-- el superadministrador la reabre (cerrada → en_curso) con motivo. El bloqueo NO se extiende a los
-- datos de seguimiento de los participantes (decisión 0005).
-- ===================================================================================================
create function privado.validar_cambio_cohorte()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.programa_id is distinct from old.programa_id or new.anio is distinct from old.anio then
    raise exception 'El programa y el año de una cohorte no se cambian.' using errcode = '55000';
  end if;

  if old.estado = 'cerrada' then
    if new.estado = 'en_curso'
       and (new.fecha_inicio, new.fecha_fin, new.fecha_corte_inicio)
           is not distinct from (old.fecha_inicio, old.fecha_fin, old.fecha_corte_inicio)
       and (select privado.es_superadministrador())
       and coalesce(btrim(current_setting('plataforma.motivo', true)), '') <> ''
    then
      return new;
    end if;
    raise exception 'La cohorte está cerrada: su estructura no se puede modificar.'
      using errcode = '55000',
            hint = 'Solo el superadministrador puede reabrirla, con un motivo (reabrir_cohorte).';
  end if;

  if new.estado <> old.estado
     and (old.estado, new.estado) not in (
       ('planeada'::public.estado_cohorte, 'en_curso'::public.estado_cohorte),
       ('en_curso'::public.estado_cohorte, 'cerrada'::public.estado_cohorte)
     )
  then
    raise exception 'Cambio de estado no permitido: % → %.', old.estado, new.estado
      using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger cohortes_validar_cambio
  before update on public.cohortes
  for each row execute function privado.validar_cambio_cohorte();

-- Las cohortes nacen planeadas o en curso, nunca cerradas.
create function privado.validar_nueva_cohorte()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.estado = 'cerrada' then
    raise exception 'Una cohorte no puede crearse cerrada.' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger cohortes_validar_nueva
  before insert on public.cohortes
  for each row execute function privado.validar_nueva_cohorte();

-- Sedes y grupos de una cohorte cerrada no cambian. security definer: lee el estado de la cohorte sin
-- depender de las políticas de quien escribe.
create function privado.validar_estructura_de_cohorte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  estado public.estado_cohorte;
  codigo_sede text;
begin
  select c.estado into estado from public.cohortes c where c.id = new.cohorte_id;
  if estado = 'cerrada' then
    raise exception 'La cohorte está cerrada: su estructura no se puede modificar.'
      using errcode = '55000';
  end if;

  if tg_table_name = 'grupos' then
    if tg_op = 'UPDATE'
       and (new.cohorte_id, new.sede_id, new.codigo) is distinct from (old.cohorte_id, old.sede_id, old.codigo)
    then
      raise exception 'La cohorte, la sede y el código de un grupo no se cambian.' using errcode = '55000';
    end if;
    select s.codigo into codigo_sede from public.sedes s where s.id = new.sede_id;
    if new.codigo !~ ('^' || codigo_sede || '-[0-9]{2}$') then
      raise exception 'El código del grupo debe ser % seguido de dos dígitos (por ejemplo %-01).',
        codigo_sede, codigo_sede
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger cohorte_sedes_validar
  before insert or update on public.cohorte_sedes
  for each row execute function privado.validar_estructura_de_cohorte();
create trigger grupos_validar
  before insert or update on public.grupos
  for each row execute function privado.validar_estructura_de_cohorte();

-- ===================================================================================================
-- Operaciones de varias filas (una sola transacción): crear cohorte con sus sedes y reabrir con motivo.
-- security invoker: corren con la sesión de quien llama, así RLS decide y la auditoría sabe quién fue.
-- ===================================================================================================
create function public.crear_cohorte(
  p_programa_id uuid,
  p_anio smallint,
  p_fecha_inicio date,
  p_fecha_fin date,
  p_sede_ids uuid[],
  p_fecha_corte_inicio date default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  nueva uuid;
begin
  if coalesce(cardinality(p_sede_ids), 0) = 0 then
    raise exception 'La cohorte necesita al menos una sede.' using errcode = '23514';
  end if;
  insert into public.cohortes (programa_id, anio, fecha_inicio, fecha_fin, fecha_corte_inicio)
  values (p_programa_id, p_anio, p_fecha_inicio, p_fecha_fin, p_fecha_corte_inicio)
  returning id into nueva;
  insert into public.cohorte_sedes (cohorte_id, sede_id)
  select nueva, s from (select distinct unnest(p_sede_ids) as s) sedes;
  return nueva;
end;
$$;

create function public.reabrir_cohorte(p_cohorte_id uuid, p_motivo text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  motivo text := btrim(coalesce(p_motivo, ''));
begin
  if char_length(motivo) < 10 or char_length(motivo) > 500 then
    raise exception 'El motivo de la reapertura debe tener entre 10 y 500 caracteres.'
      using errcode = '22023';
  end if;
  perform set_config('plataforma.motivo', motivo, true);
  update public.cohortes set estado = 'en_curso' where id = p_cohorte_id and estado = 'cerrada';
  if not found then
    raise exception 'La cohorte no existe, no está cerrada o no tienes permiso.' using errcode = 'P0002';
  end if;
  perform set_config('plataforma.motivo', '', true);
end;
$$;

comment on function public.crear_cohorte(uuid, smallint, date, date, uuid[], date) is
  'Crea una cohorte planeada con sus sedes en una sola transacción (con la sesión y RLS de quien llama).';
comment on function public.reabrir_cohorte(uuid, text) is
  'Reabre una cohorte cerrada (cerrada → en_curso). Solo superadministrador; el motivo queda en la auditoría.';

revoke all on function public.crear_cohorte(uuid, smallint, date, date, uuid[], date) from public, anon;
revoke all on function public.reabrir_cohorte(uuid, text) from public, anon;
grant execute on function public.crear_cohorte(uuid, smallint, date, date, uuid[], date) to authenticated;
grant execute on function public.reabrir_cohorte(uuid, text) to authenticated;

-- ===================================================================================================
-- Auditoría conectada a las tablas de estructura (después de la carga inicial).
-- ===================================================================================================
create trigger paises_auditoria after insert or update on public.paises
  for each row execute function privado.registrar_auditoria();
create trigger tipos_documento_auditoria after insert or update on public.tipos_documento
  for each row execute function privado.registrar_auditoria();
create trigger programas_auditoria after insert or update on public.programas
  for each row execute function privado.registrar_auditoria();
create trigger sedes_auditoria after insert or update on public.sedes
  for each row execute function privado.registrar_auditoria();
create trigger aliados_auditoria after insert or update on public.aliados
  for each row execute function privado.registrar_auditoria();
create trigger cohortes_auditoria after insert or update on public.cohortes
  for each row execute function privado.registrar_auditoria();
create trigger cohorte_sedes_auditoria after insert or update on public.cohorte_sedes
  for each row execute function privado.registrar_auditoria();
create trigger grupos_auditoria after insert or update on public.grupos
  for each row execute function privado.registrar_auditoria();

-- ===================================================================================================
-- Permisos de la API: revoke all primero (Supabase concede TRUNCATE, REFERENCES, TRIGGER y MAINTAIN por
-- defecto), luego GRANT explícitos y por columna. Nadie borra.
-- ===================================================================================================
revoke all on public.paises, public.tipos_documento, public.programas, public.sedes, public.aliados,
  public.cohortes, public.cohorte_sedes, public.grupos, public.auditoria
  from anon, authenticated, service_role;

grant select on public.paises, public.tipos_documento, public.programas, public.sedes, public.aliados,
  public.cohortes, public.cohorte_sedes, public.grupos, public.auditoria
  to authenticated;

grant insert (codigo, nombre), update (nombre, activo) on public.programas to authenticated;
grant insert (pais_id, codigo, nombre), update (nombre, activo) on public.sedes to authenticated;
grant insert (nombre), update (nombre, activo) on public.aliados to authenticated;
grant insert (programa_id, anio, fecha_inicio, fecha_fin, fecha_corte_inicio),
  update (fecha_inicio, fecha_fin, fecha_corte_inicio, estado)
  on public.cohortes to authenticated;
grant insert (cohorte_id, sede_id) on public.cohorte_sedes to authenticated;
grant insert (cohorte_id, sede_id, codigo), update (activo) on public.grupos to authenticated;

-- ===================================================================================================
-- RLS
-- ===================================================================================================
alter table public.paises enable row level security;
alter table public.tipos_documento enable row level security;
alter table public.programas enable row level security;
alter table public.sedes enable row level security;
alter table public.aliados enable row level security;
alter table public.cohortes enable row level security;
alter table public.cohorte_sedes enable row level security;
alter table public.grupos enable row level security;
alter table public.auditoria enable row level security;

-- Lectura: cualquier usuario con un rol vigente (la estructura no tiene datos personales).
create policy "paises: leer con un rol vigente" on public.paises for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);
create policy "tipos_documento: leer con un rol vigente" on public.tipos_documento for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);
create policy "programas: leer con un rol vigente" on public.programas for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);
create policy "sedes: leer con un rol vigente" on public.sedes for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);
create policy "aliados: leer con un rol vigente" on public.aliados for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);
create policy "cohortes: leer con un rol vigente" on public.cohortes for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);
create policy "cohorte_sedes: leer con un rol vigente" on public.cohorte_sedes for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);
create policy "grupos: leer con un rol vigente" on public.grupos for select to authenticated
  using (cardinality((select privado.roles_vigentes())) > 0);

-- Catálogos globales: solo el superadministrador.
create policy "programas: crear (superadministrador)" on public.programas for insert to authenticated
  with check ((select privado.es_superadministrador()));
create policy "programas: editar (superadministrador)" on public.programas for update to authenticated
  using ((select privado.es_superadministrador()))
  with check ((select privado.es_superadministrador()));
create policy "sedes: crear (superadministrador)" on public.sedes for insert to authenticated
  with check ((select privado.es_superadministrador()));
create policy "sedes: editar (superadministrador)" on public.sedes for update to authenticated
  using ((select privado.es_superadministrador()))
  with check ((select privado.es_superadministrador()));
create policy "aliados: crear (superadministrador)" on public.aliados for insert to authenticated
  with check ((select privado.es_superadministrador()));
create policy "aliados: editar (superadministrador)" on public.aliados for update to authenticated
  using ((select privado.es_superadministrador()))
  with check ((select privado.es_superadministrador()));

-- Cohortes: superadministrador o administrador del programa.
create policy "cohortes: crear (superadmin o admin del programa)" on public.cohortes for insert to authenticated
  with check (
    (select privado.es_superadministrador())
    or programa_id = any (coalesce((select privado.programas_administrados()), '{}'::uuid[]))
  );
create policy "cohortes: editar (superadmin o admin del programa)" on public.cohortes for update to authenticated
  using (
    (select privado.es_superadministrador())
    or programa_id = any (coalesce((select privado.programas_administrados()), '{}'::uuid[]))
  )
  with check (
    (select privado.es_superadministrador())
    or programa_id = any (coalesce((select privado.programas_administrados()), '{}'::uuid[]))
  );

create policy "cohorte_sedes: agregar (superadmin o admin del programa)" on public.cohorte_sedes
  for insert to authenticated
  with check (
    (select privado.es_superadministrador())
    or cohorte_id = any (coalesce((select privado.cohortes_administradas()), '{}'::uuid[]))
  );

create policy "grupos: crear (superadmin o admin del programa)" on public.grupos for insert to authenticated
  with check (
    (select privado.es_superadministrador())
    or cohorte_id = any (coalesce((select privado.cohortes_administradas()), '{}'::uuid[]))
  );
create policy "grupos: editar (superadmin o admin del programa)" on public.grupos for update to authenticated
  using (
    (select privado.es_superadministrador())
    or cohorte_id = any (coalesce((select privado.cohortes_administradas()), '{}'::uuid[]))
  )
  with check (
    (select privado.es_superadministrador())
    or cohorte_id = any (coalesce((select privado.cohortes_administradas()), '{}'::uuid[]))
  );

-- Auditoría: solo la lee el superadministrador.
create policy "auditoria: leer (superadministrador)" on public.auditoria for select to authenticated
  using ((select privado.es_superadministrador()));
