import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

import type { ClienteSupabase } from "@/shared/supabase/servidor";

import type { Asignacion } from "../domain/asignacion";
import { esRol } from "../domain/rol";
import type { RolAsignado, UsuarioDetalle, UsuarioResumen } from "../domain/usuarios";
import type { RepositorioUsuarios, ResultadoEscrituraUsuarios } from "../application/puertos";

// Usuarios y roles con la sesión de quien consulta o hace el cambio: RLS decide qué ve y qué puede
// escribir, y la auditoría registra quién fue (decisión 0006).

/** Traduce los errores de Postgres/PostgREST a motivos del caso de uso. */
export function traducirError(
  error: Pick<PostgrestError, "code" | "message">,
): ResultadoEscrituraUsuarios {
  const motivos: Record<string, Exclude<ResultadoEscrituraUsuarios, { ok: true }>["motivo"]> = {
    "23505": "duplicado",
    "42501": "sin_permiso",
    "55000": "bloqueado",
    "23514": "invalido",
    "23503": "invalido",
    "22P02": "invalido",
    P0002: "no_encontrado",
  };
  return { ok: false, motivo: motivos[error.code] ?? "servicio", detalle: error.message };
}

const COLUMNAS_ROL = `id, rol, programa_id, activo, creado_en, retirado_en,
  programa:programas!roles_asignados_programa_fk(nombre),
  cohorte:cohortes!roles_asignados_cohorte_fk(anio, programa:programas(codigo)),
  sede:sedes!roles_asignados_sede_fk(codigo)`;

type FilaRol = {
  id: string;
  rol: string;
  programa_id: string | null;
  activo: boolean;
  creado_en: string;
  retirado_en: string | null;
  programa: { nombre: string } | null;
  cohorte: { anio: number; programa: { codigo: string } | null } | null;
  sede: { codigo: string } | null;
};

function aRol(f: FilaRol): RolAsignado | null {
  if (!esRol(f.rol)) return null;
  return {
    id: f.id,
    rol: f.rol,
    programaId: f.programa_id,
    programa: f.programa?.nombre ?? null,
    cohorte: f.cohorte ? `${f.cohorte.programa?.codigo ?? ""} ${f.cohorte.anio}`.trim() : null,
    sede: f.sede?.codigo ?? null,
    activo: f.activo,
    creadoEn: f.creado_en,
    retiradoEn: f.retirado_en,
  };
}

export class RepositorioUsuariosSupabase implements RepositorioUsuarios {
  constructor(private readonly supabase: ClienteSupabase) {}

  async listarUsuarios(): Promise<UsuarioResumen[]> {
    const [usuarios, roles] = await Promise.all([
      this.supabase.from("usuarios").select("id, correo, nombre, activo"),
      this.supabase.from("roles_asignados").select("usuario_id").eq("activo", true),
    ]);
    if (usuarios.error)
      throw new Error(`[acceso] No se pudieron leer los usuarios: ${usuarios.error.message}`);
    if (roles.error)
      throw new Error(`[acceso] No se pudieron leer los roles: ${roles.error.message}`);
    const conteo = new Map<string, number>();
    for (const r of roles.data) conteo.set(r.usuario_id, (conteo.get(r.usuario_id) ?? 0) + 1);
    return usuarios.data.map((u) => ({ ...u, rolesVigentes: conteo.get(u.id) ?? 0 }));
  }

  async detalleUsuario(id: string): Promise<UsuarioDetalle | null> {
    const [usuario, roles] = await Promise.all([
      this.supabase
        .from("usuarios")
        .select("id, correo, nombre, activo, desactivado_en")
        .eq("id", id)
        .maybeSingle(),
      this.supabase
        .from("roles_asignados")
        .select(COLUMNAS_ROL)
        .eq("usuario_id", id)
        .order("activo", { ascending: false })
        .order("creado_en", { ascending: false })
        .overrideTypes<FilaRol[], { merge: false }>(),
    ]);
    if (usuario.error)
      throw new Error(`[acceso] No se pudo leer el usuario: ${usuario.error.message}`);
    if (roles.error)
      throw new Error(`[acceso] No se pudieron leer los roles: ${roles.error.message}`);
    if (!usuario.data) return null;
    const { desactivado_en, ...resto } = usuario.data;
    return {
      ...resto,
      desactivadoEn: desactivado_en,
      roles: roles.data.map(aRol).filter((r): r is RolAsignado => r !== null),
    };
  }

  async programasAdministrados(usuarioId: string): Promise<string[]> {
    const { data, error } = await this.supabase
      .from("roles_asignados")
      .select("programa_id")
      .eq("usuario_id", usuarioId)
      .eq("rol", "administrador_programa")
      .eq("activo", true);
    if (error) throw new Error(`[acceso] No se pudieron leer los programas: ${error.message}`);
    return data.map((f) => f.programa_id).filter((p): p is string => p !== null);
  }

  async crearUsuario(datos: { id: string; correo: string; nombre: string }) {
    const { error } = await this.supabase.from("usuarios").insert(datos);
    return error ? traducirError(error) : ({ ok: true, id: datos.id } as const);
  }

  async cambiarEstadoUsuario(id: string, activo: boolean) {
    const { data, error } = await this.supabase
      .from("usuarios")
      .update({ activo })
      .eq("id", id)
      .select("id");
    if (error) return traducirError(error);
    return data.length > 0
      ? ({ ok: true, id } as const)
      : ({ ok: false, motivo: "no_encontrado" } as const);
  }

  async asignarRol(a: Asignacion) {
    const { error } = await this.supabase.from("roles_asignados").insert({
      usuario_id: a.usuarioId,
      rol: a.rol,
      programa_id: a.programaId ?? null,
      cohorte_id: a.cohorteId ?? null,
      sede_id: a.sedeId ?? null,
    });
    return error ? traducirError(error) : ({ ok: true } as const);
  }

  async retirarRol(usuarioId: string, rolId: string) {
    const { data, error } = await this.supabase
      .from("roles_asignados")
      .update({ activo: false })
      .eq("id", rolId)
      .eq("usuario_id", usuarioId)
      .eq("activo", true)
      .select("id");
    if (error) return traducirError(error);
    return data.length > 0
      ? ({ ok: true, id: rolId } as const)
      : ({ ok: false, motivo: "no_encontrado" } as const);
  }
}
