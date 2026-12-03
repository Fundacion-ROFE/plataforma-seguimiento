import { describe, expect, it } from "vitest";

import { panelEstructura, vistaCohorte } from "./consultar-estructura";
import { cohorteFalsa, RepositorioEstructuraFalso, sedeFalsa } from "./falsos";
import {
  agregarSedeACohorte,
  cambiarEstadoCohorte,
  crearCohorte,
  crearGrupo,
  crearPrograma,
  MENSAJE_DATOS,
  reabrirCohorte,
} from "./gestionar-estructura";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("crearCohorte", () => {
  const entrada = {
    programaId: ID(1),
    anio: "2027",
    fechaInicio: "2027-03-01",
    fechaFin: "2027-11-26",
    sedeIds: [ID(2)],
  };

  it("valida y la crea como planeada", async () => {
    const repo = new RepositorioEstructuraFalso();

    const r = await crearCohorte(repo, entrada);

    expect(r).toEqual({ ok: true, id: "nuevo", mensaje: "Cohorte 2027 creada como planeada." });
    expect(repo.escrituras[0]?.metodo).toBe("crearCohorte");
  });

  it("con datos inválidos no llega al repositorio", async () => {
    const repo = new RepositorioEstructuraFalso();

    const r = await crearCohorte(repo, { ...entrada, sedeIds: [] });

    expect(r).toMatchObject({
      ok: false,
      mensaje: MENSAJE_DATOS,
      errores: { sedeIds: expect.any(String) },
    });
    expect(repo.escrituras).toEqual([]);
  });

  it.each([
    ["duplicado", "Ya existe"],
    ["sin_permiso", "No tienes permiso"],
    ["servicio", "No pudimos guardar"],
  ] as const)("traduce el error %s de la base a un mensaje claro", async (motivo, texto) => {
    const repo = new RepositorioEstructuraFalso();
    repo.respuesta = { ok: false, motivo };

    const r = await crearCohorte(repo, entrada);

    expect(r.ok).toBe(false);
    expect(r.mensaje).toContain(texto);
  });
});

describe("programas y sedes desactivados (pendiente HU-03 #3)", () => {
  const entrada = {
    programaId: ID(1),
    anio: "2027",
    fechaInicio: "2027-03-01",
    fechaFin: "2027-11-26",
    sedeIds: [ID(2), ID(3)],
  };

  function repoCon(programaActivo: boolean) {
    const repo = new RepositorioEstructuraFalso();
    repo.programas = [
      { id: ID(1), codigo: "JC", nombre: "Jóvenes creaTIvos", activo: programaActivo },
    ];
    repo.sedes = [sedeFalsa(ID(2), "BOG"), sedeFalsa(ID(3), "CTG", false)];
    return repo;
  }

  it("no crea una cohorte en un programa desactivado ni con sedes desactivadas", async () => {
    const repo = repoCon(false);

    const r = await crearCohorte(repo, entrada);

    expect(r).toEqual({
      ok: false,
      mensaje: MENSAJE_DATOS,
      errores: {
        programaId: "Ese programa está desactivado: no se le crean cohortes nuevas.",
        sedeIds: "Estas sedes están desactivadas: CTG.",
      },
    });
    expect(repo.escrituras).toEqual([]);
  });

  it("con programa y sedes activos, crea la cohorte", async () => {
    const repo = repoCon(true);

    const r = await crearCohorte(repo, { ...entrada, sedeIds: [ID(2)] });

    expect(r.ok).toBe(true);
  });

  it("no agrega una sede desactivada a una cohorte; una activa sí", async () => {
    const repo = repoCon(true);

    const negada = await agregarSedeACohorte(repo, { cohorteId: ID(9), sedeId: ID(3) });
    const agregada = await agregarSedeACohorte(repo, { cohorteId: ID(9), sedeId: ID(2) });

    expect(negada).toMatchObject({
      ok: false,
      errores: { sedeId: expect.stringContaining("desactivada") },
    });
    expect(agregada.ok).toBe(true);
    expect(repo.escrituras.map((e) => e.args)).toEqual([[ID(9), ID(2)]]);
  });
});

