-- HU-04 · Importar el Excel de participantes con vista previa (RF-01, RF-02, RF-06, RF-09, RF-61).
-- Ver docs/decisiones/0009-importacion-de-participantes.md.
--
-- - inscripciones se completa con aliado, ruta y monitor de ciudad (el monitor de sede de su cohorte y
--   Ciudad). Ruta y monitor pueden quedar vacíos para asignarlos después (carga del 2026); la pantalla de
--   importación los exige según la plantilla.
-- - importaciones: la traza de cada carga (cohorte, quién, cuándo y cuántas), sin datos personales.
-- - Pendiente #1 de HU-06: un número de documento no se repite entre personas del mismo país, con
--   cualquier tipo, en TODA alta o cambio de documento (importación, corrección, clave secreta o postgres).
--   validar_correccion_documento queda con lo suyo (motivo, señal y tipo activo).
-- - Funciones (security definer, con autorización explícita: superadministrador o administrador del
--   programa de la cohorte): contexto_importacion (catálogos para validar), verificar_importacion (vista
--   previa: qué ya existe, sin devolver datos de otras personas) e importar_participantes (guarda todo en
--   una sola transacción: si una fila falla, no se guarda nada).
-- Las columnas "Usuario Q10" y "Contraseña Q10" no se importan: nunca llegan a la base.
-- Patrón obligatorio: funciones de apoyo envueltas en (select ...) en las políticas.

