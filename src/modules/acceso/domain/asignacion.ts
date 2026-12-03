import { z } from "zod";

import { CorreoIngreso } from "./credenciales";
import { ROLES, type Rol } from "./rol";

// Asignación de roles con su alcance y alta de usuarios (HU-02, decisión 0006). Las mismas reglas las
// exige la base (restricción roles_asignados_alcance_por_rol, disparadores y RLS); aquí sirven para dar
// mensajes claros antes de llegar a ella.

/** Qué alcance exige cada rol. En los roles por cohorte, la base toma el programa de la cohorte. */
export type NivelAlcance = "ninguno" | "programa" | "cohorte" | "cohorte_y_sede";

export const ALCANCE_POR_ROL: Record<Rol, NivelAlcance> = {
  superadministrador: "ninguno",
  administrador_programa: "programa",
  consulta: "programa",
  coordinador: "cohorte_y_sede",
  monitor_sede: "cohorte_y_sede",
  monitor_sesion: "cohorte",
};

/** Roles que el administrador de programa asigna y retira dentro de sus programas. */
export const ROLES_DELEGABLES: readonly Rol[] = [
  "coordinador",
  "monitor_sede",
  "monitor_sesion",
  "consulta",
];

/** Quién administra usuarios y roles en la sesión actual. */
export type QuienAdministraUsuarios = {
  usuarioId: string;
  esSuperadministrador: boolean;
  /** Programas que administra (rol administrador_programa vigente). */
  programasAdministrados: readonly string[];
};

export const puedeAdministrarUsuarios = (quien: QuienAdministraUsuarios) =>
  quien.esSuperadministrador || quien.programasAdministrados.length > 0;

/** Roles que puede asignar: el superadministrador, todos; el administrador de programa, los delegables. */
export function rolesQuePuedeAsignar(quien: QuienAdministraUsuarios): Rol[] {
  if (quien.esSuperadministrador) return [...ROLES];
  return quien.programasAdministrados.length > 0 ? [...ROLES_DELEGABLES] : [];
}

/** ¿Puede retirar este rol? El superadministrador, cualquiera; el administrador, los delegables de sus programas. */
export function puedeRetirar(
  quien: QuienAdministraUsuarios,
  rol: { rol: Rol; programaId: string | null },
): boolean {
  if (quien.esSuperadministrador) return true;
  return (
    ROLES_DELEGABLES.includes(rol.rol) &&
    rol.programaId !== null &&
    quien.programasAdministrados.includes(rol.programaId)
  );
}

const Id = z.uuid({ error: "Elige una opción válida." });

/** Campo opcional de formulario: el texto vacío cuenta como "sin valor". */
const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), esquema.optional());

export type Asignacion = {
  usuarioId: string;
  rol: Rol;
  programaId?: string;
  cohorteId?: string;
  sedeId?: string;
};

/**
 * Asignación pedida desde el formulario. Exige el alcance del rol y descarta el que no le corresponde
 * (el formulario envía todos los selectores).
 */
export const NuevaAsignacion = z
  .strictObject({
    usuarioId: Id,
    rol: z.enum(ROLES, { error: "Elige un rol." }),
    programaId: opcional(Id),
    cohorteId: opcional(Id),
    sedeId: opcional(Id),
  })
  .superRefine((a, ctx) => {
    const nivel = ALCANCE_POR_ROL[a.rol];
    const falta = (campo: "programaId" | "cohorteId" | "sedeId", mensaje: string) => {
      if (!a[campo]) ctx.addIssue({ code: "custom", path: [campo], message: mensaje });
    };
    if (nivel === "programa") falta("programaId", "Este rol se asigna por programa: elige uno.");
    if (nivel === "cohorte" || nivel === "cohorte_y_sede") {
      falta("cohorteId", "Este rol se asigna por cohorte: elige una.");
    }
    if (nivel === "cohorte_y_sede") falta("sedeId", "Este rol se asigna por sede: elige una.");
  })
  .transform((a): Asignacion => {
    const nivel = ALCANCE_POR_ROL[a.rol];
    return {
      usuarioId: a.usuarioId,
      rol: a.rol,
      ...(nivel === "programa" && { programaId: a.programaId }),
      ...((nivel === "cohorte" || nivel === "cohorte_y_sede") && { cohorteId: a.cohorteId }),
      ...(nivel === "cohorte_y_sede" && { sedeId: a.sedeId }),
    };
  });

export const RetiroRol = z.strictObject({ rolId: Id, usuarioId: Id });

export const NuevoUsuario = z.strictObject({
  correo: CorreoIngreso,
  nombre: z
    .string({ error: "Escribe el nombre." })
    .trim()
    .min(2, { error: "Escribe el nombre completo." })
    .max(120, { error: "El nombre es demasiado largo." }),
});

export const CambioEstadoUsuario = z.strictObject({ usuarioId: Id });
