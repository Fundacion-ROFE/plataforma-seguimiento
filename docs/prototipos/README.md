# Prototipos

Diseño de la Plataforma de Seguimiento hecho en Claude Design (prompt 2 de [`docs/plan.md`](../plan.md)). Es la fuente de diseño para construir las pantallas: el agente `constructor-ui` trabaja a partir de esta carpeta.

- **Lienzo original (referencia visual):** https://claude.ai/artifact/FioJQjroEzLD3T91ctQTDA
- `wireframes/`: baja fidelidad, aprobada. Mapa de navegación, matriz de acceso y los 5 flujos clave.
- `alta-fidelidad/`: vacía hasta que se aprueben el sistema de diseño y las pantallas en alta fidelidad.

> **Cómo verlos.** Los archivos `*.dc.html` necesitan el `support.js` de Claude Design, que no está en el repositorio: abiertos directamente en el navegador no se ven bien. La referencia visual es el lienzo. Los archivos sirven para leer la estructura, los textos y las notas de cada paso. `canvas.json` guarda la disposición del lienzo y las notas. Los archivos de esta carpeta no se reformatean (están en `.prettierignore`).

Todos los datos de los prototipos son **ficticios**:

- nombres genéricos;
- correos `@correo.com`;
- celulares `+57 300 000 00XX`;
- documentos `10000000XX`.

## Índice de wireframes

Números de pantalla según la lista de 21 pantallas de `docs/plan.md` (prompt 2) y la hoja **Pantallas** de `docs/Especificacion_Plataforma_Seguimiento.xlsx`.

| Archivo                                                                 | Qué muestra                                                                                                                                                                                                                                                                        | Roles                                                                                      | Pantallas               | Historias y requerimientos                                         |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------ |
| [`Main.dc.html`](wireframes/Main.dc.html)                               | **Mapa de navegación por rol.** Pantalla de llegada y menú de cada rol (celular, computador o ventana angosta); elementos comunes a todas las pantallas: buscador global, selector de programa y cohorte, quién está conectado, aviso de conexión, notificaciones, ficha en panel. | Todos                                                                                      | 1–21                    | HU-01, HU-05, HU-07, HU-08, HU-09; RF-03, RF-21; RNF-11, RNF-20    |
| [`Matriz.dc.html`](wireframes/Matriz.dc.html)                           | **Matriz de acceso por pantalla y rol.** Para cada una de las 21 pantallas y los 6 roles con interfaz: edita, ve o no aparece, con el alcance y el dispositivo principal. Los permisos se validan también en la base de datos (RLS).                                               | Monitor de sesión, monitor de sede, coordinador, admin. de programa, superadmin, dirección | 1–21                    | HU-01, HU-02; RF-11; RNF-04                                        |
| [`Flujo1-SesionEnVivo.dc.html`](wireframes/Flujo1-SesionEnVivo.dc.html) | **Flujo 1 · Sesión en vivo** (ventana angosta de 440 px junto a Zoom): elegir la sesión de hoy, abrir o unirse, lista en vivo con ausentes arriba, registrar contacto y comentario, ver lo que hace el otro monitor, cámaras "todos" y excepciones, cerrar la sesión.              | Monitor de sesión                                                                          | 2 (sesiones de hoy), 6  | HU-25, HU-26, HU-27; RF-23, RF-24, RF-25, RF-44; RNF-02            |
| [`Flujo2-Posterior.dc.html`](wireframes/Flujo2-Posterior.dc.html)       | **Flujo 2 · Después de la sesión** (celular): pendientes de hoy, ausencias por sesión de su sede con los comentarios en vivo, quienes no asistieron en toda la semana, comentario con atajos, evidencias de la semana y registro del enlace.                                       | Monitor de sede                                                                            | 2, 7                    | HU-28, HU-29 (y HU-26: comentarios en vivo visibles); RF-26, RF-27 |
| [`Flujo3-Casos.dc.html`](wireframes/Flujo3-Casos.dc.html)               | **Flujo 3 · Casos:** candidatos automáticos (14 días sin avance en Q10 ni asistencia) con resumen por sede, clasificar como crítico, recuperable o descartar, caso manual buscando por documento, estados del caso con responsable y seguimiento.                                  | Monitor de sede, coordinador                                                               | 9 (y 8, desde la ficha) | HU-19, HU-33, HU-34; RF-40, RF-41, RF-42, RF-43                    |
| [`Flujo4-CorteInicio.dc.html`](wireframes/Flujo4-CorteInicio.dc.html)   | **Flujo 4 · Corte de inicio:** quiénes no iniciaron (Bienvenida, avance en Q10 y respuesta en el primer mes), selección en bloque con exclusiones con motivo, confirmación con el impacto en la base de estadísticas, corte aplicado.                                              | Admin. de programa (dirección ve el resultado)                                             | 12 (y 19)               | HU-32, HU-38; RF-35, RF-36, RF-38                                  |
| [`Flujo5-Novedad.dc.html`](wireframes/Flujo5-Novedad.dc.html)           | **Flujo 5 · Novedad que cambia un dato:** desde la ficha se crea la novedad con el dato nuevo validado, bandeja del responsable, resolver con el antes y el después, el dato se actualiza y queda auditado.                                                                        | Monitor de sede (crea, en celular), coordinador (resuelve, en computador)                  | 8, 10                   | HU-17, HU-35; RF-32, RF-33, RF-34, RF-61                           |
| [`canvas.json`](wireframes/canvas.json)                                 | Disposición de los tableros en el lienzo, títulos y la nota de supuestos.                                                                                                                                                                                                          | —                                                                                          | —                       | —                                                                  |

Nota: en la hoja Pantallas del Excel las pantallas 18 y 19 están invertidas (18 Estadísticas, 19 Importar y exportar). Los wireframes y `docs/plan.md` usan 18 = Importar y exportar y 19 = Estadísticas.

## Decisiones confirmadas sobre los supuestos del diseño

Respuesta a la nota "Supuestos para confirmar" del lienzo. Estas decisiones mandan sobre lo que muestren los wireframes y se aplican en las historias correspondientes.

1. **Acompañante de la sesión.** Al abrir una sesión en vivo, o al unirse a ella, el monitor queda registrado automáticamente como acompañante (`sesion_acompanantes`). Historias: HU-25, HU-31.
2. **Cierre de la sesión.** Cualquier acompañante puede cerrarla. Las entradas tardías de Zoom que lleguen después del cierre se siguen sumando a la asistencia. Historias: HU-25, HU-12.
3. **"Respondió" en el corte de inicio.** Significa que la persona contestó a un contacto registrado por un monitor o llenó al menos un formulario del programa. La regla es configurable. Requerimiento RF-36, historia HU-32.
4. **Cambios de datos personales.** El monitor de sede no los edita directamente: los propone mediante una novedad, y quien la resuelve aplica el cambio. Requerimiento RF-34, historia HU-35.
5. **Evidencias.** Se registra un enlace de evidencia por cada sesión faltada en la semana. Requerimiento RF-27, historia HU-29.
6. **Candidatos a caso.** Se recalculan una vez al día y con cada sincronización de Q10. Requerimiento RF-40, historia HU-33.
7. **Datos que ve el monitor de sesión.** Ve el celular del participante, para contactarlo durante la sesión, pero ningún otro dato personal. Historias: HU-25, HU-26; también la matriz de acceso.
