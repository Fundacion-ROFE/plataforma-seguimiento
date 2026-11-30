import { inicioPorRol } from "../domain/rol";
import type { SesionUsuario } from "../domain/sesion";
import type { DependenciasIngreso } from "./iniciar-sesion";
import { consultarLimite } from "./limite";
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

export type ResultadoConfirmacion =
  { ok: true } | { ok: false; motivo: "enlace" | "limite" | "servicio" };

/**
 * Canjea el enlace del correo por una sesión. Antes aplica el límite por IP ("confirmar"): cada canje
 * gasta una verificación de Supabase Auth, cuyo límite es uno para toda la app (docs/decisiones/0004).
 * Enlaces con parámetros inválidos se rechazan sin llamar a Auth ni gastar intentos.
 */
export async function confirmarEnlace(
  { proveedor, limitador, registro }: DependenciasIngreso,
  datos: DatosEnlace | null,
  ip: string | null,
): Promise<ResultadoConfirmacion> {
  if (!datos) return { ok: false, motivo: "enlace" };
  const limite = await consultarLimite(limitador, registro, "confirmar", null, ip);
  if (limite === "bloqueado") return { ok: false, motivo: "limite" };
  if (limite === "error") return { ok: false, motivo: "servicio" };
  const resultado = await proveedor.confirmarEnlace(datos);
  return resultado.ok ? { ok: true } : { ok: false, motivo: "enlace" };
}

export async function cerrarSesion(proveedor: ProveedorAutenticacion): Promise<void> {
  await proveedor.cerrarSesion();
}
