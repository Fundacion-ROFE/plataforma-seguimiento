-- HU-01 · Límite de intentos de ingreso (adaptado de proyecto-final-jc src/lib/rateLimit.ts, que usaba
-- MongoDB). Supabase Auth solo ve la IP del servidor de Next, así que su propio límite es uno para todos;
-- este límite lo aplica la app antes de llamar a Auth, por correo y por IP del cliente. También limita
-- por IP la confirmación de enlaces (/auth/confirmar), para que nadie agote las verificaciones de Auth.
-- Ver docs/decisiones/0004-autenticacion-y-roles.md.
--
-- Todo vive en el esquema privado (no expuesto por la API). Como la API de Supabase solo expone public,
-- hay un envoltorio public.registrar_intento_ingreso que SOLO service_role (el servidor, con la clave
-- secreta) puede ejecutar.

-- ---------------------------------------------------------------------------------------------------
-- Límites configurables: se cambian con una migración (o un UPDATE como postgres), sin desplegar la app.
-- ---------------------------------------------------------------------------------------------------
create table privado.limites_intento (
  clave text primary key,
  maximo integer not null,
  ventana interval not null,
  descripcion text not null,
  actualizado_en timestamptz not null default now(),
  constraint limites_intento_clave_valida
    check (clave in ('clave_correo', 'enlace_correo', 'ip', 'confirmar_ip')),
  constraint limites_intento_maximo_positivo check (maximo > 0),
  constraint limites_intento_ventana_positiva check (ventana > interval '0')
);

insert into privado.limites_intento (clave, maximo, ventana, descripcion)
values
  ('clave_correo', 5, interval '15 minutes', 'Intentos de ingreso con contraseña por correo'),
  ('enlace_correo', 3, interval '1 hour', 'Enlaces de ingreso pedidos por correo'),
  ('ip', 20, interval '15 minutes', 'Intentos de ingreso (contraseña o enlace) por IP del cliente'),
  ('confirmar_ip', 30, interval '15 minutes', 'Enlaces de ingreso abiertos (/auth/confirmar) por IP del cliente');

-- ---------------------------------------------------------------------------------------------------
-- Secreto para el HMAC de correos e IPs. Se genera al aplicar la migración y no sale de la base: quien
-- solo vea los intentos no puede recuperar correos ni IPs probando un diccionario. Quien tenga acceso
-- completo a la base sí podría recalcularlos (ver docs/decisiones/0004).
-- ---------------------------------------------------------------------------------------------------
create table privado.secretos (
  nombre text primary key,
  valor bytea not null,
  creado_en timestamptz not null default now()
);

insert into privado.secretos (nombre, valor)
values ('intentos_ingreso', extensions.gen_random_bytes(32));

-- ---------------------------------------------------------------------------------------------------
-- Registro de intentos. El correo y la IP se guardan como HMAC-SHA256 con el secreto de arriba.
-- ---------------------------------------------------------------------------------------------------
create table privado.intentos_ingreso (
  id bigint generated always as identity primary key,
  clave text not null references privado.limites_intento (clave),
  sujeto bytea not null,
  creado_en timestamptz not null default now()
);

create index intentos_ingreso_conteo on privado.intentos_ingreso (clave, sujeto, creado_en);
create index intentos_ingreso_limpieza on privado.intentos_ingreso (creado_en);

-- Nadie las lee por la API: solo la función de abajo (security definer) las toca.
revoke all on privado.limites_intento, privado.intentos_ingreso, privado.secretos
  from public, anon, authenticated, service_role;
alter table privado.secretos enable row level security;
alter table privado.limites_intento enable row level security;
alter table privado.intentos_ingreso enable row level security;

