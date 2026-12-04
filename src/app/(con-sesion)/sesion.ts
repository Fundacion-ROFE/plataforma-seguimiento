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
 * Quién busca personas (HU-05): los roles que ven personas por sus inscripciones. El monitor de sesión
 * no, hasta que existan las sesiones (fase 3). La base decide con RLS a quién encuentra cada uno.
 */
export const ROLES_QUE_BUSCAN_PERSONAS: readonly Rol[] = [
  "superadministrador",
  "administrador_programa",
  "consulta",
  "coordinador",
  "monitor_sede",
];

export function exigirBusquedaDePersonas() {
  return exigirAlgunRol(ROLES_QUE_BUSCAN_PERSONAS);
}

/**
 * Quién corrige el documento de una persona (HU-06): superadministrador, administrador de programa y
 * coordinador. El monitor de sede no edita datos personales: lo propondrá con una novedad (fase 5). La
 * base decide con RLS a quién puede corregir cada uno.
 */
export const ROLES_QUE_CORRIGEN_DOCUMENTOS: readonly Rol[] = [
  "superadministrador",
  "administrador_programa",
  "coordinador",
];

export function exigirCorreccionDeDocumentos() {
  return exigirAlgunRol(ROLES_QUE_CORRIGEN_DOCUMENTOS);
}

/** Si la sesión tiene un rol que corrige documentos (solo orienta la pantalla; decide la base). */
export const puedeCorregirDocumentos = (roles: readonly Rol[]) =>
  ROLES_QUE_CORRIGEN_DOCUMENTOS.some((rol) => puedeVerVistaDe(roles, rol));

/**
 * Quién administra usuarios y roles: el superadministrador o el administrador de programa (con sus
 * programas). La base lo vuelve a exigir con RLS.
 */
export async function exigirAdministracionDeUsuarios() {
  const sesion = await exigirAlgunRol(["superadministrador", "administrador_programa"]);
  return { sesion, quien: await usuarios.quienAdministra(sesion) };
}

/**
 * Quién importa participantes (HU-04): el superadministrador o el administrador de programa. La base
 * decide en qué cohortes (las de sus programas) y lo vuelve a exigir al guardar.
 */
export const ROLES_QUE_IMPORTAN: readonly Rol[] = ["superadministrador", "administrador_programa"];

export async function exigirImportacionDeParticipantes() {
  const sesion = await exigirAlgunRol(ROLES_QUE_IMPORTAN);
  return { sesion, quien: { puedeImportar: true } };
}
