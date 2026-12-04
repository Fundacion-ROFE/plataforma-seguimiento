// Módulo personas: núcleo de personas e identidad (documento como identificador universal).
// Este index.ts es lo único que otros módulos y src/app pueden importar.

export type { CriteriosBusqueda } from "./domain/busqueda";
export {
  ETIQUETA_ESTADO_INSCRIPCION,
  type EstadoInscripcion,
  type InscripcionResumen,
  type PersonaEncontrada,
} from "./domain/persona";
export {
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  type FormatoDocumento,
  type ReglaDocumento,
} from "./domain/tipos-documento";
export type { ResultadoBusqueda } from "./application/buscar-personas";
export type { DatosCorreccion, ResultadoCorreccion } from "./application/corregir-documento";
export { personas } from "./infrastructure/servicios";
export { BuscadorPersonas, type AccionBuscarPersonas } from "./ui/buscador-personas";
export { CorreccionDocumento } from "./ui/correccion-documento";
