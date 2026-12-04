import type { CriteriosBusqueda } from "../domain/busqueda";
import type { TipoDocumentoDisponible } from "../domain/correccion-documento";
import type { PersonaEncontrada } from "../domain/persona";

/** Resultado de corregir el documento en la base. */
export type ResultadoCorreccionRepositorio =
  | { ok: true }
  | { ok: false; motivo: "duplicado" | "no_encontrado" | "invalido" | "limite" | "servicio" };

/** Personas con la sesión de quien consulta: RLS decide a quién ve y a quién corrige. */
export interface RepositorioPersonas {
  /** Personas que coinciden exactamente con algún criterio (máximo 20). Lanza un error si falla. */
  buscar(criterios: CriteriosBusqueda): Promise<PersonaEncontrada[]>;
  /** Una persona que la sesión puede ver, o null. Lanza un error si falla. */
  obtener(id: string): Promise<PersonaEncontrada | null>;
  /** Tipos de documento activos de todos los países. Lanza un error si falla. */
  tiposDocumento(): Promise<TipoDocumentoDisponible[]>;
  /** Corrige el tipo y el número (ya normalizado) con un motivo que queda en la auditoría. */
  corregirDocumento(correccion: {
    personaId: string;
    tipoDocumentoId: string;
    numero: string;
    motivo: string;
  }): Promise<ResultadoCorreccionRepositorio>;
}