-- ===================================================================================================
-- Duplicado de documento en toda alta o cambio (pendiente #1 de HU-06)
-- ===================================================================================================
create function privado.validar_documento_unico()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pais uuid;
begin
  select t.pais_id into pais from public.tipos_documento t where t.id = new.tipo_documento_id;

  -- Una alta o corrección a la vez por número y país: dos en paralelo no dejan un duplicado.
  perform pg_advisory_xact_lock(hashtextextended(pais::text || '/' || new.numero_documento, 0));

  if exists (
    select 1
    from public.personas p
    join public.tipos_documento t on t.id = p.tipo_documento_id
    where t.pais_id = pais
      and p.numero_documento = new.numero_documento
      and p.id <> new.id
  ) then
    raise exception 'El documento ya pertenece a otra persona: puede ser un duplicado.'
      using errcode = '23505', constraint = 'personas_posible_duplicado';
  end if;
  return new;
end;
$$;

revoke all on function privado.validar_documento_unico() from public, anon, authenticated;

-- Se ejecuta después de personas_validar y personas_validar_correccion (orden alfabético): un cambio
-- directo por la API se rechaza por el motivo antes de buscar el duplicado.
create trigger personas_validar_documento_unico
  before insert or update of tipo_documento_id, numero_documento on public.personas
  for each row execute function privado.validar_documento_unico();

create or replace function privado.validar_correccion_documento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  motivo text := btrim(coalesce(current_setting('plataforma.motivo', true), ''));
begin
  -- Solo corregir_documento pone esta señal; un motivo puesto por otra función no basta.
  if coalesce(current_setting('plataforma.correccion_documento', true), '') <> 'si'
     or char_length(motivo) < 10 or char_length(motivo) > 500 then
    raise exception 'La corrección del documento exige un motivo de 10 a 500 caracteres.'
      using errcode = '22023', hint = 'Usa public.corregir_documento.';
  end if;

  if not exists (
    select 1 from public.tipos_documento t where t.id = new.tipo_documento_id and t.activo
  ) then
    raise exception 'El tipo de documento no existe o no está activo.' using errcode = '22023';
  end if;
  -- El posible duplicado lo revisa privado.validar_documento_unico (también en las altas).
  return new;
end;
$$;

-- ===================================================================================================
-- Inscripción completa: aliado, ruta y monitor de ciudad
-- ===================================================================================================
create type public.ruta_inscripcion as enum ('basica', 'avanzada', 'sin_ruta');

create table public.importaciones (
  id uuid primary key default gen_random_uuid(),
  cohorte_id uuid not null references public.cohortes (id),
  usuario_id uuid references public.usuarios (id),
  personas_creadas integer not null default 0 check (personas_creadas >= 0),
  personas_reutilizadas integer not null default 0 check (personas_reutilizadas >= 0),
  inscripciones_creadas integer not null default 0 check (inscripciones_creadas >= 0),
  creado_en timestamptz not null default now()
);

create index importaciones_cohorte on public.importaciones (cohorte_id, creado_en);

comment on table public.importaciones is
  'Traza de cada carga de participantes (HU-04): cohorte, quién, cuándo y cuántas. Sin datos personales.';

alter table public.inscripciones
  add column aliado_id uuid references public.aliados (id),
  add column ruta public.ruta_inscripcion,
  add column monitor_sede_id uuid references public.usuarios (id),
  add column importacion_id uuid references public.importaciones (id);

create index inscripciones_monitor_sede on public.inscripciones (monitor_sede_id);
-- La búsqueda del mismo número con otro tipo del mismo país (validar_documento_unico y la vista previa).
create index personas_numero_documento on public.personas (numero_documento);

-- El monitor de ciudad tiene que ser monitor de sede vigente de esa cohorte y Ciudad, y el aliado estar
-- activo al asignarlo.
create function privado.validar_inscripcion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.monitor_sede_id is not null and not exists (
    select 1
    from public.roles_asignados r
    join public.usuarios u on u.id = r.usuario_id
    where r.usuario_id = new.monitor_sede_id
      and r.rol = 'monitor_sede'
      and r.cohorte_id = new.cohorte_id
      and r.sede_id = new.sede_id
      and r.activo
      and u.activo
  ) then
    raise exception 'El monitor de ciudad no es monitor de sede vigente de esa cohorte y Ciudad.'
      using errcode = '23514';
  end if;

  if new.aliado_id is not null
     and (tg_op = 'INSERT' or new.aliado_id is distinct from old.aliado_id)
     and not exists (select 1 from public.aliados a where a.id = new.aliado_id and a.activo) then
    raise exception 'El aliado no existe o no está activo.' using errcode = '23514';
  end if;

  if new.grupo_id is not null
     and (tg_op = 'INSERT' or new.grupo_id is distinct from old.grupo_id)
     and not exists (select 1 from public.grupos g where g.id = new.grupo_id and g.activo) then
    raise exception 'El grupo no está activo.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function privado.validar_inscripcion() from public, anon, authenticated;

create trigger inscripciones_validar
  before insert or update of monitor_sede_id, aliado_id, grupo_id, cohorte_id, sede_id
  on public.inscripciones
  for each row execute function privado.validar_inscripcion();

-- Largos máximos de los datos de la persona (los mismos que valida la aplicación).
alter table public.personas add constraint personas_largos check (
  char_length(nombres) <= 120 and char_length(apellidos) <= 120
  and (grado is null or char_length(grado) <= 30)
  and (institucion is null or char_length(institucion) <= 200)
);

-- ===================================================================================================
-- Autorización de la importación: superadministrador o administrador del programa de la cohorte
-- ===================================================================================================
create function privado.puede_importar(p_cohorte_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select privado.es_superadministrador())
      or p_cohorte_id = any (coalesce((select privado.cohortes_que_administra()), '{}'::uuid[])),
    false
  );
$$;

revoke all on function privado.puede_importar(uuid) from public, anon, authenticated;

-- Una persona está en el alcance de quien importa si es superadministrador o si la persona tiene una
-- inscripción en una cohorte que administra. Fuera del alcance, la vista previa no dice en qué difieren
-- sus datos y la importación solo la reutiliza si nombres, apellidos y fecha de nacimiento coinciden.
create function privado.persona_en_alcance_importacion(p_persona_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select privado.es_superadministrador()), false)
    or exists (
      select 1 from public.inscripciones i
      where i.persona_id = p_persona_id
        and i.cohorte_id = any (coalesce((select privado.cohortes_que_administra()), '{}'::uuid[]))
    );
$$;

revoke all on function privado.persona_en_alcance_importacion(uuid) from public, anon, authenticated;

