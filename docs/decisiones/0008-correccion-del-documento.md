# 0008. Corrección del documento de una persona

- **Estado:** aceptada
- **Fecha:** 2026-12-03
- **Historia o tarea:** HU-06

## Contexto

HU-06: "Como coordinador, quiero corregir el documento de una persona, para que su historial siga completo". Criterio: el historial queda igual y el cambio queda auditado. Requerimientos relacionados:

- RF-05: corregir el documento (por ejemplo, de tarjeta de identidad a cédula) sin perder el historial.
- RF-02: impedir duplicados.
- RF-61: guardar quién, qué, cuándo, valor anterior y nuevo.

En el Google Sheets, cambiar el documento rompe los cruces: el documento es la llave de los VLOOKUP. En la plataforma, todo cuelga del `id` de la persona (decisión 0007), no del documento.

La especificación tenía abierta la pregunta "¿El monitor de sede debe poder editar datos personales o solo proponer el cambio mediante una novedad?". Respuesta: no edita datos personales directamente; lo propondrá con una novedad (fase 5).

## Decisión

### Qué se corrige y cómo

- Solo el **tipo y el número** del documento, con `public.corregir_documento(persona, tipo, número, motivo)`.
- La persona **conserva su `id`**: inscripciones, auditoría y todo lo que se agregue después siguen conectados.
- El número se normaliza y se valida en el código según el tipo elegido (`personas/domain/correccion-documento.ts`, con los validadores portados en HU-05), y la base vuelve a exigir el formato (`privado.validar_persona`).
- Se puede elegir **cualquier tipo activo, de cualquier país**: el error también puede estar en el país.

### Motivo y auditoría

- El **motivo es obligatorio** (10 a 500 caracteres). Llega a la auditoría por la variable de transacción `plataforma.motivo`, como en `reabrir_cohorte` (decisión 0005).
- El disparador `privado.validar_correccion_documento` rechaza cualquier cambio del documento que no venga de `corregir_documento` (la señal `plataforma.correccion_documento`) con su motivo. Así, ni un cambio directo por la API ni otra función que ponga un motivo cambian el documento.
- La auditoría existente (`privado.registrar_auditoria`) guarda el tipo, el número y la clave de búsqueda anteriores y nuevos, quién lo hizo y el motivo.
- Por ahora solo el superadministrador lee la auditoría. El coordinador verá el cambio en la ficha del participante (HU-11, fase 3).

### Posible duplicado

- Si el número ya pertenece a **otra persona del mismo país**, con cualquier tipo, no se guarda y se avisa que puede ser un duplicado. En Colombia la tarjeta de identidad y la cédula comparten el número (NUIP), así que la misma persona puede estar registrada dos veces con tipos distintos.
- Pasar de tarjeta de identidad a cédula **con el mismo número en la misma persona** (el caso más común, al cumplir 18 años) se guarda sin aviso.
- La comparación es por el número guardado, no por la clave de búsqueda: en la cédula de Panamá, dos números que solo difieren en los guiones son cédulas distintas.
- El duplicado se busca en todas las personas, también fuera del alcance de quien corrige. El aviso no dice quién es la otra persona.
- `corregir_documento` devuelve `posible_duplicado` en vez de lanzar un error, para que el intento rechazado quede en la auditoría (`correccion_rechazada`: quién, a qué persona, cuándo y el motivo, sin el número probado).
- Dos correcciones en paralelo al mismo número se esperan una a la otra (bloqueo por país y número), así no dejan un duplicado.
- La unión de duplicados queda para más adelante.

### Riesgo aceptado: el aviso dice si un número existe

El aviso de duplicado responde si un número de documento ya está registrado en el país, aunque la otra persona esté fuera del alcance de quien corrige. Es lo que pide la historia (no guardar un duplicado y avisar). Para que no sirva para recorrer la base:

- Solo puede intentarlo quien corrige a una persona de su alcance (superadministrador, administrador de programa o coordinador).
- Cada intento rechazado queda en la auditoría, sin el número.
- Con 5 intentos rechazados en una hora, la sesión no corrige más documentos hasta que pase la hora. Las correcciones de una misma sesión van en fila (un bloqueo por usuario), así varias en paralelo no saltan el límite.
- El aviso no revela nombre, correo ni ningún otro dato de la otra persona.
- Lo contrario (saber que un número **no** existe) no tiene límite, porque ese intento sí se guarda: cambia el documento de una persona real y queda en la auditoría con el valor anterior y el nuevo. Se acepta: es visible y deja rastro de quién lo hizo.
- Cuando la ficha (HU-11) muestre el historial, no debe mostrar los `correccion_rechazada` a quien no sea superadministrador: el motivo es texto libre y podría contener el número probado.

### Quién corrige

| Rol                       | Corrige a…                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------- |
| Superadministrador        | Cualquier persona, también sin inscripción                                          |
| Administrador de programa | Personas inscritas en cohortes de su programa                                       |
| Coordinador               | Personas con una inscripción vigente (seleccionada o activa) en su cohorte y Ciudad |
| Consulta                  | Nadie                                                                               |
| Monitor de sede           | Nadie: propondrá el cambio con una novedad (fase 5)                                 |
| Monitor de sesión         | Nadie                                                                               |

- Lo decide RLS: `grant update` solo de `tipo_documento_id` y `numero_documento`, y la política "personas: corregir el documento en su alcance".
- Las funciones de apoyo nuevas `privado.cohortes_que_administra()` y `privado.cohorte_sedes_que_coordina()` toman solo los roles que corrigen. Las de HU-05 también incluyen a consulta y al monitor de sede, que ven personas pero no corrigen. Excluyen a los usuarios inactivos y los roles retirados.
- Si una persona tiene inscripciones en dos Ciudades, la puede corregir el coordinador de cualquiera de ellas: es una sola persona.
- Una persona que no existe y una que no se puede corregir reciben la misma respuesta.

### Cohortes cerradas

El documento se corrige aunque la cohorte esté cerrada: es un dato de identidad, no de la estructura (decisión 0005).

## Alternativas consideradas

- **Crear una persona nueva con el documento correcto:** rompe el historial, que es justo lo que HU-06 quiere evitar.
- **Función `security definer` sin permiso de escritura en la tabla:** duplicaría en la función las reglas de alcance que ya están en RLS y se prueban por rol.
- **Avisar del duplicado sin bloquear:** el usuario pidió no guardar. Guardar dejaría dos personas con el mismo número y partiría su historial.
- **Duplicado solo con el mismo tipo (la restricción única):** no detecta la misma persona registrada con tarjeta de identidad y con cédula.

## Consecuencias

- Las correcciones quedan trazables con motivo y autor.
- HU-04 (importar) debe decidir qué hacer si llega una persona con un número que ya existe con otro tipo del mismo país: la corrección no cubre las altas.
- La ficha del participante (HU-11) mostrará el historial de correcciones a quien pueda ver a la persona.
- Cuando existan las novedades (fase 5), el monitor de sede propondrá la corrección y un coordinador la aplicará con este mismo caso de uso.
