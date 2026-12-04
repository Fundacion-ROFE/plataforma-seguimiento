-- HU-05 · Personas e inscripciones, con búsqueda por documento, correo o celular (RF-02, RF-03, RF-06).
-- Ver docs/decisiones/0007-personas-normalizacion-y-busqueda.md.
--
-- - personas: una fila por persona real. Documento, correo y celular se guardan normalizados (las
--   restricciones lo garantizan; normaliza el código de src/shared/validacion). Únicos: tipo + número de
--   documento y correo. El celular NO es único: hermanos o familiares pueden compartirlo.
-- - inscripciones (mínima): persona en una cohorte, con su sede (en pantalla, "Ciudad") y grupo. Sirve
--   para decidir a quién ve cada rol. HU-04 le agrega aliado, ruta y monitor de sede.
-- - Permisos: solo lectura para la API en HU-05 (crear y corregir llegan con HU-04 y HU-06), y solo de
--   las columnas que usa la búsqueda: fecha de nacimiento, género, situación escolar, grado e institución
--   (datos de menores) no se leen por la API hasta la historia que los muestre. Cada rol ve las personas
--   inscritas en su alcance; el monitor de sesión no ve personas hasta que existan las sesiones (fase 3).
-- Patrón obligatorio: funciones de apoyo envueltas en (select ...) en las políticas.

-- ===================================================================================================
-- Tipos
-- ===================================================================================================
create type public.genero_persona as enum ('femenino', 'masculino', 'no_binario');
create type public.situacion_escolar as enum ('colegio', 'bachiller');
create type public.estado_inscripcion as enum ('seleccionado', 'activo', 'revocado', 'retirado', 'egresado');

