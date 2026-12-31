# Cambios

Todos los cambios importantes de este proyecto se registran aquí.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Agregado

- Prototipos aprobados de las pantallas 1 y 10 a 21, los avisos de la campana (RF-62) y los llamados de atención (RF-39), en claro y oscuro, en `docs/prototipos/fuente/`. Con ellos quedan aprobadas las 21 pantallas.
- HU-04 · Importar el Excel de participantes con vista previa (decisión 0009):
  - Migración `importacion_participantes`: `inscripciones` completa con aliado, ruta y monitor de ciudad (validados por la base; ruta y monitor pueden quedar vacíos para asignarlos después), tabla `importaciones` (traza sin datos personales, solo lectura con RLS) y funciones `cohortes_para_importar`, `contexto_importacion`, `verificar_importacion` e `importar_participantes` (superadministrador o administrador del programa de la cohorte; cohortes cerradas no reciben participantes; máximo 5.000 filas; todo o nada).
  - Pendiente #1 de HU-06: el disparador `privado.validar_documento_unico` aplica en toda alta o cambio de documento la regla de no repetir un número entre personas del mismo país, con cualquier tipo, con su candado.
  - Vista previa en `/importar` con filas válidas, duplicadas (en el archivo o en la plataforma) y con error, avisos (sugerencia de correo, celular de otra persona, persona existente que se reutiliza sin sobrescribir sus datos, columnas de Q10 ignoradas) y descarga en `.xlsx` con `sinFormula`. Confirmar rehace la vista previa con el mismo archivo y no guarda si cambió.
  - Lector de la plantilla en flujo, sin ExcelJS (`src/shared/excel/lector-hoja.ts`, con saxes), que nunca copia las columnas de Q10; utilidades `src/shared/excel/` (texto de celda y exportación segura).
  - Script `scripts/importar-2026.ts` (solo Supabase local) para cargar la hoja Seguimiento del 2026 con las mismas reglas; imprime solo conteos y números de fila.
  - Correcciones de la revisión de seguridad y de la prueba con libros inventados:
    - Una persona de otro programa (fuera del alcance de quien importa) solo se reutiliza si nombres, apellidos y fecha de nacimiento coinciden; la vista previa no dice en qué difieren sus datos.
    - Límite de uso de 50.000 filas revisadas por hora por persona, registrado en la auditoría sin datos de las filas. La base rechaza lotes que repiten documento o correo.
    - `importar_participantes` devuelve solo el código y la fila que falló, y lee la cohorte con `for share` para que no se cierre mientras guarda. La base exige grupo activo y largos máximos de nombres, apellidos, grado e institución.
    - El lector comprueba el .xlsx antes de cargarlo (`src/shared/excel/zip-seguro.ts`: bomba zip, entradas, filas, celdas, textos, estilos y el área de combinaciones, validaciones y nombres definidos, y una estructura que JSZip lea igual, sin ZIP64 ni bytes de más) y solo recorre las filas que existen.
    - La base rechaza lotes vacíos o nulos y filas sin número entero, y nunca relanza el error de una fila: el registro de uso no se deshace. Sin fecha de nacimiento, una persona de otro programa no coincide.
    - Datos que Excel o la digitación dañan: se quita el «.0» de un documento escrito como texto (con aviso) y se rechazan los decimales; la cédula de Panamá se guarda sin ceros a la izquierda en tomo y asiento; un correo con espacios o con un punto al inicio o al final de la parte local es un error; se avisa un celular de otro país o repetido en el archivo.
    - El lector de la pantalla deja ExcelJS: lee en flujo solo la hoja de la plantilla, sin expandir columnas, combinaciones, validaciones ni filas, y rechaza números de fila o de columna inválidos. Vuelve a contar filas, celdas y textos, guarda solo 64 columnas y acota el largo de los textos y el total de caracteres.
    - Script del 2026: lee solo las columnas mapeadas, acepta `[::1]`, solo «Ya soy bachiller» o «Bachiller» cuentan como bachiller y la hora de una fecha no la pasa al día siguiente.
  - Pruebas: unitarias (dominio, lector, zip seguro, casos de uso, formato del 2026), pgTAP (`importacion`, con todos los roles, alcance, límite de uso y filas repetidas) y contra Supabase local del criterio.
