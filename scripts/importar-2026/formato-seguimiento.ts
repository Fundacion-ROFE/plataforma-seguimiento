import { textoCelda } from "@/shared/excel/celdas";
import {
  claveTexto,
  type CampoPlantilla,
  type FilaCruda,
} from "@/modules/personas/domain/plantilla-importacion";

// Formato de la hoja "Seguimiento" de la copia exportada del Google Sheets del 2026 (HU-04). Solo el
// script scripts/importar-2026.ts lo entiende: la pantalla de importación acepta únicamente la plantilla.
// Convierte cada fila a la forma de la plantilla para validarla con las mismas reglas del importador.
//
// Encabezados: Grupo, Nombres, Apellidos, E-mail (dos veces: vale el primero), ID, Tipo ID (por nombre),
// Celular, Celular Alterno, Fecha Nacimiento, Ciudad, Grado (dos veces), Genero, Pertenecen (aliado),
// Institución, Usuario y Credencial (de Q10: nunca se leen).

type Columna =
  | "grupo"
  | "nombres"
  | "apellidos"
  | "correo"
  | "numero"
  | "tipo"
  | "celular"
  | "celularAlterno"
  | "fechaNacimiento"
  | "ciudad"
  | "grado"
  | "genero"
  | "aliado"
  | "institucion";

const ENCABEZADOS: Record<string, Columna> = {
  grupo: "grupo",
  nombres: "nombres",
  apellidos: "apellidos",
  "e mail": "correo",
  email: "correo",
  id: "numero",
  "tipo id": "tipo",
  celular: "celular",
  "celular alterno": "celularAlterno",
  "fecha nacimiento": "fechaNacimiento",
  ciudad: "ciudad",
  grado: "grado",
  genero: "genero",
  pertenecen: "aliado",
  institucion: "institucion",
};

/** Columnas de Q10 de la hoja: se reconocen para descartarlas, nunca se leen. */
const DESCARTADAS = new Set(["usuario", "credencial"]);

const OBLIGATORIAS: readonly Columna[] = [
  "grupo",
  "nombres",
  "apellidos",
  "correo",
  "numero",
  "tipo",
  "celular",
  "fechaNacimiento",
  "ciudad",
  "grado",
  "genero",
];

export type MapaSeguimiento = {
  /** Índice (desde 0) de cada columna; "grado" puede estar dos veces. */
  indices: Partial<Record<Exclude<Columna, "grado">, number>>;
  grados: number[];
  faltantes: string[];
  descartadas: number;
};

/** Ubica las columnas de la hoja Seguimiento. Si un encabezado se repite, vale el primero (salvo Grado). */
export function mapearSeguimiento(encabezados: readonly string[]): MapaSeguimiento {
  const indices: MapaSeguimiento["indices"] = {};
  const grados: number[] = [];
  let descartadas = 0;
  encabezados.forEach((encabezado, i) => {
    const clave = claveTexto(encabezado);
    if (DESCARTADAS.has(clave)) {
      descartadas += 1;
      return;
    }
    const columna = ENCABEZADOS[clave];
    if (columna === "grado") grados.push(i);
    else if (columna && indices[columna] === undefined) indices[columna] = i;
  });
  const faltantes = OBLIGATORIAS.filter((c) =>
    c === "grado" ? grados.length === 0 : indices[c] === undefined,
  );
  return { indices, grados, faltantes, descartadas };
}

/** Si una fila parece el encabezado de la hoja Seguimiento. */
export const pareceEncabezadoSeguimiento = (celdas: readonly string[]) =>
  mapearSeguimiento(celdas).faltantes.length <= 2;

/** Columnas que se leen de cada fila (las de Q10 nunca están aquí). */
export const columnasLeidas = (mapa: MapaSeguimiento): number[] => [
  ...new Set([...Object.values(mapa.indices), ...mapa.grados]),
];

/** Si "Grado" dice que ya terminó el colegio ("Ya soy bachiller", "Bachiller"). */
const esBachiller = (grado: string) =>
  ["ya soy bachiller", "bachiller", "soy bachiller"].includes(claveTexto(grado));

