import ExcelJS from "exceljs";

// Exportación segura a Excel (adaptado de proyecto-final-jc). Todo texto que empiece como una fórmula
// (=, +, -, @, sus variantes de ancho completo, tabulador o retorno) se escribe con un apóstrofo delante
// para que Excel no lo ejecute al abrir el archivo (inyección de fórmulas, OWASP "CSV injection").

/** Neutraliza un texto que Excel tomaría como fórmula; los demás valores pasan igual. */
export const sinFormula = <T>(valor: T): T | string =>
  typeof valor === "string" && /^(?:[\s　]*[=+\-@＝＋－＠]|[\t\r])/.test(valor)
    ? `'${valor}`
    : valor;

export type HojaExportable = {
  nombre: string;
  columnas: { titulo: string; ancho?: number }[];
  filas: (string | number | null)[][];
};

/**
 * Libro .xlsx con una hoja por cada `hojas`: encabezado en negrita y fijo, filtro automático y cada
 * texto pasado por sinFormula. Devuelve los bytes del archivo.
 */
export async function libroXlsx(hojas: readonly HojaExportable[]): Promise<Uint8Array> {
  const libro = new ExcelJS.Workbook();
  for (const hoja of hojas) {
    const ws = libro.addWorksheet(hoja.nombre.slice(0, 31), {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    ws.columns = hoja.columnas.map((c) => ({ header: c.titulo, width: c.ancho ?? 20 }));
    ws.getRow(1).font = { bold: true };
    for (const fila of hoja.filas) ws.addRow(fila.map((v) => sinFormula(v ?? "")));
    if (hoja.columnas.length > 0)
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: hoja.columnas.length } };
  }
  return new Uint8Array(await libro.xlsx.writeBuffer());
}
