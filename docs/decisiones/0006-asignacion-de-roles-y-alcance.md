# 0006. Asignación de roles con alcance, delegación al administrador de programa y desactivación

- **Estado:** aceptada
- **Fecha:** 2026-12-02
- **Historia o tarea:** HU-02

## Contexto

HU-02 pide que el superadministrador asigne roles por programa, cohorte y ciudad (sede). Sus criterios: el cambio de rol aplica en la siguiente acción del usuario y queda en el historial. RF-11 pide crear usuarios y asignarles roles con alcance; RF-12, desactivarlos sin borrar lo que hicieron. La tabla de roles del plan dice además que el administrador de programa gestiona "los usuarios de su programa" y no toca roles de superadministrador.

HU-01 dejó `usuarios` y `roles_asignados` de solo lectura para la API y la autorización basada en las tablas, no en el token (decisión 0004). HU-03 dejó las llaves foráneas del alcance y la auditoría genérica (decisión 0005).

## Decisión

### Alcance que exige cada rol

| Rol                       | Programa         | Cohorte     | Sede        |
| ------------------------- | ---------------- | ----------- | ----------- |
| Superadministrador        | —                | —           | —           |
| Administrador de programa | obligatorio      | —           | —           |
| Consulta (dirección)      | obligatorio      | —           | —           |
| Coordinador               | se completa solo | obligatoria | obligatoria |
| Monitor de sede           | se completa solo | obligatoria | obligatoria |
| Monitor de sesión         | se completa solo | obligatoria | —           |

- Lo exige la restricción `roles_asignados_alcance_por_rol`. En los roles por cohorte, un disparador pone el programa de la cohorte (aunque se envíe otro).
- La sede tiene que participar en la cohorte: llave foránea doble a `cohorte_sedes`.
- Un coordinador con varias sedes tiene una fila por sede. "Un rol se asigna por cohorte": una persona puede ser monitora en 2026 y coordinadora en 2027 sin perder el historial.

### Asignar, retirar y cambiar el alcance

- **Asignar** es insertar una fila. `creado_por` lo pone la base con la sesión, no el navegador.
- **Retirar** es pasar `activo` a falso. Es definitivo: un rol retirado no se reactiva ni se modifica. La base anota `retirado_en` y `retirado_por`.
- **Cambiar el alcance** es retirar el rol y asignar otro. El alcance de una fila no se edita. Así el historial queda completo.
- **Nadie borra** usuarios ni roles.

### Quién puede qué

| Quién                     | Usuarios                                                                                                                | Roles                                                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Superadministrador        | Ve todos; crea cuentas, cambia nombres, desactiva y reactiva                                                            | Asigna y retira cualquier rol                                                                                                |
| Administrador de programa | Ve solo a quienes tienen o tuvieron roles en sus programas y a las cuentas activas sin ningún rol vigente; crea cuentas | Asigna y retira coordinador, monitor de sede, monitor de sesión y consulta dentro de sus programas, y solo a usuarios que ve |
| Los demás roles           | Solo su cuenta                                                                                                          | Solo los suyos, sin escribir                                                                                                 |

- El administrador de programa no asigna roles de superadministrador ni de administrador de programa, ni desactiva cuentas, porque una cuenta sirve a todos los programas.
- Una cuenta cuyos roles se retiraron todos vuelve a contar como "sin ningún rol vigente" y la ven los administradores de programa, para que puedan asignarle uno.
- La función `privado.usuarios_administrables()` calcula los usuarios visibles del administrador de programa. Es `security definer` para no depender de lo que RLS le deja ver de `roles_asignados`.

### Cuentas de Supabase Auth

- El servidor crea la cuenta con la clave secreta (`auth.admin.createUser`), **confirmada y sin contraseña**. La persona entra pidiendo el enlace de ingreso (HU-01). Las invitaciones por correo llegarán con el SMTP propio.
- La fila de `usuarios` la crea la sesión de quien administra, para que la auditoría sepa quién fue. Si esa fila no se puede guardar, aunque sea por una excepción, el caso de uso borra la cuenta recién creada; si el borrado falla, deja el evento `cuenta_sin_usuario` (solo el id de la cuenta) en el registro del servidor para borrarla a mano.
- Esto reemplaza lo que decía la decisión 0004 ("service_role crea cuentas en HU-02"): `service_role` conserva sus permisos solo para la semilla y las pruebas.

### Desactivar

- Desactivar (`usuarios.activo = false`) la hace solo el superadministrador. La base pone `desactivado_en`.
- **Pierde el acceso en su siguiente acción aunque su token siga vigente.** Todas las funciones de apoyo de RLS (`roles_vigentes`, `es_superadministrador`, `programas_administrados`, `cohortes_administradas` y `usuarios_administrables`) excluyen a los usuarios inactivos en cada consulta. Lo comprueban `supabase/tests/acceso_roles_rls.test.sql` y `tests/acceso/roles.db.test.ts`.
- Además, el servidor bloquea el ingreso en Supabase Auth (`ban_duration`), así que no puede volver a entrar. Reactivar quita el bloqueo.
- Si el bloqueo falla, la cuenta queda desactivada igual (ya no ve datos) y la pantalla pide reintentar.

### Reglas de protección

- Nadie desactiva su propia cuenta.
- La plataforma nunca se queda sin un superadministrador activo: no se retira ese rol ni se desactiva a esa cuenta si es la última. Un bloqueo de transacción evita que dos cambios en paralelo se crucen.

### Cohortes cerradas (decisión 0005: cada historia decide)

- **No se asignan roles nuevos en una cohorte cerrada.**
- **Retirar roles se permite siempre**, porque quitar acceso tiene que ser posible en cualquier momento.
- Los roles vigentes de una cohorte cerrada siguen dando acceso a sus datos, que se siguen consultando.

### Historial (criterio 2)

`usuarios` y `roles_asignados` se conectan a `privado.registrar_auditoria()`. Quedan registrados:

- La creación de la cuenta, la asignación y el retiro de roles, y la desactivación y reactivación.
- Quién hizo cada cambio, cuándo, y el antes y después.

Solo el superadministrador lee la auditoría.

## Alternativas consideradas

- **Solo el superadministrador administra usuarios:** es más simple, pero contradice la tabla de roles del plan. Se delegó con límites.
- **Editar el alcance de un rol:** perdería el historial de qué alcance tuvo cada persona y cuándo.
- **Invitar por correo:** depende del SMTP propio, que llega antes del piloto.
- **Que el administrador de programa vea a todo el equipo:** expondría al equipo de otros programas. Solo ve el suyo y las cuentas sin rol.

## Consecuencias

- Las pruebas y la semilla crean los roles con su alcance (`tests/soporte/alcance-prueba.ts`).
- Asignar a alguien del equipo de otro programa a un programa nuevo lo hace el superadministrador.
- La pantalla definitiva de usuarios llega con el prototipo de la pantalla 20 (administración). Mientras tanto, `/usuarios` es mínima.