/** Fecha como AAAA-MM-DD: de una fecha de Excel, un número de serie, "DD/MM/AAAA" o ya en ISO. */
export function fechaIso(valor: unknown): string {
  if (typeof valor === "number" && valor > 0 && valor < 100000) {
    // La parte decimal es la hora: se descarta (una fecha con hora de la tarde no pasa al día siguiente).
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(valor) * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }
  const texto = textoCelda(valor as Parameters<typeof textoCelda>[0]);
  const dma = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(texto);
  if (dma) return `${dma[3]}-${dma[2]!.padStart(2, "0")}-${dma[1]!.padStart(2, "0")}`;
  return texto;
}

export type ParametrosSeguimiento = {
  programa: string;
  cohorte: number;
  /** País (nombre) de una Ciudad de la cohorte, por su nombre o código. */
  paisDeCiudad: (ciudad: string) => string | undefined;
  /** Longitud fija del número para un tipo (por nombre) en un país, si la tiene (cédula de Ecuador: 10). */
  longitudFija: (pais: string, tipo: string) => number | undefined;
};

export type FilaConvertida = { cruda: FilaCruda; cerosRecuperados: boolean };

/**
 * Convierte una fila de la hoja Seguimiento a la forma de la plantilla:
 * - números de Excel (documento y celulares) a texto, sin ".0" y sin notación científica;
 * - si el documento venía como número y su tipo tiene longitud fija, recupera los ceros a la izquierda
 *   que Excel quitó (cédulas de Ecuador que empiezan por 0);
 * - "Grado" mezcla el grado con "Ya soy bachiller": de ahí sale la situación escolar (solo esa
 *   frase o "Bachiller"; otro texto queda como grado y la validación lo revisa);
 * - el país se deduce de la Ciudad; programa y cohorte vienen de los parámetros;
 * - ruta y monitor de ciudad quedan vacíos (la hoja no los trae).
 */
export function convertirFila(
  numeroFila: number,
  celdas: readonly unknown[],
  mapa: MapaSeguimiento,
  parametros: ParametrosSeguimiento,
): FilaConvertida | null {
  const texto = (indice: number | undefined) =>
    indice === undefined ? "" : textoCelda(celdas[indice] as Parameters<typeof textoCelda>[0]);
  const { indices } = mapa;

  const grado = mapa.grados.map(texto).find((g) => g !== "") ?? "";
  const bachiller = esBachiller(grado);
  const ciudad = texto(indices.ciudad);
  const pais = parametros.paisDeCiudad(ciudad) ?? "";
  const tipo = texto(indices.tipo);

  let numero = texto(indices.numero);
  let cerosRecuperados = false;
  const longitud = parametros.longitudFija(pais, tipo);
  const valorNumero = indices.numero === undefined ? undefined : celdas[indices.numero];
  if (
    typeof valorNumero === "number" &&
    longitud &&
    /^\d+$/.test(numero) &&
    numero.length < longitud
  ) {
    numero = numero.padStart(longitud, "0");
    cerosRecuperados = true;
  }

  const valores: Partial<Record<CampoPlantilla, string>> = {
    programa: parametros.programa,
    cohorte: String(parametros.cohorte),
    pais,
    ciudad,
    grupo: texto(indices.grupo),
    tipoDocumento: tipo,
    numeroDocumento: numero,
    nombres: texto(indices.nombres),
    apellidos: texto(indices.apellidos),
    correo: texto(indices.correo),
    celular: texto(indices.celular),
    celularAlterno: texto(indices.celularAlterno),
    fechaNacimiento:
      indices.fechaNacimiento === undefined ? "" : fechaIso(celdas[indices.fechaNacimiento]),
    genero: texto(indices.genero),
    situacionEscolar: grado ? (bachiller ? "Ya soy bachiller" : "Colegio") : "",
    grado: bachiller ? "" : grado,
    institucion: texto(indices.institucion),
    aliado: texto(indices.aliado),
  };
  // Una fila sin nombres, apellidos ni documento es una fila vacía de la hoja.
  if (!valores.nombres && !valores.apellidos && !valores.numeroDocumento) return null;
  const limpios = Object.fromEntries(
    Object.entries(valores).filter(([, v]) => v !== ""),
  ) as FilaCruda["valores"];
  return { cruda: { fila: numeroFila, valores: limpios }, cerosRecuperados };
}

/** Mensaje sin datos de la fila, para agrupar y mostrar en consola (sin correos ni números de fila). */
export const mensajeAgrupable = (mensaje: string) =>
  mensaje
    .replace(/¿quisiste decir [^?]+\?/, "¿quisiste decir …?")
    .replace(/\(fila \d+\)/, "(fila …)");
