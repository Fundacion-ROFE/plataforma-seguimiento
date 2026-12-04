import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { textoCelda } from "./celdas";
import { libroXlsx, sinFormula } from "./exportar";

describe("textoCelda", () => {
  it.each([
    [null, ""],
    ["  texto  ", "texto"],
    [1000000001, "1000000001"],
    [573001234567, "573001234567"],
    [12.5, "12.5"],
    [new Date(Date.UTC(2008, 0, 15)), "2008-01-15"],
    [{ richText: [{ text: "Ana " }, { text: "María" }] }, "Ana María"],
    [{ text: "ana@correo.test", hyperlink: "mailto:ana@correo.test" }, "ana@correo.test"],
    [{ formula: "A1+1", result: 42 }, "42"],
    [{ error: "#N/A" }, ""],
  ])("%o → %s", (valor, esperado) => {
    expect(textoCelda(valor)).toBe(esperado);
  });
});

describe("sinFormula", () => {
  it.each(["=1+1", "+57300", "-2", "@SUMA", " =A1", "＝A1", "\tx", "\rx"])(
    "neutraliza %j",
    (texto) => {
      expect(sinFormula(texto)).toBe(`'${texto}`);
    },
  );
  it("deja igual los textos normales y los números", () => {
    expect(sinFormula("Ana")).toBe("Ana");
    expect(sinFormula(5)).toBe(5);
  });
});

describe("libroXlsx", () => {
  it("escribe el encabezado y las filas sin fórmulas", async () => {
    const bytes = await libroXlsx([
      {
        nombre: "Vista previa",
        columnas: [{ titulo: "Fila" }, { titulo: "Nombre" }],
        filas: [[6, '=HIPERVINCULO("x")']],
      },
    ]);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(bytes.buffer as ArrayBuffer);
    const hoja = libro.getWorksheet("Vista previa")!;
    expect(hoja.getRow(1).getCell(2).value).toBe("Nombre");
    expect(hoja.getRow(2).getCell(2).value).toBe('\'=HIPERVINCULO("x")');
    expect(hoja.getRow(2).getCell(2).formula).toBeUndefined();
  });
});
