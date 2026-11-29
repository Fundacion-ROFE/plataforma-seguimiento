import type { Etiqueta } from "../domain/etiqueta";

// Capa application: define los puertos (interfaces) que la infraestructura implementa.
// Así los casos de uso se prueban sin Supabase, inyectando un repositorio en memoria.
export interface RepositorioEtiquetas {
  existe(etiqueta: Etiqueta): Promise<boolean>;
  guardar(etiqueta: Etiqueta): Promise<void>;
}
