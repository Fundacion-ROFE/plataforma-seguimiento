# Módulo de ejemplo

Plantilla de las capas de un módulo. No tiene funcionalidad de negocio; sirve para copiar la forma al crear un módulo real y como objetivo de las pruebas de arquitectura.

| Capa              | Contiene                                    | Puede importar                        |
| ----------------- | ------------------------------------------- | ------------------------------------- |
| `domain/`         | Entidades, objetos de valor y reglas puras  | `src/shared`                          |
| `application/`    | Casos de uso y puertos (interfaces)         | `domain`, `src/shared`                |
| `infrastructure/` | Implementación de puertos (Supabase)        | `application`, `domain`, `src/shared` |
| `ui/`             | Componentes React del módulo                | `application`, `domain`, `src/shared` |
| `index.ts`        | API pública: lo único que otros pueden usar | todo el módulo                        |

Desde otro módulo o desde `src/app` solo se importa `@/modules/<modulo>`; ESLint marca como error cualquier importación a archivos internos (`@/modules/<modulo>/domain/...`).
