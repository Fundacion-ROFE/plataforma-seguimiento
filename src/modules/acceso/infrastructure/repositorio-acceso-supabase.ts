import "server-only";

import type { ClienteSupabase } from "@/shared/supabase/servidor";

import type { PerfilAcceso, RepositorioAcceso } from "../application/puertos";
import { rolesDe } from "../domain/rol";

/** Lee perfil y roles con la sesión del usuario: RLS solo le deja ver lo suyo. */
export class RepositorioAccesoSupabase implements RepositorioAcceso {
  constructor(private readonly supabase: ClienteSupabase) {}

  async perfilDe(usuarioId: string): Promise<PerfilAcceso | null> {
    const [usuario, roles] = await Promise.all([
      this.supabase.from("usuarios").select("nombre, activo").eq("id", usuarioId).maybeSingle(),
      this.supabase
        .from("roles_asignados")
        .select("rol")
        .eq("usuario_id", usuarioId)
        .eq("activo", true),
    ]);
    if (usuario.error)
      throw new Error(`[acceso] No se pudo leer el usuario: ${usuario.error.message}`);
    if (roles.error)
      throw new Error(`[acceso] No se pudieron leer los roles: ${roles.error.message}`);
    if (!usuario.data) return null;
    return {
      nombre: usuario.data.nombre,
      activo: usuario.data.activo,
      roles: rolesDe(roles.data.map((fila) => fila.rol)),
    };
  }
}
