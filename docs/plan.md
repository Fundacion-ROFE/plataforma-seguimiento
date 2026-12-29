# Plataforma de Seguimiento – Plan de desarrollo

Nov 28, 2026 · @Cristian

## Resumen y alcance

La plataforma reemplaza el Google Sheets de seguimiento por una app web en tiempo real (Next.js + Supabase), donde cada persona tiene un solo registro y todo su historial se conecta a ella. Se construye por fases cortas, con prototipos aprobados antes de programar cada pantalla y el backend avanzando en paralelo.

**Objetivo:** que monitores, coordinadores y administración vean y editen el seguimiento de los participantes al mismo tiempo, con datos de asistencia (Zoom) y avance académico (Q10) actualizados automáticamente, y con historial por año.

**Incluye:** núcleo de personas (documento como identificador universal), programas (Jóvenes creaTIvos, JC ON), cohortes por año, ciudades y sedes, roles y permisos propios, tabla de seguimiento general y por ciudad, comentarios, novedades/tickets, estados y retiros, casos críticos, integraciones (n8n, Apps Script), formularios creados desde la app, importación/exportación, gráficas y, en la última fase, correos, recordatorios y citaciones.

**No incluye por ahora:** la app de convocatoria y la de proyectos finales, que siguen como apps separadas; la app de validación sigue funcionando igual. Más adelante, la convocatoria enviará los admitidos a esta plataforma y proyectos finales podrá consultar personas por documento.

**Terminología:** el término correcto es **ciudad**, no sede (Bogotá, Cali, Colonia, Paysandú, etc.). En las interfaces y los diseños siempre se muestra "Ciudad" y "Monitor de ciudad". Internamente, el código y la base de datos conservan el nombre técnico `sede` (tabla `sedes`, rol `monitor_sede`).

**Entornos:** desarrollo en Supabase local (Docker) y pruebas en un proyecto gratuito de Supabase, en una organización aparte de la que ya se paga.

## Cómo se trabaja con Claude

Claude hace cada etapa del ciclo, pero nunca dos a la vez: cada etapa termina con un entregable que tú revisas y apruebas antes de pasar a la siguiente.

| Etapa                         | Dónde              | Entregable                                             | Quién aprueba                   |
|-------------------------------|--------------------|--------------------------------------------------------|---------------------------------|
| Requisitos, roles e historias | Claude (este chat) | Este documento y el documento de requisitos (SRS)      | Tú y coordinación               |
| Prototipos                    | Claude Design      | Wireframes y luego mockups por rol y pantalla          | Tú, un coordinador y un monitor |
| Backend                       | Claude Code        | Esquema, migraciones, RLS, casos de uso, API y pruebas | Tú                              |
| Frontend e integración        | Claude Code        | Pantallas aprobadas conectadas al backend              | Tú y usuarios piloto            |
| Pruebas y despliegue          | Claude Code        | Pruebas, guía de despliegue y piloto                   | Tú y coordinación               |

Reglas para que Claude Code no haga todo de una:

- El repositorio tiene un archivo CLAUDE.md con las reglas del proyecto (stack, estructura, convenciones), que Claude Code lee en cada sesión.

- Los requisitos, historias y decisiones viven en la carpeta docs/ del repositorio, así Claude Code trabaja siempre sobre la versión aprobada.

- Cada sesión de Claude Code atiende una sola historia de usuario o tarea, en su propia rama de Git.

- Antes de programar, Claude Code presenta un plan corto y espera tu aprobación.

- Una historia se da por terminada solo si cumple sus criterios de aceptación y pasan las pruebas.

**Reutilización de los otros proyectos.** Antes de crear nada, Claude Code revisa validation-jc, convocatoria-jc y proyecto-final-jc (solo lectura, sin modificarlos) y copia a .claude/ de este proyecto los skills, agentes, comandos y plugins que apliquen, adaptándolos a Supabase. También reutiliza utilidades ya probadas: normalizadores de documento, correo y celular, tipos de documento por país, límite de peticiones, exportación a Excel con sanitización contra inyección de fórmulas, patrón de formularios por pasos y el módulo de citaciones. Entrega primero la lista de lo que reutiliza y por qué.

**Normas y buenas prácticas que se garantizan en cada historia**

- **Seguridad:** OWASP Top 10 como lista de verificación; RLS en todas las tablas; secretos solo en variables de entorno; credenciales de Q10 cifradas.

- **Privacidad:** leyes de datos de Colombia, Ecuador, Panamá y Uruguay, con cuidado especial de datos de menores.

- **Accesibilidad:** WCAG 2.1 nivel AA.

- **Calidad:** atributos de la norma ISO/IEC 25010 (seguridad, mantenibilidad, usabilidad, rendimiento, fiabilidad) como criterio de revisión.

- **Código:** TypeScript estricto, arquitectura limpia por módulos, principios SOLID, ESLint y Prettier, sin código muerto ni secretos en el repositorio.

- **Control de versiones:** una rama por historia, mensajes con Conventional Commits, pull request revisado antes de unir a la rama principal.

- **Integración continua:** GitHub Actions ejecuta lint, verificación de tipos, pruebas y build en cada pull request; nada se une si falla.

- **Pruebas:** unitarias para casos de uso, de permisos por rol contra Supabase local, y de extremo a extremo con Playwright para los flujos clave.

- **Documentación:** README, .env.example, decisiones de arquitectura en docs/decisiones/ y cambios en CHANGELOG.md.

## Qué hacer primero (fase 0)

Lo primero es entregar la información del Google Sheets actual (sección final) y dejar listo el entorno; sin eso, los requisitos quedan incompletos y Claude Code no tiene dónde trabajar.

**Información y validación**

- [ ] Enviar la información del Google Sheets que pide la última sección de este documento.

- [ ] Revisar con coordinación los roles, requerimientos e historias de este documento y marcar lo que falta o sobra.

- [ ] Definir con coordinación qué hace que un caso sea crítico (asistencia mínima, avance mínimo en Q10, días sin conexión, etc.).

**Herramientas en tu computador**

- [ ] Instalar Node.js (versión LTS), Git y Docker Desktop.

- [ ] Instalar la CLI de Supabase y Claude Code.

- [ ] Comprobar que Docker funciona antes de correr supabase start.

**Cuentas y repositorio**

- [ ] Crear el repositorio plataforma-seguimiento en la organización Fundacion-ROFE de GitHub.

- [ ] Crear una organización nueva en Supabase con plan gratuito y, dentro, el proyecto de pruebas.

- [ ] Guardar las claves del proyecto en un gestor de contraseñas, nunca en el chat ni en el repositorio.

**Datos**

- [ ] Exportar una copia de la base de datos actual de 2026 (solo lectura, sin modificarla) para las pruebas de importación.

**Arranque**

- [ ] Ejecutar el prompt 1 de la sección de prompts (configuración del proyecto).

## Roles y permisos

Cada usuario recibe uno o varios roles con un alcance (programa, cohorte y ciudad o sede), y los permisos se validan en la base de datos con RLS, no solo en la interfaz.

| Rol                           | Alcance                                          | Puede                                                                                                                                | No puede                                                        |
|-------------------------------|--------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------|
| Superadministrador            | Toda la plataforma                               | Configurar programas, cohortes, sedes, usuarios, roles, integraciones, catálogos y reglas de casos                                   | —                                                               |
| Administrador de programa     | Un programa (todas sus cohortes)                 | Gestionar cohortes, cursos, horarios, formularios, importaciones, exportaciones, el corte de revocados y los usuarios de su programa | Cambiar integraciones o roles de superadministrador             |
| Coordinador                   | Una o varias sedes                               | Ver y editar el seguimiento de sus sedes, aprobar retiros, gestionar casos y novedades, ver estadísticas                             | Ver otras sedes o configurar el programa                        |
| Monitor de sede               | Los participantes de su sede                     | Comentar ausencias después de cada sesión, registrar enlaces de evidencia, crear casos y novedades, proponer retiros                 | Aprobar retiros, reactivar personas o editar datos personales (los propone con una novedad)                            |
| Monitor de sesión             | La sesión que abra ese día (sin asignación fija) | Abrir la sesión en vivo, ver quién está conectado, contactar y comentar en vivo a los ausentes, marcar cámaras                       | Editar datos personales o ver participantes fuera de esa sesión |
| Consulta (dirección)          | Uno o varios programas                           | Ver tablas, estadísticas y reportes                                                                                                  | Editar nada                                                     |
| Integración (cuenta técnica)  | Endpoints de webhooks                            | Enviar datos de n8n y Apps Script                                                                                                    | Leer datos o entrar a la app                                    |
| Participante (fase posterior) | Sus propios datos                                | Responder formularios y validar sus datos                                                                                            | Ver datos de otros                                              |