-- Forma del lote, antes de registrar el uso: cada elemento es un objeto con su número de fila (entero de
-- 1 a 1.048.576, sin repetir), y el lote no repite documento (mismo número en el mismo país, con cualquier
-- tipo) ni correo. Sin número de fila, un error no se podría devolver como {error, fila} y se perdería
-- el registro de uso.
create function privado.lote_importacion_invalido(p_filas jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from jsonb_array_elements(p_filas) e
    where jsonb_typeof(e) <> 'object'
       or jsonb_typeof(e -> 'fila') is distinct from 'number'
       -- Entero escrito sin decimales ("1.0" no se convierte a integer después).
       or (e ->> 'fila') !~ '^[1-9][0-9]{0,6}$'
       or (e ->> 'fila')::integer > 1048576
  ) then
    return true;
  end if;
  return exists (
    select 1 from jsonb_array_elements(p_filas) e group by (e ->> 'fila')::integer having count(*) > 1
  ) or exists (
    select 1
    from jsonb_to_recordset(p_filas) as f (tipo_documento_id uuid, numero_documento text)
    join public.tipos_documento t on t.id = f.tipo_documento_id
    group by t.pais_id, f.numero_documento having count(*) > 1
  ) or exists (
    select 1 from jsonb_to_recordset(p_filas) as f (correo text)
    where f.correo is not null group by f.correo having count(*) > 1
  );
end;
$$;

revoke all on function privado.lote_importacion_invalido(jsonb) from public, anon, authenticated;

-- Límite de uso: verificar e importar dicen si un documento, correo o celular ya existe en la plataforma.
-- Para que no sirvan para recorrer documentos ajenos, cada persona revisa como máximo 50.000 filas por
-- hora (una importación de 5.000 filas usa 15.000: vista previa, confirmación y guardado). El uso queda
-- en la auditoría, sin datos de las filas.
alter table public.auditoria drop constraint auditoria_accion_valida;
alter table public.auditoria add constraint auditoria_accion_valida
  check (accion in ('insercion', 'actualizacion', 'correccion_rechazada', 'uso_importacion'));

create index auditoria_uso_importacion on public.auditoria (usuario_id, fecha)
  where accion = 'uso_importacion';

create function privado.registrar_uso_importacion(p_cohorte_id uuid, p_filas integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  usadas bigint;
begin
  if p_filas is null or p_filas < 1 then
    raise exception 'El uso se registra con al menos una fila.' using errcode = '22023';
  end if;
  -- Un candado por persona: dos pestañas a la vez no se saltan el límite.
  perform pg_advisory_xact_lock(hashtextextended('uso_importacion:' || (select auth.uid())::text, 0));
  select coalesce(sum((a.despues ->> 'filas')::integer), 0) into usadas
  from public.auditoria a
  where a.accion = 'uso_importacion'
    and a.usuario_id = (select auth.uid())
    and a.fecha > now() - interval '1 hour';
  if usadas + p_filas > 50000 then
    raise exception 'Revisaste demasiadas filas en la última hora: espera un rato e inténtalo de nuevo.'
      using errcode = '54000';
  end if;
  insert into public.auditoria (tabla, registro_id, accion, usuario_id, despues)
  values ('importaciones', p_cohorte_id::text, 'uso_importacion', (select auth.uid()),
          jsonb_build_object('filas', p_filas));
end;
$$;

revoke all on function privado.registrar_uso_importacion(uuid, integer) from public, anon, authenticated;

-- ===================================================================================================
-- Cohortes en las que la sesión puede importar (no cerradas), para elegirla en la pantalla
-- ===================================================================================================
create function public.cohortes_para_importar()
returns table (id uuid, anio smallint, programa text, estado public.estado_cohorte)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.anio, pr.nombre, c.estado
  from public.cohortes c
  join public.programas pr on pr.id = c.programa_id
  where c.estado <> 'cerrada' and privado.puede_importar(c.id)
  order by c.anio desc, pr.nombre;
$$;

comment on function public.cohortes_para_importar() is
  'Cohortes no cerradas en las que la sesión puede importar participantes (HU-04).';

-- ===================================================================================================
-- Catálogos de la cohorte para validar el Excel (vista previa)
-- ===================================================================================================
create function public.contexto_importacion(p_cohorte_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  resultado jsonb;
begin
  if not privado.puede_importar(p_cohorte_id) then
    raise exception 'La cohorte no existe o no puedes importar en ella.' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'cohorte', (
      select jsonb_build_object('id', c.id, 'anio', c.anio, 'estado', c.estado, 'programa', pr.nombre)
      from public.cohortes c join public.programas pr on pr.id = c.programa_id
      where c.id = p_cohorte_id
    ),
    'sedes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'nombre', s.nombre, 'codigo', s.codigo, 'pais', pa.codigo, 'paisNombre', pa.nombre
      ) order by s.nombre)
      from public.cohorte_sedes cs
      join public.sedes s on s.id = cs.sede_id
      join public.paises pa on pa.id = s.pais_id
      where cs.cohorte_id = p_cohorte_id
    ), '[]'),
    'grupos', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'codigo', g.codigo, 'sedeId', g.sede_id) order by g.codigo)
      from public.grupos g
      where g.cohorte_id = p_cohorte_id and g.activo
    ), '[]'),
    'tipos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'codigo', t.codigo, 'nombre', t.nombre, 'formato', t.formato,
        'minimo', t.minimo, 'maximo', t.maximo, 'pais', pa.codigo
      ) order by pa.codigo, t.nombre)
      from public.tipos_documento t join public.paises pa on pa.id = t.pais_id
      where t.activo
    ), '[]'),
    'aliados', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre) order by a.nombre)
      from public.aliados a where a.activo
    ), '[]'),
    'monitores', coalesce((
      select jsonb_agg(jsonb_build_object('usuarioId', u.id, 'correo', u.correo, 'sedeId', r.sede_id))
      from public.roles_asignados r
      join public.usuarios u on u.id = r.usuario_id
      where r.rol = 'monitor_sede' and r.cohorte_id = p_cohorte_id and r.activo and u.activo
    ), '[]')
  ) into resultado;
  return resultado;
