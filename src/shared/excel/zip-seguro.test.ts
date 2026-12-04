import { deflateRawSync } from "node:zlib";

import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { comprobarXlsx } from "./zip-seguro";

// ZIP mínimo armado a mano (sin CRC: comprobarXlsx no lo revisa; ExcelJS sí).
type Entrada = { nombre: string; datos: Buffer; metodo?: 0 | 8 | 12 };

type Trampa = {
  zip64?: boolean;
  /** Entradas que declara el fin del directorio (por defecto, todas). */
  declaradas?: number;
  tamanoDirectorio?: number;
  /** Bytes antes del ZIP (con los desplazamientos sin corregir). */
  prefijo?: number;
};

function zipDe(
  entradas: Entrada[],
  { zip64 = false, declaradas, tamanoDirectorio, prefijo = 0 }: Trampa = {},
): Buffer {
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let desplazamiento = 0;
  for (const { nombre, datos, metodo = 8 } of entradas) {
    const contenido = metodo === 8 ? deflateRawSync(datos) : datos;
    const n = Buffer.from(nombre, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(metodo, 8);
    local.writeUInt32LE(contenido.length, 18);
    local.writeUInt32LE(datos.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(metodo, 10);
    central.writeUInt32LE(contenido.length, 20);
    central.writeUInt32LE(datos.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(desplazamiento, 42);
    locales.push(local, n, contenido);
    centrales.push(central, n);
    desplazamiento += 30 + n.length + contenido.length;
  }
  const directorio = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(zip64 ? 0xffff : (declaradas ?? entradas.length), 8);
  fin.writeUInt16LE(zip64 ? 0xffff : (declaradas ?? entradas.length), 10);
  fin.writeUInt32LE(tamanoDirectorio ?? directorio.length, 12);
  fin.writeUInt32LE(desplazamiento, 16);
  return Buffer.concat([Buffer.alloc(prefijo), ...locales, directorio, fin]);
}

const hojaCon = (filas: number) =>
  Buffer.from(
    `<worksheet><sheetData>${Array.from({ length: filas }, (_, i) => `<row r="${i + 1}"><c/></row>`).join("")}</sheetData></worksheet>`,
  );

const LIMITES = { totalDescomprimido: 10_000, entradas: 10, filas: 5, celdas: 8 };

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
