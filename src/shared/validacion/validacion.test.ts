import { describe, expect, it } from "vitest";

import {
  CELULAR_POR_PAIS,
  candidatosCelular,
  formatearCelular,
  normalizarCelular,
} from "./celular";
import { correoValido, normalizarCorreo, sugerenciaCorreo } from "./correo";
import {
  alfanumerico,
  cedulaEcuador,
  cedulaPanama,
  cedulaUruguay,
  dniArgentina,
  normalizarDocumento,
  numerico,
} from "./documento";

// Casos portados de convocatoria-jc (tests/validacion.test.ts) y proyecto-final-jc, más los de HU-05.
// Todos los datos son ficticios.

describe("documento", () => {
  it.each([
    ["1.000.000.001", "1000000001"],
    [" 1 000 000 001 ", "1000000001"],
    ["1.234.567-2", "12345672"],
    ["ab 123", "AB123"],
    ["8-123-4567", "81234567"],
  ])("la clave de búsqueda de %j es %j", (entrada, clave) => {
    expect(normalizarDocumento(entrada)).toBe(clave);
  });

  it("reglas genéricas", () => {
    expect(numerico("1.023.456.789", 6, 10)).toBe(true);
    expect(numerico("11111111", 6, 10)).toBe(false);
    expect(numerico("12A456", 6, 10)).toBe(false);
    expect(alfanumerico("AB123456", 6, 12)).toBe(true);
    expect(alfanumerico("ABCDEF", 6, 12)).toBe(false);
  });

  it("cédula de Ecuador con dígito verificador", () => {
    expect(cedulaEcuador("1710034065")).toBe(true);
    expect(cedulaEcuador("171003406-5")).toBe(true);
    expect(cedulaEcuador("1710034064")).toBe(false);
    expect(cedulaEcuador("9910034065")).toBe(false);
  });

  it("cédula de Uruguay con dígito verificador", () => {
    expect(cedulaUruguay("1.234.567-2")).toBe(true);
    expect(cedulaUruguay("12345672")).toBe(true);
    expect(cedulaUruguay("12345673")).toBe(false);
  });

  it("cédula de Panamá y DNI argentino", () => {
    expect(cedulaPanama("8-123-4567")).toBe(true);
    expect(cedulaPanama("pe-12-345")).toBe(true);
    expect(cedulaPanama("4AV-12-345")).toBe(true);
    expect(cedulaPanama("14-123-4567")).toBe(false);
    expect(cedulaPanama("8123 4567")).toBe(false);
    expect(dniArgentina("30.123.456")).toBe(true);
    expect(dniArgentina("123456")).toBe(false);
  });
});

describe("correo", () => {
  it("normaliza y valida el formato", () => {
    expect(normalizarCorreo(" Persona.Uno@EJEMPLO.test ")).toBe("persona.uno@ejemplo.test");
    expect(correoValido("ana@gmail.com")).toBe(true);
    expect(correoValido("ana@@gmail.com")).toBe(false);
    expect(correoValido("ana..p@gmail.com")).toBe(false);
    expect(correoValido(".ana@gmail.com")).toBe(false);
    expect(correoValido("ana.@gmail.com")).toBe(false);
  });

  it("sugiere el dominio en tipeos comunes", () => {
    expect(sugerenciaCorreo("ana@gmial.com")).toBe("ana@gmail.com");
    expect(sugerenciaCorreo("ana@hotmial.com")).toBe("ana@hotmail.com");
    expect(sugerenciaCorreo("ana@gmail.com")).toBeNull();
    expect(sugerenciaCorreo("ana@colegio.edu.co")).toBeNull();
  });
});

describe("celular", () => {
  it.each([
    ["300 000 0001", "CO", "+573000000001"],
    ["+57 300 000 0001", null, "+573000000001"],
    ["0057 300-000-0001", null, "+573000000001"],
    ["573000000001", null, "+573000000001"],
    ["099 000 0001", "EC", "+593990000001"],
    ["+593 99 000 0001", "UY", "+593990000001"],
    ["6000-0001", "PA", "+50760000001"],
    ["099 000 001", "UY", "+59899000001"],
    ["(598) 99 000 001", null, "+59899000001"],
  ] as const)("%j (país %s) se guarda como %s", (texto, pais, e164) => {
    expect(normalizarCelular(texto, pais)).toBe(e164);
  });

  it.each([
    ["300 000", "CO"],
    ["300abc0001", "CO"],
    ["3333333333", "CO"],
    ["+57 200 000 0001", "CO"],
    ["6000-0001", null],
    ["", "CO"],
  ] as const)("rechaza %j (país %s)", (texto, pais) => {
    expect(normalizarCelular(texto, pais)).toBeNull();
  });

  it.each([
    ["300 000 0001", ["+573000000001"]],
    ["+57 300 000 0001", ["+573000000001"]],
    ["0991234567", ["+593991234567"]],
    ["99 123 456", ["+59899123456"]],
    ["6123 4567", ["+50761234567"]],
    ["1000000001", []],
    ["hola", []],
  ])("para buscar %j prueba %j", (texto, candidatos) => {
    expect(candidatosCelular(texto)).toEqual(candidatos);
  });

  it("formatea para mostrar", () => {
    expect(formatearCelular("+573001234567")).toBe("+57 300 123 4567");
    expect(formatearCelular("+593991234567")).toBe("+593 99 123 4567");
    expect(formatearCelular("+50761234567")).toBe("+507 6123 4567");
    expect(formatearCelular("+59899214367")).toBe("+598 99 214 367");
    expect(formatearCelular("+1555")).toBe("+1555");
  });

  it("cubre los cuatro países de la plataforma", () => {
    expect(Object.keys(CELULAR_POR_PAIS).sort()).toEqual(["CO", "EC", "PA", "UY"]);
  });
});
