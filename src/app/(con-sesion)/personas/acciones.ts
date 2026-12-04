"use server";

import { revalidatePath } from "next/cache";

import { personas, type ResultadoBusqueda, type ResultadoCorreccion } from "@/modules/personas";

import { exigirBusquedaDePersonas, exigirCorreccionDeDocumentos } from "../sesion";

// Server Actions de personas. Solo orquestan: exigen el rol y pasan los datos al caso de uso; RLS decide
// a quién encuentra o corrige cada sesión.

// La búsqueda va por POST (no por ?q=) para que el documento, el correo o el celular no queden en la
// URL, el historial del navegador ni los registros del servidor.
export async function buscarPersonas(
  _anterior: ResultadoBusqueda | null,
  datos: FormData,
): Promise<ResultadoBusqueda> {
  await exigirBusquedaDePersonas();
  return personas.buscar({ termino: datos.get("termino") ?? undefined });
}

// Corrección del documento (HU-06): la base exige el motivo y lo deja en la auditoría.
export async function corregirDocumento(
  _anterior: ResultadoCorreccion | null,
  datos: FormData,
): Promise<ResultadoCorreccion> {
  await exigirCorreccionDeDocumentos();
  const personaId = datos.get("personaId");
  const resultado = await personas.corregirDocumento({
    personaId: personaId ?? undefined,
    tipoDocumentoId: datos.get("tipoDocumentoId") ?? undefined,
    numero: datos.get("numero") ?? undefined,
    motivo: datos.get("motivo") ?? undefined,
  });
  if (resultado.ok) revalidatePath(`/personas/${String(personaId)}/documento`);
  return resultado;
}
