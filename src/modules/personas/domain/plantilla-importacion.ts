// Formato de la plantilla de importación de participantes (HU-04): la hoja "Plantilla importación" de
// docs/Especificacion_Plataforma_Seguimiento.xlsx. Funciones puras: el lector de Excel
// (infrastructure/lector-plantilla-excel.ts) solo entrega textos y usa este mapa de encabezados.

/** Campos de la plantilla que se importan. */
export type CampoPlantilla =
  | "programa"
  | "cohorte"
  | "pais"
  | "ciudad"
  | "grupo"
  | "tipoDocumento"
  | "numeroDocumento"
  | "nombres"
  | "apellidos"
  | "correo"
  | "celular"
  | "celularAlterno"
  | "fechaNacimiento"
  | "genero"
  | "situacionEscolar"
  | "grado"
  | "institucion"
  | "aliado"
  | "ruta"
  | "monitor";

/** Fila del Excel ya convertida a textos (sin las columnas de Q10, que nunca se leen). */
export type FilaCruda = {
  /** Número de la fila en el Excel, para los mensajes. */
  fila: number;
  valores: Partial<Record<CampoPlantilla, string>>;
};

/**
 * Columnas de la plantilla: su encabezado y las formas aceptadas (comparadas con claveTexto, sin tildes
 * ni mayúsculas). La primera es el encabezado de la plantilla.
 */
export const COLUMNAS_PLANTILLA: Record<CampoPlantilla, readonly string[]> = {
  programa: ["Programa"],
  cohorte: ["Cohorte (año)", "Cohorte"],
  pais: ["País"],
  ciudad: ["Ciudad"],
  grupo: ["Grupo"],
  tipoDocumento: ["Tipo de documento"],
  numeroDocumento: ["Número de documento"],
  nombres: ["Nombres"],
  apellidos: ["Apellidos"],
  correo: ["Correo"],
  celular: ["Celular (con indicativo)", "Celular"],
  celularAlterno: ["Celular alterno"],
  fechaNacimiento: ["Fecha de nacimiento (AAAA-MM-DD)", "Fecha de nacimiento"],
  genero: ["Género"],
  situacionEscolar: ["Situación escolar"],
  grado: ["Grado"],
  institucion: ["Institución educativa", "Institución"],
  aliado: ["Aliado"],
  ruta: ["Ruta"],
  monitor: ["Monitor de ciudad (correo)", "Monitor de ciudad"],
};

/** Columnas de Q10 que la plantilla trae y que no se importan todavía (llegan con su propia historia). */
export const COLUMNAS_Q10: readonly string[] = ["Usuario Q10", "Contraseña Q10"];

/** Columnas que pueden faltar en el archivo (las demás son obligatorias aunque estén vacías). */
const COLUMNAS_OPCIONALES: ReadonlySet<CampoPlantilla> = new Set([
  "celularAlterno",
  "institucion",
  "aliado",
]);

/** Máximo de filas de una importación (también lo exige la base). */
export const MAXIMO_FILAS = 5000;

/** Texto comparable: sin tildes, en minúsculas y con un solo espacio entre palabras. */
export function claveTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const CAMPO_POR_CLAVE = new Map<string, CampoPlantilla>(
  (Object.entries(COLUMNAS_PLANTILLA) as [CampoPlantilla, readonly string[]][]).flatMap(
    ([campo, nombres]) => nombres.map((n) => [claveTexto(n), campo] as const),
  ),
);
const CLAVES_Q10 = new Set(COLUMNAS_Q10.map(claveTexto));

export type MapaEncabezados = {
  /** Índice (desde 0) de la columna de cada campo encontrado. */
  indices: Partial<Record<CampoPlantilla, number>>;
  /** Encabezados obligatorios que no están. */
  faltantes: string[];
  /** El archivo trae columnas de Q10 (se ignoran con un aviso). */
  columnasQ10: boolean;
};

/**
 * Ubica cada campo por su encabezado. Si un encabezado se repite, vale el primero. Las columnas de Q10 se
 * reconocen solo para avisar que se ignoran: nunca se mapean a un campo.
 */
export function mapearEncabezados(encabezados: readonly string[]): MapaEncabezados {
  const indices: Partial<Record<CampoPlantilla, number>> = {};
  let columnasQ10 = false;
  encabezados.forEach((encabezado, i) => {
    const clave = claveTexto(encabezado);
    if (CLAVES_Q10.has(clave)) {
      columnasQ10 = true;
      return;
    }
    const campo = CAMPO_POR_CLAVE.get(clave);
    if (campo && indices[campo] === undefined) indices[campo] = i;
  });
  const faltantes = (Object.keys(COLUMNAS_PLANTILLA) as CampoPlantilla[])
    .filter((campo) => indices[campo] === undefined && !COLUMNAS_OPCIONALES.has(campo))
    .map((campo) => COLUMNAS_PLANTILLA[campo][0] ?? campo);
  return { indices, faltantes, columnasQ10 };
}

/** Si una fila de encabezados parece la de la plantilla (tiene al menos la mitad de sus columnas). */
export function pareceEncabezado(celdas: readonly string[]): boolean {
  const campos = new Set(celdas.map((c) => CAMPO_POR_CLAVE.get(claveTexto(c))).filter(Boolean));
  return campos.size >= Object.keys(COLUMNAS_PLANTILLA).length / 2;
}

/** La fila de ejemplo ficticia de la plantilla (fila 5): se ignora si no la borraron. */
export function esFilaDeEjemplo(fila: FilaCruda): boolean {
  return (
    claveTexto(fila.valores.correo ?? "") === claveTexto("ana.ejemplo@correo.com") &&
    (fila.valores.numeroDocumento ?? "").replace(/\D/g, "") === "1000000000"
  );
}

/** Resultado de leer el archivo de la plantilla. */
export type LecturaPlantilla =
  | {
      ok: true;
      filas: FilaCruda[];
      /** El archivo traía columnas de Q10 (se ignoraron sin leer sus valores). */
      columnasQ10: boolean;
      /** Se ignoró la fila de ejemplo ficticia de la plantilla. */
      filaEjemploIgnorada: boolean;
    }
  | { ok: false; motivo: "formato" | "sin_encabezados" | "vacio" | "demasiadas" }
  | { ok: false; motivo: "encabezados"; faltantes: string[] };
