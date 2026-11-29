---
description: Empieza una historia de usuario en su propia rama y presenta el plan corto para aprobación.
argument-hint: HU-XX
---

Vas a empezar la historia $ARGUMENTS de plataforma-seguimiento. NO escribas código todavía.

1. Comprueba con `git status` que no hay cambios sin confirmar y que estás en `main` actualizada. Si no, detente y avísame.
2. Lee en `docs/plan.md` la historia $ARGUMENTS: épica, criterios de aceptación, fase, y los requerimientos (RF/RNF) y tablas del modelo de datos relacionados. Consulta las hojas pertinentes de `docs/Especificacion_Plataforma_Seguimiento.xlsx` si aplican.
3. Revisa `docs/reutilizacion.md` para ver qué utilidades de los proyectos hermanos se portan en esta historia.
4. Crea la rama `historia/$ARGUMENTS-descripcion-corta` desde `main`.
5. Preséntame un plan corto con:
   - Migraciones (tablas, índices únicos, GRANT explícitos para `authenticated`, políticas RLS, auditoría).
   - Casos de uso por módulo y capa (domain, application, infrastructure, ui).
   - Utilidades reutilizadas y de dónde.
   - Pruebas: unitarias, de permisos por rol (pgTAP o `*.db.test.ts`) y, si aplica, Playwright.
   - Cómo se comprueba cada criterio de aceptación.
   - Dudas o supuestos.
6. Espera mi aprobación antes de programar.
