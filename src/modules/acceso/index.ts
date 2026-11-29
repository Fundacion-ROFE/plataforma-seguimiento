// Módulo acceso: usuarios, roles asignados y alcance por programa, cohorte y sede.
// Este index.ts es lo único que otros módulos y src/app pueden importar.

export {
  ETIQUETA_ROL,
  inicioPorRol,
  puedeVerVistaDe,
  rolesDesdeClaim,
  ROLES,
  VISTA_INICIAL,
  VISTA_SIN_ACCESO,
  type Rol,
} from "./domain/rol";
export type { SesionUsuario } from "./domain/sesion";
export type { ResultadoIngreso } from "./application/iniciar-sesion";
export { datosEnlaceDesdeUrl } from "./application/datos-enlace";
export { resolverVistaInicial } from "./application/sesion-actual";
export { acceso } from "./infrastructure/servicios";
export { FormularioIngreso, type AccionIngreso } from "./ui/formulario-ingreso";
export { BarraSesion } from "./ui/barra-sesion";
export { VistaProvisional } from "./ui/vista-provisional";
