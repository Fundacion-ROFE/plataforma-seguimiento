# 0003. Reutilización de los proyectos hermanos: listar ahora, portar en cada historia

- **Estado:** aceptada
- **Fecha:** 2026-11-28
- **Historia o tarea:** configuración inicial (fase 0)

## Contexto

validation-jc, convocatoria-jc y proyecto-final-jc tienen utilidades probadas (normalizadores, tipos de documento por país, límite de peticiones, exportación segura a Excel, motor de formularios, citaciones) y agentes de Claude Code. Los tres usan MongoDB; esta plataforma usa Supabase. La sesión de configuración no debe incluir código de negocio.

## Decisión

- Se copian y adaptan a `.claude/` los agentes y permisos aplicables (ver `docs/reutilizacion.md`).
- Las utilidades **solo se listan** en `docs/reutilizacion.md`, con su ruta de origen, la adaptación necesaria y la historia en la que se portan. Cada una se copia, con sus pruebas, en la historia que la necesita.
- Los proyectos hermanos se leen, nunca se modifican. Los problemas encontrados en ellos se registran fuera del repositorio y no se corrigen desde aquí.

## Consecuencias

- Cada utilidad portada pasa por la revisión y las pruebas de su historia.
- `docs/reutilizacion.md` debe actualizarse al portar cada utilidad (marcarla como portada y con su nueva ruta).