-- ---------------------------------------------------------------------------------------------------
-- registrar_intento_ingreso: comprueba los límites y, si no se pasaron, registra el intento.
--   p_metodo: 'clave' o 'enlace' (cuentan por correo y por IP) o 'confirmar' (abrir el enlace del
--   correo en /auth/confirmar; cuenta solo por IP). p_correo: como lo escribió la persona (se normaliza
--   aquí); se ignora en 'confirmar'. p_ip: IP del cliente (o prefijo /64 en IPv6) leída por el
--   servidor; null o vacía cuenta como 'desconocida'.
-- Devuelve true si se permite el intento, false si se superó algún límite (y entonces no lo registra,
-- así el bloqueo termina cuando la ventana deja atrás los intentos anteriores).
-- Limpia en la misma llamada, por lotes y sin esperar filas bloqueadas, los registros que ya no cuentan
-- para ninguna ventana.
-- ---------------------------------------------------------------------------------------------------
create function privado.registrar_intento_ingreso(p_metodo text, p_correo text, p_ip text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  secreto bytea;
  clave_correo text; -- null en 'confirmar': no cuenta por correo
  clave_ip text;
  sujeto_correo bytea;
  sujeto_ip bytea;
  limite_correo privado.limites_intento;
  limite_ip privado.limites_intento;
begin
  case p_metodo
    when 'clave' then clave_correo := 'clave_correo'; clave_ip := 'ip';
    when 'enlace' then clave_correo := 'enlace_correo'; clave_ip := 'ip';
    when 'confirmar' then clave_correo := null; clave_ip := 'confirmar_ip';
    else raise exception 'Método de ingreso desconocido: %', p_metodo using errcode = '22023';
  end case;

  select valor into strict secreto from privado.secretos where nombre = 'intentos_ingreso';
  sujeto_ip := extensions.hmac(
    convert_to(coalesce(nullif(btrim(p_ip), ''), 'desconocida'), 'UTF8'), secreto, 'sha256'
  );
  select * into strict limite_ip from privado.limites_intento where clave = clave_ip;

  -- Serializa los intentos simultáneos del mismo correo y de la misma IP (siempre correo y luego IP,
  -- para que no haya interbloqueos): nadie se cuela por encima del tope con peticiones en paralelo.
  if clave_correo is not null then
    sujeto_correo := extensions.hmac(
      convert_to(lower(btrim(coalesce(p_correo, ''))), 'UTF8'), secreto, 'sha256'
    );
    select * into strict limite_correo from privado.limites_intento where clave = clave_correo;
    perform pg_advisory_xact_lock(hashtextextended('intento_ingreso:correo:' || encode(sujeto_correo, 'hex'), 0));
  end if;
  perform pg_advisory_xact_lock(hashtextextended('intento_ingreso:ip:' || encode(sujeto_ip, 'hex'), 0));

  -- Limpieza por lotes: lo que quedó fuera de la ventana más larga. skip locked evita esperar (o
  -- interbloquearse) con otra llamada que esté limpiando las mismas filas.
  delete from privado.intentos_ingreso
  where id in (
    select id from privado.intentos_ingreso
    where creado_en < now() - (select max(ventana) from privado.limites_intento)
    order by creado_en
    limit 1000
    for update skip locked
  );

  if (
       clave_correo is not null
       and (
         select count(*) from privado.intentos_ingreso
         where clave = clave_correo and sujeto = sujeto_correo and creado_en > now() - limite_correo.ventana
       ) >= limite_correo.maximo
     )
     or (
       select count(*) from privado.intentos_ingreso
       where clave = clave_ip and sujeto = sujeto_ip and creado_en > now() - limite_ip.ventana
     ) >= limite_ip.maximo
  then
    return false;
  end if;

  insert into privado.intentos_ingreso (clave, sujeto) values (clave_ip, sujeto_ip);
  if clave_correo is not null then
    insert into privado.intentos_ingreso (clave, sujeto) values (clave_correo, sujeto_correo);
  end if;
  return true;
end;
$$;

comment on function privado.registrar_intento_ingreso(text, text, text) is
  'Límite de intentos de ingreso por correo y por IP (privado.limites_intento). true = permitido.';

-- Envoltorio que la API puede llamar (/rest/v1/rpc), solo con la clave secreta del servidor.
create function public.registrar_intento_ingreso(p_metodo text, p_correo text, p_ip text)
returns boolean
language sql
volatile
security invoker
set search_path = ''
as $$
  select privado.registrar_intento_ingreso(p_metodo, p_correo, p_ip);
$$;

comment on function public.registrar_intento_ingreso(text, text, text) is
  'Solo para el servidor (service_role). Ver privado.registrar_intento_ingreso.';

revoke all on function privado.registrar_intento_ingreso(text, text, text) from public, anon, authenticated;
revoke all on function public.registrar_intento_ingreso(text, text, text) from public, anon, authenticated;
grant usage on schema privado to service_role;
grant execute on function privado.registrar_intento_ingreso(text, text, text) to service_role;
grant execute on function public.registrar_intento_ingreso(text, text, text) to service_role;
