import { inflateRawSync } from "node:zlib";

// Comprobación de un .xlsx (un ZIP) ANTES de cargarlo con ExcelJS, que lo descomprime entero en memoria.
// Un archivo pequeño puede esconder cientos de MB comprimidos (bomba zip) o un millón de filas. Aquí se
// recorre el directorio central y se descomprime cada entrada con un tope de salida, así que nunca se
// reserva más de lo permitido. Solo en el servidor (usa node:zlib).

export const LIMITES_ZIP = {
  /** Bytes descomprimidos en total. Una plantilla de 5.000 filas ocupa unos 5 MB. */
  totalDescomprimido: 50 * 1024 * 1024,
  entradas: 1000,
  /** Filas en todas las hojas juntas. */
  filas: 20_000,
};

export type ComprobacionZip = { ok: true } | { ok: false; motivo: "formato" | "demasiadas" };

const FIRMA_FIN = 0x06054b50;
const FIRMA_CENTRAL = 0x02014b50;
const FIRMA_LOCAL = 0x04034b50;
const HOJA = /^xl\/worksheets\/[^/]+\.xml$/i;
const FILA = /<(?:\w+:)?row[\s>/]/g;

function finDelDirectorio(zip: Buffer): number {
  const desde = Math.max(0, zip.length - 22 - 0xffff);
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
    if (fin < 0) return { ok: false, motivo: "formato" };
    const entradas = zip.readUInt16LE(fin + 10);
    const inicio = zip.readUInt32LE(fin + 16);
    // ZIP64 (marcadores 0xFFFF / 0xFFFFFFFF): una plantilla nunca lo necesita.
    if (entradas === 0xffff || inicio === 0xffffffff) return { ok: false, motivo: "formato" };
    if (entradas === 0 || entradas > limites.entradas) return { ok: false, motivo: "formato" };

    let total = 0;
    let filas = 0;
    let p = inicio;
    for (let n = 0; n < entradas; n++) {
      if (zip.readUInt32LE(p) !== FIRMA_CENTRAL) return { ok: false, motivo: "formato" };
      const metodo = zip.readUInt16LE(p + 10);
      const comprimido = zip.readUInt32LE(p + 20);
      const largoNombre = zip.readUInt16LE(p + 28);
      const largoExtra = zip.readUInt16LE(p + 30);
      const largoComentario = zip.readUInt16LE(p + 32);
      const local = zip.readUInt32LE(p + 42);
      const nombre = zip.toString("utf8", p + 46, p + 46 + largoNombre);
      p += 46 + largoNombre + largoExtra + largoComentario;

      if (zip.readUInt32LE(local) !== FIRMA_LOCAL) return { ok: false, motivo: "formato" };
      const datosDesde = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      if (datosDesde + comprimido > zip.length) return { ok: false, motivo: "formato" };
      const contenido = zip.subarray(datosDesde, datosDesde + comprimido);

      const restante = limites.totalDescomprimido - total;
      let salida: Buffer;
      if (metodo === 0) salida = contenido;
      else if (metodo === 8)
        // Con un byte más del restante: si lo usa, se pasó del límite (inflateRawSync lanza RangeError).
        salida = inflateRawSync(contenido, { maxOutputLength: restante + 1 });
      else return { ok: false, motivo: "formato" };
      total += salida.length;
      if (total > limites.totalDescomprimido) return { ok: false, motivo: "formato" };

      if (HOJA.test(nombre)) {
        filas += salida.toString("utf8").match(FILA)?.length ?? 0;
        if (filas > limites.filas) return { ok: false, motivo: "demasiadas" };
      }
    }
    return { ok: true };
  } catch {
    // Lecturas fuera del archivo, datos comprimidos dañados o salida más grande que el tope.
    return { ok: false, motivo: "formato" };
  }
}