- HU-06 · Corregir el documento de una persona sin perder su historial (decisión 0008):
  - Migración `personas_correccion_documento`: función `corregir_documento` (security invoker) con motivo obligatorio que queda en la auditoría con el valor anterior y el nuevo; permiso de cambiar solo el tipo y el número del documento; RLS para el superadministrador, el administrador de su programa y el coordinador de su Ciudad (consulta y monitores no corrigen).
  - Posible duplicado: si el número ya es de otra persona del mismo país, con cualquier tipo, no se guarda y se avisa. Pasar de tarjeta de identidad a cédula con el mismo número en la misma persona se guarda sin aviso. Cada intento rechazado queda en la auditoría (sin el número) y, con 5 en una hora, la sesión no corrige más documentos hasta que pase la hora (también con intentos en paralelo).
  - Pantalla mínima `/personas/[id]/documento`, con enlace desde la búsqueda para los roles que corrigen.
  - Pruebas: unitarias, pgTAP (`personas_correccion`) y contra Supabase local del criterio con la sesión del coordinador.
- HU-05 · Buscar una persona por documento, correo o celular, con o sin puntos, espacios o mayúsculas (decisión 0007):
  - Migración `personas_busqueda`: tablas `personas` (datos normalizados exigidos por la base; únicos: tipo + número de documento y correo; el celular se puede compartir) e `inscripciones` mínima (persona, cohorte, sede y grupo), con auditoría, GRANT de solo lectura (en personas, solo las columnas que usa la búsqueda: los datos de menores no se leen por la API) y RLS por el alcance de cada rol.
  - Función `buscar_personas` (security invoker, coincidencia exacta, máximo 20 resultados y 5 celulares) y clave de búsqueda del documento sin puntos, espacios ni guiones.
  - Utilidades portadas a `src/shared/validacion/`: normalizadores y validadores de documento (dígitos verificadores de Ecuador y Uruguay, cédula de Panamá), correo (con sugerencia de dominio) y celular E.164 por país; reglas por tipo de documento en `personas/domain/tipos-documento.ts`.
  - Módulo `personas` y pantalla mínima `/personas` (búsqueda por POST, sin datos en la URL; la sede se muestra como "Ciudad").
  - Pruebas: unitarias, pgTAP (`personas_rls`) y contra Supabase local del criterio con la sesión de cada rol. Semilla con personas ficticias.
- HU-02 · Asignación de roles por programa, cohorte y sede (decisión 0006):
  - Migración `acceso_asignacion_de_roles`: alcance que exige cada rol (restricción y sede dentro de la cohorte), programa tomado de la cohorte, retiro definitivo con `retirado_en` y `retirado_por`, GRANT por columna y RLS para el superadministrador y el administrador de programa (roles delegables dentro de sus programas; ve solo a su equipo y a las cuentas sin rol).
  - Cohortes cerradas: no se asignan roles nuevos; retirar se permite siempre. La plataforma nunca se queda sin superadministrador activo y nadie desactiva su propia cuenta.
  - Desactivar una cuenta le quita el acceso en su siguiente acción (las funciones de apoyo excluyen a los inactivos) y bloquea su ingreso en Supabase Auth; reactivar lo devuelve.
  - Auditoría de `usuarios` y `roles_asignados`: quién creó, asignó, retiró, desactivó y reactivó.
  - Módulo `acceso`: casos de uso de usuarios y roles, cuentas de Auth creadas en el servidor (confirmadas, sin contraseña) y pantallas mínimas en `/usuarios`.
  - Pruebas: unitarias, pgTAP (`acceso_roles_rls`) y contra Supabase local de los dos criterios con la misma sesión, sin renovar el token.
- HU-03 · Estructura: países, tipos de documento por país, programas, sedes (con COL-UY y PAY-UY para Uruguay), aliados, cohortes por año con sus sedes y grupos `SEDE-NN`.
  - Migración `estructura_programas_cohortes` con GRANT por columna, RLS (lectura con un rol vigente; escritura del superadministrador y del administrador de su programa) y llaves foráneas del alcance de `roles_asignados`.
  - Cierre de cohortes: la estructura de una cohorte cerrada no se modifica; solo el superadministrador la reabre con un motivo (`reabrir_cohorte`). El cierre no bloquea los datos de seguimiento de los participantes.
  - Auditoría genérica (RF-61, RNF-09): tabla `auditoria` inmutable, escrita solo por el disparador `privado.registrar_auditoria()`, con los campos que cambian, quién y el motivo.
  - Módulo `estructura` (dominio, casos de uso, Supabase y pantallas mínimas en `/estructura`), pruebas unitarias, pgTAP y contra Supabase local, y semilla con cohortes ficticias.
  - Decisión 0005 (estructura, cierre y reapertura de cohortes, auditoría).
