# Prototipos

Diseño de la Plataforma de Seguimiento hecho en Claude Design (prompt 2 de [`docs/plan.md`](../plan.md)). Es la fuente de diseño para construir las pantallas: el agente `constructor-ui` trabaja a partir de esta carpeta.

- **Lienzo original:** https://claude.ai/artifact/KcQf52UbPAahLuapJouLcb (privado)

## Archivos

Son tres exportaciones **autocontenidas** del lienzo: cada una se abre directamente en el navegador (doble clic) y trae empaquetadas sus páginas. **Necesitan internet**: cargan de la red React (`cdn.jsdelivr.net`) y las tipografías (Google Fonts). Una exportación en PDF, en cambio, se ve sin conexión. Dentro de cada archivo, las páginas se recorren en el orden del lienzo.

| Archivo                                                | Qué contiene                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`1-mapa-y-flujos.html`](1-mapa-y-flujos.html)         | Baja fidelidad: **mapa de navegación por rol**, **matriz de acceso por pantalla y rol** y los **5 flujos clave** (sesión en vivo, después de la sesión, casos, corte de inicio, novedad que cambia un dato).                                                                                                                                                                     |
| [`2-sistema-de-diseno.html`](2-sistema-de-diseno.html) | **Sistema de diseño:** fundamentos (color, tipografía, espaciado, radios), componentes, tabla de seguimiento, estados (cargando, vacío, error, sin conexión, en vivo, guardado) y modo oscuro.                                                                                                                                                                                   |
| [`3-alta-fidelidad.html`](3-alta-fidelidad.html)       | **Alta fidelidad** de las pantallas 2 a 9, en claro y oscuro: inicio por rol, vista por ciudad, ficha del participante, casos, sesión en vivo (ventana angosta, computador, celular, pasos y estados), seguimiento posterior (celular, celular con persona, computador), tabla general de seguimiento (computador y celular) y vista por curso y horario (computador y celular). |

Para leer una página como texto sin abrir el archivo completo: `node scripts/prototipos.mjs <archivo>` lista las páginas y `node scripts/prototipos.mjs <archivo> <número>` extrae el marcado y el texto de una (lo usa el agente `constructor-ui`).

### Archivos fuente (`fuente/`)

[`fuente/`](fuente/) guarda el lienzo editable: `canvas.json` (páginas, posiciones y notas de diseño) y una página `.dc.html` por pantalla y modo. Necesitan el visor de Claude Design; en el navegador no se ven bien. Sirven para recrear el lienzo y como referencia de textos, estructura y tokens de color (clases `.t-claro` y `.t-oscuro`). Son más nuevas que las tres exportaciones: **las pantallas 1 y 10 a 21, los avisos de la campana y los llamados de atención están solo aquí**, y también los últimos ajustes ("Terminada" en vez de "Cerrada" y varios aliados en la ficha). Los HTML los traerán cuando se reexporten desde el lienzo.

