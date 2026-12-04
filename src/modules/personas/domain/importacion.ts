import { CELULAR_POR_PAIS, normalizarCelular, type CodigoPais } from "@/shared/validacion/celular";
import { correoValido, normalizarCorreo, sugerenciaCorreo } from "@/shared/validacion/correo";

import type { TipoDocumentoDisponible } from "./correccion-documento";
import { claveTexto, type FilaCruda } from "./plantilla-importacion";
import { normalizarNumeroDocumento, numeroDocumentoValido } from "./tipos-documento";

// Importación de participantes (HU-04, RF-01, RF-02, RF-06, RF-09). Reglas puras: valida y normaliza
// cada fila contra los catálogos de la cohorte, detecta duplicados dentro del archivo y clasifica cada
// fila como válida, duplicada o con error, con sus avisos. La base vuelve a exigir las reglas al guardar.

export type Ruta = "basica" | "avanzada" | "sin_ruta";
export type Genero = "femenino" | "masculino" | "no_binario";
export type SituacionEscolar = "colegio" | "bachiller";

/** Catálogos de la cohorte para validar (public.contexto_importacion). */
export type ContextoImportacion = {
  cohorte: { id: string; anio: number; estado: string; programa: string };
  /** Ciudades de la cohorte (tabla sedes), con su país. */
  sedes: { id: string; nombre: string; codigo: string; pais: string; paisNombre: string }[];
  grupos: { id: string; codigo: string; sedeId: string }[];
  tipos: TipoDocumentoDisponible[];
  aliados: { id: string; nombre: string }[];
  /** Monitores de sede vigentes de la cohorte, por Ciudad. */
  monitores: { usuarioId: string; correo: string; sedeId: string }[];
};

/** Fila lista para guardar (ids de los catálogos y datos normalizados como los exige la base). */
export type FilaNormalizada = {
  fila: number;
  tipoDocumentoId: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  correo: string;
  celular: string;
  celularAlterno: string | null;
  fechaNacimiento: string;
  genero: Genero;
  situacionEscolar: SituacionEscolar;
  grado: string | null;
  institucion: string | null;
  sedeId: string;
  grupoId: string;
  aliadoId: string | null;
  ruta: Ruta | null;
  monitorSedeId: string | null;
};

/** Lo que la base sabe de cada fila (public.verificar_importacion), sin datos de otras personas. */
export type VerificacionFila = {
  fila: number;
  personaExistente: boolean;
  yaInscrita: boolean;
  documentoOtroTipo: boolean;
  correoDeOtra: boolean;
  celularDeOtra: boolean;
  /**
   * La persona existe pero no está en el alcance de quien importa (no tiene inscripciones en sus
   * programas): la base no dice en qué difiere, solo si nombres, apellidos y fecha de nacimiento coinciden.
   */
  fueraDeAlcance: boolean;
  coincide: boolean;
  /** Campos en los que el Excel difiere de la persona registrada (no se sobrescriben). Solo en el alcance. */
  difiere: string[];
};

export type EstadoFila = "valida" | "duplicada" | "error";

export type FilaRevisada = {
  fila: number;
  estado: EstadoFila;
  /** Para mostrarla en la vista previa: nombre y documento como vienen en el Excel. */
  nombre: string;
  documento: string;
  ciudad: string;
  grupo: string;
  /** Por qué es duplicada o tiene error. */
  problemas: string[];
  /** Avisos que no bloquean (la fila se guarda). */
  avisos: string[];
  /** Solo en las filas válidas o pendientes de verificar en la base. */
  datos?: FilaNormalizada;
};

export type OpcionesValidacion = {
  /** La plantilla exige ruta y monitor de ciudad; la carga del 2026 los deja vacíos con un aviso. */
  rutaYMonitorObligatorios: boolean;
};

export const AVISO_Q10 =
  "Las columnas Usuario Q10 y Contraseña Q10 no se importan todavía (las credenciales cifradas llegan con su propia historia): se ignoraron y no se guardaron.";
export const AVISO_SIN_RUTA_NI_MONITOR =
  "Sin ruta ni monitor de ciudad: quedan vacíos para asignarlos después.";

