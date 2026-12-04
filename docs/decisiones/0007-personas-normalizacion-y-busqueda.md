# 0007. Personas, datos normalizados, alcance por inscripción y búsqueda

- **Estado:** aceptada
- **Fecha:** 2026-12-02
- **Historia o tarea:** HU-05

## Contexto

HU-05 pide buscar a alguien por documento, correo o celular "con o sin puntos, espacios o mayúsculas". Otros requerimientos relacionados:

- RF-02: impedir duplicados normalizando al guardar.
- RF-06: guardar el celular con el indicativo del país.
- RF-03: buscar desde cualquier vista.

El Google Sheets falla justamente en eso: sus cruces con VLOOKUP no encuentran un documento con puntos o un correo con mayúsculas (hoja Garantías, "Cruce confiable por documento").

Hasta HU-05 no existían `personas` ni `inscripciones`. El coordinador solo puede ver sus sedes (tabla de roles del plan), así que la búsqueda necesita saber en qué cohorte y sede está cada persona.

## Decisión

### Datos normalizados al guardar

La forma normalizada la produce el código, en `src/shared/validacion/` y `personas/domain/tipos-documento.ts`, portado de los proyectos hermanos. La base la exige con restricciones y un disparador:

| Dato      | Se guarda                                                                                                                                                                | Lo exige la base                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Documento | Según el formato del tipo: solo dígitos, letras y dígitos en mayúsculas, o la cédula de Panamá **con sus guiones** (`8-123-4567`), en mayúsculas, sin puntos ni espacios | `personas_documento_normalizado` y `privado.validar_persona()` (formato, longitud del tipo)                   |
| Correo    | En minúsculas y sin espacios                                                                                                                                             | `personas_correo_normalizado`                                                                                 |
| Celular   | E.164 (`+573001234567`), celular principal y alterno                                                                                                                     | `personas_celular_e164` y `privado.validar_persona()` (indicativo y longitud de un país de la tabla `paises`) |

- La cédula de Panamá conserva los guiones porque quitarlos puede juntar dos cédulas distintas (`8-12-3456` y `81-2-3456`).
- La columna generada `documento_busqueda` (solo letras y dígitos) permite encontrarla igual sin guiones.
- Los dígitos verificadores (cédula de Ecuador y de Uruguay) los valida el código al guardar (HU-04 y HU-06), no la base.
- En HU-05 la base solo pide documento, nombres y apellidos. Que el correo, el celular y los demás datos sean obligatorios lo decide el importador (HU-04), según la calidad del Excel real.

### Unicidad (RF-02)

- **Únicos:** tipo + número de documento (el tipo ya determina el país) y correo.
- **El celular no es único:** hermanos o familiares pueden compartirlo. Tiene un índice normal para la búsqueda, que puede devolver varias personas.
- **HU-04 debe avisar, sin bloquear,** cuando un celular ya esté registrado para otra persona, para que quien importa revise si es la misma persona con otro documento o un familiar.

### Alcance por inscripción

`inscripciones` (mínima en HU-05) une persona, cohorte, sede y grupo. La sede tiene que participar en la cohorte y el grupo ser de esa cohorte y sede. HU-04 le agrega aliado, ruta y monitor de sede.

| Rol                                  | Ve a las personas…                              |
| ------------------------------------ | ----------------------------------------------- |
| Superadministrador                   | Todas, también sin inscripción                  |
| Administrador de programa y consulta | Inscritas en cohortes de sus programas          |
| Coordinador y monitor de sede        | Inscritas en su cohorte y sede ("Ciudad")       |
| Monitor de sesión                    | Ninguna hasta que existan las sesiones (fase 3) |
| Sin rol o desactivado                | Ninguna                                         |

- Una persona se ve si se ve alguna de sus inscripciones. La política de `personas` consulta `inscripciones` y la de `inscripciones` aplica dentro.
- De una persona visible, cada rol ve solo las inscripciones de su alcance.
- Las funciones `privado.cohortes_con_acceso_por_programa()` y `privado.cohorte_sedes_con_acceso()` excluyen a los usuarios inactivos, igual que las de HU-02.
- En HU-05 la API **solo lee** `personas` e `inscripciones`. Crear y corregir llegan con HU-04 (importar) y HU-06 (corregir el documento, auditado). Ambas tablas ya conectan la auditoría.
- **Mínimo necesario por columnas:** de `personas`, la API solo lee las columnas que usa la búsqueda (documento, nombres, correo y celulares).
  - Fecha de nacimiento, género, situación escolar, grado e institución son datos de menores. No se leen por la API hasta la historia que los muestre, que concederá esas columnas justificándolo.
  - `buscar_personas` devuelve esas columnas vacías.

### Búsqueda

- Un solo campo, "Documento, correo o celular".
- Con `@`, el texto se busca como correo.
- Si no, se busca a la vez como documento (clave sin puntos ni espacios) y como celular. Sin indicativo, se prueban los países donde el número tiene la forma de un celular: 10 dígitos que empiezan por 3 solo pueden ser de Colombia y 8 que empiezan por 6, de Panamá.
- `public.buscar_personas` es `security invoker`, así RLS decide qué devuelve.
- Solo busca **coincidencias exactas**, con un máximo de 20 resultados y 5 celulares candidatos por búsqueda.
- **El control de acceso es el alcance (RLS), no la búsqueda.** Con su sesión, cada rol puede leer por la API las columnas permitidas de todas las personas de su alcance, porque son sus participantes: la tabla de seguimiento (HU-07) las lista y filtra.
  - Lo exacto y el máximo de 20 son propiedades del buscador, no una barrera contra quien llame a la API directamente.
  - Nadie lee personas fuera de su alcance.
- La búsqueda va por Server Action (POST), no por `?q=`, para que el documento, el correo o el celular no queden en la URL, el historial ni los registros del servidor.
- Sin resultados, el mensaje no revela si la persona existe fuera del alcance de quien busca.
- En pantalla, la sede se llama **Ciudad**.

## Alternativas consideradas

- **Normalizar en la base con disparadores:** duplica la lógica del celular (países, primer dígito móvil, 0 inicial). Se normaliza en el código y la base solo rechaza lo que no está normalizado.
- **Celular único (como decía RF-02):** bloquearía a hermanos que comparten celular. Se avisa en la importación.
- **Quitar los guiones de la cédula de Panamá:** puede juntar dos cédulas distintas. La clave de búsqueda los ignora solo para buscar.
- **Búsqueda parcial o por nombre en el buscador:** no la pide HU-05. Queda para los filtros de la tabla de seguimiento (HU-07), dentro del alcance de cada rol.
- **Búsqueda solo con una función `security definer`, sin lectura directa de la tabla:** impediría listar a los participantes del propio alcance, que la tabla de seguimiento (HU-07) necesita. El riesgo real era leer más columnas de las necesarias, y eso se resolvió con permisos por columna.

## Consecuencias

- HU-04 importa personas e inscripciones con estas reglas, avisa de los celulares compartidos y decide qué datos son obligatorios.
- HU-06 corrige el documento sin cambiar el `id` de la persona: el historial cuelga del `id`.
- Cuando existan las sesiones (fase 3), el monitor de sesión verá a los participantes de la sesión que abra.
- La tabla de seguimiento (pantalla 3) reutiliza la misma búsqueda.
