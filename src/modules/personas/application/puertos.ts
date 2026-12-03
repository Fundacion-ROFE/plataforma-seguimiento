import type { CriteriosBusqueda } from "../domain/busqueda";
import type { PersonaEncontrada } from "../domain/persona";

/** Personas con la sesión de quien consulta: RLS decide a quién ve. */
export interface RepositorioPersonas {
  /** Personas que coinciden exactamente con algún criterio (máximo 20). Lanza un error si falla. */
  buscar(criterios: CriteriosBusqueda): Promise<PersonaEncontrada[]>;
}
