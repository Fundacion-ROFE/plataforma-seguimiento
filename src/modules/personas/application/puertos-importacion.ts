import type { ContextoImportacion, FilaNormalizada, VerificacionFila } from "../domain/importacion";
import type { LecturaPlantilla } from "../domain/plantilla-importacion";

/** Cohorte no cerrada en la que la sesión puede importar. */
export type CohorteParaImportar = { id: string; anio: number; programa: string };

export type ResultadoImportacionRepositorio =
  | {
      ok: true;
      importacionId: string;
      personasCreadas: number;
      personasReutilizadas: number;
      inscripcionesCreadas: number;
    }
  | {
      ok: false;
      motivo: "sin_permiso" | "cerrada" | "limite" | "rechazada" | "servicio";
      /** Fila del Excel que la base rechazó, si se sabe. */
      fila?: number;
    };

/**
 * La persona revisó demasiadas filas en la última hora (límite de uso de la base: verificar e importar
 * dicen si un documento ya existe, y el límite evita que sirvan para recorrer documentos ajenos).
 */
export class LimiteDeUsoImportacion extends Error {
  constructor() {
    super("[personas] Límite de uso de la importación");
    this.name = "LimiteDeUsoImportacion";
  }
}

/** Importación con la sesión de quien importa: la base decide si puede y guarda todo o nada. */
export interface RepositorioImportacion {
  /** Cohortes no cerradas en las que la sesión puede importar. Lanza un error si falla. */
  cohortes(): Promise<CohorteParaImportar[]>;
  /** Catálogos de la cohorte, o null si no existe o la sesión no puede importar en ella. */
  contexto(cohorteId: string): Promise<ContextoImportacion | null>;
  /**
   * Lo que la base sabe de cada fila. No guarda datos (solo registra el uso). Lanza
   * LimiteDeUsoImportacion si se pasó el límite de uso, u otro error si falla.
   */
  verificar(cohorteId: string, filas: readonly FilaNormalizada[]): Promise<VerificacionFila[]>;
  /** Guarda las filas en una sola transacción: si una falla, no se guarda ninguna. */
  importar(
    cohorteId: string,
    filas: readonly FilaNormalizada[],
  ): Promise<ResultadoImportacionRepositorio>;
}

/** Lee el Excel de la plantilla (sin las columnas de Q10). */
export type LectorPlantilla = (archivo: ArrayBuffer) => Promise<LecturaPlantilla>;
