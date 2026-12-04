import { z } from "zod";

import { libroXlsx } from "@/shared/excel/exportar";

import {
  AVISO_Q10,
  aplicarVerificacion,
  resumir,
  revisarFilas,
  type FilaRevisada,
  type OpcionesValidacion,
  type ResumenRevision,
} from "../domain/importacion";
import type { LecturaPlantilla } from "../domain/plantilla-importacion";
import {
  LimiteDeUsoImportacion,
  type LectorPlantilla,
  type RepositorioImportacion,
} from "./puertos-importacion";

// Casos de uso de la importación de participantes (HU-04). La vista previa lee el Excel, valida cada fila
// con el dominio y pregunta a la base qué ya existe, sin guardar nada. Confirmar vuelve a hacer la vista
// previa en el servidor con el mismo archivo (nunca confía en lo que mande el navegador) y guarda solo las
// filas válidas, todo o nada. Si el archivo o la vista previa cambiaron, no guarda y pide revisarla.

export const TAMANO_MAXIMO = 5 * 1024 * 1024;

export const MENSAJE_SIN_PERMISO = "No tienes permiso para importar participantes.";
const MENSAJE_COHORTE = "Elige una cohorte en la que puedas importar.";
const MENSAJE_SERVICIO = "No pudimos revisar el archivo. Intenta de nuevo en unos minutos.";
const MENSAJE_LIMITE_USO =
  "Revisaste demasiadas filas en la última hora (máximo 50.000). Espera un rato e inténtalo de nuevo.";

/** El archivo que sube quien importa (sus bytes se leen solo si pasa las comprobaciones). */
export type ArchivoSubido = { nombre: string; tamano: number; bytes: () => Promise<ArrayBuffer> };

export type QuienImporta = { puedeImportar: boolean };

export type DependenciasImportacion = {
  repo: RepositorioImportacion;
  leer: LectorPlantilla;
  hoy: () => Date;
};

/** Fila de la vista previa, sin los ids internos. */
export type FilaVista = Omit<FilaRevisada, "datos">;

export type VistaPrevia = {
  cohorte: { id: string; anio: number; programa: string };
  filas: FilaVista[];
  resumen: ResumenRevision;
  /** Avisos de todo el archivo (columnas de Q10, fila de ejemplo). */
  avisos: string[];
  /**
   * Huella SHA-256 del archivo y del estado de cada fila: confirmar exige el mismo archivo y la misma
   * clasificación que se revisó.
   */
  huella: string;
};

export type ResultadoVistaPrevia =
  { ok: true; vista: VistaPrevia } | { ok: false; mensaje: string };

export type ResultadoConfirmacion =
  | {
      ok: true;
      mensaje: string;
      personasCreadas: number;
      personasReutilizadas: number;
      inscripcionesCreadas: number;
    }
  | { ok: false; mensaje: string; vista?: VistaPrevia };

const OPCIONES_PLANTILLA: OpcionesValidacion = { rutaYMonitorObligatorios: true };

const CohorteId = z.uuid(MENSAJE_COHORTE);

const MENSAJES_LECTURA: Record<Exclude<LecturaPlantilla, { ok: true }>["motivo"], string> = {
  formato: "El archivo no es un Excel (.xlsx) válido.",
  sin_encabezados:
    "No encontramos los encabezados de la plantilla en las primeras filas. Usa la hoja «Plantilla importación».",
  vacio: "El archivo no tiene filas para importar.",
  demasiadas: "El archivo tiene más de 5.000 filas: divídelo en varias importaciones.",
  encabezados: "Faltan columnas de la plantilla.",
};

