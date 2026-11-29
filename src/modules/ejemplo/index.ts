// Módulo de ejemplo: muestra las capas de un módulo. No tiene funcionalidad de negocio.
// Este index.ts es la API pública del módulo: lo único que otros módulos y src/app pueden importar.
export { crearEtiqueta, type Etiqueta, type ResultadoEtiqueta } from "./domain/etiqueta";
export { registrarEtiqueta, type ResultadoRegistro } from "./application/registrar-etiqueta";
export type { RepositorioEtiquetas } from "./application/puertos";
export { RepositorioEtiquetasMemoria } from "./infrastructure/repositorio-etiquetas-memoria";
export { EtiquetaChip } from "./ui/etiqueta-chip";
