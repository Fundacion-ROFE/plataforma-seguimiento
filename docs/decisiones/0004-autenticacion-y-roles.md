# 0004. Autenticación con Supabase Auth, roles en tablas propias y autorización con RLS

- **Estado:** aceptada
- **Fecha:** 2026-11-29
- **Historia o tarea:** HU-01

## Contexto

HU-01 pide que cada persona entre con su correo y vea solo lo que le corresponde. Los criterios son dos: un correo sin rol no ve datos, y al entrar cada rol llega a su vista inicial. El plan (Roles y permisos, prompt 3) fija dos cosas: los roles viven en tablas propias con alcance por programa, cohorte y sede, y un Auth Hook pone el rol en el token. Además, HU-02 exige que un cambio de rol aplique en la siguiente acción del usuario (RNF-04, RF-10, RF-11).

## Decisión

### Identidad y cuentas

- **Supabase Auth solo identifica** (`auth.users`). Se entra con correo, ya sea con un enlace o con contraseña (RF-10).
- **No hay registro abierto** (`enable_signup: false`). Las cuentas las crea el superadministrador (HU-02) o, en local, la semilla.
- **El enlace no crea cuentas** (`shouldCreateUser: false`).
- **Sin enumeración de cuentas.** Cuando se pide un enlace, la respuesta es la misma exista o no el correo. Los errores de contraseña son genéricos.

### Tablas propias

- **`public.usuarios`** tiene una fila por cuenta. No se borra: se desactiva con `activo` y `desactivado_en` (RF-12).
- **`public.roles_asignados`** guarda el rol (`rol_plataforma`) con su alcance (`programa_id`, `cohorte_id`, `sede_id`) y un estado `activo`.
  - Las llaves foráneas del alcance llegan en HU-03, cuando existan esas tablas.
  - Un índice único `nulls not distinct` impide repetir un rol activo con el mismo alcance.

### Autorización con RLS leyendo las tablas

- **La autorización la hace RLS leyendo las tablas en cada consulta, no el token.** Así, un rol retirado deja de aplicar en la siguiente consulta aunque el token siga vigente. Lo comprueba `tests/acceso/acceso.db.test.ts`.
- **Funciones de apoyo** en el esquema `privado`, que la API no expone: `privado.roles_vigentes()` y `privado.es_superadministrador()`.
  - Son `security definer` con `search_path` vacío.
  - Solo `authenticated` puede ejecutarlas.
  - Un usuario desactivado no tiene roles vigentes.
- **Patrón obligatorio en las políticas:** las funciones de apoyo y `auth.uid()` se llaman envueltas en `select`, por ejemplo `(select privado.es_superadministrador())`. Así Postgres las evalúa una vez por consulta y no una vez por fila. Una prueba pgTAP (`acceso_rls.test.sql`) falla si alguna política no sigue el patrón.
- **Permisos de la API:**

  | Rol             | Permisos                                                                                                        |
  | --------------- | --------------------------------------------------------------------------------------------------------------- |
  | `authenticated` | Solo `select` en las dos tablas: cada quien ve su cuenta y sus roles, y el superadministrador ve todo           |
  | `anon`          | Nada                                                                                                            |
  | `service_role`  | `select`, `insert` y `update`, sin borrado. Solo en el servidor, para crear cuentas en HU-02 y preparar pruebas |

### Auth Hook

- La función es `privado.custom_access_token_hook` y agrega el claim `roles_app`: los roles activos con su alcance, o un arreglo vacío si no hay roles o el usuario está desactivado.
- Es `security definer`, y solo `supabase_auth_admin` puede ejecutarla. Por eso `supabase_auth_admin` no necesita permisos sobre las tablas.
- **El claim solo orienta la navegación.** `src/proxy.ts` lo usa para llevar `/` e `/ingresar` a la vista inicial sin consultar la base. Cada página vuelve a comprobar los roles en la base.

### Vista inicial por rol

Sigue el mapa de navegación de `docs/prototipos/wireframes/Main.dc.html`:

| Rol                       | Vista inicial  |
| ------------------------- | -------------- |
| superadministrador        | `/plataforma`  |
| administrador de programa | `/programa`    |
| coordinador               | `/sedes`       |
| dirección (consulta)      | `/indicadores` |
| monitor de sede           | `/pendientes`  |
| monitor de sesión         | `/sesiones`    |
| sin rol                   | `/sin-acceso`  |

Con varios roles gana el de mayor alcance, en el orden de la tabla, y el menú suma los demás.

### Monitor de sesión

