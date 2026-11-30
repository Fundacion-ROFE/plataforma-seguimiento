import { describe, expect, it } from "vitest";

import { codigoGrupoValido, NuevaSede, NuevoPrograma, siguienteCodigoGrupo } from "./catalogos";
import { NuevaCohorte, ReaperturaCohorte, siguienteEstado, transicionPermitida } from "./cohorte";

const PROGRAMA = "11111111-1111-4111-8111-111111111111";
const SEDE_A = "22222222-2222-4222-8222-222222222222";
const SEDE_B = "33333333-3333-4333-8333-333333333333";

describe("estados de la cohorte", () => {
  it("solo avanza planeada → en curso → cerrada", () => {
    expect(transicionPermitida("planeada", "en_curso")).toBe(true);
    expect(transicionPermitida("en_curso", "cerrada")).toBe(true);
    expect(transicionPermitida("planeada", "cerrada")).toBe(false);
    expect(transicionPermitida("en_curso", "planeada")).toBe(false);
  });

  it("una cohorte cerrada no tiene siguiente estado (reabrir es aparte)", () => {
    expect(siguienteEstado("planeada")).toBe("en_curso");
    expect(siguienteEstado("en_curso")).toBe("cerrada");
    expect(siguienteEstado("cerrada")).toBeNull();
    expect(transicionPermitida("cerrada", "en_curso")).toBe(false);
  });
});

describe("NuevaCohorte", () => {
  const base = {
    programaId: PROGRAMA,
    anio: "2027",
    fechaInicio: "2027-03-01",
    fechaFin: "2027-11-26",
    fechaCorteInicio: "",
    sedeIds: [SEDE_A, SEDE_B, SEDE_A],
  };

  it("acepta una cohorte válida, convierte el año y quita sedes repetidas", () => {
    const r = NuevaCohorte.safeParse(base);

    expect(r.success).toBe(true);
    expect(r.data).toEqual({
      programaId: PROGRAMA,
      anio: 2027,
      fechaInicio: "2027-03-01",
      fechaFin: "2027-11-26",
      fechaCorteInicio: undefined,
      sedeIds: [SEDE_A, SEDE_B],
    });
  });

  it.each([
    ["sin sedes", { sedeIds: [] }, "sedeIds"],
    ["fin antes del inicio", { fechaFin: "2027-02-01" }, "fechaFin"],
    ["corte fuera de las fechas", { fechaCorteInicio: "2028-01-10" }, "fechaCorteInicio"],
    ["año fuera de rango", { anio: "1999" }, "anio"],
    ["fecha inválida", { fechaInicio: "2027-13-40" }, "fechaInicio"],
    ["programa que no es un id", { programaId: "jc" }, "programaId"],
  ])("rechaza %s", (_caso, cambio, campo) => {
    const r = NuevaCohorte.safeParse({ ...base, ...cambio });

    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0])).toContain(campo);
  });

  it("rechaza campos extra (no se elige el estado al crear)", () => {
    expect(NuevaCohorte.safeParse({ ...base, estado: "cerrada" }).success).toBe(false);
  });
});

describe("ReaperturaCohorte", () => {
  it("exige un motivo de 10 a 500 caracteres", () => {
    expect(ReaperturaCohorte.safeParse({ cohorteId: PROGRAMA, motivo: "corto" }).success).toBe(
      false,
    );
    expect(
      ReaperturaCohorte.safeParse({ cohorteId: PROGRAMA, motivo: "x".repeat(501) }).success,
    ).toBe(false);
    expect(
      ReaperturaCohorte.safeParse({ cohorteId: PROGRAMA, motivo: "  Se cerró antes de tiempo  " })
        .data?.motivo,
    ).toBe("Se cerró antes de tiempo");
  });
});

describe("códigos de sede y de grupo", () => {
  it.each(["BOG", "PAN", "COL-UY", "PAY-UY"])("la sede %s es válida", (codigo) => {
    expect(NuevaSede.safeParse({ paisId: SEDE_A, codigo, nombre: "Sede" }).success).toBe(true);
  });

  it("normaliza el código de sede a mayúsculas y rechaza formatos raros", () => {
    expect(
      NuevaSede.safeParse({ paisId: SEDE_A, codigo: " bog ", nombre: "Bogotá" }).data?.codigo,
    ).toBe("BOG");
    expect(NuevaSede.safeParse({ paisId: SEDE_A, codigo: "BOGO", nombre: "X" }).success).toBe(
      false,
    );
    expect(NuevaSede.safeParse({ paisId: SEDE_A, codigo: "COL-URU", nombre: "X" }).success).toBe(
      false,
    );
  });

  it("el código de programa usa mayúsculas, números y guiones", () => {
    expect(NuevoPrograma.safeParse({ codigo: "jc-on", nombre: "JC ON" }).data?.codigo).toBe(
      "JC-ON",
    );
    expect(NuevoPrograma.safeParse({ codigo: "JC ON", nombre: "JC ON" }).success).toBe(false);
  });

  it("el grupo es el código de su sede seguido de dos dígitos", () => {
    expect(codigoGrupoValido("BOG", "BOG-01")).toBe(true);
    expect(codigoGrupoValido("COL-UY", "COL-UY-12")).toBe(true);
    expect(codigoGrupoValido("BOG", "BAQ-01")).toBe(false);
    expect(codigoGrupoValido("BOG", "BOG-1")).toBe(false);
    expect(codigoGrupoValido("COL-UY", "COLXUY-01")).toBe(false);
  });

  it("propone el siguiente código libre de la sede", () => {
    expect(siguienteCodigoGrupo("BOG", [])).toBe("BOG-01");
    expect(siguienteCodigoGrupo("BOG", ["BOG-01", "BOG-02", "BAQ-03"])).toBe("BOG-03");
    expect(siguienteCodigoGrupo("BOG", ["BOG-02"])).toBe("BOG-01");
    const llenos = Array.from({ length: 99 }, (_, i) => `PAN-${String(i + 1).padStart(2, "0")}`);
    expect(siguienteCodigoGrupo("PAN", llenos)).toBeNull();
  });
});