"Monitor de sesión" no es un puesto fijo: cualquier monitor con permiso abre la vista de la sesión que se está dando, igual que hoy con las vistas de filtro del Sheets, y la app registra quién la acompañó. Los horarios mezclan participantes de varias sedes y se crean, cierran o unen en cualquier momento según el curso.

Notas:

- Un rol se asigna por cohorte, así una persona puede ser monitora en 2026 y coordinadora en 2027 sin perder el historial.

- Los roles viven en tablas propias de la plataforma; Supabase Auth solo identifica quién inició sesión.

- La cuenta de integración no es un usuario: usa una clave secreta por integración que se puede revocar.

## Requerimientos funcionales

Son 67 requerimientos en 18 módulos, ajustados con el análisis del Sheets 2026 y las definiciones de coordinación; los de prioridad alta forman el producto mínimo que lo reemplaza. La columna Fase remite al plan por fases.

| ID    | Módulo         | Requerimiento                                                                                                                                                                                                                                                                                                                                                                                       | Prioridad | Fase |
|-------|----------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------|------|
| RF-01 | Personas       | Registrar personas con tipo de documento oficial del país (los mismos de la app de convocatoria), número, nombres, correo, celular, fecha de nacimiento, género, situación escolar e institución                                                                                                                                                                                                    | Alta      | 2    |
| RF-02 | Personas       | Impedir duplicados por país + tipo + número de documento, correo o celular, normalizando los datos al guardar                                                                                                                                                                                                                                                                                       | Alta      | 2    |
| RF-03 | Personas       | Buscar una persona por documento, correo o celular desde cualquier vista                                                                                                                                                                                                                                                                                                                            | Alta      | 2    |
| RF-04 | Personas       | Ver la ficha de la persona con todo su historial (cursos, asistencia, presenciales, formularios, EmoFlow, proyecto, casos, novedades)                                                                                                                                                                                                                                                               | Alta      | 3    |
| RF-05 | Personas       | Corregir el documento (ej. tarjeta de identidad a cédula) sin perder el historial                                                                                                                                                                                                                                                                                                                   | Alta      | 2    |
| RF-06 | Personas       | Guardar el celular con el indicativo de su país (+57, +593, +507, +598)                                                                                                                                                                                                                                                                                                                             | Alta      | 2    |
| RF-07 | Estructura     | Crear programas (Jóvenes creaTIvos, JC ON) y cohortes por año                                                                                                                                                                                                                                                                                                                                       | Alta      | 2    |
| RF-08 | Estructura     | Crear países, sedes y grupos (hoy 10 sedes en Colombia, Ecuador, Uruguay y Panamá)                                                                                                                                                                                                                                                                                                                  | Alta      | 2    |
| RF-09 | Estructura     | Inscribir personas en una cohorte con sede, grupo, monitor de sede, aliado y ruta                                                                                                                                                                                                                                                                                                                   | Alta      | 2    |
| RF-10 | Usuarios       | Iniciar sesión con correo (enlace o contraseña) y cerrar sesión                                                                                                                                                                                                                                                                                                                                     | Alta      | 2    |
| RF-11 | Usuarios       | Crear usuarios y asignarles roles con alcance por programa, cohorte y sede                                                                                                                                                                                                                                                                                                                          | Alta      | 2    |
| RF-12 | Usuarios       | Desactivar usuarios sin borrar lo que hicieron                                                                                                                                                                                                                                                                                                                                                      | Media     | 2    |
| RF-13 | Cursos         | Definir la ruta de cursos de cada cohorte y las sesiones de cada curso con su fecha                                                                                                                                                                                                                                                                                                                 | Alta      | 2    |
| RF-14 | Cursos         | Crear, cerrar o unir horarios por curso en cualquier momento (día, hora, link de Zoom) y mover participantes entre horarios, con historial                                                                                                                                                                                                                                                          | Alta      | 2    |
| RF-15 | Cursos         | Registrar prematrícula y horario asignado por curso y persona, con historial de cambios de horario                                                                                                                                                                                                                                                                                                  | Alta      | 3    |
| RF-16 | Seguimiento    | Tabla general con grupos de columnas plegables, filtros (programa, cohorte, sede, grupo, curso, horario, monitor, estado), búsqueda y orden                                                                                                                                                                                                                                                         | Alta      | 3    |
| RF-17 | Seguimiento    | Vista por sede con indicadores propios                                                                                                                                                                                                                                                                                                                                                              | Alta      | 3    |
| RF-18 | Seguimiento    | Vista por curso y horario, con todos los participantes del horario sin importar su sede                                                                                                                                                                                                                                                                                                             | Alta      | 3    |
| RF-19 | Seguimiento    | Edición en línea de campos según permisos                                                                                                                                                                                                                                                                                                                                                           | Alta      | 3    |
| RF-20 | Seguimiento    | Ver al instante los cambios hechos por otros usuarios, resaltados brevemente                                                                                                                                                                                                                                                                                                                        | Alta      | 3    |
| RF-21 | Seguimiento    | Mostrar quién está conectado y quién está editando una celda                                                                                                                                                                                                                                                                                                                                        | Media     | 3    |
| RF-22 | Seguimiento    | Guardar vistas personalizadas (columnas y filtros)                                                                                                                                                                                                                                                                                                                                                  | Media     | 3    |
| RF-23 | Sesión en vivo | Pantalla de sesión en vivo que cualquier monitor abre eligiendo curso, horario y fecha (varios a la vez), y que registra quién la acompañó: participantes esperados del horario, con la asistencia de Zoom actualizándose en tiempo real y los ausentes resaltados                                                                                                                                  | Alta      | 4    |
| RF-24 | Sesión en vivo | Registrar en vivo el contacto con cada ausente (llamada, mensaje, respuesta) y su comentario                                                                                                                                                                                                                                                                                                        | Alta      | 4    |
| RF-25 | Sesión en vivo | Marcar cámaras: "todos con cámara activa" de una vez y señalar solo las excepciones, con comentario                                                                                                                                                                                                                                                                                                 | Alta      | 4    |
| RF-26 | Sesiones       | Después de la sesión, el monitor de sede ve a sus ausentes de cada sesión y escribe el comentario                                                                                                                                                                                                                                                                                                   | Alta      | 4    |
| RF-27 | Sesiones       | Por cada clase de la semana a la que la persona no asistió, registrar el enlace de evidencia de asistencia que envió; mostrar quién tiene evidencias pendientes por semana                                                                                                                                                                                                                          | Alta      | 4    |
| RF-28 | Sesiones       | Corregir la asistencia importada con un motivo, que queda auditado                                                                                                                                                                                                                                                                                                                                  | Alta      | 4    |
| RF-29 | Eventos        | Registrar sesiones presenciales, inauguración, visitas pedagógicas y sesiones complementarias, con confirmación, asistencia por jornada (AM/PM), comentarios y evidencia                                                                                                                                                                                                                            | Media     | 5    |
| RF-30 | Comentarios    | Agregar comentarios fechados a una persona, visibles según permisos                                                                                                                                                                                                                                                                                                                                 | Alta      | 5    |
| RF-31 | Comentarios    | Editar un comentario propio dejando marca de editado                                                                                                                                                                                                                                                                                                                                                | Media     | 5    |
| RF-32 | Novedades      | Crear novedades con tipo (20 tipos del catálogo), descripción, responsable y estado                                                                                                                                                                                                                                                                                                                 | Alta      | 5    |
| RF-33 | Novedades      | Asignar, comentar y cerrar novedades, con historial y "cómo se resolvió"                                                                                                                                                                                                                                                                                                                            | Alta      | 5    |
| RF-34 | Novedades      | Si la novedad cambia un dato (correo, celular, documento, horario, ruta), editarlo desde la misma novedad                                                                                                                                                                                                                                                                                           | Alta      | 5    |
| RF-35 | Estados        | Estados de inscripción: seleccionado, activo, revocado, retirado, egresado, con motivo y fecha                                                                                                                                                                                                                                                                                                      | Alta      | 5    |
| RF-36 | Estados        | Corte de inicio (aprox. un mes después de empezar): se considera que inició quien asistió a la sesión de Bienvenida y durante el primer mes avanzó en Q10 y respondió (contestó a un contacto registrado por un monitor o llenó al menos un formulario del programa; regla configurable); la app lista a quienes no cumplen y el administrador los marca como revocados en bloque, con confirmación | Alta      | 5    |
| RF-37 | Estados        | Flujo de retiro: el monitor lo propone, el coordinador lo aprueba y se marca el correo de revocación enviado                                                                                                                                                                                                                                                                                        | Alta      | 5    |
| RF-38 | Estados        | Calcular indicadores sobre activos y retirados; los revocados quedan en el historial pero fuera de la base estadística                                                                                                                                                                                                                                                                              | Alta      | 5    |
| RF-39 | Estados        | Historial de llamados de atención (sí, posible llamado, retiro, reintegro) con fecha y comentario. El monitor de ciudad registra un posible llamado y coordinación lo confirma o lo descarta; los retiros y reintegros entran solos                                                                                                                                                                                                                                                                                                   | Media     | 5    |
| RF-40 | Casos          | Detectar candidatos a caso: sin avance en Q10 durante 14 días y sin asistencia en ese periodo (umbrales configurables)                                                                                                                                                                                                                                                                              | Alta      | 5    |
| RF-41 | Casos          | Clasificar el caso como crítico (no responde, quiere retirarse o retiro) o recuperable (va atrasado pero manifiesta intención de avanzar), y permitir pasar de uno a otro                                                                                                                                                                                                                           | Alta      | 5    |
| RF-42 | Casos          | Crear casos a mano con motivo, con estado, responsable, seguimiento y fechas                                                                                                                                                                                                                                                                                                                        | Alta      | 5    |
| RF-43 | Casos          | Resumen por sede: críticos, recuperables y retiros                                                                                                                                                                                                                                                                                                                                                  | Alta      | 5    |
| RF-44 | Integraciones  | Recibir por webhook la asistencia de Zoom en vivo (entradas y salidas) desde las automatizaciones de n8n                                                                                                                                                                                                                                                                                            | Alta      | 4    |
| RF-45 | Integraciones  | Recibir por webhook el avance de Q10 por curso, guardando cada corte para medir el avance en el tiempo                                                                                                                                                                                                                                                                                              | Alta      | 4    |
| RF-46 | Integraciones  | Importar el registro de EmoFlow descargado de su página (fecha y último registro por persona)                                                                                                                                                                                                                                                                                                       | Media     | 4    |
| RF-47 | Integraciones  | Recibir respuestas de Google Forms o Sheets enviadas por Apps Script                                                                                                                                                                                                                                                                                                                                | Alta      | 4    |
| RF-48 | Integraciones  | Registrar cada sincronización (fecha, registros, errores) y permitir reintentos                                                                                                                                                                                                                                                                                                                     | Alta      | 4    |
| RF-49 | Integraciones  | Asociar los datos externos por documento y luego correo, y llevar los no encontrados a una bandeja                                                                                                                                                                                                                                                                                                  | Alta      | 4    |
| RF-50 | Formularios    | Crear formularios desde la app (tipos de campo, obligatorios, condiciones, archivos)                                                                                                                                                                                                                                                                                                                | Media     | 6    |
| RF-51 | Formularios    | Asignar un formulario a una cohorte, sede o grupo y enviar enlace por persona                                                                                                                                                                                                                                                                                                                       | Media     | 6    |
| RF-52 | Formularios    | Ver quién respondió y quién no (diagnósticos, encuestas, testimonio, video o foto, nivelación)                                                                                                                                                                                                                                                                                                      | Alta      | 4    |
| RF-53 | Proyecto final | Registrar inscripción sol@ o en pareja, impidiendo que una persona esté en dos proyectos                                                                                                                                                                                                                                                                                                            | Media     | 6    |
| RF-54 | Proyecto final | Registrar quiénes no presentarán, con confirmación y comentarios                                                                                                                                                                                                                                                                                                                                    | Media     | 6    |
| RF-55 | Datos          | Importar personas e inscripciones desde Excel o CSV con vista previa y validación                                                                                                                                                                                                                                                                                                                   | Alta      | 2    |
| RF-56 | Datos          | Exportar a Excel cualquier tabla respetando filtros y permisos                                                                                                                                                                                                                                                                                                                                      | Alta      | 3    |
| RF-57 | Reportes       | Estadísticas por curso y grupo: seleccionados, revocados, retirados, rangos de avance y % de culminación                                                                                                                                                                                                                                                                                            | Media     | 7    |
| RF-58 | Reportes       | Estadística general por sede, género y situación escolar, y asistencia presencial por jornada                                                                                                                                                                                                                                                                                                       | Media     | 7    |
| RF-59 | Reportes       | Asistencia por curso, horario y sesión, y cumplimiento semanal de EmoFlow                                                                                                                                                                                                                                                                                                                           | Media     | 7    |
| RF-60 | Reportes       | Comparar cohortes de distintos años                                                                                                                                                                                                                                                                                                                                                                 | Media     | 7    |
| RF-61 | Auditoría      | Guardar historial de cada cambio (quién, qué, cuándo, valor anterior y nuevo)                                                                                                                                                                                                                                                                                                                       | Alta      | 2    |
| RF-62 | Notificaciones | Avisar dentro de la app sobre novedades asignadas, casos nuevos, retiros por aprobar y sesiones próximas del monitor; cada sesión se avisa el día anterior y 30 minutos antes                                                                                                                                                                                                                                                                                                     | Baja      | 7    |
| RF-63 | Personas       | Guardar cifradas las credenciales de Q10 de cada participante y mostrarlas al pulsar "mostrar", para compartirlas si las olvida; cada consulta queda registrada                                                                                                                                                                                                                                     | Alta      | 3    |
| RF-64 | Comunicaciones | Enviar correos individuales o masivos desde la plataforma, filtrando por programa, cohorte, sede, curso, horario o estado, con plantillas editables                                                                                                                                                                                                                                                 | Media     | 9    |
| RF-65 | Comunicaciones | Programar recordatorios automáticos por correo (sesiones, formularios pendientes, evidencias, EmoFlow)                                                                                                                                                                                                                                                                                              | Media     | 9    |
| RF-66 | Comunicaciones | Registrar cada correo enviado (destinatarios, plantilla, estado de entrega) en la ficha de la persona                                                                                                                                                                                                                                                                                               | Media     | 9    |
| RF-67 | Citaciones     | Enviar citaciones con invitación de calendario, reutilizando el módulo de citaciones de la app de proyectos finales                                                                                                                                                                                                                                                                                 | Baja      | 9    |

