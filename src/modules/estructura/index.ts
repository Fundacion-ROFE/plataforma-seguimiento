// Módulo estructura: programas, cohortes, países, sedes, grupos y aliados.
// Este index.ts es lo único que otros módulos y src/app pueden importar.

export { ESTADOS_COHORTE, ETIQUETA_ESTADO_COHORTE, type EstadoCohorte } from "./domain/cohorte";
export type {
  Aliado,
  CohorteDetalle,
  CohorteResumen,
  Grupo,
  Pais,
  Programa,
  Sede,
} from "./domain/tipos";
export type { ResultadoOperacion } from "./application/gestionar-estructura";
export type {
  Catalogos,
  PanelEstructura,
  QuienAdministra,
  VistaCohorte,
} from "./application/consultar-estructura";
export { estructura } from "./infrastructure/servicios";
export { FormularioAccion, type AccionEstructura } from "./ui/formulario-accion";
export { PanelCohortes } from "./ui/panel-cohortes";
export { DetalleCohorte, type AccionesCohorte } from "./ui/detalle-cohorte";
export { CatalogosEstructura, type AccionesCatalogos } from "./ui/catalogos-estructura";
