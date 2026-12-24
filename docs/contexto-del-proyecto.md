# Plataforma de Seguimiento JC · Contexto e historia

Complementa `docs/estado-del-proyecto.md` (qué está hecho y qué sigue). Este archivo explica **por qué** el proyecto es como es: de dónde salió, qué se decidió, qué se descartó y cómo se trabaja. Resume las conversaciones de planeación con Claude (nov–dic 2026).

## 1. El problema

El seguimiento de monitorías de Jóvenes creaTIvos vive en un Google Sheets que editan muchas personas a la vez (monitores y coordinadores de varias ciudades de Colombia, Ecuador, Panamá y Uruguay). Lo que escribe un monitor debe verlo enseguida el coordinador y los compañeros. La asistencia de Zoom y el avance de Q10 se extraen con n8n y se llevan al Sheets. El Sheets ya no da abasto: datos duplicados, sin permisos finos, sin historial y difícil de consultar por persona o por año.

Lo que se quiere: una plataforma web que haga todo lo del Sheets y más (formularios propios, novedades, casos, retiros, importar y exportar, programas y cohortes por año, gráficas), que crezca por módulos sin romper lo existente, con clean code.

## 2. Decisiones de arquitectura y por qué

| Decisión                                                                      | Por qué                                                                                                                                                         | Descartado                                                                   |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| PostgreSQL con Supabase                                                       | Todo gira alrededor de la persona; las claves foráneas, la unicidad y RLS garantizan la integridad en la base y no en el código. Trae Auth y Realtime           | MongoDB: la integridad entre módulos quedaba en el código y se vuelve frágil |
| UUID interno como clave; documento como campo único y buscable                | Los documentos cambian (TI → CC a los 18), se digitan mal y se repiten entre países                                                                             | Usar la cédula como clave primaria                                           |
| Monolito modular (Next.js) con capas por módulo y límites forzados por ESLint | Simple de mantener, permite separar un módulo después                                                                                                           | Microservicios                                                               |
| Supabase local + proyecto gratuito aparte en la nube                          | El proyecto pago actual no se puede tocar y no se quiere pagar otro durante las pruebas                                                                         | Un schema dentro del proyecto pago                                           |
| Tres apps separadas                                                           | Convocatoria y proyectos finales siguen igual; validación también. Más adelante, la convocatoria enviará admitidos y proyectos finales consultará por documento | Una sola app con todo                                                        |
| Repo público en GitHub                                                        | Para publicar la app más adelante                                                                                                                               | — (implica: nada privado en el repo)                                         |
| Permisos en la base (RLS) y no solo en la interfaz                            | Un monitor no puede ver otra ciudad aunque manipule la app                                                                                                      | Permisos solo en el front                                                    |

## 3. Cómo se trabaja

- **Claude (chat)** planea: requisitos, roles, historias, decisiones, prompts para Claude Code, y revisa cada PR.
- **Claude Design**: prototipos, aprobados antes de programar cada pantalla.
- **Claude Code** desarrolla una historia por rama (`historia/HU-XX-…`) y por PR:
  1. Presenta el plan de la historia y espera aprobación.
  2. Implementa con pruebas (Vitest, pgTAP).
  3. Hace una revisión de seguridad propia. Los hallazgos de gravedad media o alta se corrigen antes del PR; los bajos se registran y se limpian después.
  4. Cristian hace push, abre el PR y une con **Squash and merge** cuando los checks `calidad`, `base-datos` y `validar-commits` están verdes.
- Una etapa a la vez; nada se conecta hasta que el prototipo esté aprobado y el núcleo pase sus pruebas.
- Pendiente: decidir si Codex desarrolla y Claude solo revisa.

## 4. Definiciones de negocio (con su razón)

- **Ciudad vs. sede**: en la interfaz siempre "Ciudad" y "Monitor de ciudad", porque así hablan los equipos. En código y base se dejó `sede` / `monitor_sede` para no rehacer migraciones ya probadas.
- **Monitor de sesión**: acompaña sesiones en vivo sin horario fijo ni asignación; por eso ve solo el celular del participante, para contactarlo durante la sesión. Las sesiones no se "cierran" a mano.
- **Revocado**: el primer mes define el compromiso. Quien no asistió a la Bienvenida, no avanzó en Q10 o no respondió (contacto del monitor o algún formulario) queda revocado.
- **Casos**: críticos y recuperables; 14 días sin avance ni asistencia abren un caso.
- **Evidencia semanal** por cada clase faltada, también con asistencia parcial.
- **Credenciales Q10** dentro de la app, cifradas y con registro de quién las consulta, porque los monitores las necesitan para ayudar a los participantes.
- **EmoFlow**: visible para todos, pero solo la fecha del último registro, no el contenido.
- **Celular no único** (familias comparten número); documento y correo sí únicos.
- **Comunicaciones** (correos, recordatorios, citaciones) quedan para la última fase.

## 5. Diseño: lo que se corrigió en el camino

- El modo oscuro azul marino se rechazó: ahora es negro real, como en la plataforma de proyectos finales.
- El texto azul se rechazó: el texto es neutro y el color se reserva para el diseño.
- El naranja #FF9714 es solo para acciones (sólido = se puede pulsar).
- El semáforo usa rojo, naranja y verde, sin amarillo, para alinearse con la paleta.
- El badge "en vivo" lleva contorno.
- Las pantallas diseñadas (2 a 9) van en celular y computador; la sesión en vivo, también en ventana angosta, porque el monitor de sesión trabaja con Zoom al lado.

## 6. Errores que no se deben repetir

- **Reemplazar "sede" por "ciudad" en todo**: se pidió solo en la interfaz. Un reemplazo global dañó una exportación del plan y casi lleva a renombrar la base. Solo interfaz.
- **Prettier sobre los `.dc.html`** los rompió. La carpeta `docs/prototipos/` va en `.prettierignore`.
- **Nombres de checks de GitHub**: la regla de rama exige exactamente `calidad`, `base-datos` y `validar-commits`. Si se renombra un job, se rompe la protección.
- **Disco lleno al bajar las imágenes de Supabase**: se liberó espacio borrando `.angular` y `.next` de otros proyectos. Supabase local se arranca sin los servicios que no se usan.
- **El puerto 54324 ocupado en la CI**: se resolvió volviendo a correr el job.
- **Datos personales**: los datos del Sheets real no se usan ni se guardan en el repo, en pruebas, en logs ni en chats. El script de carga 2026 corre solo contra Supabase local.

## 7. Qué sigue (resumen)

Ver la sección 9 de `docs/estado-del-proyecto.md`. En corto: unir el arreglo de `unzipper`, que desbloquea el CI, ordenar el repo (PR de Dependabot, ramas), subir los prototipos, probar el script 2026 en local, limpiar hallazgos bajos, vincular Supabase nube, diseñar la siguiente tanda y arrancar la fase 3, que es el primer resultado usable: la tabla que reemplaza al Sheets.