end;
$$;

comment on function public.contexto_importacion(uuid) is
  'Cohorte, Ciudades, grupos, tipos de documento, aliados y monitores para validar una importación.';

-- ===================================================================================================
-- Vista previa: qué ya existe en la plataforma. Responde por fila solo sí o no, sin devolver datos de
-- otras personas. Qué campos difieren se dice solo de las personas en el alcance de quien importa; de
-- las demás, solo si nombres, apellidos y fecha de nacimiento coinciden con el Excel. Cuenta para el
-- límite de uso (por eso no es stable: registra el uso en la auditoría).
-- ===================================================================================================
create function public.verificar_importacion(p_cohorte_id uuid, p_filas jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.puede_importar(p_cohorte_id) then
    raise exception 'La cohorte no existe o no puedes importar en ella.' using errcode = 'P0002';
  end if;
  if p_filas is null or jsonb_typeof(p_filas) is distinct from 'array'
     or jsonb_array_length(p_filas) = 0 or jsonb_array_length(p_filas) > 5000 then
    raise exception 'Una importación tiene de 1 a 5.000 filas.' using errcode = '54000';
  end if;
  if privado.lote_importacion_invalido(p_filas) then
    raise exception 'Cada fila lleva su número, sin repetirlo, y el lote no repite documento ni correo.'
      using errcode = '22023';
  end if;
  perform privado.registrar_uso_importacion(p_cohorte_id, jsonb_array_length(p_filas));

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'fila', f.fila,
      'personaExistente', p.id is not null,
      'fueraDeAlcance', p.id is not null and not a.en_alcance,
      -- Sin fecha de nacimiento (en el Excel o en la persona) no coincide: no basta con los nombres.
      'coincide', coalesce(
        p.id is not null
          and lower(f.nombres) = lower(p.nombres)
          and lower(f.apellidos) = lower(p.apellidos)
          and f.fecha_nacimiento = p.fecha_nacimiento,
        false
      ),
      'yaInscrita', p.id is not null and exists (
        select 1 from public.inscripciones i where i.persona_id = p.id and i.cohorte_id = p_cohorte_id
      ),
      'documentoOtroTipo', exists (
        select 1
        from public.personas o
        join public.tipos_documento ot on ot.id = o.tipo_documento_id
        join public.tipos_documento ft on ft.id = f.tipo_documento_id
        where ot.pais_id = ft.pais_id
          and o.numero_documento = f.numero_documento
          and o.id is distinct from p.id
      ),
      'correoDeOtra', f.correo is not null and exists (
        select 1 from public.personas o where o.correo = f.correo and o.id is distinct from p.id
      ),
      'celularDeOtra', exists (
        select 1 from public.personas o
        where o.id is distinct from p.id
          and (o.celular in (f.celular, f.celular_alterno) or o.celular_alterno in (f.celular, f.celular_alterno))
      ),
      'difiere', case when p.id is null or not a.en_alcance then '[]'::jsonb else to_jsonb(array_remove(array[
        case when f.nombres is distinct from p.nombres then 'nombres' end,
        case when f.apellidos is distinct from p.apellidos then 'apellidos' end,
        case when f.correo is distinct from p.correo then 'correo' end,
        case when f.celular is distinct from p.celular then 'celular' end,
        case when f.fecha_nacimiento is distinct from p.fecha_nacimiento then 'fecha_nacimiento' end
      ], null)) end
    ) order by f.fila)
    from jsonb_to_recordset(p_filas) as f (
      fila integer, tipo_documento_id uuid, numero_documento text, nombres text, apellidos text,
      correo text, celular text, celular_alterno text, fecha_nacimiento date
    )
    left join public.personas p
      on p.tipo_documento_id = f.tipo_documento_id and p.numero_documento = f.numero_documento
    cross join lateral (
      select p.id is not null and privado.persona_en_alcance_importacion(p.id) as en_alcance
    ) a
  ), '[]');
