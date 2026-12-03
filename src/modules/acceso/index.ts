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
export {
  ALCANCE_POR_ROL,
  ROLES_DELEGABLES,
  type NivelAlcance,
  type QuienAdministraUsuarios,
} from "./domain/asignacion";
export type { RolAsignado, UsuarioDetalle, UsuarioResumen } from "./domain/usuarios";
export type { ResultadoOperacion as ResultadoOperacionUsuarios } from "./application/gestionar-usuarios";
export type { PanelUsuarios, VistaUsuario } from "./application/consultar-usuarios";
export { acceso, usuarios } from "./infrastructure/servicios";
export { FormularioIngreso, type AccionIngreso } from "./ui/formulario-ingreso";
export { BarraSesion } from "./ui/barra-sesion";
export { VistaProvisional } from "./ui/vista-provisional";
export { PanelUsuariosVista } from "./ui/panel-usuarios";
export { DetalleUsuario, type AccionesUsuario, type OpcionesAlcance } from "./ui/detalle-usuario";
