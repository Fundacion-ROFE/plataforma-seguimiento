# Plataforma de Seguimiento JC · Estado del proyecto

Actualizado: 24 de diciembre de 2026 · Responsable: Cristian Bedoya (Fundación ROFÉ)

Este archivo es la foto actual del proyecto: qué está hecho, qué decisiones se tomaron y qué sigue. Sirve para retomar en cualquier PC, cuenta o conversación sin depender de chats anteriores. El porqué de cada decisión está en `docs/contexto-del-proyecto.md`. El detalle está en `docs/plan.md` (plan completo), `docs/Especificacion_Plataforma_Seguimiento.xlsx` (diccionario de datos, catálogos, reglas, pantallas), `docs/decisiones/` y `docs/prototipos/`.

**Para Claude Code:** lee este archivo al empezar cada sesión, junto con `CLAUDE.md`. Si algo de aquí contradice al código o a `docs/decisiones/`, manda el código y las decisiones: avísale a Cristian y corrige este archivo. Al terminar cada historia (antes de abrir el PR), actualiza las secciones 3, 5 y 9 y la fecha de arriba en el mismo PR.

---

## 1. Qué es

Plataforma web en tiempo real que reemplaza el Google Sheets de seguimiento de monitorías de **Jóvenes creaTIvos** y **Jóvenes creaTIvos ON** (egresados). Lo que registra un monitor lo ven al instante coordinadores y compañeros. Cada persona tiene un solo registro (documento como identificador universal) y todo su historial se conecta a ella.

Fuera de alcance por ahora: la app de convocatoria y la de proyectos finales siguen separadas; la de validación sigue igual.

## 2. Cómo se trabaja

- **Claude (chat/proyecto)**: planeación, requisitos, historias, revisión de cada PR, decisiones y prompts para Claude Code.
- **Claude Design**: prototipos (lienzo con mapa/flujos, sistema de diseño y alta fidelidad).
- **Claude Code**: desarrolla en el repositorio, una historia por rama y por PR.
- Pendiente de decidir: si Codex desarrolla y Claude solo revisa (se pospuso).
- Una etapa a la vez; cada entregable lo aprueba Cristian antes de seguir. El push y los merges los hace Cristian.

## 3. Repositorio y entornos

| Qué                           | Dónde                                                                                                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repositorio                   | https://github.com/Fundacion-ROFE/plataforma-seguimiento (público)                                                                                                                                                  |
| Carpeta local                 | `C:\ROFÉ\PÁGINAS\plataforma-seguimiento`                                                                                                                                                                            |
| Rama principal                | `main`, protegida; checks obligatorios: `calidad`, `base-datos`, `validar-commits`                                                                                                                                  |
| Último commit en main         | "Historia/hu 04 importar participantes (#14)" · 473e55d · check verde                                                                                                                                               |
| Supabase local                | Docker · `npm run db:iniciar`                                                                                                                                                                                       |
| Supabase nube (pruebas)       | Proyecto "Plataforma seguimiento JC", organización "Fundación ROFÉ (FREE)", región East US. Data API activa, auto-grant desactivado, RLS automático activo (verificado 28-nov-2026). **Aún no vinculado a la app.** |
| Autor de git (solo este repo) | `Cristian Bedoya <82844956+Cristian10-24@users.noreply.github.com>`                                                                                                                                                 |

Documentos dentro del repo: `CLAUDE.md` (reglas que Claude Code lee en cada sesión), `docs/plan.md`, `docs/decisiones/0001…0009`, `docs/pendientes-seguridad.md`, `docs/reutilizacion.md`, `docs/prototipos/` (exportaciones para ver en el navegador) y `docs/prototipos/fuente/` (archivos fuente del lienzo de Claude Design; ver `docs/prototipos/README.md`).

## 4. Stack y arquitectura

- Next.js 16.4 (App Router), React 19.3, TypeScript estricto, Tailwind 4, Zod.
- Supabase: PostgreSQL, Auth, Realtime, RLS.
- Calidad: ESLint + eslint-plugin-boundaries (límites entre módulos), Prettier, Vitest, pgTAP, husky + commitlint (Conventional Commits), GitHub Actions, Dependabot semanal (sin versiones mayores de typescript, eslint ni @types/node; Node 22).
- **Monolito modular**: `src/modules/<modulo>/{domain,application,infrastructure,ui,index.ts}`. 16 módulos: personas, estructura, acceso, cursos, seguimiento, asistencia, comentarios, novedades, estados, casos, eventos, integraciones, formularios, proyecto-final, reportes, comunicaciones (+ ejemplo).
- Reglas de base de datos: `revoke all` y GRANT por columna explícitos; políticas con el patrón `(select privado.fn())`; funciones `security definer` con `search_path` fijo en el esquema `privado`; auditoría solo de inserción.
- Seguridad web: CSP con nonce (cacheComponents desactivado); límite de intentos de ingreso (HMAC, agrupación /64 en IPv6, `IP_CABECERA_CLIENTE` obligatoria en producción).

## 5. Avance por fases

El plan tiene 10 fases (ver `docs/plan.md`, sección "Plan por fases"; la F9 es Comunicaciones: correos, recordatorios, citaciones).