-- ===================================================================================================
-- Tablas
-- ===================================================================================================
create table public.personas (
  id uuid primary key default gen_random_uuid(),
  tipo_documento_id uuid not null references public.tipos_documento (id),
  -- Normalizado según el formato del tipo: dígitos, letras y dígitos en mayúsculas o, en la cédula de
  -- Panamá, con sus guiones (8-123-4567), porque quitarlos puede juntar dos cédulas distintas.
  numero_documento text not null,
  -- Clave de búsqueda: solo letras y dígitos. Encuentra el documento con o sin puntos, espacios,
  -- guiones o mayúsculas (HU-05). Igual a normalizarDocumento() de src/shared/validacion/documento.ts.
  documento_busqueda text not null
    generated always as (regexp_replace(numero_documento, '[^A-Z0-9]', '', 'g')) stored,
  nombres text not null,
  apellidos text not null,
  correo text,
  celular text,
  celular_alterno text,
  fecha_nacimiento date,
  genero public.genero_persona,
  situacion_escolar public.situacion_escolar,
  grado text,
  institucion text,
  creado_en timestamptz not null default now(),
  constraint personas_documento_unico unique (tipo_documento_id, numero_documento),
  constraint personas_correo_unico unique (correo),
  constraint personas_documento_normalizado check (numero_documento ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
  constraint personas_nombres_limpios check (
    nombres = btrim(nombres) and nombres <> '' and apellidos = btrim(apellidos) and apellidos <> ''
  ),
  constraint personas_correo_normalizado check (
    correo is null or (correo = lower(correo) and correo ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
  ),
  constraint personas_celular_e164 check (celular is null or celular ~ '^\+[1-9][0-9]{7,14}$'),
  constraint personas_celular_alterno_e164 check (
    celular_alterno is null or (celular_alterno ~ '^\+[1-9][0-9]{7,14}$' and celular_alterno <> celular)
  ),
  constraint personas_fecha_nacimiento_valida check (
    fecha_nacimiento is null or fecha_nacimiento between date '1900-01-01' and current_date
  )
);

create index personas_documento_busqueda on public.personas (documento_busqueda);
create index personas_celular on public.personas (celular);
create index personas_celular_alterno on public.personas (celular_alterno);

comment on table public.personas is
  'Una fila por persona real (RF-01). Datos normalizados al guardar; únicos: tipo + número de documento y correo.';

-- El grupo de una inscripción tiene que ser de su misma cohorte y sede.
alter table public.grupos add constraint grupos_id_cohorte_sede unique (id, cohorte_id, sede_id);

create table public.inscripciones (
  id uuid primary key default gen_random_uuid(),
  persona_id uuid not null references public.personas (id),
  cohorte_id uuid not null references public.cohortes (id),
  sede_id uuid not null references public.sedes (id),
  grupo_id uuid,
  estado public.estado_inscripcion not null default 'seleccionado',
  creado_en timestamptz not null default now(),
  constraint inscripciones_una_por_cohorte unique (persona_id, cohorte_id),
  constraint inscripciones_sede_de_la_cohorte foreign key (cohorte_id, sede_id)
    references public.cohorte_sedes (cohorte_id, sede_id),
  constraint inscripciones_grupo_de_la_sede foreign key (grupo_id, cohorte_id, sede_id)
    references public.grupos (id, cohorte_id, sede_id)
);

create index inscripciones_cohorte_sede on public.inscripciones (cohorte_id, sede_id);

comment on table public.inscripciones is
  'Persona en una cohorte, con su sede (Ciudad) y grupo (RF-09). Define a quién ve cada rol.';

-- ===================================================================================================
-- Validación del documento y del celular contra los catálogos (tipos_documento y paises)
-- ===================================================================================================
create function privado.validar_persona()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  tipo record;
  celular text;
begin
  select t.formato, t.minimo, t.maximo into tipo
  from public.tipos_documento t where t.id = new.tipo_documento_id;

  if not (
    case tipo.formato
      when 'numerico' then new.numero_documento ~ '^[0-9]+$'
      when 'alfanumerico' then new.numero_documento ~ '^[A-Z0-9]+$'
      when 'cedula_pa' then new.numero_documento ~ '^[A-Z0-9]+-[0-9]+-[0-9]+$'
      else false
    end
  ) or length(new.numero_documento) not between tipo.minimo and tipo.maximo then
    raise exception 'El número de documento no tiene el formato de su tipo.' using errcode = '23514';
  end if;

  foreach celular in array array_remove(array[new.celular, new.celular_alterno], null) loop
    if not exists (
      select 1 from public.paises p
      where celular like '+' || p.indicativo || '%'
        and length(celular) = 1 + length(p.indicativo) + p.digitos_celular
    ) then
      raise exception 'El celular no tiene el indicativo y la longitud de un país de la plataforma.'
        using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function privado.validar_persona() from public, anon, authenticated;

create trigger personas_validar
  before insert or update of tipo_documento_id, numero_documento, celular, celular_alterno
  on public.personas
  for each row execute function privado.validar_persona();

-- ===================================================================================================
-- Funciones de apoyo de RLS (excluyen a los usuarios inactivos, como las de HU-02)
-- ===================================================================================================
create function privado.cohortes_con_acceso_por_programa()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.id), '{}')
  from public.cohortes c
  where c.programa_id in (
    select r.programa_id
    from public.roles_asignados r
    join public.usuarios u on u.id = r.usuario_id
    where r.usuario_id = (select auth.uid())
      and r.rol in ('administrador_programa', 'consulta')
      and r.activo
      and u.activo
  );
$$;

create function privado.cohorte_sedes_con_acceso()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct r.cohorte_id::text || '/' || r.sede_id::text), '{}')
  from public.roles_asignados r
  join public.usuarios u on u.id = r.usuario_id
  where r.usuario_id = (select auth.uid())
    and r.rol in ('coordinador', 'monitor_sede')
    and r.cohorte_id is not null
    and r.sede_id is not null
    and r.activo
    and u.activo;
$$;

comment on function privado.cohortes_con_acceso_por_programa() is
  'Cohortes de los programas donde la sesión es administradora de programa o consulta (vacío si está inactiva).';
