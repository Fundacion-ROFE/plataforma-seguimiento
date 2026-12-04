-- HU-06 · Corregir el documento de una persona sin perder su historial (RF-05, RF-02, RF-61).
-- Ver docs/decisiones/0008-correccion-del-documento.md.
--
-- - La persona conserva su id: inscripciones, auditoría y todo lo que cuelga de ella sigue conectado.
-- - Solo se corrigen el tipo y el número del documento, con public.corregir_documento y un motivo que
--   queda en la auditoría con el valor anterior y el nuevo (disparador privado.registrar_auditoria).
-- - Si el número ya pertenece a OTRA persona del mismo país, con cualquier tipo, no se guarda: puede ser
--   un duplicado (en Colombia la tarjeta de identidad y la cédula comparten el número). Pasar de tarjeta
--   de identidad a cédula con el mismo número en la misma persona sí se guarda.
-- - Corrigen: superadministrador, administrador de programa (personas inscritas en su programa) y
--   coordinador (personas inscritas en su cohorte y Ciudad). Consulta, monitor de sede y monitor de
--   sesión no corrigen: el monitor de sede lo propondrá con una novedad (fase 5).
-- - Se puede corregir aunque la cohorte esté cerrada: es un dato de identidad, no de la estructura.
-- - El aviso de duplicado responde si un número ya existe, también fuera del alcance de quien corrige:
--   cada intento rechazado queda en la auditoría (sin el número) y, con 5 en una hora, la sesión no puede
--   corregir más documentos hasta que pase la hora.
-- Patrón obligatorio: funciones de apoyo envueltas en (select ...) en las políticas.

-- ===================================================================================================
-- Funciones de apoyo de RLS: solo los roles que corrigen (excluyen a consulta y al monitor de sede, que
-- sí ven personas) y, como las de HU-02 y HU-05, a los usuarios inactivos y los roles retirados.
-- ===================================================================================================
create function privado.cohortes_que_administra()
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
      and r.rol = 'administrador_programa'
      and r.activo
      and u.activo
  );
$$;

create function privado.cohorte_sedes_que_coordina()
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
    and r.rol = 'coordinador'
    and r.cohorte_id is not null
    and r.sede_id is not null
    and r.activo
    and u.activo;
$$;

comment on function privado.cohortes_que_administra() is
  'Cohortes de los programas donde la sesión es administradora de programa (vacío si está inactiva).';
comment on function privado.cohorte_sedes_que_coordina() is
  'Pares "cohorte/sede" donde la sesión es coordinadora (vacío si está inactiva).';

revoke all on function privado.cohortes_que_administra() from public, anon;
revoke all on function privado.cohorte_sedes_que_coordina() from public, anon;
grant execute on function privado.cohortes_que_administra() to authenticated;
grant execute on function privado.cohorte_sedes_que_coordina() to authenticated;

-- ===================================================================================================
-- Reglas de la corrección (antes de guardar). security definer: el posible duplicado se busca en todas
-- las personas, también fuera del alcance de quien corrige (solo se responde sí o no).
-- ===================================================================================================
-- ===================================================================================================
-- Intentos rechazados por posible duplicado: quedan en la auditoría (quién, a qué persona, cuándo y con
-- qué motivo, sin el número probado) y cuentan para el límite de intentos.
-- ===================================================================================================
alter table public.auditoria drop constraint auditoria_accion_valida;
alter table public.auditoria add constraint auditoria_accion_valida
  check (accion in ('insercion', 'actualizacion', 'correccion_rechazada'));

create index auditoria_correcciones_rechazadas on public.auditoria (usuario_id, fecha)
  where accion = 'correccion_rechazada';

create function privado.registrar_correccion_rechazada(p_persona_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Solo desde corregir_documento (su señal) y con un motivo válido: nadie más llena la auditoría.
  if coalesce(current_setting('plataforma.correccion_documento', true), '') <> 'si'
     or char_length(coalesce(p_motivo, '')) not between 10 and 500 then
    raise exception 'Solo corregir_documento registra un intento rechazado.' using errcode = '42501';
  end if;
  insert into public.auditoria (tabla, registro_id, accion, usuario_id, motivo, despues)
  values ('personas', p_persona_id::text, 'correccion_rechazada', (select auth.uid()), p_motivo,
          jsonb_build_object('causa', 'posible_duplicado'));
end;
$$;

-- Intentos rechazados de la sesión en la última hora.
create function privado.correcciones_rechazadas_recientes()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)
  from public.auditoria a
  where a.accion = 'correccion_rechazada'
    and a.usuario_id = (select auth.uid())
    and a.fecha > now() - interval '1 hour';
$$;

comment on function privado.registrar_correccion_rechazada(uuid, text) is
  'Deja en la auditoría un intento de corrección rechazado por posible duplicado (sin el número).';
comment on function privado.correcciones_rechazadas_recientes() is
  'Intentos de corrección de la sesión rechazados por posible duplicado en la última hora.';

revoke all on function privado.registrar_correccion_rechazada(uuid, text) from public, anon;
revoke all on function privado.correcciones_rechazadas_recientes() from public, anon;
grant execute on function privado.registrar_correccion_rechazada(uuid, text) to authenticated;
grant execute on function privado.correcciones_rechazadas_recientes() to authenticated;

create function privado.validar_correccion_documento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  motivo text := btrim(coalesce(current_setting('plataforma.motivo', true), ''));
  tipo record;
