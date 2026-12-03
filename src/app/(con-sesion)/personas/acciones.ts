"use server";

import { personas, type ResultadoBusqueda } from "@/modules/personas";

import { exigirBusquedaDePersonas } from "../sesion";

// Server Action de la búsqueda de personas. Va por POST (no por ?q=) para que el documento, el correo o
// el celular no queden en la URL, el historial del navegador ni los registros del servidor. Solo
// orquesta: exige un rol que busque personas y pasa el texto al caso de uso; RLS decide a quién encuentra.
export async function buscarPersonas(
  _anterior: ResultadoBusqueda | null,
  datos: FormData,
): Promise<ResultadoBusqueda> {
  await exigirBusquedaDePersonas();
  return personas.buscar({ termino: datos.get("termino") ?? undefined });
}
