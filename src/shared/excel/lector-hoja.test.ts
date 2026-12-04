import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { xlsxDe } from "../../../tests/soporte/zip-de-prueba";

import { fechaDeSerie, leerHojaXlsx } from "./lector-hoja";

const primera = () => 0;
const datos = (filas: string) => `<sheetData>${filas}</sheetData>`;

describe("leerHojaXlsx", () => {
  it("lee un libro de ExcelJS: textos compartidos, números, booleanos, fórmulas y la hoja elegida", async () => {
    const libro = new ExcelJS.Workbook();
    libro.addWorksheet("Otra").addRow(["no"]);
    const hoja = libro.addWorksheet("Plantilla importación");
    hoja.getRow(2).values = ["Ana", 1000000123, true, { formula: "1+1", result: 2 }];
    hoja.getCell("F2").value = { richText: [{ text: "Ri" }, { text: "co" }] };
    const bytes = (await libro.xlsx.writeBuffer()) as ArrayBuffer;
    const r = leerHojaXlsx(bytes, (nombres) => nombres.indexOf("Plantilla importación"));
    expect(r).toEqual({
      ok: true,
      hoja: "Plantilla importación",
      fecha1904: false,
      filas: [{ numero: 2, celdas: ["Ana", 1000000123, true, 2, undefined, "Rico"] }],
    });
  });

  it("usa la primera hoja si no encuentra la pedida", () => {
    const zip = xlsxDe([
      {
        nombre: "Uno",
        xml: datos('<row r="1"><c r="A1" t="inlineStr"><is><t>a</t></is></c></row>'),
      },
      { nombre: "Dos", xml: datos("") },
    ]);
    const r = leerHojaXlsx(zip, () => -1);
    expect(r.ok && r.hoja).toBe("Uno");
  });

  it("lee textos en línea, textos compartidos sin la fonética y deja vacías las celdas con error", () => {
    const zip = xlsxDe(
      [
        {
          nombre: "H",
          xml: datos(
            '<row r="3"><c r="B3" t="s"><v>1</v></c><c r="C3" t="e"><v>#N/A</v></c><c r="D3" t="inlineStr"><is><t>en </t><r><t>línea</t></r></is></c><c r="E3" t="s"><v>99</v></c></row>',
          ),
        },
      ],
      {
        compartidos:
          "<si><t>cero</t></si><si><r><t>u</t></r><r><t>no</t></r><rPh><t>ウノ</t></rPh></si>",
      },
    );
    expect(leerHojaXlsx(zip, primera)).toMatchObject({
      ok: true,
      filas: [{ numero: 3, celdas: [undefined, "uno", undefined, "en línea"] }],
    });
  });

  it("acepta prefijos de espacio de nombres y celdas sin referencia", () => {
    const zip = xlsxDe([
      {
        nombre: "H",
        xml: "<x:sheetData><x:row><x:c><x:v>7</x:v></x:c><x:c><x:v>8</x:v></x:c></x:row></x:sheetData>",
      },
    ]);
    expect(leerHojaXlsx(zip, primera)).toMatchObject({ filas: [{ numero: 1, celdas: [7, 8] }] });
  });

  it("marca los libros con fechas desde 1904", () => {
    const zip = xlsxDe([{ nombre: "H", xml: datos("") }], {
      libroPr: '<workbookPr date1904="1"/>',
    });
    expect(leerHojaXlsx(zip, primera)).toMatchObject({ ok: true, fecha1904: true });
  });

  // Libros de pocos KB que con ExcelJS reservaban miles de millones de objetos (cuarta revisión de
  // seguridad de HU-04): aquí las columnas, las combinaciones y los rangos no se leen, y la fila tiene
  // que ser un número válido.
  it.each([
    ['<cols><col min="1" max="2000000000" width="9"/></cols>', "una columna con max enorme"],
    [
      '<mergeCells><mergeCell ref="A1:XFD00000001048576"/></mergeCells>',
      "una combinación con ceros a la izquierda",
    ],
    [
      "<mergeCells><mergeCell ref='A1:XFD1048576'/></mergeCells>",
      "una combinación con comillas simples",
    ],
    [
      '<dataValidations><dataValidation sqref="A1:&#88;FD1048576"/></dataValidations>',
      "una validación con entidades",
    ],
  ])("ignora %s sin reservar memoria", (extra) => {
    const zip = xlsxDe([
      {
        nombre: "H",
        xml: extra + datos('<row r="2"><c r="A2"><v>1</v></c></row>'),
      },
    ]);
    const inicio = performance.now();
    const r = leerHojaXlsx(zip, primera, {
      totalDescomprimido: 10_000,
      entradas: 10,
      filas: 10,
      celdas: 10,
      textosYEstilos: 10,
      areaRangos: Number.POSITIVE_INFINITY,
    });
    expect(performance.now() - inicio).toBeLessThan(1_000);
    expect(r).toMatchObject({ ok: true, filas: [{ numero: 2, celdas: [1] }] });
  });

  it.each([
    ['<row r="4294967295"><c><v>1</v></c></row>', "una fila mayor que 1.048.576"],
    ['<row r="1048577"/>', "la fila 1.048.577"],
    ['<row r="0"/>', "la fila 0"],
    ['<row r="1.5"/>', "una fila con decimales"],
    ['<row r="3"/><row r="2"/>', "filas fuera de orden"],
    ['<row r="2"/><row r="2"/>', "una fila repetida"],
    ['<row r="1"><c r="XFE1"><v>1</v></c></row>', "una columna después de XFD"],
    ['<row r="1"><c r="A0"><v>1</v></c></row>', "una referencia de celda inválida"],
  ])("rechaza %s", (filas) => {
    const zip = xlsxDe([{ nombre: "H", xml: datos(filas) }]);
    expect(leerHojaXlsx(zip, primera)).toEqual({ ok: false, motivo: "formato" });
  });

  // Quinta revisión de seguridad de HU-04: textos largos repetidos, columnas lejanas y prefijos que el
  // conteo de abrirXlsx no reconocía.
  const SIN_TOPE_ZIP = {
    totalDescomprimido: 10_000_000,
    entradas: 10,
    filas: 100,
    celdas: 1_000,
    textosYEstilos: 10,
    areaRangos: 10,
  };
  const HOJA = { columnas: 64, largoTexto: 100, caracteres: 1_000 };

  it("rechaza un texto compartido o en línea más largo que el tope", () => {
    const largo = "x".repeat(101);
    const compartido = xlsxDe(
      [{ nombre: "H", xml: datos('<row r="1"><c r="A1" t="s"><v>0</v></c></row>') }],
      {
        compartidos: `<si><t>${largo}</t></si>`,
      },
    );
    const enLinea = xlsxDe([
      {
        nombre: "H",
        xml: datos(`<row r="1"><c r="A1" t="inlineStr"><is><t>${largo}</t></is></c></row>`),
      },
    ]);
    const valor = xlsxDe([
      { nombre: "H", xml: datos(`<row r="1"><c r="A1" t="str"><v>${largo}</v></c></row>`) },
    ]);
    for (const zip of [compartido, enLinea, valor])
      expect(leerHojaXlsx(zip, primera, SIN_TOPE_ZIP, HOJA)).toEqual({
        ok: false,
        motivo: "demasiadas",
      });
  });

  it("no multiplica un texto compartido referido por muchas celdas: suma los caracteres guardados", () => {
    const celdas = Array.from(
      { length: 11 },
      (_, i) => `<c r="${String.fromCharCode(65 + i)}1" t="s"><v>0</v></c>`,
    );
    const zip = xlsxDe([{ nombre: "H", xml: datos(`<row r="1">${celdas.join("")}</row>`) }], {
      compartidos: `<si><t>${"x".repeat(100)}</t></si>`,
    });
    expect(leerHojaXlsx(zip, primera, SIN_TOPE_ZIP, HOJA)).toEqual({
      ok: false,
      motivo: "demasiadas",
    });
  });

  it("ignora las columnas después de la 64 (sin arreglos con huecos grandes)", () => {
    const zip = xlsxDe([
      {
        nombre: "H",
        xml: datos(
          '<row r="1"><c r="B1"><v>1</v></c><c r="AMJ1" t="b"><v>1</v></c><c r="CRV1" t="b"><v>1</v></c></row>',
        ),
      },
    ]);
    const r = leerHojaXlsx(zip, primera, SIN_TOPE_ZIP, HOJA);
    expect(r).toMatchObject({ ok: true, filas: [{ numero: 1, celdas: [undefined, 1] }] });
    expect(r.ok && r.filas[0]!.celdas.length).toBe(2);
  });

  it.each([
    ["<a-b:row/>", "a-b:"],
    ["<é:row/>", "é:"],
  ])("cuenta las filas con prefijos como %s, en el ZIP y al leer", (fila) => {
    const zip = xlsxDe([{ nombre: "H", xml: `<sheetData>${fila.repeat(101)}</sheetData>` }]);
    expect(leerHojaXlsx(zip, primera, SIN_TOPE_ZIP, HOJA)).toEqual({
      ok: false,
      motivo: "demasiadas",
    });
    expect(
      leerHojaXlsx(zip, primera, { ...SIN_TOPE_ZIP, filas: Number.POSITIVE_INFINITY }, { ...HOJA }),
    ).toMatchObject({ ok: true });
  });

  it("cuenta las filas y celdas con prefijos que llevan punto", () => {
    const filas = "<x.y:row><x.y:c><x.y:v>1</x.y:v></x.y:c></x.y:row>".repeat(101);
    const zip = xlsxDe([{ nombre: "H", xml: `<sheetData>${filas}</sheetData>` }]);
    expect(leerHojaXlsx(zip, primera, SIN_TOPE_ZIP, HOJA)).toEqual({
      ok: false,
      motivo: "demasiadas",
    });
  });

  it("rechaza XML mal formado, un libro sin hojas o sin la parte de la hoja", () => {
    expect(leerHojaXlsx(xlsxDe([{ nombre: "H", xml: "<sheetData><row>" }]), primera)).toEqual({
      ok: false,
      motivo: "formato",
    });
    expect(leerHojaXlsx(xlsxDe([]), primera)).toEqual({ ok: false, motivo: "vacio" });
  });

  it("devuelve el motivo de la revisión del ZIP (bomba, demasiadas filas)", () => {
    const filas = Array.from({ length: 30 }, (_, i) => `<row r="${i + 1}"/>`).join("");
    const zip = xlsxDe([{ nombre: "H", xml: datos(filas) }]);
    expect(
      leerHojaXlsx(zip, primera, {
        totalDescomprimido: 100_000,
        entradas: 10,
        filas: 20,
        celdas: 10,
        textosYEstilos: 10,
        areaRangos: 10,
      }),
    ).toEqual({ ok: false, motivo: "demasiadas" });
  });
});

describe("fechaDeSerie", () => {
  it.each([
    [39572, false, "2008-05-04"],
    [39572.75, false, "2008-05-04"],
    [38110, true, "2008-05-04"],
    [1, false, "1899-12-31"],
    [2958465, false, "9999-12-31"],
  ])("fechaDeSerie(%d, %s) = %s", (serie, fecha1904, esperada) => {
    expect(fechaDeSerie(serie, fecha1904)).toBe(esperada);
  });

  it.each([0, -5, 2958466, 1e15, Number.NaN])("no es fecha: %d", (serie) => {
    expect(fechaDeSerie(serie)).toBeNull();
  });
});