- El rol `monitor_sesion` permite **abrir cualquier sesión del programa sin asignación a horarios**: no es un puesto fijo. La app registra como acompañante a quien abre la sesión o se une a ella (HU-25, HU-31).
- De los datos personales de los participantes, el monitor de sesión **solo ve el celular**, para contactar a los ausentes durante la sesión. No ve documento, correo, fecha de nacimiento, credenciales de Q10 ni ningún otro dato personal.
- Las políticas de esas tablas llegan en las historias de la fase 4 y deben respetar estas dos reglas.

### CSP con nonce y sin prerenderizado parcial

- `src/proxy.ts` genera un nonce por petición y una CSP estricta (`script-src 'nonce-…' 'strict-dynamic'`), con `connect-src` limitado a la app y a Supabase.
- Se quitaron `cacheComponents` y `partialPrefetching` de `next.config.ts`, porque el prerenderizado parcial no es compatible con nonces. El layout raíz usa `connection()` para que ninguna página quede estática con scripts sin nonce.
- El costo es aceptable: todas las páginas dependen de la sesión, así que igual se renderizan por petición.

## Configuración del proyecto en la nube (antes del piloto)

La configuración del panel no viaja en las migraciones. En el proyecto de Supabase en la nube hay que:

1. **Activar el hook:** en Authentication > Hooks, elegir "Customize Access Token (JWT) Claims", tipo Postgres, con la función `privado.custom_access_token_hook`.
2. **Desactivar el registro abierto:** en Authentication > Sign In / Providers, desactivar "Allow new users to sign up".
3. **Configurar las URL:** en Authentication > URL Configuration, poner la URL pública de la app en Site URL y **solo** `<URL>/auth/confirmar` en Redirect URLs, sin comodines (`/**`). Los comodines de `config.jsonc` son únicamente para local.
4. **Política de contraseñas:** en Authentication > Sign In / Providers > Email, mínimo 12 caracteres con minúsculas, mayúsculas, números y símbolos (igual que en local), y activar la protección contra contraseñas filtradas ("Prevent use of leaked passwords").
5. **Configurar SMTP propio antes del piloto:** en Authentication > Emails > SMTP Settings. El SMTP incluido en Supabase tiene límites de envío muy bajos (unos pocos correos por hora) y es solo para pruebas; con él, los enlaces de ingreso del equipo dejarían de llegar. Se recomienda Brevo con el dominio `tocaunavida.org`, que ya está autenticado (SPF y DKIM). Las credenciales de SMTP se guardan en el gestor de contraseñas, nunca en el repositorio.

En local todo esto está en `supabase/config.jsonc`, y los correos llegan a Mailpit (`http://127.0.0.1:54324`).

## Alternativas consideradas

- **Autorizar con el claim del token:** evita una consulta, pero un cambio de rol no aplicaría hasta que el token se renueve (hasta una hora), lo que incumple el criterio de HU-02.
- **Roles en `app_metadata` de Supabase Auth:** mezcla la identidad con el negocio y no permite alcance por cohorte con historial.
- **Hook sin `security definer`**, con permisos de tabla para `supabase_auth_admin`: funciona, pero da más permisos de los necesarios.
- **CSP sin nonce (`'unsafe-inline'`), conservando `cacheComponents`:** es más débil frente a XSS, algo relevante con datos de menores.
- **CSP con SRI:** en Next 16 es experimental.

## Consecuencias

- **Permisos por defecto:** aunque la API no exponga las tablas nuevas, Supabase concede por defecto TRUNCATE, REFERENCES, TRIGGER y MAINTAIN a `anon`, `authenticated` y `service_role` en `public`. Por eso cada migración hace `revoke all` antes de sus `grant` explícitos (como `acceso_usuarios_y_roles`). Además, esta migración quita a PUBLIC el EXECUTE por defecto de las funciones nuevas creadas por `postgres` (tiene que ser global: un `alter default privileges … in schema` no puede quitar permisos).
- **Patrón para tablas nuevas:** toda tabla nueva con datos de participantes usa `(select privado.roles_vigentes())` y, desde HU-03, funciones de alcance como `privado.sedes_permitidas()` en sus políticas.
- **Cambios de rol inmediatos:** aplican en la siguiente consulta. El token puede quedar desactualizado hasta una hora, pero solo afecta a la navegación inicial, y cada página lo corrige.
- **Costo por página:** una llamada a Auth (`getUser`) y una lectura de roles. Están deduplicadas por petición con `cache()`.
- **Sin pruebas de extremo a extremo por ahora:** Playwright llega en la fase 3. Por ahora el ingreso se verifica a mano en el navegador con los usuarios de `supabase/seed.sql`.