- HU-01 · Inicio de sesión con correo (enlace o contraseña) y cierre de sesión; cada rol llega a su vista inicial y una cuenta sin rol no ve datos.
  - Migración `acceso_usuarios_y_roles`: tablas `usuarios` y `roles_asignados` con GRANT explícitos y RLS, funciones de apoyo en el esquema `privado` y Auth Hook `privado.custom_access_token_hook` (claim `roles_app`).
  - Módulo `acceso` (dominio, casos de uso, Supabase y pantallas provisionales), proxy con renovación de sesión y CSP con nonce.
  - Pruebas: unitarias, pgTAP de permisos por rol y del hook, y contra Supabase local; semilla local con usuarios ficticios por rol.
  - Decisión 0004 (autenticación y roles), con la configuración del panel de la nube y el SMTP propio antes del piloto.
  - Límite de intentos de ingreso en Postgres (portado de proyecto-final-jc): 5 intentos con contraseña por correo cada 15 minutos, 3 enlaces por correo cada hora, 20 intentos por IP cada 15 minutos y 30 enlaces abiertos (`/auth/confirmar`) por IP cada 15 minutos, configurables en `privado.limites_intento`. Correo e IP guardados como HMAC con secreto; limpieza por lotes con `skip locked`; IPv6 contada por prefijo /64; registro de bloqueos y fallos sin datos personales.
  - IP del cliente desde una cabecera de confianza configurable (`IP_CABECERA_CLIENTE`, `IP_PROXIES_CONFIABLES`); en producción la app no arranca sin ella ni sin `SUPABASE_SECRET_KEY` (`src/instrumentation.ts`).
  - Decisión 0004: límites propuestos de Supabase Auth en la nube y riesgo aceptado de bloqueo dirigido.
  - `docs/pendientes-seguridad.md` con los hallazgos de gravedad baja de la revisión final.
- Configuración inicial (fase 0): Next.js 16 (App Router) con TypeScript estricto, ESLint, Prettier y Tailwind CSS 4; Node 22 fijado con `engines` y `.nvmrc`.
- Supabase local con la CLI como dependencia de desarrollo (`db:*`), sin los servicios que aún no se usan.
- Seguridad base de la base de datos: sin permisos automáticos de la API (`auto_expose_new_tables: false`) y RLS activo por defecto en tablas nuevas (migración `seguridad_base`), con prueba pgTAP.
- Estructura de módulos (`src/modules/*`) con módulo de ejemplo por capas y límites entre módulos forzados por ESLint, con prueba de arquitectura.
- Vitest para pruebas unitarias y configuración separada para pruebas contra Supabase local.
- `CLAUDE.md` con reglas y lista de verificación obligatoria; agentes y comandos de Claude Code en `.claude/`.
- GitHub Actions (lint, tipos, formato, pruebas, `npm audit`, build, migraciones y pgTAP, Conventional Commits), Dependabot, commitlint con husky.
- Documentación: README, `.env.example`, `docs/reutilizacion.md` y decisiones 0001–0003.
- Prototipos de baja fidelidad de Claude Design en `docs/prototipos/wireframes/` (mapa de navegación, matriz de acceso y los 5 flujos clave) y `docs/prototipos/README.md` con el enlace al lienzo, el índice por pantallas e historias y las decisiones confirmadas sobre los supuestos del diseño; carpeta `docs/prototipos/alta-fidelidad/`.
- README: sección "Licencia".
- Decisión 0002: verificación en la nube (2026-11-28) de los disparadores de evento; la migración `seguridad_base` detecta `ensure_rls` y no crea un segundo disparador.

### Cambiado

