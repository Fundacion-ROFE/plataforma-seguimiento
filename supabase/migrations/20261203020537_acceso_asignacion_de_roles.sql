-- HU-02 · Asignar roles por programa, cohorte y sede (decisión 0006).
--
-- - Alcance que exige cada rol, con la sede dentro de la cohorte y el programa tomado de la cohorte.
-- - Asignar (insertar) y retirar (activo → false, definitivo) roles; nadie borra. Para cambiar el alcance
--   se retira el rol y se asigna otro, y el historial queda completo.
-- - Crear, renombrar, desactivar y reactivar usuarios (RF-11, RF-12). La cuenta de Supabase Auth la
--   crea el servidor; la fila de usuarios, la sesión de quien la crea (así la auditoría sabe quién fue).
-- - Delegación: el administrador de programa asigna y retira coordinador, monitor de sede, monitor de
--   sesión y consulta dentro de sus programas, crea cuentas y ve solo a los usuarios con roles en sus
--   programas y a las cuentas activas sin ningún rol vigente. No desactiva cuentas ni asigna roles de
--   administración.
-- - Cohortes cerradas: no se asignan roles nuevos en ellas; retirar roles se permite siempre.
-- - La plataforma nunca se queda sin un superadministrador activo, y nadie desactiva su propia cuenta.
-- - Auditoría (RF-61) de usuarios y roles con privado.registrar_auditoria().
--
-- Las funciones de apoyo (roles_vigentes, es_superadministrador, programas_administrados,
-- cohortes_administradas y la nueva usuarios_administrables) excluyen a los usuarios desactivados en
-- cada consulta: una persona desactivada pierde el acceso en su siguiente acción aunque su token siga
-- vigente.

-- ===================================================================================================
-- roles_asignados: retiro y alcance por rol
-- ===================================================================================================
alter table public.roles_asignados
  add column retirado_en timestamptz,
  add column retirado_por uuid references public.usuarios (id) on delete restrict,
  add constraint roles_asignados_retiro_coherente check (activo = (retirado_en is null)),
  -- Alcance de cada rol (docs/plan.md, Roles y permisos). En los roles por cohorte, el programa lo pone
  -- el disparador a partir de la cohorte.
  add constraint roles_asignados_alcance_por_rol check (
    case rol
      when 'superadministrador' then
        programa_id is null and cohorte_id is null and sede_id is null
      when 'administrador_programa' then
        programa_id is not null and cohorte_id is null and sede_id is null
      when 'consulta' then
        programa_id is not null and cohorte_id is null and sede_id is null
      when 'coordinador' then
        programa_id is not null and cohorte_id is not null and sede_id is not null
      when 'monitor_sede' then
        programa_id is not null and cohorte_id is not null and sede_id is not null
      when 'monitor_sesion' then
        programa_id is not null and cohorte_id is not null and sede_id is null
    end
  ),
  -- La sede tiene que participar en la cohorte (MATCH SIMPLE: no aplica si falta alguna de las dos).
  add constraint roles_asignados_sede_en_cohorte
    foreign key (cohorte_id, sede_id) references public.cohorte_sedes (cohorte_id, sede_id);

create index roles_asignados_programa on public.roles_asignados (programa_id);

comment on column public.roles_asignados.retirado_en is 'Cuándo se retiró el rol (null si sigue activo).';
comment on column public.roles_asignados.retirado_por is 'Quién retiró el rol (la sesión que lo hizo).';

-- ===================================================================================================
-- Funciones de apoyo
-- ===================================================================================================

-- ¿Queda otro superadministrador activo (rol y usuario activos) además de `excluido`? Serializa con un
-- bloqueo de transacción para que dos retiros en paralelo no dejen la plataforma sin ninguno.
create function privado.queda_otro_superadministrador(excluido uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('plataforma.superadministradores'));
  return exists (
    select 1
    from public.roles_asignados r
    join public.usuarios u on u.id = r.usuario_id
    where r.rol = 'superadministrador'
      and r.activo
      and u.activo
      and r.usuario_id <> excluido
  );
end;
$$;

revoke all on function privado.queda_otro_superadministrador(uuid) from public, anon, authenticated;

