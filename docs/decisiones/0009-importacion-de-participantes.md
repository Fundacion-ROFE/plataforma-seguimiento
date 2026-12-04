# 0009. Importación de participantes con vista previa

- **Estado:** aceptada
- **Fecha:** 2026-12-04
- **Historia o tarea:** HU-04

## Contexto

HU-04: "Como administrador, quiero importar el Excel de participantes con vista previa, para cargar una cohorte completa". Criterio: muestra filas válidas, duplicadas y con error antes de guardar; nada se guarda sin confirmar. Requerimientos relacionados:

- RF-01: tipos de documento de cada país.
- RF-02: documento y correo únicos.
- RF-06: celular con indicativo.
- RF-09: inscripción con su Ciudad y grupo.
- RF-61: auditoría.

El formato es la hoja "Plantilla importación" de `docs/Especificacion_Plataforma_Seguimiento.xlsx`. La columna "Ciudad" es la tabla `sedes`.

Además hay que cargar los participantes del 2026 desde la copia exportada del Google Sheets. Esa hoja ("Seguimiento") tiene otro formato y no trae ruta ni monitor de ciudad.

## Decisión

### Inscripción completa

`inscripciones` suma cuatro columnas:

- `aliado_id`: debe estar activo al asignarlo.
- `ruta`: `basica`, `avanzada` o `sin_ruta`.
- `monitor_sede_id`: debe ser un monitor de sede vigente de esa cohorte y Ciudad.
- `importacion_id`.

En la base, ruta y monitor **pueden quedar vacíos** para asignarlos después (carga del 2026). La pantalla de importación los exige, como la plantilla.

### Vista previa y confirmación

1. **Vista previa.** El servidor lee el Excel. El dominio valida y normaliza cada fila contra los catálogos de la cohorte (`contexto_importacion`), y `verificar_importacion` dice qué ya existe. Este paso no guarda nada. Cada fila queda en uno de tres estados:
   - **Válida.** Puede traer avisos que no bloquean.
   - **Duplicada.** Repite un documento o un correo dentro del archivo, la persona ya está inscrita en la cohorte, o el número o el correo ya son de otra persona.
   - **Con error.** Le falta un dato o tiene un dato inválido.
2. **Confirmar.** El navegador vuelve a mandar el mismo archivo. El servidor rehace la vista previa y compara su huella (SHA-256 del archivo y del estado de cada fila) con la que vio la persona.
   - Si no coinciden (otro archivo, u otra persona importó entretanto), no guarda y muestra la vista previa nueva.
   - Si coinciden, `importar_participantes` guarda **solo las filas válidas, todo o nada**: una sola transacción. Si una fila falla, nada queda guardado, ni siquiera la traza.

El navegador nunca manda filas ya validadas: el servidor no confía en lo que recibe.

### Reglas de cada fila

- **Una importación es de una sola cohorte**, elegida en la pantalla. Una fila de otro programa o año es un error.
- **Grupo y Ciudad.** El grupo debe existir en esa Ciudad de la cohorte; si no existe, se crea primero en Estructura. La Ciudad se busca por nombre o código dentro del país de la fila.
- **Tipo de documento.** Se acepta por código (`CC`) o por nombre.
- **Correo.** La sugerencia de dominio (`gmial.com` → `gmail.com`) es un aviso: no se corrige sola.
- **Celular.** Se interpreta con el país de la fila. Un celular que ya tiene otra persona solo se avisa (decisión 0007).
- **Persona que ya existe** (mismo tipo y número): se reutiliza y se crea solo su inscripción. No se sobrescriben sus datos.
  - **En el alcance** de quien importa (superadministrador, o persona con una inscripción en una cohorte del programa que administra): se avisa qué campos del Excel difieren.
  - **Fuera del alcance** (de otro programa): la base no dice en qué difieren sus datos. Solo se reutiliza si nombres, apellidos y fecha de nacimiento coinciden con el Excel (sin fecha, en el Excel o en la persona, no coincide); si no, la fila es duplicada y se remite al superadministrador. Así importar no sirve para traer a cualquier persona al programa propio.