| Pantalla                                       | Archivos en `fuente/` (cada uno de las pantallas 1 a 21, los avisos y los llamados tiene su versión `-Oscuro`)                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Mapa y matriz de acceso                        | `Main`, `Matriz`                                                                                                                   |
| Flujos 1 a 5                                   | `Flujo1-SesionEnVivo`, `Flujo2-Posterior`, `Flujo3-Casos`, `Flujo4-CorteInicio`, `Flujo5-Novedad`                                  |
| Sistema de diseño                              | `DS-Fundamentos`, `DS-Componentes`, `DS-Tabla`, `DS-Estados`, `DS-ModoOscuro`                                                      |
| 1 · Inicio de sesión                           | `P1-Computador`, `P1-Celular`, `P1-Celular-Clave`, `P1-Celular-Enviado`, `P1-Celular-SinAcceso`                                    |
| 2 · Inicio por rol                             | `P2-MonitorSesion`, `P2-MonitorCiudad`, `P2-Coordinador`, `P2-Admin`, `P2-Superadmin`, `P2-Direccion`                              |
| 3 · Tabla general de seguimiento               | `P3-Computador`, `P3-Celular`                                                                                                      |
| 4 · Vista por ciudad                           | `P4-Computador`, `P4-Celular`                                                                                                      |
| 5 · Vista por curso y horario                  | `P5-Computador`, `P5-Celular`, `P5-Monitor`, `P5-SinSesion`, `P5-Celular-SinSesion`                                                |
| 6 · Sesión en vivo                             | `P6-Angosta`, `P6-Computador`, `P6-Celular`, `P6-Estados`                                                                          |
| 7 · Seguimiento posterior                      | `P7-Celular`, `P7-Celular-Detalle`, `P7-Computador`                                                                                |
| 8 · Ficha del participante                     | `P8-Computador`, `P8-Celular`, `P8-Celular-Mas`, `P8-MonitorSesion`, `P8-Direccion`                                                |
| 9 · Casos                                      | `P9-Computador`, `P9-Celular`                                                                                                      |
| 10 · Novedades                                 | `P10-Computador`, `P10-Celular`, `P10-Celular-Nueva`                                                                               |
| 11 · Retiros                                   | `P11-Computador`, `P11-Celular`                                                                                                    |
| 12 · Corte de inicio                           | `P12-Computador`, `P12-Confirmar`, `P12-Celular`                                                                                   |
| 13 · Eventos y visitas                         | `P13-Computador`, `P13-Celular`                                                                                                    |
| 14 · Cursos, horarios y sesiones               | `P14-Computador`, `P14-Crear`, `P14-Unir`, `P14-Mover`, `P14-Celular`                                                              |
| 15 · Proyecto final                            | `P15-Computador`, `P15-Registrar`, `P15-Celular`                                                                                   |
| 16 · Formularios                               | `P16-Computador`, `P16-Constructor`, `P16-Asignar`, `P16-Celular`, `P16-Celular-Previa`                                            |
| 17 · Integraciones                             | `P17-Computador`, `P17-NoEncontrados`, `P17-EmoFlow`, `P17-Celular`                                                                |
| 18 · Importar y exportar                       | `P18-Importar`, `P18-Confirmar`, `P18-Exportar`, `P18-Celular`                                                                     |
| 19 · Estadísticas                              | `P19-General`, `P19-Cursos`, `P19-Asistencia`, `P19-Comparar`, `P19-Celular`                                                       |
| 20 · Administración                            | `P20-Usuarios`, `P20-Cohortes`, `P20-CrearCohorte`, `P20-Programas`, `P20-Historial`, `P20-Catalogos`, `P20-Reglas`, `P20-Celular` |
| 21 · Comunicaciones                            | `P21-Envio`, `P21-Recordatorios`, `P21-Citar`, `P21-Celular`                                                                       |
| Avisos de la campana                           | `P22-Computador`, `P22-Celular`, `P22-Celular-Vacio`                                                                               |
| Llamados de atención (en la ficha, pantalla 8) | `P23-Computador`, `P23-Registrar`, `P23-Celular`                                                                                   |

En la interfaz se dice **Ciudad** y **Monitor de ciudad**; en el código y la base de datos sigue siendo `sede` y `monitor_sede`. El naranja `#FF9714` es solo para acciones.

Todos los datos de los prototipos son **ficticios** (revisados al agregar cada exportación):

- nombres genéricos;
- correos `@correo.com`;
- celulares con patrón de relleno (`+57 300 000 00XX`, `+593 99 000 00XX`, `+507 6000 00XX`, `+598 99 000 0XX`);
- documentos `10000000XX`;
- enlaces de ejemplo (`wa.me` con esos celulares, `drive.google.com/…` sin ruta real).

> **Regla para actualizar.** Los archivos pesan varios MB. Se reexportan desde el lienzo **solo al terminar cada tanda de pantallas aprobadas**, no por cada cambio, y **conservando exactamente estos mismos nombres**, para que el historial de git los trate como el mismo archivo y no crezca con copias. Están excluidos de Prettier y de ESLint, igual que `fuente/`: se guardan tal cual. La carpeta `fuente/` se reemplaza completa cada vez que se reexporta.

## Pantallas

Números de la lista de 21 pantallas de `docs/plan.md` (prompt 2) y de la hoja **Pantallas** de `docs/Especificacion_Plataforma_Seguimiento.xlsx`.

### Aprobadas en alta fidelidad (`3-alta-fidelidad.html`)

| #   | Pantalla                           | Versiones                                                                                                                        | Roles principales                          | Historias y requerimientos                              |
| --- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------- |
| 6   | Sesión en vivo                     | Ventana angosta, computador, celular, pasos y estados; claro y oscuro                                                            | Monitor de sesión                          | HU-25, HU-26, HU-27; RF-23, RF-24, RF-25; RNF-02        |
| 7   | Seguimiento posterior de la sesión | Celular, celular con la persona abierta, computador; claro y oscuro                                                              | Monitor de sede                            | HU-28, HU-29; RF-26, RF-27                              |
| 3   | Tabla general de seguimiento       | Computador y celular; claro y oscuro                                                                                             | Coordinador, admin. de programa, dirección | HU-07, HU-08, HU-09, HU-10; RF-16, RF-19 a RF-22, RF-56 |
| 5   | Vista por curso y horario          | Computador y celular; claro y oscuro                                                                                             | Monitores, coordinador                     | HU-31; RF-18                                            |
| 2   | Inicio por rol                     | Seis variantes: monitor de sesión, monitor de ciudad, coordinador, administrador, superadministrador y dirección; claro y oscuro | Todos                                      | HU-01; RF-11                                            |
| 4   | Vista por ciudad                   | Computador y celular; claro y oscuro                                                                                             | Monitor de ciudad, coordinador             | RF-17                                                   |
| 8   | Ficha del participante             | Computador, celular, menú Más, monitor de sesión y dirección; claro y oscuro                                                     | Todos, según su alcance                    | HU-11                                                   |
| 9   | Casos                              | Computador y celular; claro y oscuro                                                                                             | Coordinador, monitores                     | HU-19, HU-33, HU-34; RF-40 a RF-43                      |

