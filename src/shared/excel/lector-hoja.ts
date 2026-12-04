import { SaxesParser } from "saxes";

import { abrirXlsx, LIMITES_ZIP } from "./zip-seguro";

// Lectura de UNA hoja de un .xlsx sin ExcelJS (solo en el servidor). ExcelJS arma el modelo completo del
// libro y recorre celda por celda combinaciones, validaciones de datos, nombres definidos, columnas y
// filas vacías: un archivo de pocos KB puede pedirle miles de millones de objetos. Aquí solo se leen el
// libro (nombres de las hojas), los textos compartidos y la hoja elegida, en una pasada de XML con
// saxes, y solo se guardan las celdas que existen: la memoria crece con el tamaño real del archivo, que
// abrirXlsx ya acotó (bomba zip, filas y celdas). Estilos, combinaciones, validaciones, nombres definidos
// y columnas se ignoran.

export type ValorLeido = string | number | boolean | null;
/** Una fila de la hoja: `celdas[0]` es la columna A. Solo tiene las celdas que existen. */
export type FilaLeida = { numero: number; celdas: ValorLeido[] };
export type LecturaHoja =
  | { ok: true; hoja: string; filas: FilaLeida[]; fecha1904: boolean }
  | { ok: false; motivo: "formato" | "demasiadas" | "vacio" };

const MAX_FILA = 1_048_576;
const MAX_COLUMNA = 16_384;
const FORMATO = { ok: false, motivo: "formato" } as const;

class LibroInvalido extends Error {}

/** Nombre del elemento sin el prefijo del espacio de nombres ("x:row" → "row"). */
const sinPrefijo = (nombre: string) => nombre.slice(nombre.indexOf(":") + 1);

/** Valor de un atributo sin importar su prefijo ("r:id", "ns1:id"). */
function atributo(atributos: Record<string, string>, nombre: string): string | undefined {
  for (const [clave, valor] of Object.entries(atributos))
    if (clave === nombre || sinPrefijo(clave) === nombre) return valor;
  return undefined;
}

type Eventos = {
  abre?: (nombre: string, atributos: Record<string, string>) => void;
  texto?: (texto: string) => void;
  cierra?: (nombre: string) => void;
};

function recorrer(xml: Buffer, eventos: Eventos) {
  const parser = new SaxesParser();
  parser.on("error", (error) => {
    throw new LibroInvalido(error.message);
  });
  parser.on("opentag", (tag) =>
    eventos.abre?.(sinPrefijo(tag.name), tag.attributes as Record<string, string>),
  );
  parser.on("closetag", (tag) => eventos.cierra?.(sinPrefijo(tag.name)));
  parser.on("text", (t) => eventos.texto?.(t));
  parser.on("cdata", (t) => eventos.texto?.(t));
  parser.write(xml.toString("utf8")).close();
}

/** Ruta de una parte del libro a partir del destino de su relación (relativo a xl/ o absoluto). */
function rutaDe(destino: string): string {
  const partes: string[] = [];
  const completo = destino.startsWith("/") ? destino.slice(1) : `xl/${destino}`;
  for (const parte of completo.split("/")) {
    if (parte === "" || parte === ".") continue;
    if (parte === "..") partes.pop();
    else partes.push(parte);
  }
  return partes.join("/");
}

/** Número de columna de una referencia ("AB12" → 28), o null si no es una referencia válida. */
function columnaDe(referencia: string): number | null {
  const m = /^\$?([A-Z]{1,3})\$?[1-9][0-9]{0,6}$/.exec(referencia);
  if (!m) return null;
  const columna = [...m[1]!].reduce((n, l) => n * 26 + (l.charCodeAt(0) - 64), 0);
  return columna <= MAX_COLUMNA ? columna : null;
}

function enteroEntre(texto: string | undefined, maximo: number): number | null {
  if (!texto || !/^[1-9][0-9]{0,6}$/.test(texto)) return null;
  const n = Number(texto);
  return n <= maximo ? n : null;
}

function textosCompartidos(xml: Buffer | undefined): string[] {
  const textos: string[] = [];
  if (!xml) return textos;
  let actual: string | null = null;
  let enTexto = false;
  let enFonetica = 0;
  recorrer(xml, {
    abre: (nombre) => {
      if (nombre === "si") actual = "";
      else if (nombre === "rPh") enFonetica += 1;
      else if (nombre === "t") enTexto = true;
    },
    texto: (t) => {
      if (actual !== null && enTexto && enFonetica === 0) actual += t;
    },
    cierra: (nombre) => {
      if (nombre === "t") enTexto = false;
      else if (nombre === "rPh") enFonetica -= 1;
      else if (nombre === "si" && actual !== null) {
        textos.push(actual);
        actual = null;
      }
    },
  });
  return textos;
}

