import "server-only";

import { crearClienteServidor } from "@/shared/supabase/servidor";

import {
  catalogos,
  panelEstructura,
  vistaCohorte,
  type QuienAdministra,
} from "../application/consultar-estructura";
import {
  agregarSedeACohorte,
  cambiarEstadoCohorte,
  crearAliado,
  crearCohorte,
  crearGrupo,
  crearPrograma,
  crearSede,
  reabrirCohorte,
} from "../application/gestionar-estructura";
import { RepositorioEstructuraSupabase } from "./repositorio-estructura-supabase";

// Casos de uso de estructura conectados a Supabase con la sesión del usuario. Cada llamada crea su
// propio cliente (nunca se comparte entre peticiones).

async function repositorio() {
  return new RepositorioEstructuraSupabase(await crearClienteServidor());
}

export const estructura = {
  panel: async (quien: QuienAdministra) => panelEstructura(await repositorio(), quien),
  cohorte: async (quien: QuienAdministra, id: string) =>
    vistaCohorte(await repositorio(), quien, id),
  catalogos: async () => catalogos(await repositorio()),

  crearPrograma: async (entrada: unknown) => crearPrograma(await repositorio(), entrada),
  crearSede: async (entrada: unknown) => crearSede(await repositorio(), entrada),
  crearAliado: async (entrada: unknown) => crearAliado(await repositorio(), entrada),
  crearCohorte: async (entrada: unknown) => crearCohorte(await repositorio(), entrada),
  cambiarEstadoCohorte: async (entrada: unknown) =>
    cambiarEstadoCohorte(await repositorio(), entrada),
  reabrirCohorte: async (entrada: unknown) => reabrirCohorte(await repositorio(), entrada),
  agregarSede: async (entrada: unknown) => agregarSedeACohorte(await repositorio(), entrada),
  crearGrupo: async (entrada: unknown) => crearGrupo(await repositorio(), entrada),
};
