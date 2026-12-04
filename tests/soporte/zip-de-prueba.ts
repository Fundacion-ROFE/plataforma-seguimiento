import { deflateRawSync } from "node:zlib";

// Solo para pruebas.
// ZIP mínimo armado a mano (sin CRC: comprobarXlsx no lo revisa; ExcelJS sí).
export type Entrada = { nombre: string; datos: Buffer; metodo?: 0 | 8 | 12 };

export type Trampa = {
  zip64?: boolean;
  /** Entradas que declara el fin del directorio (por defecto, todas). */
  declaradas?: number;
  tamanoDirectorio?: number;
  /** Bytes antes del ZIP (con los desplazamientos sin corregir). */
  prefijo?: number;
};

export function zipDe(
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

/** .xlsx mínimo (sin CRC ni estilos) con una o más hojas y, si se dan, textos compartidos. */
export function xlsxDe(
  hojas: { nombre: string; xml: string }[],
  { compartidos, libroPr = "" }: { compartidos?: string; libroPr?: string } = {},
): Buffer {
  const libro = `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${libroPr}<sheets>${hojas
    .map((h, i) => `<sheet name="${h.nombre}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("")}</sheets></workbook>`;
  const tipo = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const relaciones = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="${tipo}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join(
      "",
    )}${compartidos === undefined ? "" : `<Relationship Id="rIdS" Type="${tipo}/sharedStrings" Target="sharedStrings.xml"/>`}</Relationships>`;
  return zipDe([
    { nombre: "xl/workbook.xml", datos: Buffer.from(libro) },
    { nombre: "xl/_rels/workbook.xml.rels", datos: Buffer.from(relaciones) },
    ...hojas.map((h, i) => ({
      nombre: `xl/worksheets/sheet${i + 1}.xml`,
      datos: Buffer.from(
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${h.xml}</worksheet>`,
      ),
    })),
    ...(compartidos === undefined
      ? []
      : [{ nombre: "xl/sharedStrings.xml", datos: Buffer.from(`<sst>${compartidos}</sst>`) }]),
  ]);
}