begin
  -- Solo corregir_documento pone esta señal; un motivo puesto por otra función no basta.
  if coalesce(current_setting('plataforma.correccion_documento', true), '') <> 'si'
     or char_length(motivo) < 10 or char_length(motivo) > 500 then
    raise exception 'La corrección del documento exige un motivo de 10 a 500 caracteres.'
      using errcode = '22023', hint = 'Usa public.corregir_documento.';
  end if;

  select t.pais_id, t.activo into tipo from public.tipos_documento t where t.id = new.tipo_documento_id;
  if not found or not tipo.activo then
    raise exception 'El tipo de documento no existe o no está activo.' using errcode = '22023';
  end if;

  -- Una corrección a la vez por número y país: dos correcciones en paralelo no dejan un duplicado.
  perform pg_advisory_xact_lock(hashtextextended(tipo.pais_id::text || '/' || new.numero_documento, 0));

  if exists (
    select 1
    from public.personas p
    join public.tipos_documento t on t.id = p.tipo_documento_id
    where t.pais_id = tipo.pais_id
      and p.numero_documento = new.numero_documento
      and p.id <> new.id
  ) then
    raise exception 'El documento ya pertenece a otra persona: puede ser un duplicado.'
      using errcode = '23505', constraint = 'personas_posible_duplicado';
  end if;
  return new;
end;
$$;

revoke all on function privado.validar_correccion_documento() from public, anon, authenticated;

create trigger personas_validar_correccion
  before update of tipo_documento_id, numero_documento on public.personas
  for each row
  when (
    old.tipo_documento_id is distinct from new.tipo_documento_id
    or old.numero_documento is distinct from new.numero_documento
  )
  execute function privado.validar_correccion_documento();

-- ===================================================================================================
-- Corrección (HU-06). security invoker: RLS decide quién corrige a quién. El motivo llega a la auditoría
-- por la variable de transacción plataforma.motivo, como en reabrir_cohorte. Devuelve 'corregido' o
-- 'posible_duplicado'; el rechazo no lanza un error para que el intento quede registrado.
-- ===================================================================================================
create function public.corregir_documento(
  p_persona_id uuid,
  p_tipo_documento_id uuid,
  p_numero_documento text,
  p_motivo text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  motivo text := btrim(coalesce(p_motivo, ''));
begin
  if char_length(motivo) < 10 or char_length(motivo) > 500 then
    raise exception 'La corrección del documento exige un motivo de 10 a 500 caracteres.'
      using errcode = '22023';
  end if;
  -- Las correcciones de una misma sesión van en fila: varias en paralelo no saltan el límite.
  perform pg_advisory_xact_lock(
    hashtextextended('correccion_documento/' || coalesce((select auth.uid())::text, ''), 0)
  );
  if (select privado.correcciones_rechazadas_recientes()) >= 5 then
    raise exception 'Demasiados intentos con documentos que ya existen. Intenta de nuevo en una hora.'
      using errcode = '54000';
  end if;
  perform set_config('plataforma.motivo', motivo, true);
  perform set_config('plataforma.correccion_documento', 'si', true);
  begin
    update public.personas
    set tipo_documento_id = p_tipo_documento_id, numero_documento = p_numero_documento
    where id = p_persona_id;
    if not found then
      raise exception 'La persona no existe o no tienes permiso para corregir su documento.'
        using errcode = 'P0002';
    end if;
  exception when unique_violation then
    -- Solo llega aquí si la sesión pudo corregir a la persona (la fila pasó RLS).
    perform privado.registrar_correccion_rechazada(p_persona_id, motivo);
    perform set_config('plataforma.motivo', '', true);
    perform set_config('plataforma.correccion_documento', '', true);
    return 'posible_duplicado';
  end;
  perform set_config('plataforma.motivo', '', true);
  perform set_config('plataforma.correccion_documento', '', true);
  return 'corregido';
end;
$$;

comment on function public.corregir_documento(uuid, uuid, text, text) is
  'Corrige el tipo y el número del documento de una persona (mismo id) con un motivo auditado. Respeta RLS. Devuelve corregido o posible_duplicado.';

revoke all on function public.corregir_documento(uuid, uuid, text, text) from public, anon;
grant execute on function public.corregir_documento(uuid, uuid, text, text) to authenticated;

-- ===================================================================================================
-- Permisos de la API: solo las dos columnas del documento. Sin motivo (por ejemplo, un cambio directo
-- por la API) el disparador lo rechaza.
-- ===================================================================================================
grant update (tipo_documento_id, numero_documento) on public.personas to authenticated;

-- ===================================================================================================
-- RLS
-- ===================================================================================================
create policy "personas: corregir el documento en su alcance" on public.personas
  for update to authenticated
  using (
    (select privado.es_superadministrador())
    or exists (
      select 1 from public.inscripciones i
      where i.persona_id = personas.id
        and (
          i.cohorte_id = any (coalesce((select privado.cohortes_que_administra()), '{}'::uuid[]))
          or (i.cohorte_id::text || '/' || i.sede_id::text)
            = any (coalesce((select privado.cohorte_sedes_que_coordina()), '{}'::text[]))
        )
    )
  )
  with check (
    (select privado.es_superadministrador())
    or exists (
      select 1 from public.inscripciones i
      where i.persona_id = personas.id
        and (
          i.cohorte_id = any (coalesce((select privado.cohortes_que_administra()), '{}'::uuid[]))
          or (i.cohorte_id::text || '/' || i.sede_id::text)
            = any (coalesce((select privado.cohorte_sedes_que_coordina()), '{}'::text[]))
        )
    )
  );
