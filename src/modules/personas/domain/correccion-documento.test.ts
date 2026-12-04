import { describe, expect, it } from "vitest";

import {
  CorreccionDocumento,
  prepararDocumento,
  type TipoDocumentoDisponible,
} from "./correccion-documento";

const CEDULA_PA: TipoDocumentoDisponible = {
  id: "t-pa",
  nombre: "Cédula",
  pais: "PA",
  codigo: "cedula",
  formato: "cedula_pa",
  minimo: 5,
  maximo: 15,
};
const PASAPORTE_CO: TipoDocumentoDisponible = {
  id: "t-pas",
  nombre: "Pasaporte",
  pais: "CO",
  codigo: "pasaporte",
  formato: "alfanumerico",
  minimo: 5,
  maximo: 20,
};
const actual = { tipoDocumentoId: "t-otro", numeroDocumento: "1000000001" };

describe("prepararDocumento (HU-06)", () => {
  it("la cédula de Panamá conserva sus guiones, sin espacios ni puntos", () => {
    expect(prepararDocumento(CEDULA_PA, actual, " 8 - 12 - 3456 ")).toEqual({
      ok: true,
      numero: "8-12-3456",
    });
  });

  it("un pasaporte queda en mayúsculas, sin espacios ni guiones", () => {
    expect(prepararDocumento(PASAPORTE_CO, actual, "ab-123 456")).toEqual({
      ok: true,
      numero: "AB123456",
    });
  });

  it("rechaza un número que no tiene la forma del tipo", () => {
    expect(prepararDocumento(CEDULA_PA, actual, "8123456").ok).toBe(false);
  });

  it("mismo tipo y mismo número normalizado: no hay nada que corregir", () => {
    const r = prepararDocumento(
      PASAPORTE_CO,
      { tipoDocumentoId: "t-pas", numeroDocumento: "AB123456" },
      "ab 123456",
    );
    expect(r.ok).toBe(false);
  });
});

describe("CorreccionDocumento", () => {
  it("recorta el motivo y exige entre 10 y 500 caracteres", () => {
    const base = {
      personaId: "00000000-0000-4000-8000-000000000001",
      tipoDocumentoId: "00000000-0000-4000-8000-000000000002",
      numero: "1000000001",
    };
    expect(CorreccionDocumento.safeParse({ ...base, motivo: "  123456789  " }).success).toBe(false);
    expect(CorreccionDocumento.safeParse({ ...base, motivo: "x".repeat(501) }).success).toBe(false);
    expect(CorreccionDocumento.parse({ ...base, motivo: "  Número mal digitado  " }).motivo).toBe(
      "Número mal digitado",
    );
  });
});