const GENEROS: Record<string, Genero> = {
  femenino: "femenino",
  masculino: "masculino",
  "no binario": "no_binario",
};
const SITUACIONES: Record<string, SituacionEscolar> = {
  colegio: "colegio",
  "ya soy bachiller": "bachiller",
  bachiller: "bachiller",
};
const RUTAS: Record<string, Ruta> = {
  "ruta basica": "basica",
  basica: "basica",
  "ruta avanzada": "avanzada",
  avanzada: "avanzada",
  "sin ruta": "sin_ruta",
};

export const ETIQUETA_RUTA: Record<Ruta, string> = {
  basica: "Ruta básica",
  avanzada: "Ruta avanzada",
  sin_ruta: "Sin ruta",
};

const MAXIMO_TEXTO = 120;

/** Quita los espacios de los extremos y deja uno solo entre palabras. */
export const limpiarEspacios = (texto: string | undefined) =>
  (texto ?? "").replace(/\s+/g, " ").trim();

/**
 * Quita el ".0" que Excel agrega a un número guardado como texto ("1000000001.0"). Otro decimal
 * ("1000000004.5") es un error: no se adivina. Los puntos de miles (grupos de 3 dígitos) no se tocan.
 */
export function quitarDecimalDeExcel(
  texto: string,
): { texto: string; quitado: boolean } | { decimales: true } {
  const m = /^(.*\d)[.,](\d{1,2})$/.exec(texto);
  if (!m) return { texto, quitado: false };
  if (/^0+$/.test(m[2]!)) return { texto: m[1]!, quitado: true };
  return { decimales: true };
}

/** Fecha AAAA-MM-DD que existe en el calendario, entre 1900 y hoy. */
export function fechaNacimientoValida(texto: string, hoy: Date): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!m) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  )
    return false;
  return anio >= 1900 && texto <= hoy.toISOString().slice(0, 10);
}

type Validacion = { datos?: FilaNormalizada; problemas: string[]; avisos: string[] };

/**
 * Valida y normaliza una fila contra los catálogos de la cohorte. Devuelve los datos solo si no hay
 * problemas. Los mensajes dicen el campo y qué hacer, sin repetir datos de otras personas.
 */