function leerFilas(xml: Buffer, compartidos: readonly string[]): FilaLeida[] {
  const filas: FilaLeida[] = [];
  let fila: FilaLeida | null = null;
  let ultimaFila = 0;
  let columna = 0;
  let tipo: string | undefined;
  let valor: string | null = null;
  let enValor = false;
  let enTextoEnLinea = false;
  let textoEnLinea = "";

  const cerrarCelda = () => {
    if (!fila) return;
    let leido: ValorLeido = null;
    if (tipo === "s") {
      const indice = valor !== null && /^\d+$/.test(valor.trim()) ? Number(valor) : -1;
      leido = compartidos[indice] ?? null;
    } else if (tipo === "inlineStr") leido = textoEnLinea;
    else if (tipo === "str") leido = valor ?? "";
    else if (tipo === "b") leido = valor?.trim() === "1";
    else if (tipo === "e") leido = null;
    else if (valor !== null && valor.trim() !== "") {
      const n = Number(valor);
      leido = Number.isFinite(n) ? n : null;
    }
    if (leido !== null && leido !== "") fila.celdas[columna - 1] = leido;
  };

  recorrer(xml, {
    abre: (nombre, atributos) => {
      if (nombre === "row") {
        const r = atributo(atributos, "r");
        const numero = r === undefined ? ultimaFila + 1 : enteroEntre(r, MAX_FILA);
        // En orden y sin repetir, como las escribe Excel: así cada fila sale una sola vez.
        if (numero === null || numero > MAX_FILA || numero <= ultimaFila)
          throw new LibroInvalido("fila");
        ultimaFila = numero;
        fila = { numero, celdas: [] };
        columna = 0;
      } else if (nombre === "c") {
        const r = atributo(atributos, "r");
        const siguiente = r === undefined ? columna + 1 : columnaDe(r);
        if (siguiente === null || siguiente > MAX_COLUMNA) throw new LibroInvalido("celda");
        columna = siguiente;
        tipo = atributo(atributos, "t");
        valor = null;
        textoEnLinea = "";
      } else if (nombre === "v") {
        enValor = true;
        valor = "";
      } else if (nombre === "is") enTextoEnLinea = true;
    },
    texto: (t) => {
      if (enValor) valor = (valor ?? "") + t;
      else if (enTextoEnLinea) textoEnLinea += t;
    },
    cierra: (nombre) => {
      if (nombre === "v") enValor = false;
      else if (nombre === "is") enTextoEnLinea = false;
      else if (nombre === "c") cerrarCelda();
      else if (nombre === "row" && fila) {
        filas.push(fila);
        fila = null;
      }
    },
  });
  return filas;
}

/**
 * Lee una hoja del .xlsx. `elegir` recibe los nombres de las hojas en orden y devuelve el índice de la
 * que se lee. Devuelve los valores tal como están guardados: textos, números (las fechas son números de
 * serie: ver fechaDeSerie), booleanos; las celdas con error quedan vacías.
 */
export function leerHojaXlsx(
  datos: ArrayBuffer | Uint8Array,
  elegir: (nombres: readonly string[]) => number,
  limites = LIMITES_ZIP,
): LecturaHoja {
  const apertura = abrirXlsx(datos, limites);
  if (!apertura.ok) return apertura;
  const { entradas } = apertura;
  try {
    const libro = entradas.get("xl/workbook.xml");
    const relaciones = entradas.get("xl/_rels/workbook.xml.rels");
    if (!libro || !relaciones) return FORMATO;

    const hojas: { nombre: string; relacion: string }[] = [];
    let fecha1904 = false;
    recorrer(libro, {
      abre: (nombre, atributos) => {
        if (nombre === "sheet")
          hojas.push({
            nombre: atributo(atributos, "name") ?? "",
            relacion: atributo(atributos, "id") ?? "",
          });
        else if (nombre === "workbookPr")
          fecha1904 = ["1", "true"].includes(atributo(atributos, "date1904") ?? "");
      },
    });
    const destinos = new Map<string, { destino: string; tipo: string }>();
    recorrer(relaciones, {
      abre: (nombre, atributos) => {
        if (nombre === "Relationship")
          destinos.set(atributo(atributos, "Id") ?? "", {
            destino: atributo(atributos, "Target") ?? "",
            tipo: atributo(atributos, "Type") ?? "",
          });
      },
    });
    if (hojas.length === 0) return { ok: false, motivo: "vacio" };

    const hoja = hojas[elegir(hojas.map((h) => h.nombre))] ?? hojas[0]!;
    const destino = destinos.get(hoja.relacion);
    const xmlHoja = destino && entradas.get(rutaDe(destino.destino));
    if (!xmlHoja) return FORMATO;
    const compartidos = [...destinos.values()].find((d) => d.tipo.endsWith("/sharedStrings"));
    const textos = textosCompartidos(
      compartidos ? entradas.get(rutaDe(compartidos.destino)) : undefined,
    );
    return { ok: true, hoja: hoja.nombre, filas: leerFilas(xmlHoja, textos), fecha1904 };
  } catch {
    // XML mal formado, referencias de fila o de celda inválidas.
    return FORMATO;
  }
}

/** Último número de serie de Excel: 31 de diciembre de 9999. */
const MAX_SERIE = 2_958_465;

/**
 * Fecha AAAA-MM-DD de un número de serie de Excel (la parte decimal es la hora y se descarta), o null
 * si el número no es una fecha que Excel pueda mostrar.
 */
export function fechaDeSerie(serie: number, fecha1904 = false): string | null {
  if (!Number.isFinite(serie) || serie < 1 || serie > MAX_SERIE) return null;
  const dias = Math.floor(serie) + (fecha1904 ? 1462 : 0);
  return new Date(Date.UTC(1899, 11, 30) + dias * 86_400_000).toISOString().slice(0, 10);
}
