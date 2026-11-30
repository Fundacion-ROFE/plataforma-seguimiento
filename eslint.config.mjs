import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import boundaries from "eslint-plugin-boundaries";

// Capas de cada módulo en src/modules/<modulo>/. Ver docs/decisiones/0001.
const CAPAS = ["dominio", "aplicacion", "infraestructura", "ui"];
const MISMO_MODULO = { modulo: "{{ from.element.captured.modulo }}" };
const OTRO_MODULO = { modulo: "!{{ from.element.captured.modulo }}" };
// La API pública de un módulo: solo su index.ts.
const INDICE = { type: "entrada", fileInternalPath: "index.ts" };

/** Permite que una capa importe ciertas capas de su mismo módulo. */
const capaPuedeUsar = (desde, hacia) => ({
  from: { element: { type: desde } },
  allow: { to: { element: { type: hacia, captured: MISMO_MODULO } } },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { boundaries },
    settings: {
      "import/resolver": { typescript: { alwaysTryTypes: true, project: "./tsconfig.json" } },
      "boundaries/legacy-templates": false,
      "boundaries/include": ["src/**/*"],
      // El orden importa: gana el primer patrón que coincide. Las capas van antes que "modulo",
      // así "modulo" solo clasifica los archivos de la raíz del módulo (su index.ts).
      "boundaries/elements": [
        { type: "dominio", pattern: "src/modules/*/domain", capture: ["modulo"] },
        { type: "aplicacion", pattern: "src/modules/*/application", capture: ["modulo"] },
        { type: "infraestructura", pattern: "src/modules/*/infrastructure", capture: ["modulo"] },
        { type: "ui", pattern: "src/modules/*/ui", capture: ["modulo"] },
        { type: "entrada", pattern: "src/modules/*", capture: ["modulo"] },
        { type: "compartido", pattern: "src/shared" },
        { type: "app", pattern: "src/app" },
      ],
      "boundaries/files": [{ pattern: "**/*.test.{ts,tsx}", category: "prueba" }],
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          message:
            "Importación no permitida ({{ from.element.types.[0] }} → {{ to.element.types.[0] }}). " +
            "Desde otro módulo solo se importa su index.ts (@/modules/<modulo>), y cada capa solo " +
            "usa las capas permitidas de su propio módulo. Ver docs/decisiones/0001.",
          policies: [
            // Todo puede usar src/shared; shared no puede usar módulos ni app.
            { allow: { to: { element: { type: "compartido" } } } },
            // Desde otro módulo o desde src/app, solo la entrada pública (index.ts) de un módulo.
            {
              from: { element: { type: ["entrada", ...CAPAS] } },
              allow: { to: { element: { ...INDICE, captured: OTRO_MODULO } } },
            },
            { from: { element: { type: "app" } }, allow: { to: { element: INDICE } } },
            { from: { element: { type: "app" } }, allow: { to: { element: { type: "app" } } } },
            // index.ts expone las capas de su propio módulo.
            capaPuedeUsar("entrada", CAPAS),
            // Reglas de capas dentro de un mismo módulo.
            capaPuedeUsar("dominio", ["dominio"]),
            capaPuedeUsar("aplicacion", ["dominio", "aplicacion"]),
            capaPuedeUsar("infraestructura", ["dominio", "aplicacion", "infraestructura"]),
            capaPuedeUsar("ui", ["dominio", "aplicacion", "ui"]),
            // Las pruebas de un módulo pueden usar cualquier capa de su propio módulo
            // (por ejemplo, un repositorio en memoria de infrastructure), nunca internos de otro.
            {
              from: { file: { categories: "prueba" } },
              allow: { to: { element: { type: ["entrada", ...CAPAS], captured: MISMO_MODULO } } },
            },
          ],
        },
      ],
    },
  },
  {
    // Supabase solo se usa en la capa de infraestructura de cada módulo y en src/shared/supabase.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/modules/*/infrastructure/**", "src/shared/supabase/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@supabase/*"],
              message:
                "Supabase solo se importa en src/modules/<modulo>/infrastructure o src/shared/supabase.",
            },
          ],
        },
      ],
    },
  },
  prettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "supabase/**",
    "src/shared/tipos/base-datos.ts",
    // Exportaciones autocontenidas de Claude Design (HTML con scripts empaquetados): no se analizan.
    "docs/prototipos/**/*.html",
  ]),
]);

export default eslintConfig;