async function sha256(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function huellaDe(bytes: ArrayBuffer, filas: readonly FilaRevisada[]): Promise<string> {
  const estados = filas.map((f) => `${f.fila}:${f.estado}`).join(",");
  return sha256(new TextEncoder().encode(`${await sha256(bytes)}|${estados}`));
}

type Revision = { vista: VistaPrevia; filas: FilaRevisada[] };

/** La fila sin sus datos normalizados (ids internos): lo que ve el navegador. */
function sinDatos(fila: FilaRevisada): FilaVista {
  const vista: FilaRevisada = { ...fila };
  delete vista.datos;
  return vista;
}

async function revisar(
  { repo, leer, hoy }: DependenciasImportacion,
  quien: QuienImporta,
  cohorteIdEntrada: unknown,
  archivo: ArchivoSubido | null,
): Promise<{ ok: true; revision: Revision } | { ok: false; mensaje: string }> {
  if (!quien.puedeImportar) return { ok: false, mensaje: MENSAJE_SIN_PERMISO };
  const cohorteId = CohorteId.safeParse(cohorteIdEntrada);
  if (!cohorteId.success) return { ok: false, mensaje: MENSAJE_COHORTE };
  if (!archivo || archivo.tamano === 0) return { ok: false, mensaje: "Elige el archivo de Excel." };
  if (!archivo.nombre.toLowerCase().endsWith(".xlsx"))
    return { ok: false, mensaje: "El archivo tiene que ser un Excel (.xlsx)." };
  if (archivo.tamano > TAMANO_MAXIMO) return { ok: false, mensaje: "El archivo pesa más de 5 MB." };

  try {
    const contexto = await repo.contexto(cohorteId.data);
    if (!contexto) return { ok: false, mensaje: MENSAJE_COHORTE };
    if (contexto.cohorte.estado === "cerrada")
      return { ok: false, mensaje: "La cohorte está cerrada: no se importan participantes." };

    const bytes = await archivo.bytes();
    const lectura = await leer(bytes);
    if (!lectura.ok) {
      const mensaje = MENSAJES_LECTURA[lectura.motivo];
      return {
        ok: false,
        mensaje:
          lectura.motivo === "encabezados"
            ? `${mensaje} Faltan: ${lectura.faltantes.join(", ")}.`
            : mensaje,
      };
    }

    const revisadas = revisarFilas(contexto, lectura.filas, OPCIONES_PLANTILLA, hoy());
    const validas = revisadas.flatMap((f) => (f.datos ? [f.datos] : []));
    const filas = aplicarVerificacion(revisadas, await repo.verificar(cohorteId.data, validas));

    const avisos: string[] = [];
    if (lectura.columnasQ10) avisos.push(AVISO_Q10);
    if (lectura.filaEjemploIgnorada) avisos.push("Se ignoró la fila de ejemplo de la plantilla.");
    return {
      ok: true,
      revision: {
        filas,
        vista: {
          cohorte: {
            id: contexto.cohorte.id,
            anio: contexto.cohorte.anio,
            programa: contexto.cohorte.programa,
          },
          filas: filas.map(sinDatos),
          resumen: resumir(filas),
          avisos,
          huella: await huellaDe(bytes, filas),
        },
      },
    };
  } catch (error) {
    return {
      ok: false,
      mensaje: error instanceof LimiteDeUsoImportacion ? MENSAJE_LIMITE_USO : MENSAJE_SERVICIO,
    };
  }
}

/** Vista previa: filas válidas, duplicadas y con error. No guarda nada. */
export async function previsualizarImportacion(
  dependencias: DependenciasImportacion,
  quien: QuienImporta,
  entrada: { cohorteId: unknown; archivo: ArchivoSubido | null },
): Promise<ResultadoVistaPrevia> {
  const r = await revisar(dependencias, quien, entrada.cohorteId, entrada.archivo);
  return r.ok ? { ok: true, vista: r.revision.vista } : r;
}

const MENSAJES_IMPORTACION: Record<
  Exclude<Awaited<ReturnType<RepositorioImportacion["importar"]>>, { ok: true }>["motivo"],
  string
> = {
  sin_permiso: MENSAJE_SIN_PERMISO,
  cerrada: "La cohorte está cerrada: no se importan participantes.",
  limite:
    "Se pasó un límite: una importación tiene de 1 a 5.000 filas y cada persona revisa como máximo 50.000 filas por hora. No se guardó nada.",
  rechazada: "La base rechazó una fila: no se guardó nada. Revisa la vista previa de nuevo.",
  servicio:
    "No pudimos guardar la importación. No se guardó nada; intenta de nuevo en unos minutos.",
};

/**
 * Confirma la importación: rehace la vista previa con el mismo archivo y guarda solo las filas válidas.
 * Si el archivo no es el que se revisó o la vista previa cambió (por ejemplo, otra persona importó en
 * la cohorte), no guarda nada y devuelve la vista previa nueva para revisarla.
 */
export async function confirmarImportacion(
  dependencias: DependenciasImportacion,
  quien: QuienImporta,
  entrada: {
    cohorteId: unknown;
    archivo: ArchivoSubido | null;
    huella: unknown;
  },
): Promise<ResultadoConfirmacion> {
  const r = await revisar(dependencias, quien, entrada.cohorteId, entrada.archivo);
  if (!r.ok) return r;
  const { vista, filas } = r.revision;
  if (entrada.huella !== vista.huella)
    return {
      ok: false,
      mensaje:
        "El archivo o la vista previa cambiaron desde que la revisaste. Revisa la vista previa de nuevo y confirma.",
      vista,
    };
  const validas = filas.flatMap((f) => (f.datos ? [f.datos] : []));
  if (validas.length === 0)
    return { ok: false, mensaje: "No hay filas válidas para guardar.", vista };

  let resultado: Awaited<ReturnType<RepositorioImportacion["importar"]>>;
  try {
    resultado = await dependencias.repo.importar(vista.cohorte.id, validas);
  } catch {
    resultado = { ok: false, motivo: "servicio" };
  }
  if (!resultado.ok) {
    const mensaje = MENSAJES_IMPORTACION[resultado.motivo];
    return {
      ok: false,
      mensaje: resultado.fila ? `Fila ${resultado.fila}: ${mensaje}` : mensaje,
      vista,
    };
  }
  const { personasCreadas, personasReutilizadas, inscripcionesCreadas } = resultado;
  return {
    ok: true,
    mensaje: `Importación guardada: ${inscripcionesCreadas} inscripciones (${personasCreadas} personas nuevas y ${personasReutilizadas} que ya existían).`,
    personasCreadas,
    personasReutilizadas,
    inscripcionesCreadas,
  };
}

const ETIQUETA_ESTADO: Record<FilaRevisada["estado"], string> = {
  valida: "Válida",
  duplicada: "Duplicada",
  error: "Con error",
};

/**
 * La vista previa como Excel para descargarla. Cada texto pasa por sinFormula (libroXlsx): un nombre o
 * un mensaje que empiece con "=" no se ejecuta al abrir el archivo.
 */
export async function descargarVistaPrevia(
  dependencias: DependenciasImportacion,
  quien: QuienImporta,
  entrada: { cohorteId: unknown; archivo: ArchivoSubido | null },
): Promise<{ ok: true; nombre: string; bytes: Uint8Array } | { ok: false; mensaje: string }> {
  const r = await previsualizarImportacion(dependencias, quien, entrada);
  if (!r.ok) return r;
  const { vista } = r;
  const bytes = await libroXlsx([
    {
      nombre: "Vista previa",
      columnas: [
        { titulo: "Fila", ancho: 8 },
        { titulo: "Estado", ancho: 12 },
        { titulo: "Nombre", ancho: 30 },
        { titulo: "Documento", ancho: 22 },
        { titulo: "Ciudad", ancho: 16 },
        { titulo: "Grupo", ancho: 12 },
        { titulo: "Problemas", ancho: 60 },
        { titulo: "Avisos", ancho: 60 },
      ],
      filas: vista.filas.map((f) => [
        f.fila,
        ETIQUETA_ESTADO[f.estado],
        f.nombre,
        f.documento,
        f.ciudad,
        f.grupo,
        f.problemas.join(" "),
        f.avisos.join(" "),
      ]),
    },
  ]);
  return {
    ok: true,
    nombre: `vista-previa-${vista.cohorte.anio}.xlsx`,
    bytes,
  };
}
