import type { Rol } from "./rol";

// Usuarios de la plataforma (equipo de la Fundación) y sus roles, como los ven las pantallas de HU-02.

export type UsuarioResumen = {
  id: string;
  correo: string;
  nombre: string;
  activo: boolean;
  /** Roles vigentes que puede ver quien consulta (el administrador de programa, solo los de sus programas). */
  rolesVigentes: number;
};

export type RolAsignado = {
  id: string;
  rol: Rol;
  programaId: string | null;
  /** Nombre del programa, "JC 2027" de la cohorte y código de la sede, para mostrar el alcance. */
  programa: string | null;
  cohorte: string | null;
  sede: string | null;
  activo: boolean;
  creadoEn: string;
  retiradoEn: string | null;
};

export type UsuarioDetalle = Omit<UsuarioResumen, "rolesVigentes"> & {
  desactivadoEn: string | null;
  roles: RolAsignado[];
};

/** Texto del alcance de un rol: "Jóvenes creaTIvos", "JC 2027 · BOG" o "Toda la plataforma". */
export function textoAlcance(r: Pick<RolAsignado, "programa" | "cohorte" | "sede">): string {
  if (r.cohorte) return r.sede ? `${r.cohorte} · ${r.sede}` : r.cohorte;
  return r.programa ?? "Toda la plataforma";
}