## Requerimientos no funcionales

Cada requerimiento tiene una forma de comprobarlo; las cifras son metas iniciales para ajustar con el volumen real (unos 700 participantes por cohorte hoy).

| ID     | Categoría      | Requerimiento                                                                                                                                                                                                                                                  | Cómo se comprueba                    |
|--------|----------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------|
| RNF-01 | Rendimiento    | La tabla de seguimiento carga rápido con miles de registros, usando paginación en el servidor                                                                                                                                                                  | Menos de 2 s con 5.000 inscripciones |
| RNF-02 | Tiempo real    | Un cambio, incluida la asistencia de Zoom durante una sesión en vivo, aparece en las pantallas de los demás casi al instante                                                                                                                                   | Menos de 2 s entre usuarios          |
| RNF-03 | Concurrencia   | Varios usuarios editan a la vez sin perder cambios; si dos editan el mismo campo, el segundo es avisado                                                                                                                                                        | Prueba con 50 sesiones simultáneas   |
| RNF-04 | Seguridad      | Permisos aplicados con RLS en la base de datos, no solo en la interfaz                                                                                                                                                                                         | Pruebas automáticas por rol          |
| RNF-05 | Seguridad      | Webhooks protegidos con clave secreta por integración y límite de peticiones                                                                                                                                                                                   | Petición sin clave rechazada         |
| RNF-06 | Seguridad      | Claves de servicio solo en el servidor, nunca en el navegador ni en el repositorio; credenciales de Q10 cifradas, visibles solo a roles autorizados y con registro de cada consulta                                                                            | Revisión de código y variables       |
| RNF-07 | Privacidad     | Tratamiento de datos según las leyes de Colombia (Ley 1581 de 2012), Panamá (Ley 81 de 2019) y Uruguay (Ley 18.331) y Ecuador (Ley Orgánica de Protección de Datos Personales de 2021), con especial cuidado de los datos de menores y contactos de acudientes | Revisión con dirección               |
| RNF-08 | Integridad     | Datos externos sin duplicados: si un webhook llega dos veces, actualiza en vez de duplicar                                                                                                                                                                     | Reenvío del mismo lote               |
| RNF-09 | Auditoría      | El historial de cambios no se puede editar ni borrar desde la app                                                                                                                                                                                              | Prueba por rol                       |
| RNF-10 | Respaldos      | Copia de la base de datos al menos semanal mientras se use el plan gratuito                                                                                                                                                                                    | Restauración de prueba               |
| RNF-11 | Usabilidad     | Diseño pensado primero para celular en las vistas de monitores                                                                                                                                                                                                 | Prueba con monitores                 |
| RNF-12 | Usabilidad     | Interfaz en español, con mensajes de error claros                                                                                                                                                                                                              | Revisión de pantallas                |
| RNF-13 | Accesibilidad  | Contraste y navegación por teclado según WCAG 2.1 AA                                                                                                                                                                                                           | Revisión con herramienta automática  |
| RNF-14 | Mantenibilidad | TypeScript estricto, módulos independientes y reglas de importación forzadas con ESLint                                                                                                                                                                        | Linter en cada cambio                |
| RNF-15 | Mantenibilidad | Pruebas automáticas de casos de uso, permisos e integraciones                                                                                                                                                                                                  | Pruebas pasan antes de unir cambios  |
| RNF-16 | Escalabilidad  | Agregar programas, cohortes o módulos sin modificar los existentes                                                                                                                                                                                             | Revisión de cada módulo nuevo        |
| RNF-17 | Portabilidad   | Esquema solo con migraciones versionadas, para moverlo a otro proyecto de Supabase                                                                                                                                                                             | Migración desde cero en local        |
| RNF-18 | Observabilidad | Registro de errores y de cada sincronización, visible para el superadministrador                                                                                                                                                                               | Panel de integraciones               |
| RNF-19 | Compatibilidad | Funciona en las dos últimas versiones de Chrome, Edge, Safari y Firefox, y en celulares Android e iOS                                                                                                                                                          | Pruebas manuales                     |
| RNF-20 | Disponibilidad | Si se pierde la conexión, la app lo indica y se resincroniza al volver                                                                                                                                                                                         | Prueba sin internet                  |
| RNF-21 | Usabilidad     | Modo claro y modo oscuro en todas las pantallas; por defecto sigue el modo del sistema operativo y el usuario puede cambiarlo                                                                                                                                  | Contraste WCAG AA medido en ambos modos |

