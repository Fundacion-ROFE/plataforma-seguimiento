import type { Etiqueta } from "../domain/etiqueta";

// Capa ui: componentes del módulo. Pueden usar domain y application, nunca infrastructure.
export function EtiquetaChip({ etiqueta }: { etiqueta: Etiqueta }) {
  return (
    <span className="border-marca-azul/20 text-marca-azul inline-flex items-center rounded-full border px-3 py-1 text-sm">
      {etiqueta.valor}
    </span>
  );
}