comment on function privado.cohorte_sedes_con_acceso() is
  'Pares "cohorte/sede" donde la sesión es coordinadora o monitora de sede (vacío si está inactiva).';

revoke all on function privado.cohortes_con_acceso_por_programa() from public, anon;
revoke all on function privado.cohorte_sedes_con_acceso() from public, anon;
grant execute on function privado.cohortes_con_acceso_por_programa() to authenticated;
grant execute on function privado.cohorte_sedes_con_acceso() to authenticated;

-- ===================================================================================================
-- Búsqueda (HU-05, RF-03). security invoker: RLS decide qué personas devuelve. Coincidencia exacta
-- con datos ya normalizados por el servidor; máximo 20 resultados y 5 celulares candidatos. Devuelve
-- filas de personas (para incrustar sus inscripciones con PostgREST) con vacías las columnas que la API
-- no puede leer.
-- ===================================================================================================
create function public.buscar_personas(
  p_documento text default null,
  p_correo text default null,
  p_celulares text[] default null
)
returns setof public.personas
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.tipo_documento_id, p.numero_documento, p.documento_busqueda, p.nombres, p.apellidos,
         p.correo, p.celular, p.celular_alterno,
         null::date, null::public.genero_persona, null::public.situacion_escolar, null::text, null::text,
         null::timestamptz
  from public.personas p
  where coalesce(cardinality(p_celulares), 0) <= 5
    and (
      (p_documento is not null and p.documento_busqueda = p_documento)
      or (p_correo is not null and p.correo = p_correo)
      or (p_celulares is not null and (p.celular = any (p_celulares) or p.celular_alterno = any (p_celulares)))
    )
  order by p.apellidos, p.nombres, p.id
  limit 20;
$$;

comment on function public.buscar_personas(text, text, text[]) is
  'Busca personas por clave de documento, correo o celulares E.164 (exactos). Respeta RLS.';

revoke all on function public.buscar_personas(text, text, text[]) from public, anon;
grant execute on function public.buscar_personas(text, text, text[]) to authenticated;

-- ===================================================================================================
-- Auditoría (RF-61): toda tabla editable registra sus cambios.
-- ===================================================================================================
create trigger personas_auditoria after insert or update on public.personas
  for each row execute function privado.registrar_auditoria();
create trigger inscripciones_auditoria after insert or update on public.inscripciones
  for each row execute function privado.registrar_auditoria();

-- ===================================================================================================
-- Permisos de la API: revoke all primero (Supabase concede TRUNCATE, REFERENCES, TRIGGER y MAINTAIN por
-- defecto) y solo lectura para authenticated, por columnas en personas (mínimo necesario: los datos de
-- menores no se leen por la API en HU-05). Ni anon ni service_role los necesitan en HU-05.
-- ===================================================================================================
revoke all on public.personas, public.inscripciones from anon, authenticated, service_role;
grant select (id, tipo_documento_id, numero_documento, documento_busqueda, nombres, apellidos, correo,
              celular, celular_alterno)
  on public.personas to authenticated;
grant select on public.inscripciones to authenticated;

-- ===================================================================================================
-- RLS
-- ===================================================================================================
alter table public.personas enable row level security;
alter table public.inscripciones enable row level security;

create policy "inscripciones: leer en su alcance" on public.inscripciones for select to authenticated
  using (
    (select privado.es_superadministrador())
    or cohorte_id = any (coalesce((select privado.cohortes_con_acceso_por_programa()), '{}'::uuid[]))
    or (cohorte_id::text || '/' || sede_id::text)
      = any (coalesce((select privado.cohorte_sedes_con_acceso()), '{}'::text[]))
  );

-- Una persona se ve si se ve alguna de sus inscripciones (la política de inscripciones aplica dentro).
create policy "personas: leer si tiene una inscripción en su alcance" on public.personas
  for select to authenticated
  using (
    (select privado.es_superadministrador())
    or exists (select 1 from public.inscripciones i where i.persona_id = personas.id)
  );
