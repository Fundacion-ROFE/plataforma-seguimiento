-- Pendientes de seguridad de HU-03 (docs/pendientes-seguridad.md, HU-03 #1 y #3).
--
-- 1. Cierre en paralelo: validar_estructura_de_cohorte leía el estado de la cohorte sin bloquear la
--    fila. La llave foránea solo toma FOR KEY SHARE, que no choca con el UPDATE del estado, así que una
--    sede o un grupo agregado mientras otra sesión cerraba la cohorte quedaba guardado en una cohorte
--    ya cerrada. Ahora se lee con FOR SHARE: si el cierre va primero, la inserción espera y, al
--    confirmarse el cierre, vuelve a leer el estado (READ COMMITTED) y la rechaza; si la inserción va
--    primero, el cierre espera a que termine.
--
-- 2. Programas y sedes desactivados: no se usan al crear una cohorte nueva ni al agregar una sede a una
--    cohorte. Las cohortes que ya los usan no cambian: la regla solo revisa inserciones en cohortes y
--    cohorte_sedes, no las filas existentes ni los grupos de una sede ya agregada.
--    El programa y la sede también se leen con FOR SHARE, para que una desactivación en paralelo no se
--    cuele.
--
-- Errores: 55000 (cohorte cerrada) y 23514 (programa o sede desactivados), como el resto de la
-- estructura. Las funciones son de disparador: no se pueden llamar desde la API.

create or replace function privado.validar_nueva_cohorte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  programa_activo boolean;
begin
  if new.estado = 'cerrada' then
    raise exception 'Una cohorte no puede crearse cerrada.' using errcode = '55000';
  end if;

  select p.activo into programa_activo
  from public.programas p
  where p.id = new.programa_id
  for share;
  if programa_activo is false then
    raise exception 'El programa está desactivado: no se le pueden crear cohortes nuevas.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

comment on function privado.validar_nueva_cohorte() is
  'Disparador: una cohorte no nace cerrada ni en un programa desactivado. security definer para leer y bloquear el programa sin depender de RLS.';

create or replace function privado.validar_estructura_de_cohorte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  estado public.estado_cohorte;
  codigo_sede text;
  sede_activa boolean;
begin
  -- FOR SHARE choca con el UPDATE que cierra la cohorte: ninguno de los dos pasa sin ver al otro.
  select c.estado into estado
  from public.cohortes c
  where c.id = new.cohorte_id
  for share;
  if estado = 'cerrada' then
    raise exception 'La cohorte está cerrada: su estructura no se puede modificar.'
      using errcode = '55000';
  end if;

  if tg_table_name = 'cohorte_sedes' and tg_op = 'INSERT' then
    select s.activo into sede_activa
    from public.sedes s
    where s.id = new.sede_id
    for share;
    if sede_activa is false then
      raise exception 'La sede está desactivada: no se puede agregar a una cohorte.'
        using errcode = '23514';
    end if;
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

comment on function privado.validar_estructura_de_cohorte() is
  'Disparador: sedes y grupos de una cohorte cerrada no cambian (con la cohorte bloqueada FOR SHARE), no se agregan sedes desactivadas y los grupos son SEDE-NN.';