- **Documento.** Se quita el «.0» que Excel agrega a un número escrito como texto (con un aviso) y se rechazan los decimales. La cédula de Panamá se guarda sin ceros a la izquierda en el tomo y el asiento (`8-0123-004567` es `8-123-4567`).
- **Correo con espacios** dentro o con un punto al inicio o al final de la parte local: es un error, no se corrige solo.
- **Máximo 5.000 filas y 5 MB.** El límite de las Server Actions queda en 6 MB (`next.config.ts`). La pantalla no lee el libro con ExcelJS, que arma el modelo completo y recorre celda por celda columnas, combinaciones, validaciones, nombres definidos y filas vacías (un archivo de pocos KB podía pedirle miles de millones de objetos). `src/shared/excel/lector-hoja.ts` lee en flujo, con saxes, solo el libro, los textos compartidos y la hoja de la plantilla, guarda solo las celdas que existen y exige filas en orden, sin repetir, de la 1 a la 1.048.576, y columnas hasta la XFD. Vuelve a contar filas, celdas y textos compartidos contra los mismos topes, guarda solo las primeras 64 columnas y acota cada texto a 2.000 caracteres y el total guardado a 10 millones: un texto largo referido por miles de celdas no se multiplica. Antes, `src/shared/excel/zip-seguro.ts` (`abrirXlsx`) revisa el ZIP sin descomprimirlo entero: como máximo 20 MB descomprimidos, 1.000 entradas, 20.000 filas, 200.000 celdas, 200.000 textos compartidos y estilos, y 500.000 celdas en los rangos que ExcelJS recorre celda por celda (combinaciones, validaciones de datos y nombres definidos), contados en todas las entradas sin mirar su nombre. Exige un ZIP simple que JSZip (el que usa ExcelJS) lea igual: un solo disco, sin ZIP64, sin bytes antes del ZIP, sin entradas fuera de las declaradas y con el mismo nombre en el encabezado local y en el directorio central. En el peor caso aceptado (unas 200.000 celdas de texto distintas), la lectura usa unos 80 MB de memoria y tarda alrededor de 1,4 s. El script del 2026 sigue usando ExcelJS después de `comprobarXlsx`: solo lee la copia exportada, en el equipo de quien administra. El lector recorre solo las filas que existen.
- **Columnas "Usuario Q10" y "Contraseña Q10".** Se reconocen solo para avisar que se ignoran: el lector nunca copia sus valores ni los guarda en la base ni en los registros (sí están en memoria mientras dura la lectura, como todo el archivo). Las credenciales cifradas llegan con su propia historia.
- **Fila de ejemplo.** La fila de ejemplo ficticia de la plantilla se ignora con un aviso.

### Duplicado de documento en toda alta (pendiente #1 de HU-06)

El disparador `privado.validar_documento_unico` corre antes de insertar o de cambiar el documento en `personas`. Aplica la regla de la decisión 0008: un número no se repite entre personas del mismo país, con cualquier tipo, y un candado por país y número evita que dos altas en paralelo dejen un duplicado. Rige en la importación, en la corrección y en lo que se cargue con la clave secreta o como `postgres`. `validar_correccion_documento` conserva solo lo suyo: el motivo, la señal y el tipo activo.

### Quién importa

Importan el superadministrador y el administrador del programa de la cohorte. Las funciones (`security definer`) lo comprueban con `privado.puede_importar`. Además:

