import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { acceso, puedeVerVistaDe, resolverVistaInicial, type Rol } from "@/modules/acceso";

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
