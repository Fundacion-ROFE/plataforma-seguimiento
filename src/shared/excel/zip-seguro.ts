import { inflateRawSync } from "node:zlib";

// Comprobación de un .xlsx (un ZIP) ANTES de cargarlo con ExcelJS, que lo descomprime entero en memoria
// (con JSZip) y crea un objeto por celda. Un archivo pequeño puede esconder cientos de MB comprimidos
// (bomba zip) o millones de celdas. Aquí se recorre el directorio central y se descomprime cada entrada
// con un tope de salida, así que nunca se reserva más de lo permitido. Solo en el servidor (node:zlib).
//
// La estructura tiene que ser la de un ZIP simple, sin ambigüedad: si JSZip pudiera leer otras entradas
// que las revisadas aquí (bytes antes del ZIP, más entradas que las declaradas, ZIP64), se rechaza.

export const LIMITES_ZIP = {
  /** Bytes descomprimidos en total. Una plantilla de 5.000 filas ocupa unos 5 MB. */
  totalDescomprimido: 20 * 1024 * 1024,
  entradas: 1000,
  /** Filas en todas las hojas juntas. */
  filas: 20_000,
  /** Celdas en todas las hojas juntas (5.000 filas × 22 columnas de la plantilla son 110.000). */
  celdas: 200_000,
};

export type ComprobacionZip = { ok: true } | { ok: false; motivo: "formato" | "demasiadas" };

const FIRMA_FIN = 0x06054b50;
const FIRMA_CENTRAL = 0x02014b50;
const FIRMA_LOCAL = 0x04034b50;
const FIRMA_LOCALIZADOR_ZIP64 = 0x07064b50;
const MAX_16 = 0xffff;
const MAX_32 = 0xffffffff;
/** Como ExcelJS, sin anclar: cualquier entrada que él trataría como hoja cuenta para los topes. */
const HOJA = /worksheets\/[^/]*\.xml/i;
const FILA = /<(?:\w+:)?row[\s>/]/g;
const CELDA = /<(?:\w+:)?c[\s>/]/g;

const FORMATO: ComprobacionZip = { ok: false, motivo: "formato" };
const DEMASIADAS: ComprobacionZip = { ok: false, motivo: "demasiadas" };

function finDelDirectorio(zip: Buffer): number {
  const desde = Math.max(0, zip.length - 22 - MAX_16);
  for (let i = zip.length - 22; i >= desde; i--) if (zip.readUInt32LE(i) === FIRMA_FIN) return i;
  return -1;
}

/** Revisa la estructura y el contenido descomprimido del .xlsx sin pasar los límites. */
export function comprobarXlsx(
  datos: ArrayBuffer | Uint8Array,
  limites = LIMITES_ZIP,
): ComprobacionZip {
  const zip = Buffer.from(datos instanceof Uint8Array ? datos : new Uint8Array(datos));
  try {
    const fin = finDelDirectorio(zip);
    if (fin < 0) return FORMATO;
    const disco = zip.readUInt16LE(fin + 4);
    const discoDelDirectorio = zip.readUInt16LE(fin + 6);
    const entradasEnDisco = zip.readUInt16LE(fin + 8);
    const entradas = zip.readUInt16LE(fin + 10);
    const tamanoDirectorio = zip.readUInt32LE(fin + 12);
    const inicio = zip.readUInt32LE(fin + 16);
    const largoComentario = zip.readUInt16LE(fin + 20);
    // Un solo disco, sin marcadores de ZIP64 en ningún campo y sin localizador de ZIP64.
    if (disco !== 0 || discoDelDirectorio !== 0 || entradasEnDisco !== entradas) return FORMATO;
    if (entradas === MAX_16 || tamanoDirectorio === MAX_32 || inicio === MAX_32) return FORMATO;
    if (fin >= 20 && zip.readUInt32LE(fin - 20) === FIRMA_LOCALIZADOR_ZIP64) return FORMATO;
    // El directorio central termina justo donde empieza el fin, y el comentario cierra el archivo:
    // sin bytes de más que hagan a JSZip correr los desplazamientos.
    if (inicio + tamanoDirectorio !== fin || fin + 22 + largoComentario !== zip.length)
      return FORMATO;
    if (entradas === 0 || entradas > limites.entradas) return FORMATO;

    let total = 0;
    let filas = 0;
    let celdas = 0;
    let p = inicio;
    for (let n = 0; n < entradas; n++) {
      if (p + 46 > fin || zip.readUInt32LE(p) !== FIRMA_CENTRAL) return FORMATO;
      const metodo = zip.readUInt16LE(p + 10);
      const comprimido = zip.readUInt32LE(p + 20);
      const largoNombre = zip.readUInt16LE(p + 28);
      const largoExtra = zip.readUInt16LE(p + 30);
      const largoComentarioEntrada = zip.readUInt16LE(p + 32);
      const local = zip.readUInt32LE(p + 42);
      const nombre = zip.toString("utf8", p + 46, p + 46 + largoNombre);
      p += 46 + largoNombre + largoExtra + largoComentarioEntrada;
      if (comprimido === MAX_32 || local === MAX_32) return FORMATO;

      if (local + 30 > inicio || zip.readUInt32LE(local) !== FIRMA_LOCAL) return FORMATO;
      const datosDesde = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      // Los datos de cada entrada están antes del directorio central.
      if (datosDesde + comprimido > inicio) return FORMATO;
      const contenido = zip.subarray(datosDesde, datosDesde + comprimido);

      const restante = limites.totalDescomprimido - total;
      let salida: Buffer;
      if (metodo === 0) salida = contenido;
      else if (metodo === 8)
        // Con un byte más del restante: si lo usa, se pasó del límite (inflateRawSync lanza RangeError).
        salida = inflateRawSync(contenido, { maxOutputLength: restante + 1 });
      else return FORMATO;
      total += salida.length;
      if (total > limites.totalDescomprimido) return FORMATO;

      if (HOJA.test(nombre)) {
        const xml = salida.toString("utf8");
        filas += xml.match(FILA)?.length ?? 0;
        celdas += xml.match(CELDA)?.length ?? 0;
        if (filas > limites.filas || celdas > limites.celdas) return DEMASIADAS;
      }
    }
    // Ni una entrada más que las declaradas: JSZip las leería hasta el fin del directorio.
    if (p !== fin) return FORMATO;
    return { ok: true };
  } catch {
    // Lecturas fuera del archivo, datos comprimidos dañados o salida más grande que el tope.
    return FORMATO;
  }
}
