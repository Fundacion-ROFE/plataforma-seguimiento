import {
  puedeAdministrarUsuarios,
  puedeRetirar,
  rolesQuePuedeAsignar,
  type QuienAdministraUsuarios,
} from "../domain/asignacion";
import type { Rol } from "../domain/rol";
import type { UsuarioDetalle, UsuarioResumen } from "../domain/usuarios";
import type { RepositorioUsuarios } from "./puertos";

// Consultas para las pantallas de usuarios y roles (HU-02). Qué ve cada quien lo decide RLS; aquí se
// calcula qué acciones mostrar. La base vuelve a exigirlo todo al escribir.

/** Quién administra usuarios, a partir de los roles vigentes de la sesión (leídos de la base). */
export async function quienAdministraUsuarios(
  repo: RepositorioUsuarios,
  sesion: { usuarioId: string; roles: readonly Rol[] },
): Promise<QuienAdministraUsuarios> {
  return {
    usuarioId: sesion.usuarioId,
    esSuperadministrador: sesion.roles.includes("superadministrador"),
    programasAdministrados: sesion.roles.includes("administrador_programa")
      ? await repo.programasAdministrados(sesion.usuarioId)
      : [],
  };
}

export type PanelUsuarios = { usuarios: UsuarioResumen[]; puedeCrear: boolean };

export async function panelUsuarios(
  repo: RepositorioUsuarios,
  quien: QuienAdministraUsuarios,
): Promise<PanelUsuarios> {
  const usuarios = await repo.listarUsuarios();
  return {
    usuarios: usuarios.sort(
      (a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, "es"),
    ),
    puedeCrear: puedeAdministrarUsuarios(quien),
  };
}

export type VistaUsuario = {
  usuario: UsuarioDetalle;
  rolesAsignables: Rol[];
  /** Ids de los roles vigentes que quien consulta puede retirar. */
  retirables: string[];
  /** Solo el superadministrador, y nunca sobre su propia cuenta. */
  puedeCambiarEstado: boolean;
};

export async function vistaUsuario(
  repo: RepositorioUsuarios,
  quien: QuienAdministraUsuarios,
  usuarioId: string,
): Promise<VistaUsuario | null> {
  const usuario = await repo.detalleUsuario(usuarioId);
  if (!usuario) return null;
  return {
    usuario,
    rolesAsignables: usuario.activo ? rolesQuePuedeAsignar(quien) : [],
    retirables: usuario.roles.filter((r) => r.activo && puedeRetirar(quien, r)).map((r) => r.id),
    puedeCambiarEstado: quien.esSuperadministrador && usuario.id !== quien.usuarioId,
  };
}
