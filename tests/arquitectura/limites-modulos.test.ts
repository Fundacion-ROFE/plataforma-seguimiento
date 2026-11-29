import path from "node:path";

import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

// Comprueba que la configuración de ESLint hace cumplir los límites entre módulos
// (docs/decisiones/0001). Usa archivos virtuales: no crea nada en disco.

const raiz = path.resolve(__dirname, "../..");
let eslint: ESLint;

async function erroresDeLimites(rutaRelativa: string, codigo: string): Promise<string[]> {
  const [resultado] = await eslint.lintText(codigo, { filePath: path.join(raiz, rutaRelativa) });
  return (resultado?.messages ?? [])
    .filter((m) => m.ruleId === "boundaries/dependencies" || m.ruleId === "no-restricted-imports")
    .map((m) => m.message);
}

describe("límites entre módulos", { timeout: 60_000 }, () => {
  // La primera pasada de ESLint carga todos los plugins (puede tardar casi un minuto en Windows).
  beforeAll(async () => {
    eslint = new ESLint({ cwd: raiz });
    await eslint.lintText("export {};\n", {
      filePath: path.join(raiz, "src/shared/calentamiento.ts"),
    });
  }, 240_000);

  it("permite que una prueba use capas internas de su propio módulo", async () => {
    const errores = await erroresDeLimites(
      "src/modules/ejemplo/application/caso.test.ts",
      'import { RepositorioEtiquetasMemoria } from "../infrastructure/repositorio-etiquetas-memoria";\nexport const x = RepositorioEtiquetasMemoria;\n',
    );
    expect(errores).toEqual([]);
  });

  it("prohíbe que una prueba use internos de otro módulo", async () => {
    const errores = await erroresDeLimites(
      "src/modules/personas/application/caso.test.ts",
      'import { crearEtiqueta } from "@/modules/ejemplo/domain/etiqueta";\nexport const x = crearEtiqueta;\n',
    );
    expect(errores).toHaveLength(1);
  });

  it("permite importar otro módulo por su index.ts", async () => {
    const errores = await erroresDeLimites(
      "src/modules/personas/application/caso.ts",
      'import { crearEtiqueta } from "@/modules/ejemplo";\nexport const x = crearEtiqueta;\n',
    );
    expect(errores).toEqual([]);
  });

  it("prohíbe importar archivos internos de otro módulo", async () => {
    const errores = await erroresDeLimites(
      "src/modules/personas/application/caso.ts",
      'import { crearEtiqueta } from "@/modules/ejemplo/domain/etiqueta";\nexport const x = crearEtiqueta;\n',
    );
    expect(errores).toHaveLength(1);
  });

  it("prohíbe que src/app importe archivos internos de un módulo", async () => {
    const errores = await erroresDeLimites(
      "src/app/prueba/page.tsx",
      'import { crearEtiqueta } from "@/modules/ejemplo/domain/etiqueta";\nexport const x = crearEtiqueta;\n',
    );
    expect(errores).toHaveLength(1);
  });

  it("prohíbe que domain importe infrastructure del mismo módulo", async () => {
    const errores = await erroresDeLimites(
      "src/modules/ejemplo/domain/regla.ts",
      'import { RepositorioEtiquetasMemoria } from "../infrastructure/repositorio-etiquetas-memoria";\nexport const x = RepositorioEtiquetasMemoria;\n',
    );
    expect(errores).toHaveLength(1);
  });

  it("prohíbe que ui importe infrastructure del mismo módulo", async () => {
    const errores = await erroresDeLimites(
      "src/modules/ejemplo/ui/componente.tsx",
      'import { RepositorioEtiquetasMemoria } from "../infrastructure/repositorio-etiquetas-memoria";\nexport const x = RepositorioEtiquetasMemoria;\n',
    );
    expect(errores).toHaveLength(1);
  });

  it("prohíbe usar Supabase fuera de infrastructure o src/shared/supabase", async () => {
    const errores = await erroresDeLimites(
      "src/modules/ejemplo/application/caso.ts",
      'import { createClient } from "@supabase/supabase-js";\nexport const x = createClient;\n',
    );
    expect(errores).toHaveLength(1);
  });
});