## Historias de usuario

Son 41 historias en 15 épicas, escritas para que cada una sea una tarea independiente de Claude Code; se refinan y se agregan más al validar con coordinación.

| ID    | Épica              | Historia                                                                                                                              | Criterios de aceptación                                                                      | Fase |
|-------|--------------------|---------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------|------|
| HU-01 | Acceso             | Como usuario, quiero iniciar sesión con mi correo, para entrar solo a lo que me corresponde                                           | Un correo sin rol no ve datos; al entrar, cada rol llega a su vista inicial                  | 2    |
| HU-02 | Acceso             | Como superadministrador, quiero asignar roles por programa, cohorte y ciudad, para controlar quién ve qué                             | El cambio de rol aplica en la siguiente acción del usuario; queda en el historial            | 2    |
| HU-03 | Estructura         | Como administrador de programa, quiero crear una cohorte con sus ciudades y sedes, para empezar un año nuevo sin tocar los anteriores | Las cohortes anteriores siguen intactas y consultables                                       | 2    |
| HU-04 | Personas           | Como administrador, quiero importar el Excel de participantes con vista previa, para cargar una cohorte completa                      | Muestra filas válidas, duplicadas y con error antes de guardar; nada se guarda sin confirmar | 2    |
| HU-05 | Personas           | Como coordinador, quiero buscar a alguien por documento, correo o celular, para encontrarlo sin importar el dato que tenga            | Encuentra con o sin puntos, espacios o mayúsculas                                            | 2    |
| HU-06 | Personas           | Como coordinador, quiero corregir el documento de una persona, para que su historial siga completo                                    | El historial queda igual y el cambio queda auditado                                          | 2    |
| HU-07 | Seguimiento        | Como monitor, quiero ver solo a mis participantes en una tabla filtrable, para trabajar rápido desde el celular                       | No aparecen personas de otras ciudades o grupos; usable en pantalla de 380 px                | 3    |
| HU-08 | Seguimiento        | Como coordinador, quiero ver al instante lo que escribe un monitor, para actuar a tiempo                                              | El cambio aparece en menos de 2 s sin recargar                                               | 3    |
| HU-09 | Seguimiento        | Como monitor, quiero saber si alguien está editando la misma celda, para no pisar su trabajo                                          | La celda muestra el nombre de quien edita; si hay conflicto, se avisa                        | 3    |
| HU-10 | Seguimiento        | Como coordinador, quiero exportar a Excel lo que estoy viendo, para compartir reportes                                                | El archivo respeta filtros y permisos                                                        | 3    |
| HU-11 | Seguimiento        | Como coordinador, quiero abrir la ficha de una persona, para ver todo su historial en un solo lugar                                   | Muestra programas, cohortes, asistencia, avance, comentarios y tickets                       | 3    |
| HU-12 | Integraciones      | Como superadministrador, quiero que la asistencia de Zoom llegue sola desde n8n, para no copiarla a mano                              | Un lote repetido no duplica datos; los no encontrados quedan en una lista                    | 4    |
| HU-13 | Integraciones      | Como superadministrador, quiero que el avance de Q10 llegue solo desde n8n, para tenerlo al día                                       | Igual que HU-12, con fecha de última actualización visible                                   | 4    |
| HU-14 | Integraciones      | Como administrador, quiero conectar un Google Form mediante Apps Script, para traer sus respuestas a la ficha                         | Cada respuesta queda asociada a la persona por documento o correo                            | 4    |
| HU-15 | Integraciones      | Como superadministrador, quiero ver el registro de sincronizaciones, para detectar fallos                                             | Lista con fecha, origen, cantidad, errores y opción de reintento                             | 4    |
| HU-16 | Seguimiento social | Como monitor, quiero dejar comentarios sobre un participante, para que el equipo conozca su situación                                 | Comentario fechado, con autor, visible para su ciudad y coordinación                         | 5    |
| HU-17 | Seguimiento social | Como monitor, quiero crear una novedad o ticket, para que coordinación la atienda                                                     | Ticket con tipo, prioridad, responsable y estado; el responsable lo ve en su bandeja         | 5    |
| HU-18 | Estados            | Como monitor, quiero proponer el retiro de un participante con su motivo, para que coordinación lo apruebe                            | Queda pendiente hasta la aprobación; luego pasa a retirado y sigue contando en las estadísticas (RF-38)                           | 5    |
| HU-19 | Estados            | Como coordinador, quiero ver los casos críticos de mi ciudad con su motivo, para priorizar                                            | La lista se actualiza sola al llegar datos de Zoom o Q10                                     | 5    |
| HU-20 | Estados            | Como superadministrador, quiero configurar las reglas de caso crítico, para ajustarlas sin programar                                  | Al cambiar una regla, la lista se recalcula                                                  | 5    |
| HU-21 | Formularios        | Como administrador, quiero crear un formulario desde la app, para no depender de Google Forms                                         | Campos de texto, opción, fecha, número y condiciones; vista previa antes de publicar         | 6    |
| HU-22 | Formularios        | Como coordinador, quiero ver quién respondió y quién no, para hacer seguimiento                                                       | Lista por ciudad con estado: sin responder, en progreso, respondido                          | 6    |
| HU-23 | Reportes           | Como dirección, quiero ver gráficas por cohorte y ciudad, para tomar decisiones                                                       | Filtros por programa, año y ciudad; cuenta activos y retirados, y excluye revocados (RF-38)                                        | 7    |
| HU-24 | Reportes           | Como dirección, quiero comparar cohortes de distintos años, para ver la evolución                                                     | Gráfica comparativa con al menos asistencia, avance y retiros                                | 7    |