export function validarFila(
  contexto: ContextoImportacion,
  cruda: FilaCruda,
  opciones: OpcionesValidacion,
  hoy: Date,
): Validacion {
  const v = cruda.valores;
  const problemas: string[] = [];
  const avisos: string[] = [];
  const falta = (campo: string) => problemas.push(`Falta ${campo}.`);

  // Programa y cohorte: una importación es de una sola cohorte, elegida en la pantalla.
  const programa = limpiarEspacios(v.programa);
  if (!programa) falta("el programa");
  else if (claveTexto(programa) !== claveTexto(contexto.cohorte.programa))
    problemas.push(`El programa no es ${contexto.cohorte.programa}.`);
  const cohorte = limpiarEspacios(v.cohorte);
  if (!cohorte) falta("la cohorte (año)");
  else if (cohorte !== String(contexto.cohorte.anio))
    problemas.push(`La cohorte no es ${contexto.cohorte.anio}.`);

  // País y Ciudad (tabla sedes): la Ciudad se busca por nombre o código dentro del país.
  const paisTexto = claveTexto(v.pais ?? "");
  const sedesDelPais = contexto.sedes.filter(
    (s) => claveTexto(s.paisNombre) === paisTexto || claveTexto(s.pais) === paisTexto,
  );
  const pais = sedesDelPais[0]?.pais as CodigoPais | undefined;
  if (!paisTexto) falta("el país");
  else if (!pais) problemas.push("El país no tiene Ciudades en esta cohorte.");
  const ciudadTexto = claveTexto(v.ciudad ?? "");
  const sede = sedesDelPais.find(
    (s) => claveTexto(s.nombre) === ciudadTexto || claveTexto(s.codigo) === ciudadTexto,
  );
  if (!ciudadTexto) falta("la Ciudad");
  else if (pais && !sede) problemas.push("La Ciudad no participa en esta cohorte en ese país.");

  const grupoTexto = limpiarEspacios(v.grupo).toUpperCase();
  const grupo =
    sede && contexto.grupos.find((g) => g.codigo === grupoTexto && g.sedeId === sede.id);
  if (!grupoTexto) falta("el grupo");
  else if (sede && !grupo)
    problemas.push("El grupo no existe en esa Ciudad de la cohorte: créalo primero en Estructura.");

  // Documento: tipo por código ("CC") o por nombre, dentro del país.
  const tipoTexto = claveTexto(v.tipoDocumento ?? "");
  const tipo =
    pais &&
    contexto.tipos.find(
      (t) =>
        t.pais === pais &&
        (claveTexto(t.codigo) === tipoTexto || claveTexto(t.nombre) === tipoTexto),
    );
  if (!tipoTexto) falta("el tipo de documento");
  else if (pais && !tipo) problemas.push("El tipo de documento no existe en ese país.");
  let numeroTexto = limpiarEspacios(v.numeroDocumento);
  const sinDecimal = quitarDecimalDeExcel(numeroTexto);
  if (!numeroTexto) falta("el número de documento");
  else if ("decimales" in sinDecimal)
    problemas.push("El número de documento tiene decimales: escríbelo sin ellos.");
  else {
    numeroTexto = sinDecimal.texto;
    if (sinDecimal.quitado)
      avisos.push(
        "Se quitó el «.0» que Excel agregó al número de documento: revisa que esté bien.",
      );
    if (tipo && !numeroDocumentoValido(tipo, numeroTexto))
      problemas.push(
        tipo.pais === "EC" && /^\d{9}$/.test(numeroTexto)
          ? "El número de documento no tiene el formato de su tipo: si empieza por 0, Excel pudo quitarlo (escríbelo como texto)."
          : "El número de documento no tiene el formato de su tipo.",
      );
  }

  const nombres = limpiarEspacios(v.nombres);
  const apellidos = limpiarEspacios(v.apellidos);
  if (!nombres) falta("los nombres");
  if (!apellidos) falta("los apellidos");
  if (nombres.length > MAXIMO_TEXTO || apellidos.length > MAXIMO_TEXTO)
    problemas.push(`Los nombres y los apellidos tienen como máximo ${MAXIMO_TEXTO} caracteres.`);

  const correo = normalizarCorreo(v.correo ?? "");
  if (!correo) falta("el correo");
  else if (/\s/.test((v.correo ?? "").trim()))
    problemas.push("El correo tiene espacios: corrígelo en el Excel.");
  else if (!correoValido(correo)) problemas.push("El correo no tiene un formato válido.");
  else {
    const sugerido = sugerenciaCorreo(correo);
    if (sugerido)
      avisos.push(`Revisa el correo: ¿quisiste decir ${sugerido}? Corrígelo en el Excel.`);
  }

  const celularTexto = limpiarEspacios(v.celular);
  const celular = celularTexto ? normalizarCelular(celularTexto, pais ?? null) : null;
  if (!celularTexto) falta("el celular");
  else if (!celular)
    problemas.push("El celular no es un celular válido de un país de la plataforma.");
  const alternoTexto = limpiarEspacios(v.celularAlterno);
  let celularAlterno = alternoTexto ? normalizarCelular(alternoTexto, pais ?? null) : null;
  if (alternoTexto && !celularAlterno)
    problemas.push("El celular alterno no es un celular válido de un país de la plataforma.");
  if (celularAlterno && celularAlterno === celular) {
    avisos.push("El celular alterno es igual al celular: no se guarda.");
    celularAlterno = null;
  }
  const indicativo = pais ? `+${CELULAR_POR_PAIS[pais].indicativo}` : null;
  if (indicativo && [celular, celularAlterno].some((c) => c && !c.startsWith(indicativo)))
    avisos.push("El celular es de un país distinto al de la Ciudad: revisa el indicativo.");

  const fechaNacimiento = limpiarEspacios(v.fechaNacimiento);
  if (!fechaNacimiento) falta("la fecha de nacimiento");
  else if (!fechaNacimientoValida(fechaNacimiento, hoy))
    problemas.push("La fecha de nacimiento no es una fecha válida (AAAA-MM-DD).");

  const genero = GENEROS[claveTexto(v.genero ?? "")];
  if (!v.genero?.trim()) falta("el género");
  else if (!genero) problemas.push("El género no es Femenino, Masculino ni No binario.");

  const situacionEscolar = SITUACIONES[claveTexto(v.situacionEscolar ?? "")];
  if (!v.situacionEscolar?.trim()) falta("la situación escolar");
  else if (!situacionEscolar)
    problemas.push("La situación escolar no es Colegio ni Ya soy bachiller.");
  const grado = limpiarEspacios(v.grado);
  if (situacionEscolar === "colegio" && !grado) falta("el grado (está en el colegio)");
  if (grado.length > 30) problemas.push("El grado tiene como máximo 30 caracteres.");

  const institucion = limpiarEspacios(v.institucion);
  if (institucion.length > 200) problemas.push("La institución tiene como máximo 200 caracteres.");

  const aliadoTexto = claveTexto(v.aliado ?? "");
  const aliado = aliadoTexto
    ? contexto.aliados.find((a) => claveTexto(a.nombre) === aliadoTexto)
    : undefined;
  if (aliadoTexto && !aliado) problemas.push("El aliado no está en el catálogo de aliados.");

  const rutaTexto = claveTexto(v.ruta ?? "");
  const ruta = rutaTexto ? RUTAS[rutaTexto] : undefined;
  if (rutaTexto && !ruta) problemas.push("La ruta no es Ruta básica, Ruta avanzada ni Sin ruta.");
  const monitorTexto = normalizarCorreo(v.monitor ?? "");
  const monitor =
    monitorTexto && sede
      ? contexto.monitores.find((m) => m.correo === monitorTexto && m.sedeId === sede.id)
      : undefined;
  if (monitorTexto && sede && !monitor)
    problemas.push(
      "El monitor de ciudad no es monitor de sede vigente de esa Ciudad en la cohorte.",
    );
  if (opciones.rutaYMonitorObligatorios) {
    if (!rutaTexto) falta("la ruta");
    if (!monitorTexto) falta("el monitor de ciudad");
  } else if (!rutaTexto && !monitorTexto) {
    avisos.push(AVISO_SIN_RUTA_NI_MONITOR);
  }

  if (problemas.length > 0 || !sede || !grupo || !tipo || !celular || !genero || !situacionEscolar)
    return { problemas, avisos };

  return {
    problemas,
    avisos,
    datos: {
      fila: cruda.fila,
      tipoDocumentoId: tipo.id,
      numeroDocumento: normalizarNumeroDocumento(tipo.formato, numeroTexto),
      nombres,
      apellidos,
      correo,
      celular,
      celularAlterno,
      fechaNacimiento,
      genero,
      situacionEscolar,
      grado: situacionEscolar === "colegio" ? grado : null,
      institucion: institucion || null,
      sedeId: sede.id,
      grupoId: grupo.id,
      aliadoId: aliado?.id ?? null,
      ruta: ruta ?? null,
      monitorSedeId: monitor?.usuarioId ?? null,
    },
  };
}

