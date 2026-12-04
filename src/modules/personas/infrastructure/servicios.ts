import "server-only";

import { crearClienteServidor } from "@/shared/supabase/servidor";

import { buscarPersonas } from "../application/buscar-personas";
import { corregirDocumento, datosParaCorregir } from "../application/corregir-documento";
import {
  confirmarImportacion,
  descargarVistaPrevia,
  previsualizarImportacion,
  type ArchivoSubido,
  type QuienImporta,
} from "../application/importar-participantes";
import { leerPlantillaExcel } from "./lector-plantilla-excel";
import { RepositorioImportacionSupabase } from "./repositorio-importacion-supabase";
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

async function dependenciasImportacion() {
  return {
    repo: new RepositorioImportacionSupabase(await crearClienteServidor()),
    leer: leerPlantillaExcel,
    hoy: () => new Date(),
  };
}

type EntradaImportacion = { cohorteId: unknown; archivo: ArchivoSubido | null };

/** Importación de participantes (HU-04) con la sesión de quien importa. */
export const importacionParticipantes = {
  cohortes: async () => (await dependenciasImportacion()).repo.cohortes(),
  previsualizar: async (quien: QuienImporta, entrada: EntradaImportacion) =>
    previsualizarImportacion(await dependenciasImportacion(), quien, entrada),
  confirmar: async (quien: QuienImporta, entrada: EntradaImportacion & { huella: unknown }) =>
    confirmarImportacion(await dependenciasImportacion(), quien, entrada),
  descargar: async (quien: QuienImporta, entrada: EntradaImportacion) =>
    descargarVistaPrevia(await dependenciasImportacion(), quien, entrada),
};