Historias agregadas tras el análisis del Sheets:

| ID    | Épica          | Historia                                                                                                                                                | Criterios de aceptación                                                                                                                                         | Fase |
|-------|----------------|---------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------|------|
| HU-25 | Sesión en vivo | Como monitor de sesión, quiero abrir la sesión del martes 6 p. m. y ver en vivo quién se conectó y quién falta, para contactar a los ausentes a tiempo  | La lista del horario se actualiza sola al entrar o salir alguien de Zoom (menos de 5 s); los ausentes aparecen arriba y resaltados                              | 4    |
| HU-26 | Sesión en vivo | Como monitor de sesión, quiero registrar en vivo que contacté a un ausente y qué respondió, para que el monitor de su sede lo sepa                      | El comentario queda en la persona y en la sesión, con hora y autor, visible al instante para su monitor de sede                                                 | 4    |
| HU-27 | Sesión en vivo | Como monitor de sesión, quiero marcar que todos los conectados tienen la cámara activa y señalar solo a quienes no, para no ir uno por uno              | Un botón marca a todos los conectados; las excepciones se marcan con un toque y aceptan comentario                                                              | 4    |
| HU-28 | Sesiones       | Como monitor de sede, quiero ver después de cada sesión a mis participantes que no se conectaron, para comentar por qué faltaron                        | Lista filtrada por su sede y la sesión, con los comentarios en vivo ya visibles                                                                                 | 4    |
| HU-29 | Sesiones       | Como monitor de sede, quiero registrar el enlace de evidencia que envió un participante por cada clase de la semana a la que faltó, para dejar soporte  | El enlace se guarda en la clase y semana; la persona deja de aparecer como pendiente de soporte                                                                 | 4    |
| HU-30 | Sesiones       | Como monitor, quiero corregir una asistencia mal cruzada, para que el registro sea justo                                                                | La corrección exige un motivo y queda en el historial                                                                                                           | 4    |
| HU-31 | Cursos         | Como coordinador, quiero ver cada curso por horario, con sus participantes de todas las sedes y quién acompañó cada sesión, para organizar las sesiones | Vista por curso y horario con asistencia y avance por persona                                                                                                   | 3    |
| HU-32 | Estados        | Como administrador de programa, quiero hacer el corte de inicio un mes después de empezar, para marcar como revocados a quienes nunca iniciaron         | La app lista a quienes no asistieron a la Bienvenida o no avanzaron ni respondieron en el primer mes; se confirman en bloque y quedan fuera de las estadísticas | 5    |
| HU-33 | Casos          | Como coordinador, quiero que la app me proponga a quienes llevan 2 semanas sin avanzar ni asistir, para no revisarlos a mano                            | Aparecen como candidatos marcados como automáticos, sin duplicarse                                                                                              | 5    |
| HU-34 | Casos          | Como monitor, quiero clasificar un caso como crítico o recuperable según la respuesta de la persona, para priorizar                                     | Crítico si no responde o quiere retirarse; recuperable si manifiesta intención de avanzar; puede cambiar de tipo con historial                                  | 5    |
| HU-35 | Novedades      | Como monitor, quiero registrar un cambio de correo o celular como novedad y aplicarlo de una vez, para no actualizar la base aparte                     | El dato cambia al resolver la novedad y queda auditado                                                                                                          | 5    |
| HU-36 | Eventos        | Como monitor, quiero registrar la asistencia a una sesión presencial o visita por jornada, para reportarla                                              | Muestra confirmados vs asistentes y porcentaje por jornada                                                                                                      | 5    |
| HU-37 | EmoFlow        | Como administrador, quiero cargar el archivo semanal de EmoFlow, para que todos vean quién registró su semana                                           | La carga cruza por correo, muestra no encontrados y marca la semana con su fecha                                                                                | 4    |
| HU-38 | Estadísticas   | Como dirección, quiero ver las estadísticas solo sobre activos y retirados, para que los revocados no distorsionen los resultados                       | Los revocados aparecen aparte y no cuentan en porcentajes                                                                                                       | 7    |
| HU-39 | Credenciales   | Como monitor, quiero ver las credenciales de Q10 de un participante que las olvidó, para compartírselas                                                 | Se muestran solo al pulsar "mostrar", a roles autorizados, y cada consulta queda registrada                                                                     | 3    |
| HU-40 | Comunicaciones | Como coordinador, quiero enviar un correo o programar un recordatorio a un grupo filtrado, para no usar herramientas aparte                             | Vista previa con destinatarios y plantilla; el envío queda en la ficha de cada persona con su estado                                                            | 9    |
| HU-41 | Citaciones     | Como coordinador, quiero citar a un participante con invitación de calendario, para hablar de su caso                                                   | Usa el módulo de citaciones de proyectos finales; la citación queda en la ficha y en el caso                                                                    | 9    |

## Modelo de datos inicial

Todo cuelga de dos tablas: personas (quién es) e inscripciones (qué hace esa persona en una cohorte). Los demás módulos guardan solo esos IDs y nunca copian nombres ni documentos.