- **Límite de uso.** `verificar_importacion` e `importar_participantes` dicen si un documento, correo o celular ya existe. Para que no sirvan para recorrer documentos ajenos, cada persona revisa como máximo 50.000 filas por hora (una importación de 5.000 filas usa 15.000: vista previa, confirmación y guardado). Cada uso queda en la auditoría (`uso_importacion`) con la cohorte y el número de filas, sin datos de las filas.
- **Forma del lote.** Antes de registrar el uso, la base rechaza un lote vacío, una fila sin número (entero, sin repetir) y un lote que repite documento (mismo número en el mismo país) o correo. Así toda fila que falle tiene su número y el error vuelve como `{error, fila}` sin deshacer el registro de uso.
- **Errores sin detalle.** Si una fila falla, `importar_participantes` no guarda nada y devuelve solo el código y la fila (`{error, fila}`), sin el mensaje de Postgres, que trae valores de la fila.
- **Cohorte cerrada en paralelo.** La importación lee la cohorte con `for share`: no se puede cerrar mientras guarda.

- `cohortes_para_importar` lista solo las cohortes no cerradas en las que la sesión puede importar.
- Una cohorte cerrada no recibe participantes.
- `importaciones` deja la traza de cada carga (cohorte, quién, cuándo y cuántas, sin datos personales). Solo se lee, con RLS, y se escribe solo por la función.

Personas e inscripciones se crean con la sesión de quien importa. La auditoría las registra con el motivo "Importación de participantes (id)".

### Exportación de la vista previa

La vista previa se puede descargar en `.xlsx` (`src/shared/excel/exportar.ts`). Cada texto pasa por `sinFormula`, para que un nombre que empiece con `=` no se ejecute al abrir el archivo.

### Carga del 2026

`scripts/importar-2026.ts` es el único código que entiende la hoja "Seguimiento" (`scripts/importar-2026/formato-seguimiento.ts`). Convierte cada fila a la forma de la plantilla y la valida con las mismas reglas, salvo ruta y monitor, que quedan vacíos con un aviso por fila:

- **Correo.** Usa el primer "E-mail".
- **Tipo de documento.** "Tipo ID" se busca por nombre.
- **Números de Excel.** Pasan a texto sin ".0". Si el tipo tiene longitud fija, se recuperan los ceros que Excel quitó.
- **Situación escolar.** Sale de "Grado", que mezcla el grado con "Ya soy bachiller".
- **País.** Se deduce de la Ciudad.
- **Q10.** Descarta "Usuario" y "Credencial" sin leerlos.

El script cumple estas reglas de seguridad:

- Corre **solo contra Supabase local**: toma la conexión de `supabase status` y se niega si no es localhost.
- Usa la sesión de un superadministrador local, así que la auditoría sabe quién fue.
- Imprime solo conteos, números de fila y mensajes sin datos personales.
- Por defecto simula; `--aplicar` guarda las filas válidas, todo o nada.

## Consecuencias

- **Lo que se gana:**
  - La pantalla y el script comparten las reglas de validación, y la base las vuelve a exigir.
  - Nada se guarda sin una vista previa confirmada, y no se guarda dos veces.
  - Las altas de personas no pueden dejar un documento repetido entre tipos del mismo país.
- **Lo que se acepta:**
  - `verificar_importacion` dice, para un documento, correo o celular, si ya existe en la plataforma (sí o no), aunque la persona esté fuera del programa de quien importa; de esa persona, solo si nombres, apellidos y fecha de nacimiento coinciden. Lo usa solo quien administra un programa, con el límite de uso, nunca devuelve los datos de esa persona, y es lo mínimo para no crear duplicados (pendiente de HU-04 en `docs/pendientes-seguridad.md`).
  - Validar 5.000 filas en el servidor toma unos segundos.
- **Pendiente:**
  - Las credenciales de Q10 (cifradas, con registro de cada consulta, RF-63).
  - La pantalla 18 de los prototipos (importar y exportar) en su tanda de diseño.
- **Cómo revertirla:** con una migración que quite las columnas nuevas de `inscripciones`, la tabla `importaciones` y sus funciones. `validar_documento_unico` debe quedarse.
