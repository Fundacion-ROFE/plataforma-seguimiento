import { inicioPorRol } from "../domain/rol";
import type { SesionUsuario } from "../domain/sesion";
import type { DatosEnlace, ProveedorAutenticacion, RepositorioAcceso } from "./puertos";

/**
 * Sesión actual con los roles vigentes leídos de la base (no del token), para que un cambio de rol
 * aplique en la siguiente acción. Una cuenta sin usuario o con el usuario desactivado queda sin roles.
 */
export async function obtenerSesionActual(
  proveedor: ProveedorAutenticacion,
  repositorio: RepositorioAcceso,
): Promise<SesionUsuario | null> {
  const cuenta = await proveedor.cuentaActual();
  if (!cuenta) return null;
  const perfil = await repositorio.perfilDe(cuenta.id);
  return {
    usuarioId: cuenta.id,
    correo: cuenta.correo,
    nombre: perfil?.nombre ?? null,
    roles: perfil?.activo ? perfil.roles : [],
  };
}

/** Vista a la que debe ir la sesión: la de su rol de mayor alcance, o "sin acceso". */
export function resolverVistaInicial(sesion: SesionUsuario): string {
  return inicioPorRol(sesion.roles);
}

/** Canjea el enlace del correo por una sesión. */
export async function confirmarEnlace(
  proveedor: ProveedorAutenticacion,
  datos: DatosEnlace | null,
): Promise<{ ok: boolean }> {
  if (!datos) return { ok: false };
  return { ok: (await proveedor.confirmarEnlace(datos)).ok };
}

export async function cerrarSesion(proveedor: ProveedorAutenticacion): Promise<void> {
  await proveedor.cerrarSesion();
}
