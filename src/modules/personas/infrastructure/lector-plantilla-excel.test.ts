import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { COLUMNAS_PLANTILLA } from "../domain/plantilla-importacion";
import { leerPlantillaExcel } from "./lector-plantilla-excel";

// Libros inventados con la forma de la plantilla (datos ficticios).
const ENCABEZADOS = [
  ...Object.values(COLUMNAS_PLANTILLA).map((n) => n[0]!),
  "Usuario Q10",
  "Contraseña Q10",
];
const CLAVE_Q10 = "clave-secreta-ficticia-123";

const EJEMPLO = [
  "Jóvenes creaTIvos",
  2027,
  "Colombia",
  "Bogotá",
  "BOG-01",
  "CC",
  1000000000,
  "Ana María",
  "Ejemplo Prueba",
  "ana.ejemplo@correo.com",
  "+573000000000",
  "",
  "2008-01-15",
  "Femenino",
  "Colegio",
  11,
  "Colegio de Ejemplo",
  "Visa",
  "Ruta básica",
  "monitor.ejemplo@tocaunavida.org",
  "ana.ejemplo@correo.com",
  "(ficticia)",
];
const DATO = [
  "Jóvenes creaTIvos",
  2027,
  "Colombia",
  "Bogotá",
  "BOG-01",
  "CC",
  1000000123,
  "Luis",
  "Ficticio",
  { text: "luis@correo.test", hyperlink: "mailto:luis@correo.test" },
  573000000123,
  null,
  new Date(Date.UTC(2008, 4, 4)),
  "Masculino",
  "Colegio",
  10,
  null,
  null,
  "Sin ruta",
  "monitor@ejemplo.test",
  "usuario.q10.ficticio",
  CLAVE_Q10,
];

async function libro(
  filas: unknown[][],
  { hoja = "Plantilla importación", desde = 4 } = {},
): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(hoja);
  ws.getRow(1).getCell(1).value = "Plantilla importación";
  filas.forEach((f, i) => {
    ws.getRow(desde + i).values = f as ExcelJS.CellValue[];
  });
  const buffer = await wb.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

describe("leerPlantillaExcel", () => {
  it("lee las filas como textos, ignora la fila de ejemplo y nunca lee las columnas de Q10", async () => {
    const r = await leerPlantillaExcel(await libro([ENCABEZADOS, EJEMPLO, DATO, []]));
    if (!r.ok) throw new Error(r.motivo);
    expect(r.columnasQ10).toBe(true);
    expect(r.filaEjemploIgnorada).toBe(true);
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0]).toEqual({
      fila: 6,
      valores: {
        programa: "Jóvenes creaTIvos",
        cohorte: "2027",
        pais: "Colombia",
        ciudad: "Bogotá",
        grupo: "BOG-01",
        tipoDocumento: "CC",
        numeroDocumento: "1000000123",
        nombres: "Luis",
        apellidos: "Ficticio",
        correo: "luis@correo.test",
        celular: "573000000123",
        fechaNacimiento: "2008-05-04",
        genero: "Masculino",
        situacionEscolar: "Colegio",
        grado: "10",
        ruta: "Sin ruta",
        monitor: "monitor@ejemplo.test",
      },
    });
    expect(JSON.stringify(r)).not.toContain(CLAVE_Q10);
    expect(JSON.stringify(r)).not.toContain("usuario.q10.ficticio");
  });

  it("encuentra el encabezado en otra fila y en otra hoja", async () => {
    const r = await leerPlantillaExcel(
      await libro([ENCABEZADOS, DATO], { hoja: "Hoja1", desde: 1 }),
    );
    expect(r.ok && r.filas[0]?.fila).toBe(2);
  });

  it("reporta las columnas obligatorias que faltan", async () => {
    const sinGrupo = ENCABEZADOS.filter((e) => e !== "Grupo" && e !== "Ruta");
    const r = await leerPlantillaExcel(await libro([sinGrupo, DATO]));
    expect(r).toEqual({ ok: false, motivo: "encabezados", faltantes: ["Grupo", "Ruta"] });
  });

  it("rechaza un archivo que no es un Excel, uno sin encabezados y uno sin filas", async () => {
    expect(
      await leerPlantillaExcel(new TextEncoder().encode("a,b,c").buffer as ArrayBuffer),
    ).toEqual({
      ok: false,
      motivo: "formato",
    });
    expect(
      await leerPlantillaExcel(
        await libro([
          ["Nombre", "Edad"],
          ["x", 1],
        ]),
      ),
    ).toEqual({
      ok: false,
      motivo: "sin_encabezados",
    });
    expect(await leerPlantillaExcel(await libro([ENCABEZADOS, EJEMPLO]))).toEqual({
      ok: false,
      motivo: "vacio",
    });
  });

  it("una celda suelta al final de la hoja no hace recorrer el millón de filas", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Plantilla importación");
    ws.getRow(4).values = ENCABEZADOS;
    ws.getRow(5).values = DATO as ExcelJS.CellValue[];
    ws.getCell("A1048576").value = " ";
    const inicio = Date.now();
    const r = await leerPlantillaExcel((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    expect(Date.now() - inicio).toBeLessThan(3_000);
    expect(r.ok && r.filas.map((f) => f.fila)).toEqual([5]);
  });

  it("rechaza más de 5.000 filas", async () => {
    const filas = Array.from({ length: 5_001 }, () => DATO);
    expect(await leerPlantillaExcel(await libro([ENCABEZADOS, ...filas]))).toEqual({
      ok: false,
      motivo: "demasiadas",
    });
  });
});
