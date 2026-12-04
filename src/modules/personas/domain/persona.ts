// Persona tal como la ve quien busca: sus datos de contacto y sus inscripciones visibles para su rol.
// En pantalla la sede se llama "Ciudad".

export const ESTADOS_INSCRIPCION = [
  "seleccionado",
  "activo",
  "revocado",
  "retirado",
  "egresado",
] as const;
export type EstadoInscripcion = (typeof ESTADOS_INSCRIPCION)[number];

export const ETIQUETA_ESTADO_INSCRIPCION: Record<EstadoInscripcion, string> = {
  seleccionado: "Seleccionado",
  activo: "Activo",
  revocado: "Revocado",
  retirado: "Retirado",
  egresado: "Egresado",
};

export type InscripcionResumen = {
  programa: string;
  anio: number;
  ciudad: string;
  grupo: string | null;
  estado: EstadoInscripcion;
};

export type PersonaEncontrada = {
  id: string;
  nombres: string;
  apellidos: string;
  tipoDocumentoId: string;
  /** Tipo de documento con su país, p. ej. "Cédula de Ciudadanía (CO)". */
  tipoDocumento: string;
  numeroDocumento: string;
  correo: string | null;
  /** E.164; la pantalla lo muestra con formatearCelular. */
  celular: string | null;
  celularAlterno: string | null;
  inscripciones: InscripcionResumen[];
};
