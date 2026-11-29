# 0001. Monolito modular con límites forzados por ESLint

- **Estado:** aceptada
- **Fecha:** 2026-11-28
- **Historia o tarea:** configuración inicial (fase 0)

## Contexto

`docs/plan.md` (Arquitectura y stack) define un monolito modular en Next.js: un solo despliegue, pero módulos aislados para agregar programas, cohortes o módulos sin tocar los existentes (RNF-14, RNF-16). Sin una regla automática, los módulos terminan importándose por dentro y el aislamiento se pierde.

## Decisión

- Cada módulo vive en `src/modules/<modulo>/` con las capas `domain`, `application`, `infrastructure` y `ui`, y expone su API pública solo en `index.ts`.
- `eslint-plugin-boundaries` (regla `boundaries/dependencies`, política por defecto "no permitir") hace cumplir:
  - Desde otro módulo o desde `src/app`, solo se importa el `index.ts` del módulo.
  - domain → shared; application → domain; infrastructure → domain y application; ui → domain y application.
  - `src/shared` no importa módulos ni `src/app`.
  - Las pruebas (`*.test.ts`) pueden usar cualquier capa de su propio módulo, nunca internos de otro.
- `no-restricted-imports` limita `@supabase/*` a `src/modules/*/infrastructure` y `src/shared/supabase`.
- `tests/arquitectura/limites-modulos.test.ts` comprueba la configuración con archivos virtuales, para que un cambio de ESLint que debilite las reglas haga fallar las pruebas.
- Módulos iniciales: personas, estructura, acceso, cursos, seguimiento, asistencia, comentarios, novedades, estados, casos, eventos, integraciones, formularios, proyecto-final, reportes y comunicaciones. `ejemplo` es la plantilla de capas.

## Alternativas consideradas

- **Prueba que recorre imports** (como `tests/arquitectura.test.ts` de convocatoria-jc): sirve, pero el error aparece solo al correr pruebas, no en el editor, y no cubre capas.
- **Solo `no-restricted-imports`:** no distingue "mismo módulo" de "otro módulo" ni capas.
- **Paquetes separados (monorepo):** aislamiento más fuerte, pero más configuración y despliegue para un equipo pequeño.

## Consecuencias

- Los errores de arquitectura aparecen en el editor y en CI.
- La primera pasada de ESLint es lenta en Windows (carga de plugins, hasta un minuto).
- `eslint-plugin-boundaries` cambió su API en la v7 (`entry-point` → `dependencies`); al actualizarlo, correr la prueba de arquitectura.
- Las capas se crean dentro de cada módulo con su primera historia; hoy los módulos solo tienen `index.ts`.