| Fase                                                        | Estado                                                                                                                                                                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0 · Preparación (repo, CLAUDE.md, CI, Supabase)             | ✅ Terminada                                                                                                                                                                                                                               |
| 1 · Prototipos (Claude Design)                              | 🟡 En curso: mapa, matriz de acceso, 5 flujos, sistema de diseño (con modo oscuro) y pantallas 2–9 en claro y oscuro. Las pantallas 2 a 9 están **aprobadas** (2, 4, 8 y 9, el 24-dic-2026). La pantalla 1 (ingreso) no está en el lienzo. |
| 2 · Núcleo del backend                                      | ✅ Terminada. Orden: HU-01, HU-03, HU-02, HU-05, HU-06, HU-04 (todas unidas; HU-04 = PR #14)                                                                                                                                               |
| 3 · Primer resultado usable (reemplaza la tabla del Sheets) | ⏳ Siguiente                                                                                                                                                                                                                               |
| 4–9                                                         | ⏳ Pendientes                                                                                                                                                                                                                              |

## 6. Decisiones de negocio ya tomadas

- **Terminología**: en interfaces y diseños siempre **"Ciudad"** y **"Monitor de ciudad"**. Internamente el código y la base de datos conservan `sedes` y `monitor_sede`; **no renombrar** la base de datos ni el código.
- Uruguay: Colonia y Paysandú son ciudades separadas, códigos **COL-UY** y **PAY-UY**.
- **Identificación**: documento y correo únicos. Celular **no** único (solo aviso). Cambio de TI a CC con el mismo número = misma persona, sin aviso.
- **Revocado**: quien no asistió a la Bienvenida, o no avanzó en Q10, o no respondió (al contacto del monitor o a algún formulario) durante el primer mes.
- **Casos**: críticos y recuperables; se marca caso con 14 días sin avance ni asistencia.
- **Evidencia**: por semana, por cada clase faltada (también en asistencia parcial).
- **Credenciales Q10**: guardadas cifradas en la app, con registro de quién las consulta.
- **EmoFlow**: visible para todos los roles, solo fecha / último registro.
- **Monitor de sesión**: sin asignación fija ni horario; ve solo el celular del participante. Las sesiones en vivo **no se finalizan manualmente**.
- **El monitor de ciudad no edita datos personales**: los propone con una novedad y quien la resuelve aplica el cambio (decisión 0008).
- **Dirección** ve todos los datos personales en la ficha, en solo lectura: documento, correo, celulares y fecha de nacimiento.

## 7. Reglas de diseño (Claude Design)

- Naranja Jóvenes creaTIvos **#FF9714** para botones y acciones (sólido = pulsable). Azul de marca para gráficas: **#00105E**.
- Texto neutro: negro en modo claro, blanco en oscuro. **Nada de texto azul.**
- **Modo oscuro negro real** (como la plataforma de proyectos finales), no azul marino.
- Semáforo **rojo / naranja / verde**, sin amarillo.
- Badge "en vivo" con contorno.
- El nombre del programa se escribe siempre **"Jóvenes creaTIvos"** (TI en mayúscula).
- Sin imágenes de personas hechas con IA.
- Los archivos fuente del lienzo están en `docs/prototipos/fuente/` (`canvas.json` + páginas `.dc.html`). Al construir una pantalla, Claude Code toma de ahí los textos, la estructura y los tokens de color (variables `--canvas`, `--ink`, `--accent`, etc. de las clases `.t-claro` y `.t-oscuro`).

## 8. Restricciones de seguridad y datos (obligatorias)

- El repo es **público**: no subir hallazgos de seguridad. `.privado/hallazgos.md` vive fuera de git.
- **Ningún dato personal real** en el repo, pruebas, logs, chats ni prompts. Los datos del Sheets real no se usan ni se guardan.
- El script de carga 2026 corre **solo contra Supabase local**, nunca contra la nube.
- La copia del Sheets va fuera del repo (p. ej. `C:\ROFÉ\datos-privados\`).
- No pegar claves ni contraseñas en el chat.

## 9. Pendientes, en orden

1. Unir la rama `chore/auditoria-unzipper`. El paso de auditoría de `calidad` rechaza cualquier PR por un aviso publicado de `unzipper`, una dependencia de ExcelJS. La rama fuerza la versión corregida y carga ExcelJS sin empaquetar para que el build pase. **Va primero: sin ella no se puede unir ningún otro PR.**
2. Después, revisar los 2 PR de Dependabot: #18 (menores y parches) y #16 (`saxes` 6, versión mayor que usa el lector de la importación: correr las pruebas de Excel antes de unirlo).
3. GitHub → Settings → General → activar **Automatically delete head branches**; borrar las ramas viejas (había 11).
4. Prototipos (rama `docs/prototipos-tanda-1`): fuentes, documentos y exportación de alta fidelidad listos. Faltan las exportaciones nuevas de "Mapa y flujos" y "Sistema de diseño".
5. Probar el script 2026 en local **sin** `--aplicar`.
6. Limpiar los pendientes de prioridad baja en la rama `chore/pendientes-fase-2`.
7. Vincular Supabase nube (lista de la decisión 0004): hook, registro cerrado, URLs, límites de Auth 150/5 min, SMTP con Brevo, plantilla PKCE.
8. Diseño: siguiente tanda, la pantalla 1 y las 10 a 21.
9. Arrancar la **fase 3**.
10. Decidir si Codex entra como desarrollador.

## 10. Lo que NO está en GitHub (copiar a mano entre PCs, nunca por chat ni al repo)

- `.env.local` y demás claves.
- `.privado/hallazgos.md`.
- Copia del Sheets 2026 (carpeta de datos privados).
- Carpetas `.agents/` y `.codex/` si se usan.
