import { describe, expect, it } from "vitest";

import { interpretarBusqueda } from "./busqueda";
import {
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  type ReglaDocumento,
} from "./tipos-documento";

// Datos ficticios (patrón 10000000XX, @ejemplo.test y celulares de relleno).

describe("interpretarBusqueda (HU-05: con o sin puntos, espacios o mayúsculas)", () => {
  it.each(["1.000.000.001", " 1000000001 ", "1 000 000 001", "1-000-000-001"])(
    "el documento %j se busca como 1000000001",
    (texto) => {
      expect(interpretarBusqueda(texto)?.documento).toBe("1000000001");
    },
  );

  it("un documento con letras se busca en mayúsculas", () => {
    expect(interpretarBusqueda("ab 000 007")).toEqual({
      documento: "AB000007",
      correo: null,
      celulares: [],
    });
  });

  it("la cédula de Panamá se encuentra con o sin guiones", () => {
    expect(interpretarBusqueda("8-100-1004")?.documento).toBe("81001004");
    expect(interpretarBusqueda("8 100 1004")?.documento).toBe("81001004");
  });

  it.each([" Ana.Ficticia@EJEMPLO.test ", "ANA.FICTICIA@ejemplo.test"])(
    "el correo %j se busca en minúsculas y sin espacios",
    (texto) => {
      expect(interpretarBusqueda(texto)).toEqual({
        documento: null,
        correo: "ana.ficticia@ejemplo.test",
        celulares: [],
      });
    },
  );

  it.each(["+57 300 000 0001", "0057 300 000 0001", "57 300-000-0001"])(
    "el celular %j se busca en E.164",
    (texto) => {
      expect(interpretarBusqueda(texto)?.celulares).toEqual(["+573000000001"]);
    },
  );

  it("10 dígitos de Colombia se buscan como documento y como celular a la vez", () => {
    expect(interpretarBusqueda("300 000 0001")).toEqual({
      documento: "3000000001",
      correo: null,
      celulares: ["+573000000001"],
    });
  });

  it.each(["abc", "123", "ana@", "@ejemplo.test", "--"])("%j no es un dato buscable", (texto) => {
    expect(interpretarBusqueda(texto)).toBeNull();
  });
});

describe("tipos de documento", () => {
  const regla = (cambios: Partial<ReglaDocumento>): ReglaDocumento => ({
    pais: "CO",
    codigo: "cc",
    formato: "numerico",
    minimo: 6,
    maximo: 10,
    ...cambios,
  });

  it.each([
    ["numerico", "1.000.000.001", "1000000001"],
    ["alfanumerico", "ab-000 007", "AB000007"],
    ["cedula_pa", " 8-100-1004 ", "8-100-1004"],
    ["cedula_pa", "pe.12-345", "PE12-345"],
    ["cedula_pa", "8-0123-004567", "8-123-4567"],
    ["cedula_pa", "PE-012-0345", "PE-12-345"],
    ["cedula_pa", "8-0-4567", "8-0-4567"],
  ] as const)("normaliza %s %j como %j", (formato, valor, esperado) => {
    expect(normalizarNumeroDocumento(formato, valor)).toBe(esperado);
  });

  it("valida la forma y la longitud de cada tipo", () => {
    expect(numeroDocumentoValido(regla({}), "1.000.000.001")).toBe(true);
    expect(numeroDocumentoValido(regla({}), "1111111")).toBe(false);
    expect(numeroDocumentoValido(regla({}), "12345")).toBe(false);
    expect(
      numeroDocumentoValido(
        regla({ codigo: "pasaporte", formato: "alfanumerico", minimo: 5, maximo: 15 }),
        "AB000007",
      ),
    ).toBe(true);
  });

  it("aplica los dígitos verificadores de Ecuador y Uruguay y la forma de Panamá", () => {
    const ec = regla({ pais: "EC", codigo: "cedula", minimo: 10, maximo: 10 });
    expect(numeroDocumentoValido(ec, "1710034065")).toBe(true);
    expect(numeroDocumentoValido(ec, "1710034064")).toBe(false);
    const uy = regla({ pais: "UY", codigo: "ci", minimo: 6, maximo: 8 });
    expect(numeroDocumentoValido(uy, "1.234.567-2")).toBe(true);
    expect(numeroDocumentoValido(uy, "12345673")).toBe(false);
    const pa = regla({ pais: "PA", codigo: "cedula", formato: "cedula_pa", minimo: 5, maximo: 15 });
    expect(numeroDocumentoValido(pa, "8-100-1004")).toBe(true);
    expect(numeroDocumentoValido(pa, "81001004")).toBe(false);
    const ar = regla({ pais: "UY", codigo: "dni_ar", minimo: 7, maximo: 8 });
    expect(numeroDocumentoValido(ar, "30.123.456")).toBe(true);
  });
});