### Aprobadas en alta fidelidad (solo en `fuente/`)

En computador y celular, en claro y oscuro. Los archivos de cada una están en la tabla de [Archivos fuente](#archivos-fuente-fuente).

| #   | Pantalla                                       | Historias y requerimientos                              |
| --- | ---------------------------------------------- | ------------------------------------------------------- |
| 1   | Inicio de sesión                               | HU-01 · RF-10                                           |
| 10  | Novedades                                      | HU-17, HU-35 · RF-32 a RF-34                            |
| 11  | Retiros                                        | HU-18 · RF-35, RF-37                                    |
| 12  | Corte de inicio                                | HU-32 · RF-36, RF-38                                    |
| 13  | Eventos y visitas                              | HU-36 · RF-29                                           |
| 14  | Cursos, horarios y sesiones                    | RF-13 a RF-15                                           |
| 15  | Proyecto final                                 | RF-53, RF-54 · regla R-04                               |
| 16  | Formularios                                    | HU-21, HU-22 · RF-50 a RF-52                            |
| 17  | Integraciones                                  | HU-12 a HU-15, HU-37 · RF-44 a RF-49                    |
| 18  | Importar y exportar                            | HU-04, HU-10 · RF-55, RF-56                             |
| 19  | Estadísticas                                   | HU-23, HU-24, HU-38 · RF-57 a RF-60                     |
| 20  | Administración                                 | HU-02, HU-03, HU-20 · RF-07, RF-08, RF-11, RF-12, RF-61 |
| 21  | Comunicaciones                                 | HU-40, HU-41 · RF-64 a RF-67                            |
| —   | Avisos de la campana                           | RF-62                                                   |
| —   | Llamados de atención (en la ficha, pantalla 8) | RF-39                                                   |

Las pantallas 2, 4, 8 y 9 se aprobaron el 24 de diciembre de 2026; la 1, las 10 a 21, los avisos y los llamados de atención, el 28 de diciembre de 2026. Con eso quedan aprobadas las 21.

**Por confirmar:** las láminas de avisos (`P22-…`) también muestran avisos de novedad resuelta y de respuesta a una novedad. No están en RF-62 ni en las reglas confirmadas: no se construyen hasta que se confirmen.

### Mapa, matriz y flujos (`1-mapa-y-flujos.html`)

| Página                               | Qué muestra                                                                                                                                                          | Pantallas               | Historias y requerimientos                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------- |
| Mapa de navegación por rol           | Pantalla de llegada y menú de cada rol; elementos comunes: buscador global, selector de programa y cohorte, quién está conectado, aviso de conexión, notificaciones. | 1–21                    | HU-01, HU-05, HU-07, HU-08, HU-09; RF-03, RF-21; RNF-11, RNF-20 |
| Acceso por pantalla y rol            | Matriz: para cada pantalla y rol, edita, ve o no aparece, con el alcance y el dispositivo principal. Los permisos se validan también en la base (RLS).               | 1–21                    | HU-01, HU-02; RF-11; RNF-04                                     |
| Flujo 1 · Sesión en vivo             | Elegir la sesión de hoy, abrir o unirse, ausentes arriba, contacto y comentario en vivo, cámaras "todos" y excepciones.                                              | 2, 6                    | HU-25, HU-26, HU-27; RF-23, RF-24, RF-25, RF-44                 |
| Flujo 2 · Después de la sesión       | Pendientes de hoy, ausencias por sesión con los comentarios en vivo, evidencias de la semana.                                                                        | 2, 7                    | HU-28, HU-29 (y HU-26); RF-26, RF-27                            |
| Flujo 3 · Casos                      | Candidatos automáticos, clasificar crítico o recuperable, caso manual, estados con responsable.                                                                      | 9 (y 8, desde la ficha) | HU-19, HU-33, HU-34; RF-40 a RF-43                              |
| Flujo 4 · Corte de inicio            | Quiénes no iniciaron, selección en bloque con exclusiones, confirmación con el impacto en las estadísticas.                                                          | 12 (y 19)               | HU-32, HU-38; RF-35, RF-36, RF-38                               |
| Flujo 5 · Novedad que cambia un dato | Novedad con el dato nuevo validado, bandeja del responsable, resolver y aplicar el cambio auditado.                                                                  | 8, 10                   | HU-17, HU-35; RF-32, RF-33, RF-34, RF-61                        |

## Decisiones confirmadas sobre los supuestos del diseño

Estas decisiones mandan sobre lo que muestren los prototipos y se aplican en las historias correspondientes.

1. **Acompañante de la sesión.** Al abrir una sesión en vivo, o al unirse a ella, el monitor queda registrado automáticamente como acompañante (`sesion_acompanantes`). Historias: HU-25, HU-31.
2. **La sesión no se cierra.** Ningún monitor la cierra: termina sola al acabar su horario, y después **se puede seguir editando** (contactos, comentarios, cámaras, correcciones). Las entradas tardías de Zoom que lleguen después de la hora de fin se siguen sumando a la asistencia. _Corrige la decisión anterior, según la cual cualquier acompañante podía cerrarla._ La alta fidelidad ya lo refleja ("Terminó sola al acabar el horario", "Corregir después de terminada"); el mapa y el flujo 1 de `1-mapa-y-flujos.html`, anteriores a la corrección, todavía muestran "Cerrar la sesión" y el estado "Cerrada": ahí gana esta decisión. Historias: HU-25, HU-28, HU-12.
3. **"Respondió" en el corte de inicio.** Significa que la persona contestó a un contacto registrado por un monitor o llenó al menos un formulario del programa. La regla es configurable. "Inició" reúne tres condiciones en el primer mes: asistió a la Bienvenida, avanzó en Q10 y respondió. Si falta una, es candidato a revocado y lo confirma el administrador del programa. Requerimiento RF-36, historia HU-32.
4. **Cambios de datos personales.** El monitor de sede no los edita directamente: los propone mediante una novedad, y quien la resuelve aplica el cambio. Requerimiento RF-34, historia HU-35.
5. **Evidencias.** Se registra un enlace de evidencia por cada sesión faltada en la semana. Requerimiento RF-27, historia HU-29.
6. **Candidatos a caso.** Se recalculan una vez al día y con cada sincronización de Q10. Requerimiento RF-40, historia HU-33.
7. **Datos que ve el monitor de sesión.** Ve el celular del participante, para contactarlo durante la sesión, pero ningún otro dato personal. Historias: HU-25, HU-26; también la matriz de acceso y la decisión 0004.
8. **Asistencia parcial.** Es estar conectado menos del mínimo de minutos por sesión, configurable en Administración. También exige enlace de evidencia.
9. **Claro y oscuro.** Cada pantalla se entrega en los dos modos; la app sigue el modo del sistema y cada persona lo cambia desde su menú (RNF-21).
10. **Semáforo.** Rojo, naranja suave y verde (crítico, en riesgo, al día), sin amarillo. Relleno sólido se pulsa; fondo suave con ícono y palabra es un estado. "En vivo" va con contorno naranja y un punto que late.
11. **Mover participantes y editar horarios.** Solo coordinador, administrador de programa y superadministrador; los monitores ven Cursos y horarios en solo lectura.
12. **Horario sin sesión hoy.** Se muestra la próxima sesión (día y hora), sin botón primario.
13. **Terminología.** "Ciudad", no "sede", en toda la interfaz. En Uruguay, Colonia (COL-UY) y Paysandú (PAY-UY) son ciudades separadas.
14. **Datos que ve dirección.** En la ficha (pantalla 8), dirección ve, en solo lectura, todos los datos personales: documento, correo, celulares y fecha de nacimiento. Los permisos se validan en la base (RLS y GRANT por columna) al construir HU-11.
15. **Retirados.** Cuentan en las estadísticas; los revocados no. Historias: HU-18, HU-23, HU-38; requerimiento RF-38.
16. **Aliados.** Una persona puede tener varios; la ficha los muestra todos.
17. **Avisos de la campana.** Novedades asignadas, casos nuevos, retiros por aprobar y sesiones próximas (el día anterior y 30 minutos antes). Requerimiento RF-62.
18. **Llamados de atención.** El monitor de ciudad registra un posible llamado; coordinación lo confirma o lo descarta. Los retiros y reintegros entran solos. El tipo "sí" se muestra como "Llamado de atención". Requerimiento RF-39.