-- Usuarios que el administrador de programa de la sesión puede ver: los que tienen o tuvieron roles en
-- sus programas y las cuentas activas sin ningún rol vigente (para asignarles uno). Vacío si la sesión no
-- administra programas o si su usuario está desactivado.
create function privado.usuarios_administrables()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  with mios as (select privado.programas_administrados() as programas)
  select coalesce(array_agg(u.id), '{}')
  from public.usuarios u, mios
  where cardinality(mios.programas) > 0
    and (
      exists (
        select 1 from public.roles_asignados r
        where r.usuario_id = u.id and r.programa_id = any (mios.programas)
      )
      or (
        u.activo
        and not exists (select 1 from public.roles_asignados r where r.usuario_id = u.id and r.activo)
      )
    );
$$;

comment on function privado.usuarios_administrables() is
  'Usuarios que ve el administrador de programa de la sesión: con roles en sus programas o activos sin ningún rol vigente.';

revoke all on function privado.usuarios_administrables() from public, anon;
grant execute on function privado.usuarios_administrables() to authenticated;

-- ===================================================================================================
-- Disparadores de roles_asignados
-- ===================================================================================================

-- Al asignar: quién asignó (la sesión, no el navegador), programa tomado de la cohorte y nada de roles
-- nuevos en cohortes cerradas.
create function privado.preparar_rol_asignado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cohorte record;
begin
  if auth.uid() is not null then
    new.creado_por := auth.uid();
  end if;
  new.activo := true;
  new.retirado_en := null;
  new.retirado_por := null;

  if new.cohorte_id is not null then
    select c.programa_id, c.estado into cohorte
    from public.cohortes c
    where c.id = new.cohorte_id
    for share;
    if found then
      if cohorte.estado = 'cerrada' then
        raise exception 'La cohorte está cerrada: no se le asignan roles nuevos.' using errcode = '55000';
      end if;
      new.programa_id := cohorte.programa_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger roles_asignados_preparar
  before insert on public.roles_asignados
  for each row execute function privado.preparar_rol_asignado();

-- Al retirar: el alcance no cambia, un rol retirado no vuelve, se anota quién y cuándo, y no se retira
-- el último superadministrador.
create function privado.validar_cambio_rol_asignado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.usuario_id, new.rol, new.programa_id, new.cohorte_id, new.sede_id, new.creado_en, new.creado_por)
     is distinct from
     (old.usuario_id, old.rol, old.programa_id, old.cohorte_id, old.sede_id, old.creado_en, old.creado_por)
  then
    raise exception 'El alcance de un rol no cambia: retíralo y asigna uno nuevo.' using errcode = '55000';
  end if;

  if not old.activo then
    if new.activo or (new.retirado_en, new.retirado_por) is distinct from (old.retirado_en, old.retirado_por) then
      raise exception 'Un rol retirado no se reactiva ni se modifica: asigna uno nuevo.' using errcode = '55000';
    end if;
    return new;
  end if;

  if not new.activo then
    if old.rol = 'superadministrador' and not privado.queda_otro_superadministrador(old.usuario_id) then
      raise exception 'No se puede retirar el último superadministrador activo.' using errcode = '55000';
    end if;
    new.retirado_en := now();
    new.retirado_por := auth.uid();
  else
    new.retirado_en := null;
    new.retirado_por := null;
  end if;
  return new;
end;
$$;

create trigger roles_asignados_validar_cambio
  before update on public.roles_asignados
  for each row execute function privado.validar_cambio_rol_asignado();

-- ===================================================================================================
-- Disparador de usuarios: id, correo y creación no cambian; la fecha de desactivación la pone la base;
-- nadie desactiva su propia cuenta ni al último superadministrador.
-- ===================================================================================================
create function privado.validar_cambio_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.id, new.correo, new.creado_en) is distinct from (old.id, old.correo, old.creado_en) then
    raise exception 'El id, el correo y la fecha de creación de un usuario no cambian.' using errcode = '55000';
  end if;

  if old.activo and not new.activo then
    if new.id = auth.uid() then
      raise exception 'No puedes desactivar tu propia cuenta.' using errcode = '55000';
    end if;
    if exists (
         select 1 from public.roles_asignados r
         where r.usuario_id = new.id and r.rol = 'superadministrador' and r.activo
       )
       and not privado.queda_otro_superadministrador(new.id)
    then
      raise exception 'No se puede desactivar al último superadministrador activo.' using errcode = '55000';
    end if;
    new.desactivado_en := now();
  elsif new.activo then
    new.desactivado_en := null;
  else
    new.desactivado_en := old.desactivado_en;
  end if;
  return new;
