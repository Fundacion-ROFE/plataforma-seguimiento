import { describe, expect, it } from "vitest";

import type { CriteriosBusqueda } from "../domain/busqueda";
import type { PersonaEncontrada } from "../domain/persona";
import { MENSAJE_ERROR_BUSQUEDA, MENSAJE_NO_BUSCABLE, buscarPersonas } from "./buscar-personas";
import type { RepositorioPersonas } from "./puertos";

// Repositorio en memoria: registra los criterios y devuelve lo configurado (o falla).
class RepositorioPersonasFalso implements RepositorioPersonas {
  readonly consultas: CriteriosBusqueda[] = [];
  personas: PersonaEncontrada[] = [];
  falla = false;

  async buscar(criterios: CriteriosBusqueda) {
    this.consultas.push(criterios);
    if (this.falla) throw new Error("base caída");
    return this.personas;
  }
}

const ana: PersonaEncontrada = {
  id: "p-1",
  nombres: "Ana",
  apellidos: "Ficticia",
  tipoDocumento: "Cédula de Ciudadanía (CO)",
  numeroDocumento: "1000000001",
  correo: "ana.ficticia@ejemplo.test",
  celular: "+573000000001",
  celularAlterno: null,
  inscripciones: [],
};

describe("buscarPersonas", () => {
  it("busca con el dato normalizado y cuenta los resultados", async () => {
    const repo = new RepositorioPersonasFalso();
    repo.personas = [ana];

    const r = await buscarPersonas(repo, { termino: " 1.000.000.001 " });

    expect(r).toEqual({ ok: true, mensaje: "Encontramos 1 persona.", personas: [ana] });
    expect(repo.consultas).toEqual([{ documento: "1000000001", correo: null, celulares: [] }]);
  });

  it("un celular compartido puede devolver varias personas", async () => {
    const repo = new RepositorioPersonasFalso();
    repo.personas = [ana, { ...ana, id: "p-2", nombres: "Bruno" }];

    const r = await buscarPersonas(repo, { termino: "+57 300 000 0001" });

    expect(r.ok && r.personas).toHaveLength(2);
    expect(r.mensaje).toBe("Encontramos 2 personas.");
  });

  it("sin resultados lo dice sin revelar si la persona existe fuera de su alcance", async () => {
    const r = await buscarPersonas(new RepositorioPersonasFalso(), {
      termino: "nadie@ejemplo.test",
    });

    expect(r).toEqual({
      ok: true,
      mensaje: "No encontramos a nadie con ese dato entre las personas que puedes ver.",
      personas: [],
    });
  });

  it.each([
    [{ termino: "" }, "Escribe un documento, correo o celular."],
    [{ termino: "   " }, "Escribe un documento, correo o celular."],
    [{}, "Escribe un documento, correo o celular."],
    [{ termino: "abc" }, MENSAJE_NO_BUSCABLE],
    [{ termino: "x".repeat(121) }, "Escribe como máximo 120 caracteres."],
    [{ termino: "1000000001", otro: "campo" }, "Escribe un documento, correo o celular."],
  ])("%j no llega a la base", async (entrada, mensaje) => {
    const repo = new RepositorioPersonasFalso();

    const r = await buscarPersonas(repo, entrada);

    expect(r.ok).toBe(false);
    if (!("otro" in entrada)) expect(r.mensaje).toBe(mensaje);
    expect(repo.consultas).toEqual([]);
  });

  it("si la base falla, responde con un mensaje claro", async () => {
    const repo = new RepositorioPersonasFalso();
    repo.falla = true;

    expect(await buscarPersonas(repo, { termino: "1000000001" })).toEqual({
      ok: false,
      mensaje: MENSAJE_ERROR_BUSQUEDA,
    });
  });
});
