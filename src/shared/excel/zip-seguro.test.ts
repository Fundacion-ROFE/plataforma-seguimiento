import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { zipDe } from "../../../tests/soporte/zip-de-prueba";

import { areaDeRangos, comprobarXlsx } from "./zip-seguro";

const hojaCon = (filas: number) =>
  Buffer.from(
    `<worksheet><sheetData>${Array.from({ length: filas }, (_, i) => `<row r="${i + 1}"><c/></row>`).join("")}</sheetData></worksheet>`,
  );

const LIMITES = {
  totalDescomprimido: 10_000,
  entradas: 10,
  filas: 5,
  celdas: 8,
  textosYEstilos: 8,
  areaRangos: 100,
};

describe("comprobarXlsx", () => {
  it("acepta un libro de Excel real", async () => {
    const libro = new ExcelJS.Workbook();
    libro.addWorksheet("Plantilla importación").addRow(["Nombres", "Apellidos"]);
    const bytes = await libro.xlsx.writeBuffer();
    expect(comprobarXlsx(bytes as ArrayBuffer)).toEqual({ ok: true });
  });

  it("acepta un ZIP dentro de los límites, comprimido o guardado sin comprimir", () => {
    const zip = zipDe([
      { nombre: "xl/worksheets/sheet1.xml", datos: hojaCon(5) },
      { nombre: "[Content_Types].xml", datos: Buffer.from("<Types/>"), metodo: 0 },
    ]);
    expect(comprobarXlsx(zip, LIMITES)).toEqual({ ok: true });
  });

  it("rechaza una bomba zip: poco comprimido, mucho al descomprimir", () => {
    const bomba = zipDe([{ nombre: "xl/sharedStrings.xml", datos: Buffer.alloc(50_000) }]);
    expect(bomba.length).toBeLessThan(1_000);
    expect(comprobarXlsx(bomba, LIMITES)).toEqual({ ok: false, motivo: "formato" });
  });

  it("rechaza la suma de varias entradas que pasa el límite", () => {
    const zip = zipDe(
      Array.from({ length: 3 }, (_, i) => ({ nombre: `xl/a${i}.xml`, datos: Buffer.alloc(4_000) })),
    );
    expect(comprobarXlsx(zip, LIMITES)).toEqual({ ok: false, motivo: "formato" });
  });

  it("rechaza demasiadas filas en las hojas", () => {
    const zip = zipDe([
      { nombre: "xl/worksheets/sheet1.xml", datos: hojaCon(3) },
      { nombre: "xl/worksheets/sheet2.xml", datos: hojaCon(3) },
    ]);
    expect(comprobarXlsx(zip, LIMITES)).toEqual({ ok: false, motivo: "demasiadas" });
  });

  it.each([
    ["A1", 1],
    ["A1:C3", 9],
    ["$A$4:$V$5", 44],
    ["E4:L9 N4:U9", 96],
    ["'Hoja 1'!$A$1:$B$2,'Hoja 1'!$D$1", 5],
    ["A1:XFD1048576", 16384 * 1048576],
  ])("areaDeRangos(%j) = %d", (texto, area) => {
    expect(areaDeRangos(texto)).toBe(area);
  });

  it.each([
    ['<mergeCells><mergeCell ref="A1:XFD1048576"/></mergeCells>', "combinación de celdas"],
    [
      '<dataValidations><dataValidation type="list" sqref="A1:XFD1048576"/></dataValidations>',
      "validación de datos",
    ],
    [
      '<definedNames><definedName name="x">Hoja!$A$1:$XFD$1048576</definedName></definedNames>',
      "nombre definido",
    ],
  ])("rechaza un rango enorme en %s (aunque el archivo pese 1 KB)", (xml) => {
    const zip = zipDe([{ nombre: "xl/cualquier.xml", datos: Buffer.from(xml) }]);
    expect(zip.length).toBeLessThan(1_000);
    expect(comprobarXlsx(zip, LIMITES)).toEqual({ ok: false, motivo: "demasiadas" });
  });

  it.each(["a-b", "é", "x.y"])("cuenta las filas con el prefijo %s:", (prefijo) => {
    const filas = `<${prefijo}:row/>`.repeat(6);
    const zip = zipDe([{ nombre: "xl/worksheets/s1.xml", datos: Buffer.from(`<w>${filas}</w>`) }]);
    expect(comprobarXlsx(zip, LIMITES)).toEqual({ ok: false, motivo: "demasiadas" });
  });

  it("rechaza demasiados textos compartidos o estilos", () => {
    const zip = zipDe([{ nombre: "xl/sharedStrings.xml", datos: Buffer.from("<si/>".repeat(9)) }]);
    expect(comprobarXlsx(zip, LIMITES)).toEqual({ ok: false, motivo: "demasiadas" });
  });

  it("rechaza un nombre local distinto del central (JSZip usaría el local)", () => {
    const zip = zipDe([{ nombre: "a.bin", datos: hojaCon(1) }]);
    const local = Buffer.from("xl/worksheets/s1.xml".slice(0, 5));
    local.copy(zip, 30);
    expect(comprobarXlsx(zip, LIMITES)).toEqual({ ok: false, motivo: "formato" });
  });

  it("rechaza demasiadas celdas, y cuenta las hojas aunque su ruta no empiece por xl/", () => {
    const celdas = zipDe([
      { nombre: "xl/worksheets/sheet1.xml", datos: Buffer.from(`<row>${"<c/>".repeat(9)}</row>`) },
    ]);
    expect(comprobarXlsx(celdas, LIMITES)).toEqual({ ok: false, motivo: "demasiadas" });
    const escondida = zipDe([{ nombre: "x/xl/worksheets/sheet1.xml", datos: hojaCon(6) }]);
    expect(comprobarXlsx(escondida, LIMITES)).toEqual({ ok: false, motivo: "demasiadas" });
  });

  it("rechaza los ZIP que JSZip leería distinto: entradas de más, ZIP64 por otro campo, bytes antes", () => {
    const bomba = { nombre: "xl/sharedStrings.xml", datos: Buffer.alloc(50_000) };
    const inocente = { nombre: "a.xml", datos: Buffer.from("<a/>") };
    expect(comprobarXlsx(zipDe([inocente, bomba], { declaradas: 1 }), LIMITES)).toEqual({
      ok: false,
      motivo: "formato",
    });
    expect(comprobarXlsx(zipDe([inocente], { tamanoDirectorio: 0xffffffff }), LIMITES)).toEqual({
      ok: false,
      motivo: "formato",
    });
    expect(comprobarXlsx(zipDe([inocente], { prefijo: 64 }), LIMITES)).toEqual({
      ok: false,
      motivo: "formato",
    });
  });

  it("rechaza demasiadas entradas, ZIP64, métodos desconocidos y archivos dañados", () => {
    const muchas = zipDe(
      Array.from({ length: 11 }, (_, i) => ({ nombre: `x${i}`, datos: Buffer.from("a") })),
    );
    expect(comprobarXlsx(muchas, LIMITES)).toEqual({ ok: false, motivo: "formato" });
    const zip64 = zipDe([{ nombre: "a", datos: Buffer.from("a") }], { zip64: true });
    expect(comprobarXlsx(zip64, LIMITES)).toEqual({ ok: false, motivo: "formato" });
    const bzip2 = zipDe([{ nombre: "a", datos: Buffer.from("a"), metodo: 12 }]);
    expect(comprobarXlsx(bzip2, LIMITES)).toEqual({ ok: false, motivo: "formato" });
    const bueno = zipDe([{ nombre: "a", datos: Buffer.from("hola") }]);
    expect(comprobarXlsx(bueno.subarray(0, bueno.length - 30), LIMITES).ok).toBe(false);
    expect(comprobarXlsx(Buffer.from("Nombres;Apellidos\nAna;Ficticia"), LIMITES)).toEqual({
      ok: false,
      motivo: "formato",
    });
    expect(comprobarXlsx(new Uint8Array(0), LIMITES)).toEqual({ ok: false, motivo: "formato" });
  });
});
