-- HU-01 · Límite de intentos de ingreso: permisos, conteo por correo y por IP, bloqueo, ventana de
-- tiempo, limpieza, configuración, confirmación de enlaces y HMAC. Correos e IPs ficticios; todo se deshace al final.
begin;

create extension if not exists pgtap with schema extensions;

select plan(29);

-- Mismo HMAC que la función (con el secreto de privado.secretos), para buscar filas en las pruebas.
create function pg_temp.hash(valor text) returns bytea language sql as $$
  select extensions.hmac(
    convert_to(valor, 'UTF8'),
    (select valor from privado.secretos where nombre = 'intentos_ingreso'),
    'sha256'
  );
$$;

create function pg_temp.intento(metodo text, correo text, ip text) returns boolean language sql as $$
  select public.registrar_intento_ingreso(metodo, correo, ip);
$$;
-- Las funciones nuevas no son ejecutables por PUBLIC (migración acceso_usuarios_y_roles): se da explícito.
grant execute on function pg_temp.intento(text, text, text) to service_role;

-- Estado propio: se parte de una tabla de intentos vacía (dentro de esta transacción, que se deshace al
-- final), para que los conteos no dependan de lo que dejaron otras pruebas (por ejemplo, npm run test:db).
delete from privado.intentos_ingreso;

