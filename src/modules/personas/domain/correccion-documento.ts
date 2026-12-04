import { z } from "zod";

import {
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  type ReglaDocumento,
} from "./tipos-documento";

// Corrección del documento de una persona (HU-06, RF-05). Reglas puras: el número se normaliza y se
// valida según su tipo, como al guardar, y la corrección exige un motivo que queda en la auditoría.

export const MOTIVO_MINIMO = 10;
export const MOTIVO_MAXIMO = 500;

export const CorreccionDocumento = z.strictObject({
  personaId: z.uuid("No encontramos a esa persona."),
  tipoDocumentoId: z.uuid("Elige el tipo de documento."),
  numero: z
    .string("Escribe el número del documento.")
    .trim()
    .min(1, "Escribe el número del documento.")
    .max(30, "Escribe como máximo 30 caracteres."),
  motivo: z
    .string("Escribe el motivo de la corrección.")
    .trim()
    .min(MOTIVO_MINIMO, `Escribe un motivo de al menos ${MOTIVO_MINIMO} caracteres.`)
    .max(MOTIVO_MAXIMO, `Escribe un motivo de como máximo ${MOTIVO_MAXIMO} caracteres.`),
});
export type CorreccionDocumento = z.infer<typeof CorreccionDocumento>;

/** Tipo de documento activo que se puede elegir al corregir. */
export type TipoDocumentoDisponible = ReglaDocumento & { id: string; nombre: string };

/** Texto del tipo con su país, p. ej. "Cédula de Ciudadanía (CO)". */
export const textoTipoDocumento = (t: Pick<TipoDocumentoDisponible, "nombre" | "pais">) =>
  `${t.nombre} (${t.pais})`;

export type DocumentoPreparado =
  { ok: true; numero: string } | { ok: false; campo: "numero"; mensaje: string };

/**
 * Normaliza y valida el número escrito según el tipo elegido (dígitos verificadores de Ecuador y
 * Uruguay, cédula de Panamá con sus guiones). Rechaza un documento igual al que ya tiene la persona.
 * Pasar de tarjeta de identidad a cédula con el mismo número es un cambio válido: cambia el tipo.
 */
export function prepararDocumento(
  tipo: TipoDocumentoDisponible,
  actual: { tipoDocumentoId: string; numeroDocumento: string },
  escrito: string,
): DocumentoPreparado {
  const numero = normalizarNumeroDocumento(tipo.formato, escrito);
  if (!numero || !numeroDocumentoValido(tipo, escrito)) {
    return {
      ok: false,
      campo: "numero",
      mensaje: `El número no es válido para ${textoTipoDocumento(tipo)}.`,
    };
  }
  if (tipo.id === actual.tipoDocumentoId && numero === actual.numeroDocumento) {
    return {
      ok: false,
      campo: "numero",
      mensaje: "Es el mismo documento que ya tiene: no hay nada que corregir.",
    };
  }
  return { ok: true, numero };
}