| Tabla                                             | Propósito                                                                                                                                        | Campos clave                                                                                                                                                                                                                              |
|---------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| personas                                          | Una fila por persona real                                                                                                                        | id (UUID), pais, tipo_documento (oficial del país), numero_documento, nombres, apellidos, correo, celular (con indicativo), fecha de nacimiento, género, situación escolar, institución; únicos: país + tipo + documento, correo, celular |
| tipos_documento                                   | Tipos oficiales por país (los de la app de convocatoria)                                                                                         | pais, codigo, nombre, formato (validación)                                                                                                                                                                                                |
| programas / cohortes                              | Programas y sus ediciones por año                                                                                                                | programa_id, anio, fechas, fecha_corte_inicio, estado                                                                                                                                                                                     |
| paises / sedes / grupos                           | Ubicación y grupos (10 sedes en 4 países)                                                                                                        | pais, indicativo, nombre, codigo, sede_id                                                                                                                                                                                                 |
| aliados                                           | Aliados (Visa, PriceSmart, Empower, DPS)                                                                                                         | id, nombre                                                                                                                                                                                                                                |
| inscripciones                                     | Persona en una cohorte                                                                                                                           | persona_id, cohorte_id, grupo_id, monitor_sede_id, aliado_id, ruta, estado (seleccionado, activo, revocado, retirado, egresado)                                                                                                           |
| usuarios / roles_asignados                        | Quién usa la app y con qué alcance                                                                                                               | usuario_id (Supabase Auth), rol, programa_id, cohorte_id, sede_id                                                                                                                                                                         |
| cursos                                            | Ruta de cursos de la cohorte                                                                                                                     | cohorte_id, orden, nombre, codigo_q10                                                                                                                                                                                                     |
| horarios / sesion_acompanantes                    | Grupo de clase de un curso (se crea, cierra o une en cualquier momento) y registro de qué monitores acompañaron cada sesión, sin asignación fija | curso_id, dia, hora, link_zoom, zoom_meeting_id; sesion_id, usuario_id, hora de ingreso                                                                                                                                                   |
| sesiones                                          | Cada sesión de un horario (virtual, presencial, visita, complementaria)                                                                          | horario_id, numero, fecha, inicio, fin, tipo, estado (programada, en vivo, terminada; se calcula solo con el horario, nadie la cierra)                                                                                                                                                       |
| matriculas_curso                                  | Persona en un curso y su horario                                                                                                                 | inscripcion_id, curso_id, horario_id, prematricula, historial de cambios de horario                                                                                                                                                       |
| conexiones_zoom                                   | Entradas y salidas en vivo desde n8n                                                                                                             | sesion_id, inscripcion_id (o dato sin asociar), evento (entró, salió), hora, origen_id (único)                                                                                                                                            |
| asistencias                                       | Resumen por persona y sesión                                                                                                                     | inscripcion_id, sesion_id, asistio, minutos, camara (activa, apagada), comentario_camara, contacto_en_vivo + comentario_en_vivo (monitor de sesión), comentario_sede (monitor de sede), corregido_por, motivo_correccion                  |
| evidencias_asistencia                             | Enlace de evidencia por cada clase de la semana a la que faltó                                                                                   | inscripcion_id, sesion_id, semana, enlace, registrado_por                                                                                                                                                                                 |
| avances_q10                                       | Avance por curso, guardando cada corte                                                                                                           | inscripcion_id, curso_id, porcentaje, fecha_corte, origen_id (único)                                                                                                                                                                      |
| emoflow_registros                                 | Registro semanal de EmoFlow (fecha y último registro)                                                                                            | inscripcion_id, semana, fecha_ultimo_registro, lote_importacion                                                                                                                                                                           |
| campos_seguimiento / valores_seguimiento          | Columnas extra configurables por cohorte                                                                                                         | cohorte_id, clave, tipo, opciones (JSONB); valor (JSONB), version                                                                                                                                                                         |
| comentarios                                       | Notas del equipo                                                                                                                                 | inscripcion_id, autor_id, texto, editado_en                                                                                                                                                                                               |
| novedades                                         | Novedades de todo tipo                                                                                                                           | inscripcion_id, tipo, descripcion, estado, responsable_id, resolucion, cambio_dato (JSONB)                                                                                                                                                |
| casos                                             | Casos críticos y recuperables                                                                                                                    | inscripcion_id, tipo (crítico, recuperable), origen (automático, manual), motivo, seguimiento, estado, responsable_id, fecha_reporte, fecha_cierre                                                                                        |
| reglas_casos                                      | Umbrales de detección                                                                                                                            | cohorte_id, dias_sin_avance (14), dias_sin_asistencia (14), activa                                                                                                                                                                        |
| cambios_estado / llamados_atencion                | Revocados, retiros, reintegros y llamados                                                                                                        | inscripcion_id, tipo, motivo, fecha, aprobado_por, correo_revocacion, corte_id                                                                                                                                                            |
| proyectos / proyecto_integrantes                  | Inscripción del proyecto final                                                                                                                   | nombre, tipo, descripcion, modalidad; índice único por persona y cohorte                                                                                                                                                                  |
| formularios / respuestas                          | Formularios de la app o importados de Google                                                                                                     | definición (JSONB); respuestas (JSONB) y archivos, con inscripcion_id                                                                                                                                                                     |
| integraciones / sincronizaciones / no_encontrados | Claves, registro de envíos y datos sin persona asociada                                                                                          | origen, fecha, recibidos, errores                                                                                                                                                                                                         |
| auditoria                                         | Historial de cambios                                                                                                                             | tabla, registro_id, usuario_id, antes, despues, fecha                                                                                                                                                                                     |
| credenciales_q10 / consultas_credencial           | Usuario y contraseña de Q10 del participante, cifrados, y registro de quién los consultó                                                         | inscripcion_id, usuario, clave_cifrada; usuario_id, fecha                                                                                                                                                                                 |
| plantillas_correo / envios_correo / recordatorios | Correos desde la plataforma y recordatorios programados                                                                                          | asunto, cuerpo, variables; destinatarios, estado de entrega, fecha; regla, frecuencia, activa                                                                                                                                             |
| citaciones                                        | Citaciones con invitación de calendario (módulo de proyectos finales)                                                                            | inscripcion_id, motivo, fecha, evento_calendario_id, estado                                                                                                                                                                               |

Dos decisiones de diseño importantes:

- **Campos de seguimiento configurables.** Las sesiones y los cursos son filas, no columnas: hoy cada sesión agrega 6 columnas al Sheets (ya son 339), y en la app solo agrega registros. Lo que no encaje en las tablas fijas, cada cohorte lo define en campos_seguimiento. Así JC ON puede tener columnas distintas a Jóvenes creaTIvos sin programar nada nuevo.

- **Casos críticos como vista SQL.** La app propone candidatos con los avances y asistencias de los últimos 14 días, y el monitor confirma si el caso es crítico o recuperable.

## Arquitectura y stack

Un monolito modular en Next.js conectado a un proyecto propio de Supabase: un solo despliegue, pero cada módulo aislado, para agregar módulos sin tocar los demás.

*(Diagrama: arquitectura · app Next.js, Supabase e integraciones — ver la versión PDF del plan)*

arquitectura · app Next.js, Supabase e integraciones

Las pantallas y los webhooks nunca escriben directo en la base: siempre pasan por los casos de uso del módulo, que validan y aplican las reglas; RLS vuelve a revisar los permisos en la base.

| Capa                | Tecnología                                          | Para qué                                            |
|---------------------|-----------------------------------------------------|-----------------------------------------------------|
| Frontend            | Next.js (App Router), React, TypeScript, Tailwind   | Pantallas por rol, celular primero                  |
| Tablas              | TanStack Table                                      | Tabla de seguimiento con filtros y edición en línea |
| Datos en el cliente | TanStack Query + Supabase Realtime                  | Caché y cambios en vivo                             |
| Validación          | Zod                                                 | Mismo esquema en cliente, servidor y webhooks       |
| Base de datos       | PostgreSQL (Supabase) con JSONB                     | Datos relacionales + formularios y campos flexibles |
| Acceso a datos      | Cliente de Supabase con tipos generados             | Consultas tipadas desde el esquema                  |
| Autenticación       | Supabase Auth + tablas propias de roles + Auth Hook | Identidad, roles y alcance                          |
| Gráficas            | Recharts                                            | Panel por cohorte, ciudad y año                     |
| Excel               | SheetJS o ExcelJS                                   | Importación y exportación                           |
| Pruebas             | Vitest (y Playwright más adelante)                  | Casos de uso, permisos y flujos                     |
| Integraciones       | Route Handlers + n8n + Apps Script                  | Webhooks de Zoom, Q10 y Google                      |

Estructura de carpetas:

```
src/
  modules/
    personas/          núcleo: personas e identidad
      domain/          entidades y reglas, sin dependencias
      application/     casos de uso
      infrastructure/  acceso a Supabase
      ui/              componentes del módulo
      index.ts         lo único que otros módulos pueden usar
    estructura/        programas, cohortes, ciudades, sedes
    acceso/            usuarios y roles
    cursos/            cursos, horarios y sesiones
    asistencia/        sesión en vivo, seguimiento posterior, evidencias
    seguimiento/       tabla general, vistas por sede y por horario
    comentarios/
    novedades/
    estados/           revocados, retiros, llamados de atención
    casos/             críticos y recuperables
    eventos/           presenciales, visitas, complementarias
    integraciones/     Zoom, Q10, EmoFlow, Apps Script
    formularios/
    proyecto-final/
    reportes/
    comunicaciones/    correos, recordatorios, citaciones
  shared/              utilidades, UI base, validación
  app/                 rutas de Next.js, solo orquestan
supabase/
  migrations/          todo cambio de base de datos
  seed.sql             datos de prueba
docs/                  plan, requisitos, historias, decisiones
```

## Plan por fases

Son 10 fases; las fases 1 y 2 avanzan al mismo tiempo y nada se conecta hasta que los prototipos estén aprobados y el núcleo pase sus pruebas.

*(Diagrama: plan por fases · 10 fases, 2 puertas de aprobación — ver la versión PDF del plan)*

plan por fases · 10 fases, 2 puertas de aprobación