-- ---------------------------------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------------------------------
select ok(
  has_function_privilege('service_role', 'public.registrar_intento_ingreso(text, text, text)', 'EXECUTE'),
  'service_role (el servidor) puede registrar intentos'
);
select ok(
  not has_function_privilege('anon', 'public.registrar_intento_ingreso(text, text, text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.registrar_intento_ingreso(text, text, text)', 'EXECUTE'),
  'Ni anon ni authenticated pueden llamar el envoltorio público'
);
select ok(
  not has_function_privilege('anon', 'privado.registrar_intento_ingreso(text, text, text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'privado.registrar_intento_ingreso(text, text, text)', 'EXECUTE'),
  'Ni anon ni authenticated pueden llamar la función privada'
);
select is_empty(
  $$ select r.rolname, t.tabla, p.privilegio
     from unnest(array['anon', 'authenticated', 'service_role']) as r(rolname)
     cross join unnest(array['privado.intentos_ingreso', 'privado.limites_intento', 'privado.secretos']) as t(tabla)
     cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'])
       as p(privilegio)
     where has_table_privilege(r.rolname, t.tabla, p.privilegio) $$,
  'Ningún rol de la API tiene permisos sobre los intentos, los límites ni el secreto'
);
select ok(
  (select prosecdef and proconfig @> array['search_path=""']
   from pg_proc where oid = 'privado.registrar_intento_ingreso(text, text, text)'::regprocedure),
  'La función es security definer con search_path vacío'
);

set local role anon;
select throws_ok(
  $$ select public.registrar_intento_ingreso('clave', 'x@pgtap.test', '10.0.0.9') $$,
  '42501', null, 'anon: llamar la función da permiso denegado'
);
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Contraseña: 5 por correo cada 15 minutos
-- ---------------------------------------------------------------------------------------------------
set local role service_role;
select ok(
  (select bool_and(pg_temp.intento('clave', 'persona@pgtap.test', '10.0.0.1')) from generate_series(1, 5)),
  'Contraseña: los 5 primeros intentos del correo se permiten'
);
select is(pg_temp.intento('clave', 'persona@pgtap.test', '10.0.0.1'), false, 'Contraseña: el sexto se bloquea');
select is(
  pg_temp.intento('clave', '  PERSONA@pgtap.test ', '10.0.0.2'),
  false,
  'El correo se normaliza: mayúsculas, espacios u otra IP no evitan el bloqueo'
);
select is(pg_temp.intento('clave', 'otra@pgtap.test', '10.0.0.1'), true, 'Un correo bloqueado no afecta a otro');
select is(pg_temp.intento('enlace', 'persona@pgtap.test', '10.0.0.3'), true, 'El límite de contraseña no bloquea los enlaces');
reset role;

select is(
  (select count(*) from privado.intentos_ingreso
   where clave = 'clave_correo' and sujeto = pg_temp.hash('persona@pgtap.test')),
  5::bigint,
  'Los intentos bloqueados no se registran (el bloqueo termina con la ventana)'
);
select is(
  (select count(*) from privado.intentos_ingreso where sujeto = pg_temp.hash('10.0.0.1')),
  6::bigint,
  'Se guarda el HMAC de la IP, no la IP en claro'
);
select is(
  (select count(*) from privado.intentos_ingreso where sujeto = extensions.digest('10.0.0.1', 'sha256')),
  0::bigint,
  'No es un SHA-256 simple: sin el secreto no se puede recuperar la IP probando todas'
);

-- ---------------------------------------------------------------------------------------------------
-- Enlace: 3 por correo cada hora
-- ---------------------------------------------------------------------------------------------------
set local role service_role;
select ok(
  (select bool_and(pg_temp.intento('enlace', 'enlace@pgtap.test', '10.0.1.1')) from generate_series(1, 3)),
  'Enlace: los 3 primeros del correo se permiten'
);
select is(pg_temp.intento('enlace', 'enlace@pgtap.test', '10.0.1.1'), false, 'Enlace: el cuarto se bloquea');

-- ---------------------------------------------------------------------------------------------------
-- IP: 20 cada 15 minutos, sumando contraseña y enlace de cualquier correo
-- ---------------------------------------------------------------------------------------------------
select ok(
  (select bool_and(pg_temp.intento('clave', 'ip' || n || '@pgtap.test', '10.0.2.1')) from generate_series(1, 20) n),
  'IP: 20 intentos de correos distintos se permiten'
);
select is(pg_temp.intento('enlace', 'nuevo@pgtap.test', '10.0.2.1'), false, 'IP: el intento 21 se bloquea, aunque el correo sea nuevo');
select is(pg_temp.intento('clave', 'nuevo@pgtap.test', '10.0.2.2'), true, 'Otra IP no queda bloqueada');
reset role;

-- ---------------------------------------------------------------------------------------------------
-- Confirmación de enlaces (/auth/confirmar): 30 por IP cada 15 minutos, aparte del ingreso
-- ---------------------------------------------------------------------------------------------------
select ok(
  (select bool_and(pg_temp.intento('confirmar', null, '10.0.5.1')) from generate_series(1, 30)),
  'Confirmar: los 30 primeros enlaces abiertos desde una IP se permiten'
);
select is(pg_temp.intento('confirmar', null, '10.0.5.1'), false, 'Confirmar: el 31 se bloquea');
select is(
  pg_temp.intento('clave', 'confirmar@pgtap.test', '10.0.5.1'),
  true,
  'Confirmar no gasta el cupo de ingreso de esa IP'
);
reset role;
select is(
  (select count(*) from privado.intentos_ingreso
   where clave = 'confirmar_ip' and sujeto = pg_temp.hash('10.0.5.1')),
  30::bigint,
  'Confirmar cuenta solo por IP (no registra correo)'
);

-- ---------------------------------------------------------------------------------------------------
-- Ventana de tiempo y limpieza (intentos con fecha atrasada, insertados como postgres)
-- ---------------------------------------------------------------------------------------------------
insert into privado.intentos_ingreso (clave, sujeto, creado_en)
select 'clave_correo', pg_temp.hash('ventana@pgtap.test'), now() - interval '16 minutes'
from generate_series(1, 5);

insert into privado.intentos_ingreso (clave, sujeto, creado_en)
select 'enlace_correo', pg_temp.hash('hora@pgtap.test'), now() - interval '50 minutes'
from generate_series(1, 3);

insert into privado.intentos_ingreso (clave, sujeto, creado_en)
values ('ip', pg_temp.hash('10.9.9.9'), now() - interval '2 hours');

set local role service_role;
select is(
  pg_temp.intento('clave', 'ventana@pgtap.test', '10.0.3.1'),
  true,
  'Ventana: intentos de hace 16 minutos ya no cuentan para la contraseña'
);
select is(
  pg_temp.intento('enlace', 'hora@pgtap.test', '10.0.3.2'),
  false,
  'Ventana: enlaces de hace 50 minutos siguen contando (ventana de 1 hora)'
);
reset role;

select is(
  (select count(*) from privado.intentos_ingreso where creado_en < now() - interval '1 hour'),
  0::bigint,
  'Limpieza: la misma función borra lo que quedó fuera de la ventana más larga'
);

-- ---------------------------------------------------------------------------------------------------
-- Configuración
-- ---------------------------------------------------------------------------------------------------
update privado.limites_intento set maximo = 2 where clave = 'clave_correo';
set local role service_role;
select ok(
  (select bool_and(pg_temp.intento('clave', 'config@pgtap.test', '10.0.4.1')) from generate_series(1, 2)),
  'Configuración: con máximo 2, los 2 primeros se permiten'
);
select is(pg_temp.intento('clave', 'config@pgtap.test', '10.0.4.1'), false, 'Configuración: el tercero se bloquea');
select throws_ok(
  $$ select public.registrar_intento_ingreso('otro', 'x@pgtap.test', '10.0.4.2') $$,
  '22023', null, 'Un método de ingreso desconocido se rechaza'
);
reset role;

select * from finish();
rollback;