/**
 * Valida todas las filas y marca como duplicadas las que repiten, dentro del mismo archivo, el
 * documento (mismo número en el mismo país, con cualquier tipo) o el correo de una fila anterior.
 */
export function revisarFilas(
  contexto: ContextoImportacion,
  filas: readonly FilaCruda[],
  opciones: OpcionesValidacion,
  hoy: Date,
): FilaRevisada[] {
  const paisDeTipo = new Map(contexto.tipos.map((t) => [t.id, t.pais]));
  const documentos = new Map<string, number>();
  const correos = new Map<string, number>();
  const celulares = new Map<string, number>();
  return filas.map((cruda) => {
    const { datos, problemas, avisos } = validarFila(contexto, cruda, opciones, hoy);
    const base = {
      fila: cruda.fila,
      nombre: limpiarEspacios(`${cruda.valores.nombres ?? ""} ${cruda.valores.apellidos ?? ""}`),
      documento: limpiarEspacios(
        `${cruda.valores.tipoDocumento ?? ""} ${cruda.valores.numeroDocumento ?? ""}`,
      ),
      ciudad: limpiarEspacios(cruda.valores.ciudad),
      grupo: limpiarEspacios(cruda.valores.grupo),
      avisos,
    };
    if (!datos) return { ...base, estado: "error", problemas };

    const claveDocumento = `${paisDeTipo.get(datos.tipoDocumentoId)}/${datos.numeroDocumento}`;
    const duplicados: string[] = [];
    const filaDocumento = documentos.get(claveDocumento);
    if (filaDocumento !== undefined)
      duplicados.push(`El documento se repite en el archivo (fila ${filaDocumento}).`);
    else documentos.set(claveDocumento, cruda.fila);
    const filaCorreo = correos.get(datos.correo);
    if (filaCorreo !== undefined)
      duplicados.push(`El correo se repite en el archivo (fila ${filaCorreo}).`);
    else correos.set(datos.correo, cruda.fila);
    // El celular puede repetirse (hermanos con el celular de un acudiente): solo se avisa.
    const filaCelular = celulares.get(datos.celular);
    if (filaCelular === undefined) celulares.set(datos.celular, cruda.fila);
    else
      base.avisos = [
        ...avisos,
        `El celular se repite en el archivo (fila ${filaCelular}): revisa que sea el correcto.`,
      ];

    return duplicados.length > 0
      ? { ...base, estado: "duplicada", problemas: duplicados }
      : { ...base, estado: "valida", problemas: [], datos };
  });
}