La fase 3 es el primer resultado usable: reemplaza la tabla del Google Sheets. Mientras tanto, el Sheets sigue funcionando y se apaga solo después del piloto. La duración de cada fase se define al terminar la fase 0, cuando se conozca el Sheets real.

## Prompts para Claude

Se usan en orden: el prompt 1 prepara el proyecto, el 2 arranca los prototipos y el 3 arranca el backend; el 2 y el 3 avanzan en paralelo. Antes del prompt 1, exporta este documento a Markdown y guárdalo como docs/plan.md en el repositorio, junto con docs/Especificacion_Plataforma_Seguimiento.xlsx.

**Prompt 1 · Configuración del proyecto (Claude Code)**

```
Vas a preparar el proyecto "plataforma-seguimiento" de la Fundación ROFÉ. Lee primero docs/plan.md y docs/Especificacion_Plataforma_Seguimiento.xlsx: ahí están el alcance, roles, requerimientos, historias, modelo de datos, arquitectura y fases. En esta sesión NO programes funcionalidades de negocio.

Tareas:
1. Crea un proyecto Next.js (App Router) con TypeScript estricto, ESLint, Prettier y Tailwind.
2. Instala la CLI de Supabase como dependencia de desarrollo del proyecto (se usa con npx supabase), inicializa Supabase local (supabase init) y levántalo (supabase start). Docker Desktop ya está instalado y abierto. Deja documentado cómo levantarlo y detenerlo.
3. Crea la estructura de carpetas de la sección "Arquitectura y stack" de docs/plan.md, con un módulo de ejemplo vacío que muestre las capas domain, application, infrastructure y ui.
4. Configura ESLint para que ningún módulo importe archivos internos de otro módulo; solo su index.ts.
5. Configura Vitest para pruebas unitarias y deja una prueba de ejemplo.
6. Crea CLAUDE.md con las reglas del proyecto: stack, estructura, convenciones de nombres, una historia por rama, plan antes de programar, migraciones para todo cambio de base de datos, permisos validados con RLS y pruebas obligatorias.
7. Crea .env.example y un README con instalación, ejecución local y conexión al proyecto de pruebas de Supabase.
8. Este proyecto está en C:\ROFÉ\PAGINAS\plataforma-seguimiento. En C:\ROFÉ\PAGINAS\ están también los proyectos de validación (validation-jc), convocatoria (convocatoria-jc) y proyectos finales (proyecto-final-jc); localízalos, confírmame sus rutas exactas y revísalos en solo lectura. Copia a .claude/ de este proyecto los skills, agentes, comandos y plugins que apliquen, adaptados a Supabase, y entrégame la lista de lo que reutilizas (incluidas utilidades como normalizadores, tipos de documento por país, límite de peticiones y exportación a Excel) y por qué. No modifiques esos proyectos.
9. Configura GitHub Actions (lint, tipos, pruebas y build en cada pull request), Conventional Commits, la carpeta docs/decisiones/ y CHANGELOG.md.
10. Agrega a CLAUDE.md la sección "Normas y buenas prácticas" de docs/plan.md como lista de verificación obligatoria antes de cerrar cada historia, y esta regla: en el proyecto de Supabase el acceso automático de la API a tablas nuevas está desactivado y RLS se activa por defecto; cada migración que cree una tabla debe incluir sus GRANT explícitos para authenticated (anon solo si es estrictamente necesario) y sus políticas RLS.

Antes de empezar, preséntame el plan y espera mi aprobación. Al terminar, verifica que el proyecto compile y que las pruebas pasen, y dime qué quedó listo.
```

**Prompt 2 · Prototipos (Claude Design)**

```
Diseña los prototipos de la Plataforma de Seguimiento de la Fundación ROFÉ, para los programas Jóvenes creaTIvos y JC ON. Reemplaza un Google Sheets que hoy editan muchas personas al mismo tiempo. Adjunto dos fuentes: el plan del proyecto y el libro Especificacion_Plataforma_Seguimiento.xlsx (usa sus hojas Pantallas, Diccionario de datos, Catálogos, Ruta de cursos, Reglas y Garantías). Usa solo datos ficticios.

CONTEXTO
- 10 sedes en 4 países (Colombia, Ecuador, Uruguay, Panamá), cerca de 700 participantes por cohorte, una ruta de 11 cursos.
- Cada curso tiene horarios (ej. martes 6 p. m.) que mezclan participantes de varias sedes. Los horarios se crean, cierran o unen en cualquier momento según el curso. Los monitores de sesión no tienen horario fijo: en cada sesión, uno o dos monitores (pueden cambiar cada vez) abren la vista de la sesión que se está dando, como hoy hacen con vistas de filtro del Google Sheets.
- La asistencia de Zoom llega en vivo; el avance de cada curso llega de Q10.

USUARIOS Y DISPOSITIVOS
- Monitor de sesión: usa la app en computador, con Zoom abierto al lado. La pantalla de sesión en vivo debe funcionar en una ventana angosta (400 a 500 px).
- Monitor de sede: sobre todo desde el celular.
- Coordinador, administrador de programa y superadministrador: computador.
- Dirección: solo consulta y estadísticas.

FLUJOS CLAVE (diséñalos de punta a punta)
1. Sesión en vivo: cualquier monitor elige curso, horario y fecha y abre la sesión (varios pueden tenerla abierta a la vez y la app registra quién la acompañó); ve a los esperados, quién está conectado (se actualiza solo) y a los ausentes arriba y resaltados; registra en vivo el contacto con cada ausente (llamada, mensaje, respuesta) y su comentario; marca "todos con cámara activa" con un botón y señala solo las excepciones. No hay que cerrar ni finalizar la sesión: termina sola al acabar el horario, los eventos de Zoom siguen sumándose y los comentarios se pueden completar después.
2. Después de la sesión: el monitor de sede ve a sus ausentes de cada sesión, con los comentarios en vivo ya visibles, y escribe su comentario; por cada clase de la semana a la que alguien faltó, registra el enlace de evidencia que envió.
3. Casos: la app propone candidatos (2 semanas sin avance en Q10 y sin asistencia); el monitor lo clasifica como crítico (no responde o quiere retirarse) o recuperable (manifiesta intención de avanzar), o crea uno manual; el caso avanza por estados con responsable.
4. Corte de inicio: un mes después de empezar, el administrador ve quiénes no iniciaron (no asistieron a la Bienvenida o no avanzaron ni respondieron en el primer mes) y los marca como revocados en bloque; las estadísticas solo cuentan activos y retirados.
5. Novedad que cambia un dato (correo, celular, horario): se crea, se asigna y al resolverla se actualiza el dato.

PANTALLAS
1. Inicio de sesión.
2. Inicio por rol: lo que le toca hoy (sesiones del día, ausentes por comentar, casos, novedades asignadas).
3. Tabla general de seguimiento: una fila por participante, grupos de columnas plegables (información general, cursos y avance, sesiones, presenciales y visitas, formularios, EmoFlow, proyecto final, estado), filtros, búsqueda por documento/correo/celular, edición en línea, vistas guardadas, quién está conectado y quién edita cada celda.
4. Vista por sede, con indicadores.
5. Vista por curso y horario: participantes del horario de todas las sedes, quién acompañó cada sesión, asistencia y avance; acceso directo a abrir la sesión de hoy.
6. Sesión en vivo (flujo 1), con indicador claro de "en vivo" y de conexión perdida.
7. Seguimiento posterior de la sesión (flujo 2).
8. Ficha del participante: datos, credenciales de Q10 (ocultas hasta pulsar "mostrar", con registro), ruta y cursos (horario, avance Q10 con fecha), asistencia por sesión con comentarios, presenciales y visitas, formularios, EmoFlow, proyecto final, casos, novedades e historial.
9. Casos: pestañas crítico y recuperable, candidatos automáticos marcados distinto de los manuales, resumen por sede.
10. Novedades: bandeja con filtros y creación rápida desde la ficha.
11. Retiros: proponer, aprobar, correo de revocación enviado.
12. Corte de inicio (flujo 4).
13. Eventos presenciales y visitas: confirmados y asistentes por jornada AM/PM.
14. Cursos, horarios y sesiones: crear, cerrar o unir horarios con link de Zoom y mover participantes entre horarios.
15. Proyecto final: sol@ o en pareja, duplicados, quienes no presentarán.
16. Formularios: constructor y estado de respuestas.
17. Integraciones: Zoom, Q10, Apps Script y carga semanal de EmoFlow, con no encontrados.
18. Importar y exportar.
19. Estadísticas: por curso y grupo (rangos de avance, culminación), por sede y género, asistencia por horario, cumplimiento de EmoFlow, comparación por año; revocados aparte.
20. Administración: programas, cohortes, sedes, usuarios, roles, catálogos y reglas de casos.
21. Comunicaciones (diseñar al final): correos individuales o masivos con plantillas y vista previa de destinatarios, recordatorios programados, historial de envíos y citaciones con invitación de calendario.

ESTILO
- Marca Jóvenes creaTIvos: naranja #FF9714 como acento y azul #00105E para textos y gráficas (en lugar de negro).
- Interfaz en español, limpia y moderna, densa pero legible en las tablas.
- Estados claros: cargando, vacío, error, sin conexión, en vivo, guardado.
- Colores con significado constante: un solo semáforo de avance y de asistencia en toda la app.
- Contraste WCAG AA y objetivos táctiles cómodos en celular.

CÓMO TRABAJAR
1. Primero entrégame el mapa de navegación por rol y los 5 flujos clave en wireframes de baja fidelidad. Espera mi aprobación.
2. Luego define el sistema de diseño (colores, tipografía, tabla, chips de estado, badges de en vivo y automático/manual, formularios).
3. Después diseña en alta fidelidad las pantallas en este orden: 6, 7, 3, 5, 8, 9, 4, 2, y luego el resto.
4. Cada pantalla en versión celular y computador (la 6 también en ventana angosta).
5. Si algo del libro o del plan no es claro, pregúntame antes de suponer.
```