end;
$$;

comment on function public.verificar_importacion(uuid, jsonb) is
  'Vista previa de una importación: por fila, si la persona ya existe, ya está inscrita o choca con otra. Solo registra el uso.';

-- ===================================================================================================
-- Importar: todo en una transacción. Reutiliza a la persona que ya existe (mismo tipo y número) sin
-- cambiar sus datos y crea su inscripción; si está fuera del alcance de quien importa, solo cuando
-- nombres, apellidos y fecha de nacimiento coinciden. Las reglas las vuelve a exigir la base
-- (restricciones y disparadores), aunque la aplicación ya las validó.
--
-- Si una fila falla no guarda nada y devuelve {error, fila} en lugar de lanzar el error: así el uso
-- queda registrado para el límite y el mensaje de Postgres (que trae valores de la fila) no sale.
-- ===================================================================================================
create function public.importar_participantes(p_cohorte_id uuid, p_filas jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  f record;
  actual integer;
  lote uuid;
  persona uuid;
  estado_cohorte public.estado_cohorte;
  creadas integer := 0;
  reutilizadas integer := 0;
  inscritas integer := 0;
begin
  if not privado.puede_importar(p_cohorte_id) then
    raise exception 'La cohorte no existe o no puedes importar en ella.' using errcode = 'P0002';
  end if;
  -- "for share": la cohorte no se puede cerrar mientras esta importación guarda.
  select c.estado into estado_cohorte from public.cohortes c where c.id = p_cohorte_id for share;
  if estado_cohorte = 'cerrada' then
    raise exception 'La cohorte está cerrada: no se importan participantes.' using errcode = '55000';
  end if;
  if p_filas is null or jsonb_typeof(p_filas) is distinct from 'array'
     or jsonb_array_length(p_filas) = 0 or jsonb_array_length(p_filas) > 5000 then
    raise exception 'Una importación tiene de 1 a 5.000 filas.' using errcode = '54000';
  end if;
  if privado.lote_importacion_invalido(p_filas) then
    raise exception 'Cada fila lleva su número, sin repetirlo, y el lote no repite documento ni correo.'
      using errcode = '22023';
  end if;
  perform privado.registrar_uso_importacion(p_cohorte_id, jsonb_array_length(p_filas));

  begin
    insert into public.importaciones (cohorte_id, usuario_id)
    values (p_cohorte_id, (select auth.uid()))
    returning id into lote;
    perform set_config('plataforma.motivo', 'Importación de participantes (' || lote || ')', true);

    for f in
      select * from jsonb_to_recordset(p_filas) as x (
        fila integer, tipo_documento_id uuid, numero_documento text, nombres text, apellidos text,
        correo text, celular text, celular_alterno text, fecha_nacimiento date,
        genero public.genero_persona, situacion_escolar public.situacion_escolar, grado text,
        institucion text, sede_id uuid, grupo_id uuid, aliado_id uuid, ruta public.ruta_inscripcion,
        monitor_sede_id uuid
      )
      order by x.fila
    loop
      actual := f.fila;
      select p.id into persona from public.personas p
      where p.tipo_documento_id = f.tipo_documento_id and p.numero_documento = f.numero_documento;

      if persona is null then
        if not exists (
          select 1 from public.tipos_documento t where t.id = f.tipo_documento_id and t.activo
        ) then
          raise exception 'El tipo de documento no existe o no está activo.' using errcode = '22023';
        end if;
        insert into public.personas (
          tipo_documento_id, numero_documento, nombres, apellidos, correo, celular, celular_alterno,
          fecha_nacimiento, genero, situacion_escolar, grado, institucion
        )
        values (
          f.tipo_documento_id, f.numero_documento, f.nombres, f.apellidos, f.correo, f.celular,
          f.celular_alterno, f.fecha_nacimiento, f.genero, f.situacion_escolar, f.grado, f.institucion
        )
        returning id into persona;
        creadas := creadas + 1;
      elsif not privado.persona_en_alcance_importacion(persona) and not exists (
        select 1 from public.personas p
        where p.id = persona
          and lower(p.nombres) = lower(f.nombres)
          and lower(p.apellidos) = lower(f.apellidos)
          and p.fecha_nacimiento = f.fecha_nacimiento
      ) then
        raise exception 'El documento ya es de una persona de otro programa con otros datos.'
          using errcode = '23505';
      else
        reutilizadas := reutilizadas + 1;
      end if;

      insert into public.inscripciones (
        persona_id, cohorte_id, sede_id, grupo_id, aliado_id, ruta, monitor_sede_id, importacion_id
      )
      values (persona, p_cohorte_id, f.sede_id, f.grupo_id, f.aliado_id, f.ruta, f.monitor_sede_id, lote);
      inscritas := inscritas + 1;
    end loop;

    update public.importaciones
    set personas_creadas = creadas, personas_reutilizadas = reutilizadas, inscripciones_creadas = inscritas
    where id = lote;
    perform set_config('plataforma.motivo', '', true);
  exception when others then
    -- Una sola subtransacción para todo el lote: si una fila falla, no queda nada del lote (sí el
    -- registro de uso, que está fuera). Nunca se relanza: solo el código y la fila (0 si falló antes de
    -- la primera fila), sin el detalle de Postgres.
    return jsonb_build_object('error', sqlstate, 'fila', coalesce(actual, 0));
  end;

  return jsonb_build_object(
    'importacionId', lote,
    'personasCreadas', creadas,
    'personasReutilizadas', reutilizadas,
    'inscripcionesCreadas', inscritas
  );
end;
$$;

comment on function public.importar_participantes(uuid, jsonb) is
  'Guarda las filas válidas de una importación en una sola transacción (personas nuevas e inscripciones).';

revoke all on function public.cohortes_para_importar() from public, anon;
revoke all on function public.contexto_importacion(uuid) from public, anon;
revoke all on function public.verificar_importacion(uuid, jsonb) from public, anon;
revoke all on function public.importar_participantes(uuid, jsonb) from public, anon;
grant execute on function public.cohortes_para_importar() to authenticated;
grant execute on function public.contexto_importacion(uuid) to authenticated;
grant execute on function public.verificar_importacion(uuid, jsonb) to authenticated;
grant execute on function public.importar_participantes(uuid, jsonb) to authenticated;

-- ===================================================================================================
-- Auditoría (RF-61)
-- ===================================================================================================
create trigger importaciones_auditoria after insert or update on public.importaciones
  for each row execute function privado.registrar_auditoria();

-- ===================================================================================================
-- Permisos de la API y RLS: importaciones solo se leen; las escribe importar_participantes.
-- ===================================================================================================
revoke all on public.importaciones from anon, authenticated, service_role;
grant select on public.importaciones to authenticated;

alter table public.importaciones enable row level security;

create policy "importaciones: leer (superadministrador o administrador de su programa)"
  on public.importaciones for select to authenticated
  using (
    (select privado.es_superadministrador())
    or cohorte_id = any (coalesce((select privado.cohortes_que_administra()), '{}'::uuid[]))
  );
