import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import {
  acceso,
  puedeVerVistaDe,
  resolverVistaInicial,
  usuarios,
  type Rol,
} from "@/modules/acceso";

/** Sesión de la petición actual (una sola consulta por petición). Sin sesión, a /ingresar. */
export const sesionRequerida = cache(async () => {
  const sesion = await acceso.sesionActual();
  if (!sesion) redirect("/ingresar");
  return sesion;
});

/**
 * Exige que la sesión tenga `rol`, según la base (no el token). Si no lo tiene, la lleva a su propia
 * vista inicial (o a "sin acceso" si no tiene roles).
 */
export async function exigirVistaDe(rol: Rol) {
  const sesion = await sesionRequerida();
  if (!puedeVerVistaDe(sesion.roles, rol)) redirect(resolverVistaInicial(sesion));
  return sesion;
}

/** Exige que la sesión tenga alguno de `roles` (según la base). Si no, a su propia vista inicial. */
export async function exigirAlgunRol(roles: readonly Rol[]) {
  const sesion = await sesionRequerida();
  if (!roles.some((rol) => puedeVerVistaDe(sesion.roles, rol)))
    redirect(resolverVistaInicial(sesion));
  return sesion;
}

/** Quién administra estructura: el superadministrador o el administrador de programa. */
export async function exigirAdministracionDeEstructura() {
  const sesion = await exigirAlgunRol(["superadministrador", "administrador_programa"]);
  return {
    sesion,
    quien: {
      usuarioId: sesion.usuarioId,
      esSuperadministrador: sesion.roles.includes("superadministrador"),
    },
  };
}

/**
 * Quién administra usuarios y roles: el superadministrador o el administrador de programa (con sus
 * programas). La base lo vuelve a exigir con RLS.
 */
export async function exigirAdministracionDeUsuarios() {
  const sesion = await exigirAlgunRol(["superadministrador", "administrador_programa"]);
  return { sesion, quien: await usuarios.quienAdministra(sesion) };
}