const NOMBRE_CAMPO: Record<string, string> = {
  nombres: "nombres",
  apellidos: "apellidos",
  correo: "correo",
  celular: "celular",
  fecha_nacimiento: "fecha de nacimiento",
};

/**
 * Combina la revisión con lo que la base sabe de cada fila válida:
 * - persona que ya existe (mismo tipo y número): se reutiliza sin cambiar sus datos y se avisa qué
 *   campos del Excel difieren; si ya está inscrita en la cohorte, es duplicada; si es de otro programa
 *   (fuera del alcance), solo se reutiliza cuando nombres, apellidos y fecha de nacimiento coinciden;
 * - persona nueva: el mismo número con otro tipo del mismo país o el correo de otra persona la vuelven
 *   duplicada (documento y correo son únicos); el celular de otra persona solo se avisa (decisión 0007).
 */
export function aplicarVerificacion(
  filas: readonly FilaRevisada[],
  verificacion: readonly VerificacionFila[],
): FilaRevisada[] {
  const porFila = new Map(verificacion.map((v) => [v.fila, v]));
  return filas.map((f) => {
    const v = porFila.get(f.fila);
    if (f.estado !== "valida" || !v) return f;
    const avisos = [...f.avisos];
    const problemas: string[] = [];
    if (v.personaExistente) {
      if (v.yaInscrita) problemas.push("La persona ya está inscrita en esta cohorte.");
      else if (v.fueraDeAlcance && !v.coincide)
        problemas.push(
          "El documento ya es de una persona de otro programa con otros nombres o fecha de nacimiento: pide al superadministrador que lo revise.",
        );
      else if (v.fueraDeAlcance)
        avisos.push("La persona ya existe en otro programa: se crea solo su inscripción.");
      else {
        avisos.push("La persona ya existe en la plataforma: se crea solo su inscripción.");
        if (v.difiere.length > 0)
          avisos.push(
            `Sus datos registrados difieren del Excel en: ${v.difiere
              .map((c) => NOMBRE_CAMPO[c] ?? c)
              .join(", ")}. No se sobrescriben.`,
          );
      }
    } else {
      if (v.documentoOtroTipo)
        problemas.push(
          "El número de documento ya es de otra persona con otro tipo de documento del mismo país: puede ser un duplicado.",
        );
      if (v.correoDeOtra) problemas.push("El correo ya es de otra persona.");
    }
    if (v.celularDeOtra && problemas.length === 0)
      avisos.push("El celular ya está registrado para otra persona: revisa que sea el correcto.");
    return problemas.length > 0
      ? { ...f, estado: "duplicada", problemas, avisos, datos: undefined }
      : { ...f, avisos };
  });
}

export type ResumenRevision = Record<EstadoFila, number>;

export function resumir(filas: readonly FilaRevisada[]): ResumenRevision {
  const resumen: ResumenRevision = { valida: 0, duplicada: 0, error: 0 };
  for (const f of filas) resumen[f.estado] += 1;
  return resumen;
}