- `docs/plan.md`: los retirados cuentan en las estadísticas (HU-18 y HU-23 se contradecían con RF-38 y HU-38), y RF-39 y RF-62 suman las reglas aprobadas. `docs/prototipos/README.md` suma las decisiones 15 a 18. En las láminas, la sesión dice "Terminada" y la ficha muestra todos los aliados.
- Documentación: `docs/plan.md` suma la terminología de "Ciudad", RNF-21 (claro y oscuro), la sesión que termina sola y el orden real de la fase 2; `docs/prototipos/README.md` suma los archivos fuente y las decisiones 8 a 14 y la aprobación de las pantallas 2, 4, 8 y 9, sin perder las anteriores. Nuevos `docs/estado-del-proyecto.md`, `docs/contexto-del-proyecto.md` y `docs/prototipos/fuente/`.
- `FormularioAccion` y los campos de formulario pasan a `src/shared/ui` para reutilizarlos entre módulos.
- La semilla asigna los roles de prueba con su alcance, y las pruebas preparan su propio alcance (`tests/soporte/alcance-prueba.ts`).
- Orden de las historias de la fase 2: HU-03 antes que HU-02, para que la asignación de roles tenga alcance real (programas, cohortes y sedes).
- Prototipos en formato de exportación autocontenida de Claude Design, que se abre directamente en el navegador: `docs/prototipos/1-mapa-y-flujos.html`, `2-sistema-de-diseno.html` y `3-alta-fidelidad.html` (pantallas 3, 5, 6 y 7 en claro y oscuro). Reemplazan a `wireframes/` (`*.dc.html` y `canvas.json`); se excluyen de Prettier y ESLint.
- `docs/prototipos/README.md` reescrito: contenido de cada archivo, pantallas aprobadas y pendientes, decisiones confirmadas y regla de reexportar solo al terminar cada tanda con los mismos nombres. Corrige la decisión sobre la sesión en vivo: no se cierra, termina sola al acabar el horario y se puede seguir editando.
- Agente `constructor-ui` y script `scripts/prototipos.mjs` para leer las páginas de las exportaciones sin abrir los archivos completos.
- CI: nombres cortos y fijos de los trabajos (`calidad`, `base-datos`, `validar-commits`), que exige la protección de `main`; regla en `CLAUDE.md` para no cambiarlos sin avisar.
- `next.config.ts`: sin `cacheComponents` ni `partialPrefetching` (incompatibles con la CSP con nonce).
- `supabase/config.jsonc`: Auth Hook activo, sin registro abierto y URLs de retorno locales.
- CI: el trabajo de base levanta Supabase con Auth y corre también `npm run test:db`.
- `CLAUDE.md`: patrón obligatorio `(select …)` para las funciones de apoyo en las políticas RLS.
- `docs/plan.md` y `docs/Especificacion_Plataforma_Seguimiento.xlsx` actualizados: definición de "respondió" en el corte de inicio (contestó a un contacto registrado por un monitor o llenó al menos un formulario; regla configurable).
- README: URL real del repositorio en la instalación y descripción del proyecto de pruebas de Supabase simplificada (también en `CLAUDE.md`).
- Dependabot: actualizaciones semanales, menores y parches agrupados en un solo pull request; se ignoran las versiones mayores de `typescript`, `eslint` y `@types/node` (sigue a Node 22).
- Agente `constructor-ui`: usa `docs/prototipos/` como fuente de diseño.

### Corregido

- Dependencias de desarrollo: `js-yaml` 4.3.3 (GHSA-2xrw-5p2q-h55j, nivel alto), que hacía fallar la auditoría del CI, y `minimatch` 11.0.31 con `@isaacs/nonrecursive-glob-match` 1.1.14 (nivel moderado).
- Dependencias: `unzipper` 0.12.5 forzado bajo ExcelJS (GHSA-2756-j7rr-9464) y `minimatch` actualizado (GHSA-3924-r96c-gp9w), que hacían fallar la auditoría del CI. ExcelJS se carga sin empaquetar (`serverExternalPackages`), porque la versión nueva de `unzipper` nombra un paquete opcional que no se instala.
- Corrección del documento (pendiente de seguridad de HU-06 #2): el coordinador solo corrige a personas con una inscripción vigente (seleccionada o activa) en su cohorte y Ciudad; el administrador de programa y el superadministrador siguen corrigiendo también a egresados.
- Usuarios (pendiente de seguridad de HU-05 #4): si guardar el usuario lanza una excepción después de que la base ya lo guardó (por ejemplo, un timeout), `crearUsuario` lo comprueba y no borra la cuenta ni anota un falso `cuenta_sin_usuario`.
- Pruebas (pendientes de seguridad de HU-05 #2 y #3): la búsqueda con el rol retirado no encuentra a nadie, y `buscar_personas` solo devuelve llenas, en su lugar, las columnas que la API puede leer.
- Pruebas: `limite_intentos.test.sql` parte de una tabla de intentos vacía y cuenta solo sus propios intentos, así `npm run db:probar` pasa también después de `npm run test:db`.
- Usuarios (pendiente de seguridad de HU-02 #2): si al crear un usuario falla el guardado, aunque sea con una excepción, se borra la cuenta de Auth recién creada; si ese borrado falla, queda el evento `cuenta_sin_usuario` en el registro del servidor (solo el id de la cuenta) en vez de ignorarse.
- Estructura (pendientes de seguridad de HU-03 #1 y #3, migración `estructura_cierre_concurrente_e_inactivos`):
  - Cerrar una cohorte mientras otra sesión le agrega una sede o un grupo ya no deja estructura nueva en una cohorte cerrada: los disparadores bloquean la cohorte (`for share`) y uno espera al otro. Prueba con dos transacciones a la vez contra Postgres local (`pg`, solo en desarrollo).
  - Los programas y sedes desactivados no se usan al crear una cohorte ni al agregar sedes (en la base y en los casos de uso, con mensajes por campo). Las cohortes que ya los usan no cambian.
- `docs/Especificacion_Plataforma_Seguimiento.xlsx`: numeración de la hoja Pantallas alineada con `docs/plan.md` y los wireframes (18 Importar y exportar, 19 Estadísticas).
- Dependencias actualizadas por Dependabot: `actions/checkout` y `actions/setup-node` v7, React 19.3.1 y Tailwind CSS 4.3.5.

