import "server-only";

import { crearClienteServidor } from "@/shared/supabase/servidor";

import { buscarPersonas } from "../application/buscar-personas";
import { corregirDocumento, datosParaCorregir } from "../application/corregir-documento";
import { RepositorioPersonasSupabase } from "./repositorio-personas-supabase";

// Casos de uso de personas conectados a Supabase con la sesión del usuario. Cada llamada crea su propio
// cliente (nunca se comparte entre peticiones).

async function repositorio() {
  return new RepositorioPersonasSupabase(await crearClienteServidor());
}

export const personas = {
  buscar: async (entrada: unknown) => buscarPersonas(await repositorio(), entrada),
  datosParaCorregir: async (personaId: string) => datosParaCorregir(await repositorio(), personaId),
  corregirDocumento: async (entrada: unknown) => corregirDocumento(await repositorio(), entrada),
};