**Prompt 3 · Núcleo del backend (Claude Code, fase 2)**

```
Lee docs/plan.md y CLAUDE.md. Vas a construir el núcleo del backend de la fase 2, sin interfaz final (solo pantallas mínimas para probar). Trabaja UNA historia a la vez, en este orden: HU-01, HU-03, HU-02, HU-05, HU-06, HU-04 (HU-03 va antes de HU-02 porque los roles necesitan programas, cohortes y sedes para su alcance). Cada historia en su propia rama.

Para cada historia:
1. Preséntame un plan corto (migraciones, casos de uso, políticas RLS, pruebas) y espera mi aprobación.
2. Escribe las migraciones en supabase/migrations: tablas del modelo de datos de docs/plan.md, índices únicos, auditoría y RLS.
3. Los roles viven en tablas propias (usuarios, roles_asignados) con alcance por programa, cohorte y ciudad. Usa un Auth Hook de Supabase para incluir el rol en el token.
4. Normaliza documento, correo (minúsculas) y celular (formato internacional) al guardar y al buscar.
5. Escribe los casos de uso en la capa application del módulo, con pruebas unitarias y pruebas de permisos por rol contra Supabase local.
6. Verifica con supabase db reset que todo se construye desde cero, y que las pruebas pasan.
7. Dime qué quedó listo, qué criterios de aceptación se cumplieron y qué sigue.

Para HU-04 crea además un script de importación del Excel de 2026 al modelo nuevo, con vista previa y reporte de duplicados y errores. No modifiques la base de datos actual de 2026: solo se lee la copia exportada.
```

## Hallazgos del Google Sheets y lo que falta

El Sheets 2026 tiene 38 hojas y más de 90.000 fórmulas; la hoja Seguimiento sola tiene 339 columnas porque cada sesión virtual agrega 6. El detalle completo (diccionario de datos, catálogos, reglas, pantallas y garantías) está en el libro **Especificacion_Plataforma_Seguimiento.xlsx**, que es la entrada para Claude Design y Claude Code.

**Lo que encontró el análisis (solo estructura, sin datos personales)**

- **10 sedes en 4 países:** Bogotá, Barranquilla, Cartagena, Medellín y Cali (Colombia); Guayaquil y Quito (Ecuador); Colonia y Paysandú (Uruguay); Panamá. Cada país lleva su indicativo.

- **Ruta de 11 cursos:** Bienvenida, Hackea tu Cerebro, Habilidades Esenciales, Emprendimiento, IA, Lógica, HTML, JavaScript y CSS, Backend, React y VISA, cada uno con prematrícula, horario, link y avance en Q10.

- **Por cada sesión virtual** se registran asistencia (de Zoom), evidencia, cámara y tres tipos de comentario; en el Sheets son 6 columnas por sesión. En la app son la pantalla de sesión en vivo y la de seguimiento posterior.

- **Eventos:** sesiones presenciales mensuales con jornada AM/PM, inauguración, visitas pedagógicas a aliados y sesiones complementarias (talleres y charlas).

- **Casos:** críticos y recuperables, con 7 estados; hoy se registran solo a mano.

- **Novedades:** 20 tipos y 5 estados; la columna "¿Actualizado en base?" muestra que los cambios de datos se hacen en otro lugar.

- **Otros datos:** EmoFlow, llamados de atención, aliados, rutas, estado revocado, proyecto final sol@ o en pareja y más de 8 formularios.

- **Problemas que la app corrige:** datos repetidos en varias hojas, umbrales de color distintos entre hojas, referencias rotas (#REF!) y credenciales de Q10 visibles para todos.

**Definiciones confirmadas por coordinación**

- **Sesiones en vivo:** en cada sesión de un horario (ej. martes 6 p. m.) uno o dos monitores, que pueden cambiar cada vez, abren Zoom y la vista de esa sesión (hoy, vistas de filtro del Sheets), siguen la asistencia en vivo, contactan a los ausentes y comentan en el momento, y marcan si los conectados tienen la cámara activa. La asistencia llega en vivo desde las automatizaciones de n8n que ya existen; falta conectarlas a la app.

- **Después de la sesión:** el monitor de cada sede comenta a sus ausentes; por cada clase de la semana a la que alguien faltó, registra el enlace de evidencia de asistencia que envió la persona.

- **Caso crítico:** persona muy atrasada, sin avance en 2 semanas y sin asistir, que no responde sobre su ausencia, o caso de retiro.

- **Caso recuperable:** va atrasada pero manifiesta intención de avanzar.

- **Revocado:** fue seleccionado, tiene credenciales y está en el seguimiento, pero nunca inició. Se define en un corte aproximadamente un mes después de empezar; desde ahí se marcan activos y retirados, y sobre ellos se calculan las estadísticas.

- **EmoFlow:** lo ve todo el equipo. El archivo se descarga de su página y solo trae la fecha y el último registro (si lo hizo o no), sin respuestas ni datos personales.

- **Tipos de documento:** los oficiales de cada país, los mismos de la app de convocatoria.

**Definiciones confirmadas (segunda ronda)**

- **Inicio de formación:** inició quien asistió a la sesión de Bienvenida y durante el primer mes avanzó en Q10 y respondió. "Respondió" significa que contestó a un contacto registrado por un monitor o llenó al menos un formulario del programa (regla configurable, para ajustarla con coordinación). Quien no cumple queda como candidato a revocado y el administrador confirma en el corte.

- **Evidencia:** se exige por semana, por cada clase a la que la persona faltó.

- **Credenciales de Q10:** van en la app, para compartirlas con quien las olvide; se guardan cifradas y cada consulta queda registrada.

- **Comunicaciones (última fase):** correos desde la plataforma, recordatorios por correo y el módulo de citaciones de la app de proyectos finales.

**Lo que falta en el plan**

- [ ] Qué envían hoy las automatizaciones de n8n desde Zoom (evento por entrada y salida, o lista al final) y desde Q10, para definir los webhooks.

- [ ] El proveedor de correo para los envíos desde la plataforma (por ejemplo, el mismo dominio ya autenticado en Brevo).

- [ ] Cómo se conectan los certificados de la app de validación con el estado final del participante.

- [ ] El flujo de trabajo con Codex como desarrollador y Claude como revisor.

El resto de preguntas (prioridad media y baja) están en la hoja Preguntas abiertas del libro.