end;
$$;

create trigger usuarios_validar_cambio
  before update on public.usuarios
  for each row execute function privado.validar_cambio_usuario();

-- ===================================================================================================
-- Auditoría (RF-61): toda asignación, retiro, alta y desactivación queda en el historial.
-- ===================================================================================================
create trigger usuarios_auditoria after insert or update on public.usuarios
  for each row execute function privado.registrar_auditoria();
create trigger roles_asignados_auditoria after insert or update on public.roles_asignados
  for each row execute function privado.registrar_auditoria();

-- ===================================================================================================
-- Permisos de la API. revoke all primero (docs/decisiones/0002) y solo las columnas que se escriben.
-- service_role conserva lectura y escritura sin borrado (semilla y pruebas); nunca va al navegador.
-- ===================================================================================================
revoke all on public.usuarios, public.roles_asignados from anon, authenticated, service_role;
grant select on public.usuarios, public.roles_asignados to authenticated;
grant insert (id, correo, nombre) on public.usuarios to authenticated;
grant update (nombre, activo) on public.usuarios to authenticated;
grant insert (usuario_id, rol, programa_id, cohorte_id, sede_id) on public.roles_asignados to authenticated;
grant update (activo) on public.roles_asignados to authenticated;
grant select, insert, update on public.usuarios, public.roles_asignados to service_role;

-- ===================================================================================================
-- RLS
-- ===================================================================================================
drop policy "usuarios: ver la propia cuenta o todas si es superadministrador" on public.usuarios;
drop policy "roles_asignados: ver los propios o todos si es superadministrador" on public.roles_asignados;

create policy "usuarios: ver la propia, todas (superadministrador) o las administrables"
  on public.usuarios
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select privado.es_superadministrador())
    or id = any (coalesce((select privado.usuarios_administrables()), '{}'::uuid[]))
  );

create policy "usuarios: crear el superadministrador o un administrador de programa"
  on public.usuarios
  for insert
  to authenticated
  with check (
    (select privado.es_superadministrador())
    or cardinality(coalesce((select privado.programas_administrados()), '{}'::uuid[])) > 0
  );

create policy "usuarios: editar y desactivar solo el superadministrador"
  on public.usuarios
  for update
  to authenticated
  using ((select privado.es_superadministrador()))
  with check ((select privado.es_superadministrador()));

create policy "roles_asignados: ver los propios, todos (superadministrador) o los de sus programas"
  on public.roles_asignados
  for select
  to authenticated
  using (
    usuario_id = (select auth.uid())
    or (select privado.es_superadministrador())
    or programa_id = any (coalesce((select privado.programas_administrados()), '{}'::uuid[]))
  );

-- Roles delegables al administrador de programa: coordinador, monitor de sede, monitor de sesión y
-- consulta. WITH CHECK se evalúa después del disparador BEFORE: el programa ya es el de la cohorte.
create policy "roles_asignados: asignar el superadministrador o el administrador del programa"
  on public.roles_asignados
  for insert
  to authenticated
  with check (
    (select privado.es_superadministrador())
    or (
      rol in ('coordinador', 'monitor_sede', 'monitor_sesion', 'consulta')
      and programa_id = any (coalesce((select privado.programas_administrados()), '{}'::uuid[]))
      and usuario_id = any (coalesce((select privado.usuarios_administrables()), '{}'::uuid[]))
    )
  );

create policy "roles_asignados: retirar el superadministrador o el administrador del programa"
  on public.roles_asignados
  for update
  to authenticated
  using (
    (select privado.es_superadministrador())
    or (
      rol in ('coordinador', 'monitor_sede', 'monitor_sesion', 'consulta')
      and programa_id = any (coalesce((select privado.programas_administrados()), '{}'::uuid[]))
    )
  )
  with check (
    (select privado.es_superadministrador())
    or (
      rol in ('coordinador', 'monitor_sede', 'monitor_sesion', 'consulta')
      and programa_id = any (coalesce((select privado.programas_administrados()), '{}'::uuid[]))
    )
  );
