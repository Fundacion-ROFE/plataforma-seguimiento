# Cambios

Todos los cambios importantes de este proyecto se registran aquí.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [Sin publicar]

### Agregado

- Configuración inicial (fase 0): Next.js 16 (App Router) con TypeScript estricto, ESLint, Prettier y Tailwind CSS 4; Node 22 fijado con `engines` y `.nvmrc`.
- Supabase local con la CLI como dependencia de desarrollo (`db:*`), sin los servicios que aún no se usan.
- Seguridad base de la base de datos: sin permisos automáticos de la API (`auto_expose_new_tables: false`) y RLS activo por defecto en tablas nuevas (migración `seguridad_base`), con prueba pgTAP.
- Estructura de módulos (`src/modules/*`) con módulo de ejemplo por capas y límites entre módulos forzados por ESLint, con prueba de arquitectura.
- Vitest para pruebas unitarias y configuración separada para pruebas contra Supabase local.
- `CLAUDE.md` con reglas y lista de verificación obligatoria; agentes y comandos de Claude Code en `.claude/`.
- GitHub Actions (lint, tipos, formato, pruebas, `npm audit`, build, migraciones y pgTAP, Conventional Commits), Dependabot, commitlint con husky.
- Documentación: README, `.env.example`, `docs/reutilizacion.md` y decisiones 0001–0003.
