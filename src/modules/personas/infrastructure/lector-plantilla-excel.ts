import ExcelJS from "exceljs";

import { textoCelda } from "@/shared/excel/celdas";
import { comprobarXlsx } from "@/shared/excel/zip-seguro";

import {
  MAXIMO_FILAS,
  claveTexto,
  esFilaDeEjemplo,
  mapearEncabezados,
  pareceEncabezado,
  type CampoPlantilla,
  type FilaCruda,
  type LecturaPlantilla,
} from "../domain/plantilla-importacion";

// Lee el Excel de la plantilla de importación (HU-04) con ExcelJS. Solo copia las columnas de la
// plantilla: los valores de "Usuario Q10" y "Contraseña Q10" nunca se copian ni se guardan en la base ni
// en los registros (ExcelJS sí carga el libro entero en memoria mientras dura la lectura). Usa la hoja
// "Plantilla importación" o, si no está, la primera. Antes de cargarlo, comprobarXlsx revisa que no
// esconda una bomba zip ni demasiadas filas o celdas.

const HOJA_PLANTILLA = claveTexto("Plantilla importación");
/** Filas donde se busca el encabezado (la plantilla lo tiene en la 4). */
const FILAS_ENCABEZADO = 10;

function celdas(fila: ExcelJS.Row): string[] {
  const textos: string[] = [];
  fila.eachCell({ includeEmpty: true }, (celda, columna) => {
    textos[columna - 1] = textoCelda(celda.value);
  });
  return Array.from(textos, (t) => t ?? "");
}

export async function leerPlantillaExcel(archivo: ArrayBuffer): Promise<LecturaPlantilla> {
  const comprobacion = comprobarXlsx(archivo);
  if (!comprobacion.ok) return comprobacion;
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(archivo);
  } catch {
    return { ok: false, motivo: "formato" };
  }
  const hoja =
    libro.worksheets.find((h) => claveTexto(h.name) === HOJA_PLANTILLA) ?? libro.worksheets[0];
  if (!hoja) return { ok: false, motivo: "vacio" };

  let filaEncabezado = 0;
  for (let n = 1; n <= Math.min(FILAS_ENCABEZADO, hoja.rowCount); n++) {
    if (pareceEncabezado(celdas(hoja.getRow(n)))) {
      filaEncabezado = n;
      break;
    }
  }
  if (!filaEncabezado) return { ok: false, motivo: "sin_encabezados" };

  const mapa = mapearEncabezados(celdas(hoja.getRow(filaEncabezado)));
  if (mapa.faltantes.length > 0)
    return { ok: false, motivo: "encabezados", faltantes: mapa.faltantes };
  const indices = Object.entries(mapa.indices) as [CampoPlantilla, number][];

  const filas: FilaCruda[] = [];
  let filaEjemploIgnorada = false;
  let demasiadas = false;
  // Solo las filas que existen: una celda suelta en la fila 1.048.576 no hace recorrer el millón.
  hoja.eachRow({ includeEmpty: false }, (fila, n) => {
    if (n <= filaEncabezado || demasiadas) return;
    const valores: FilaCruda["valores"] = {};
    for (const [campo, indice] of indices) {
      const texto = textoCelda(fila.getCell(indice + 1).value);
      if (texto) valores[campo] = texto;
    }
    if (Object.keys(valores).length === 0) return;
    const cruda = { fila: n, valores };
    if (esFilaDeEjemplo(cruda)) {
      filaEjemploIgnorada = true;
      return;
    }
    if (filas.length === MAXIMO_FILAS) demasiadas = true;
    else filas.push(cruda);
  });
  if (demasiadas) return { ok: false, motivo: "demasiadas" };
  if (filas.length === 0) return { ok: false, motivo: "vacio" };
  return { ok: true, filas, columnasQ10: mapa.columnasQ10, filaEjemploIgnorada };
}