describe("cambiarEstadoCohorte y reabrirCohorte", () => {
  it("avanza de planeada a en curso", async () => {
    const repo = new RepositorioEstructuraFalso();
    repo.cohortes = [cohorteFalsa({ id: ID(9), estado: "planeada" })];

    const r = await cambiarEstadoCohorte(repo, { cohorteId: ID(9), estado: "en_curso" });

    expect(r).toMatchObject({ ok: true, mensaje: "Cohorte en curso." });
    expect(repo.escrituras).toEqual([
      { metodo: "cambiarEstadoCohorte", args: [ID(9), "en_curso"] },
    ]);
  });

  it("no salta de planeada a cerrada", async () => {
    const repo = new RepositorioEstructuraFalso();
    repo.cohortes = [cohorteFalsa({ id: ID(9), estado: "planeada" })];

    const r = await cambiarEstadoCohorte(repo, { cohorteId: ID(9), estado: "cerrada" });

    expect(r.ok).toBe(false);
    expect(repo.escrituras).toEqual([]);
  });

  it("una cohorte cerrada no cambia de estado por esta vía", async () => {
    const repo = new RepositorioEstructuraFalso();
    repo.cohortes = [cohorteFalsa({ id: ID(9), estado: "cerrada" })];

    const r = await cambiarEstadoCohorte(repo, { cohorteId: ID(9), estado: "en_curso" });

    expect(r).toMatchObject({ ok: false, mensaje: expect.stringContaining("cerrada") });
  });

  it("reabrir exige motivo y, si la base lo niega, explica que solo el superadministrador puede", async () => {
    const repo = new RepositorioEstructuraFalso();

    const sinMotivo = await reabrirCohorte(repo, { cohorteId: ID(9), motivo: "corto" });
    repo.respuesta = { ok: false, motivo: "cerrada" };
    const negado = await reabrirCohorte(repo, {
      cohorteId: ID(9),
      motivo: "Se cerró antes de tiempo",
    });

    expect(sinMotivo).toMatchObject({ ok: false, errores: { motivo: expect.any(String) } });
    expect(negado).toEqual({
      ok: false,
      mensaje: "Solo el superadministrador puede reabrir una cohorte cerrada.",
    });
  });
});

describe("crearGrupo", () => {
  function repoConCohorte(estado: "planeada" | "cerrada" = "planeada") {
    const repo = new RepositorioEstructuraFalso();
    repo.cohortes = [
      cohorteFalsa({
        id: ID(9),
        estado,
        sedesDeLaCohorte: [sedeFalsa(ID(2), "BOG"), sedeFalsa(ID(3), "COL-UY")],
        listaGrupos: [{ id: "g1", codigo: "BOG-01", sedeId: ID(2), activo: true }],
      }),
    ];
    return repo;
  }

  it("sin código usa el siguiente libre de la sede", async () => {
    const repo = repoConCohorte();

    const r = await crearGrupo(repo, { cohorteId: ID(9), sedeId: ID(2), codigo: "" });

    expect(r).toMatchObject({ ok: true, mensaje: "Grupo BOG-02 creado." });
    expect(repo.escrituras[0]?.args[0]).toEqual({
      cohorteId: ID(9),
      sedeId: ID(2),
      codigo: "BOG-02",
    });
  });

  it("acepta un código escrito si corresponde a la sede", async () => {
    const repo = repoConCohorte();

    const r = await crearGrupo(repo, { cohorteId: ID(9), sedeId: ID(3), codigo: "col-uy-05" });

    expect(r).toMatchObject({ ok: true, mensaje: "Grupo COL-UY-05 creado." });
  });

  it("rechaza un código de otra sede", async () => {
    const repo = repoConCohorte();

    const r = await crearGrupo(repo, { cohorteId: ID(9), sedeId: ID(2), codigo: "BAQ-01" });

    expect(r).toMatchObject({ ok: false, errores: { codigo: expect.stringContaining("BOG") } });
    expect(repo.escrituras).toEqual([]);
  });

  it("rechaza una sede que no participa en la cohorte", async () => {
    const r = await crearGrupo(repoConCohorte(), { cohorteId: ID(9), sedeId: ID(7) });

    expect(r).toMatchObject({ ok: false, errores: { sedeId: expect.any(String) } });
  });

  it("no crea grupos en una cohorte cerrada", async () => {
    const repo = repoConCohorte("cerrada");

    const r = await crearGrupo(repo, { cohorteId: ID(9), sedeId: ID(2) });

    expect(r).toMatchObject({ ok: false, mensaje: expect.stringContaining("cerrada") });
    expect(repo.escrituras).toEqual([]);
  });
});

