import { describe, expect, it } from "vitest";

import { RepositorioEtiquetasMemoria } from "../infrastructure/repositorio-etiquetas-memoria";
import { registrarEtiqueta } from "./registrar-etiqueta";

// Prueba de ejemplo: así se prueban los casos de uso, con un repositorio en memoria
// en lugar de Supabase.
describe("registrarEtiqueta (módulo de ejemplo)", () => {
  it("normaliza y guarda una etiqueta válida", async () => {
    const repositorio = new RepositorioEtiquetasMemoria();

    const resultado = await registrarEtiqueta(repositorio, "  Hola   Mundo ");

    expect(resultado).toEqual({ ok: true, etiqueta: { valor: "hola mundo" } });
  });

  it("rechaza una etiqueta vacía", async () => {
    const resultado = await registrarEtiqueta(new RepositorioEtiquetasMemoria(), "   ");

    expect(resultado).toMatchObject({ ok: false, motivo: "invalida" });
  });

  it("rechaza una etiqueta duplicada aunque cambien mayúsculas y espacios", async () => {
    const repositorio = new RepositorioEtiquetasMemoria();
    await registrarEtiqueta(repositorio, "Hola mundo");

    const resultado = await registrarEtiqueta(repositorio, "HOLA  MUNDO");

    expect(resultado).toMatchObject({ ok: false, motivo: "duplicada" });
  });
});
