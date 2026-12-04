import { textoCelda } from "@/shared/excel/celdas";
import { fechaDeSerie, leerHojaXlsx, type ValorLeido } from "@/shared/excel/lector-hoja";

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

// Lee el Excel de la plantilla de importación (HU-04) sin ExcelJS: leerHojaXlsx revisa el ZIP (bomba
// zip, filas y celdas) y lee en flujo solo la hoja "Plantilla importación" o, si no está, la primera.
// Combinaciones, validaciones, nombres definidos, columnas y estilos se ignoran, así que nada del libro
// hace reservar más memoria que la de sus celdas. Solo copia las columnas de la plantilla: los valores de
// "Usuario Q10" y "Contraseña Q10" nunca se copian ni se guardan en la base ni en los registros (sí están
// en memoria mientras dura la lectura, como todo el archivo).

const HOJA_PLANTILLA = claveTexto("Plantilla importación");
/** Filas donde se busca el encabezado (la plantilla lo tiene en la 4). */
const FILAS_ENCABEZADO = 10;

function celdas(valores: readonly ValorLeido[]): string[] {
  return Array.from(valores, (v) => textoCelda(v));
}

/** Texto de una celda de la plantilla. Las fechas llegan como número de serie de Excel. */
function textoDe(campo: CampoPlantilla, valor: ValorLeido | undefined, fecha1904: boolean): string {
  if (campo === "fechaNacimiento" && typeof valor === "number")
    return fechaDeSerie(valor, fecha1904) ?? textoCelda(valor);
  return textoCelda(valor);
}

export async function leerPlantillaExcel(archivo: ArrayBuffer): Promise<LecturaPlantilla> {
  const lectura = leerHojaXlsx(archivo, (nombres) =>
    nombres.findIndex((n) => claveTexto(n) === HOJA_PLANTILLA),
  );
  if (!lectura.ok) return lectura;

  const encabezado = lectura.filas.find(
    (f) => f.numero <= FILAS_ENCABEZADO && pareceEncabezado(celdas(f.celdas)),
  );
  if (!encabezado) return { ok: false, motivo: "sin_encabezados" };

  const mapa = mapearEncabezados(celdas(encabezado.celdas));
  if (mapa.faltantes.length > 0)
    return { ok: false, motivo: "encabezados", faltantes: mapa.faltantes };
  const indices = Object.entries(mapa.indices) as [CampoPlantilla, number][];

  const filas: FilaCruda[] = [];
  let filaEjemploIgnorada = false;
  for (const fila of lectura.filas) {
    if (fila.numero <= encabezado.numero) continue;
    const valores: FilaCruda["valores"] = {};
    for (const [campo, indice] of indices) {
      const texto = textoDe(campo, fila.celdas[indice], lectura.fecha1904);
      if (texto) valores[campo] = texto;
    }
    if (Object.keys(valores).length === 0) continue;
    const cruda = { fila: fila.numero, valores };
    if (esFilaDeEjemplo(cruda)) {
      filaEjemploIgnorada = true;
      continue;
    }
    if (filas.length === MAXIMO_FILAS) return { ok: false, motivo: "demasiadas" };
    filas.push(cruda);
  }
  if (filas.length === 0) return { ok: false, motivo: "vacio" };
  return { ok: true, filas, columnasQ10: mapa.columnasQ10, filaEjemploIgnorada };
}
