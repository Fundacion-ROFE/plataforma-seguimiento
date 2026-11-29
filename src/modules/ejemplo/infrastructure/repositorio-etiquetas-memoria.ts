import type { RepositorioEtiquetas } from "../application/puertos";
import type { Etiqueta } from "../domain/etiqueta";

// Capa infrastructure: implementa los puertos. En los módulos reales aquí vive el acceso a
// Supabase (único lugar, junto con src/shared/supabase, donde se permite importar @supabase/*).
// Este ejemplo usa memoria para no crear tablas de negocio.
export class RepositorioEtiquetasMemoria implements RepositorioEtiquetas {
  private readonly valores = new Set<string>();

  async existe(etiqueta: Etiqueta): Promise<boolean> {
    return this.valores.has(etiqueta.valor);
  }

  async guardar(etiqueta: Etiqueta): Promise<void> {
    this.valores.add(etiqueta.valor);
  }
}
