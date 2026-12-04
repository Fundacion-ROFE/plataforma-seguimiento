import "server-only";

import { z } from "zod";

import type { ClienteSupabase } from "@/shared/supabase/servidor";

import {
  LimiteDeUsoImportacion,
  type CohorteParaImportar,
  type RepositorioImportacion,
  type ResultadoImportacionRepositorio,
} from "../application/puertos-importacion";
import type { ContextoImportacion, FilaNormalizada, VerificacionFila } from "../domain/importacion";
import { aFilasBase } from "./filas-base";

// Importación con la sesión de quien importa: las funciones de la base deciden si puede (superadmin o
// administrador del programa de la cohorte) y la auditoría sabe quién fue. Las respuestas se validan con
// Zod antes de usarlas. Los errores se registran solo con su código, nunca con datos de las filas.

const Contexto = z.object({
  cohorte: z.object({ id: z.string(), anio: z.number(), estado: z.string(), programa: z.string() }),
  sedes: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      codigo: z.string(),
      pais: z.string(),
      paisNombre: z.string(),
    }),
  ),
  grupos: z.array(z.object({ id: z.string(), codigo: z.string(), sedeId: z.string() })),
  tipos: z.array(
    z.object({
      id: z.string(),
      codigo: z.string(),
      nombre: z.string(),
      formato: z.enum(["numerico", "alfanumerico", "cedula_pa"]),
      minimo: z.number(),
      maximo: z.number(),
      pais: z.string(),
    }),
  ),
  aliados: z.array(z.object({ id: z.string(), nombre: z.string() })),
  monitores: z.array(z.object({ usuarioId: z.string(), correo: z.string(), sedeId: z.string() })),
});

const Verificacion = z.array(
  z.object({
    fila: z.number(),
    personaExistente: z.boolean(),
    yaInscrita: z.boolean(),
    documentoOtroTipo: z.boolean(),
    correoDeOtra: z.boolean(),
    celularDeOtra: z.boolean(),
    fueraDeAlcance: z.boolean(),
    coincide: z.boolean(),
    difiere: z.array(z.string()),
  }),
);

const Resultado = z.union([
  z.object({
    importacionId: z.string(),
    personasCreadas: z.number(),
    personasReutilizadas: z.number(),
    inscripcionesCreadas: z.number(),
  }),
  // Una fila que la base rechazó: no se guardó nada. Solo el código y la fila, sin el detalle.
  z.object({ error: z.string(), fila: z.number() }),
]);

type Fallo = Exclude<ResultadoImportacionRepositorio, { ok: true }>;

const MOTIVOS: Record<string, Fallo["motivo"]> = {
  P0002: "sin_permiso",
  "42501": "sin_permiso",
  "55000": "cerrada",
  "54000": "limite",
  "23505": "rechazada",
  "23503": "rechazada",
  "23514": "rechazada",
  "22023": "rechazada",
  "22P02": "rechazada",
  "23502": "rechazada",
};

/** Errores de importar_participantes: sin permiso, cohorte cerrada, límite y filas que la base rechaza. */
export function traducirErrorImportacion(codigo: string | undefined, fila?: number): Fallo {
  return {
    ok: false,
    motivo: (codigo && MOTIVOS[codigo]) || "servicio",
    ...(fila ? { fila } : {}),
  };
}

export class RepositorioImportacionSupabase implements RepositorioImportacion {
  constructor(private readonly supabase: ClienteSupabase) {}

  async cohortes(): Promise<CohorteParaImportar[]> {
    const { data, error } = await this.supabase.rpc("cohortes_para_importar");
    if (error) throw new Error(`[personas] No se pudieron leer las cohortes: ${error.code}`);
    return (data ?? []).map((c) => ({ id: c.id, anio: c.anio, programa: c.programa }));
  }

  async contexto(cohorteId: string): Promise<ContextoImportacion | null> {
    const { data, error } = await this.supabase.rpc("contexto_importacion", {
      p_cohorte_id: cohorteId,
    });
    if (error?.code === "P0002" || error?.code === "22P02") return null;
    if (error) throw new Error(`[personas] No se pudo leer el contexto: ${error.code}`);
    return Contexto.parse(data);
  }

  async verificar(
    cohorteId: string,
    filas: readonly FilaNormalizada[],
  ): Promise<VerificacionFila[]> {
    if (filas.length === 0) return [];
    const { data, error } = await this.supabase.rpc("verificar_importacion", {
      p_cohorte_id: cohorteId,
      p_filas: aFilasBase(filas),
    });
    if (error?.code === "54000") throw new LimiteDeUsoImportacion();
    if (error) throw new Error(`[personas] No se pudo verificar la importación: ${error.code}`);
    return Verificacion.parse(data);
  }

  async importar(
    cohorteId: string,
    filas: readonly FilaNormalizada[],
  ): Promise<ResultadoImportacionRepositorio> {
    const { data, error } = await this.supabase.rpc("importar_participantes", {
      p_cohorte_id: cohorteId,
      p_filas: aFilasBase(filas),
    });
    if (error) return traducirErrorImportacion(error.code);
    const resultado = Resultado.parse(data);
    if ("error" in resultado) return traducirErrorImportacion(resultado.error, resultado.fila);
    return { ok: true, ...resultado };
  }
}