describe("crearPrograma", () => {
  it("normaliza el código", async () => {
    const repo = new RepositorioEstructuraFalso();

    await crearPrograma(repo, { codigo: "jc-on", nombre: "JC ON" });

    expect(repo.escrituras[0]?.args[0]).toEqual({ codigo: "JC-ON", nombre: "JC ON" });
  });
});

describe("panelEstructura y vistaCohorte", () => {
  function repoConDosProgramas() {
    const repo = new RepositorioEstructuraFalso();
    repo.programas = [
      { id: "p-jc", codigo: "JC", nombre: "Jóvenes creaTIvos", activo: true },
      { id: "p-on", codigo: "JC-ON", nombre: "JC ON", activo: true },
      { id: "p-viejo", codigo: "VIEJO", nombre: "Inactivo", activo: false },
    ];
    repo.sedes = [sedeFalsa(ID(2), "BOG"), sedeFalsa(ID(3), "BAQ", false), sedeFalsa(ID(4), "MED")];
    repo.cohortes = [
      cohorteFalsa({ id: "c-jc-2026", programaId: "p-jc", anio: 2026, estado: "cerrada" }),
      cohorteFalsa({ id: "c-on-2027", programaId: "p-on", programa: "JC ON" }),
      cohorteFalsa({
        id: "c-jc-2027",
        programaId: "p-jc",
        sedesDeLaCohorte: [sedeFalsa(ID(2), "BOG")],
      }),
    ];
    repo.administrados = { admin: ["p-jc"] };
    return repo;
  }

  it("el administrador de programa ve solo sus programas y cohortes, de la más reciente", async () => {
    const panel = await panelEstructura(repoConDosProgramas(), {
      usuarioId: "admin",
      esSuperadministrador: false,
    });

    expect(panel.programas.map((p) => p.codigo)).toEqual(["JC"]);
    expect(panel.cohortes.map((c) => c.id)).toEqual(["c-jc-2027", "c-jc-2026"]);
    expect(panel.sedesActivas.map((s) => s.codigo)).toEqual(["BOG", "MED"]);
  });

  it("el superadministrador ve todos los programas activos y todas las cohortes", async () => {
    const panel = await panelEstructura(repoConDosProgramas(), {
      usuarioId: "super",
      esSuperadministrador: true,
    });

    expect(panel.programas.map((p) => p.codigo)).toEqual(["JC", "JC-ON"]);
    expect(panel.cohortes).toHaveLength(3);
  });

  it("la vista de una cohorte dice qué sedes faltan y quién puede administrar o reabrir", async () => {
    const repo = repoConDosProgramas();

    const propia = await vistaCohorte(
      repo,
      { usuarioId: "admin", esSuperadministrador: false },
      "c-jc-2027",
    );
    const ajena = await vistaCohorte(
      repo,
      { usuarioId: "admin", esSuperadministrador: false },
      "c-on-2027",
    );
    const cerrada = await vistaCohorte(
      repo,
      { usuarioId: "super", esSuperadministrador: true },
      "c-jc-2026",
    );

    expect(propia?.sedesDisponibles.map((s) => s.codigo)).toEqual(["MED"]);
    expect(propia).toMatchObject({ puedeAdministrar: true, puedeReabrir: false });
    expect(ajena).toMatchObject({ puedeAdministrar: false });
    expect(cerrada).toMatchObject({ puedeAdministrar: true, puedeReabrir: true });
    expect(
      await vistaCohorte(repo, { usuarioId: "admin", esSuperadministrador: false }, "no"),
    ).toBeNull();
  });
});
