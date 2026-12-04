import { z } from "zod";

import { candidatosCelular } from "@/shared/validacion/celular";
import { correoValido, normalizarCorreo } from "@/shared/validacion/correo";
import { normalizarDocumento } from "@/shared/validacion/documento";

// Búsqueda de una persona por documento, correo o celular (HU-05, RF-03). Reglas puras: el texto se
// normaliza igual que al guardar, así encuentra con o sin puntos, espacios, guiones o mayúsculas.

/** Lo que se busca en la base: clave de documento, correo normalizado y celulares E.164 posibles. */
export type CriteriosBusqueda = {
  documento: string | null;
  correo: string | null;
  celulares: string[];
};

/** Longitud mínima de un documento (la menor de los tipos de documento es 5). */
const MINIMO_DOCUMENTO = 5;

export const TerminoBusqueda = z.strictObject({
  termino: z
    .string("Escribe un documento, correo o celular.")
    .trim()
    .min(1, "Escribe un documento, correo o celular.")
    .max(120, "Escribe como máximo 120 caracteres."),
});

/**
 * Convierte lo que se escribió en criterios de búsqueda, o null si no parece ningún dato buscable.
 * - Con "@" es un correo (en minúsculas y sin espacios).
 * - Si no, puede ser un documento y un celular a la vez (10 dígitos son una cédula o un celular de
 *   Colombia): se buscan los dos.
 */
export function interpretarBusqueda(texto: string): CriteriosBusqueda | null {
  if (texto.includes("@")) {
    const correo = normalizarCorreo(texto);
    return correoValido(correo) ? { documento: null, correo, celulares: [] } : null;
  }
  const clave = normalizarDocumento(texto);
  const documento = clave.length >= MINIMO_DOCUMENTO && clave.length <= 20 ? clave : null;
  const celulares = candidatosCelular(texto);
  if (!documento && celulares.length === 0) return null;
  return { documento, correo: null, celulares };
}
