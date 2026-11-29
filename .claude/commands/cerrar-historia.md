---
description: Verifica que la historia actual cumple sus criterios de aceptación y la lista de Normas y buenas prácticas antes de darla por terminada.
---

Vas a verificar si la historia de la rama actual se puede cerrar. No hagas push ni abras PR.

1. Identifica la historia por el nombre de la rama y lee sus criterios de aceptación en `docs/plan.md`.
2. Corre y reporta la salida real de: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`, `npm run db:reiniciar`, `npm run db:probar`, `npm run test:db` y `npm run build`. Si Supabase local no está arriba, dilo.
3. Usa el agente `revisor-seguridad` sobre los cambios de la rama (`git diff main...HEAD`).
4. Recorre la "Lista de verificación obligatoria antes de cerrar cada historia" de `CLAUDE.md`, punto por punto: cumplido, no cumplido (qué falta) o no aplica (por qué).
5. Verifica cada criterio de aceptación con evidencia (prueba o comprobación concreta).
6. Revisa que `CHANGELOG.md` tenga la entrada de la historia, que `.env.example` y el README estén al día y que, si se tomó una decisión de arquitectura, exista su archivo en `docs/decisiones/`.
7. Revisa que los commits sigan Conventional Commits.

Responde con una tabla de resultados y un veredicto final: "lista para PR" o "faltan N puntos" con la lista.
