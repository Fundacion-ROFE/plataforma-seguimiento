# 0005. Estructura por cohortes, cierre y reapertura, y auditoría genérica

- **Estado:** aceptada
- **Fecha:** 2026-11-30
- **Historia o tarea:** HU-03

## Contexto

HU-03 pide que el administrador de programa cree una cohorte con sus ciudades y sedes "para empezar un año nuevo sin tocar los anteriores". Su criterio: las cohortes anteriores siguen intactas y consultables. RF-07 y RF-08 piden programas, cohortes por año, países, sedes y grupos. RF-61 y RNF-09 piden un historial de cambios que no se pueda editar ni borrar. HU-03 es la primera historia con tablas editables, así que la auditoría nace aquí y no en HU-02.

## Decisión

### Modelo

| Tabla             | Qué guarda                                                                                                                      | Cómo se crea y edita                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `paises`          | Código ISO, nombre, indicativo y dígitos del celular                                                                            | Datos iniciales en la migración                                             |
| `tipos_documento` | Tipos oficiales por país, con formato, mínimo y máximo                                                                          | Datos iniciales tomados de convocatoria-jc; los validadores llegan en HU-05 |
| `programas`       | Jóvenes creaTIvos (`JC`) y JC ON (`JC-ON`)                                                                                      | Datos iniciales; el superadministrador crea y edita                         |
| `sedes`           | Las 10 sedes: `BOG`, `BAQ`, `CTG`, `MED`, `CAL`, `GYL`, `QTO`, `COL-UY` (Colonia), `PAY-UY` (Paysandú) y `PAN`                  | Datos iniciales; el superadministrador crea y edita                         |
| `aliados`         | Visa, PriceSmart, Empower, DPS                                                                                                  | Datos iniciales; el superadministrador crea y edita                         |
| `cohortes`        | Programa y año (únicos juntos), fechas, corte de inicio y estado (`planeada`, `en_curso`, `cerrada`)                            | El superadministrador o el administrador del programa                       |
| `cohorte_sedes`   | Qué sedes participan en cada cohorte                                                                                            | El superadministrador o el administrador del programa                       |
| `grupos`          | Grupos por cohorte y sede, con código `SEDE-NN` (por ejemplo `BOG-01`, `COL-UY-02`). La sede tiene que participar en la cohorte | El superadministrador o el administrador del programa                       |

- **El año nuevo es una cohorte nueva.** Todo lo que es propio de un año cuelga de su cohorte. Por eso crear la 2027 no toca ninguna fila de la 2026: no hay datos compartidos que se reescriban (RNF-16).
- **Alcance de los roles.** `roles_asignados` recibe las llaves foráneas a `programas`, `cohortes` y `sedes`, que quedaron pendientes desde HU-01. Las reglas sobre qué alcance exige cada rol llegan en HU-02.
- **Desactivar no rompe lo que existe.** Un programa o una sede desactivados no se usan al crear una cohorte ni al agregar sedes a una cohorte; las cohortes que ya los usan siguen igual (también sus grupos). Lo exigen los disparadores de la base y lo explican los casos de uso.
- **Nadie borra.** Lo que sobra se desactiva (`activo`) o se cierra (`estado`). El programa y el año de una cohorte, y la cohorte, la sede y el código de un grupo, no cambian después de creados.

### Permisos

| Quién                                | Qué puede hacer                                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Cualquier usuario con un rol vigente | Leer toda la estructura, que no tiene datos personales. Un usuario sin rol no ve nada (criterio de HU-01)                                       |
| Superadministrador                   | Escribir programas, sedes y aliados, y cualquier cohorte                                                                                        |
| Administrador de programa            | Crear y editar las cohortes de sus programas, con sus sedes y grupos (`privado.programas_administrados()` y `privado.cohortes_administradas()`) |
| Países y tipos de documento          | Solo se cambian con migraciones                                                                                                                 |

### Ciclo de una cohorte, cierre y reapertura

- **Ciclo:** `planeada` → `en_curso` → `cerrada`. Una cohorte no se crea cerrada ni se salta estados.
- **El cierre bloquea solo la estructura.** En una cohorte cerrada no cambian la cohorte (fechas y estado), sus sedes ni sus grupos. Lo hacen cumplir disparadores en la base, para cualquier rol. Los disparadores leen la cohorte con `for share`, así que un cierre y un cambio de su estructura en paralelo no se cruzan: uno espera al otro.
- **El cierre no se extiende a los datos de seguimiento de los participantes.** Asistencia, comentarios, casos, novedades, estados de inscripción y demás no quedan bloqueados por el cierre. **Cada historia futura decide qué se puede editar después del cierre** y lo deja escrito en sus criterios. Por ejemplo, la sesión en vivo ya admite correcciones después de terminada.
- **Reapertura.** Solo el superadministrador puede pasar una cohorte de `cerrada` a `en_curso`, y siempre con un motivo de 10 a 500 caracteres.
  - Se hace con la función `public.reabrir_cohorte(cohorte, motivo)`, que corre con la sesión de quien la llama.
  - La función deja el motivo en la variable de transacción `plataforma.motivo`, y el disparador de auditoría lo guarda junto al cambio de estado.
  - Para el administrador de programa, la base lo rechaza (55000).
- **Crear una cohorte con sus sedes** es una sola transacción, con la función `public.crear_cohorte`, que también corre con la sesión de quien la llama y por tanto bajo RLS.

### Auditoría genérica (RF-61, RNF-09)

- **Qué guarda.** La tabla `public.auditoria` guarda tabla, registro, acción (`insercion` o `actualizacion`), usuario (`auth.uid()`), motivo, antes, después y fecha.
- **Quién la escribe.** Solo la función disparadora `privado.registrar_auditoria()`, de tipo `security definer`. En una inserción guarda la fila completa; en una actualización, **solo los campos que cambiaron**, como hacía `logChanges` de validation-jc.
- **Inmutable.** Nadie tiene `insert`, `update` ni `delete` sobre ella. Además, unos disparadores rechazan modificarla, borrarla o vaciarla, incluso para `postgres`. Solo la lee el superadministrador.
- **Qué tablas audita.** Todas las de estructura. Las tablas editables de historias futuras se conectan al mismo disparador (regla en `CLAUDE.md`). En HU-02 se conectarán usuarios y roles.
- **Cambios sin usuario.** Lo que escriben las migraciones, la semilla o `service_role` queda con usuario vacío. Por eso todo cambio hecho por una persona se hace con su sesión, nunca con la clave secreta.

## Alternativas consideradas

- **Copiar la cohorte anterior al crear la nueva:** duplicaría datos y mezclaría años. Una cohorte nueva arranca limpia y elige sus sedes.
- **Bloquear todo lo de una cohorte cerrada, incluidos los datos de participantes:** impediría correcciones legítimas, como evidencias tardías o la asistencia corregida. Cada historia decide.
- **Reapertura sin motivo, o también por el administrador de programa:** perdería la trazabilidad de una acción excepcional.
- **Una tabla de historial por tabla:** más tablas y más código para el mismo fin. Una tabla genérica con JSONB basta para "quién, qué, cuándo, antes y después".

## Consecuencias

- **Cohorte cerrada:** se consulta igual que siempre, pero su estructura solo cambia si el superadministrador la reabre, y la reapertura queda en el historial con su motivo.
- **Historias futuras:** cada una debe decir qué se puede editar en una cohorte cerrada y conectar sus tablas editables al disparador de auditoría.
- **Tamaño de la auditoría:** crece con cada cambio. Para el volumen esperado (unas 700 personas por cohorte) basta con sus índices. Si hiciera falta, se archivará por año más adelante.
