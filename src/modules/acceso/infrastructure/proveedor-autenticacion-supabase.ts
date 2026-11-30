import "server-only";

import type { AuthError } from "@supabase/supabase-js";

import type { ClienteSupabase } from "@/shared/supabase/servidor";

import type {
  DatosEnlace,
  ProveedorAutenticacion,
  ResultadoAutenticacion,
} from "../application/puertos";

/**
 * Traduce un error de Supabase Auth: 429 es "limite"; los demás 4xx (cuenta inexistente, clave
 * incorrecta, enlace vencido) son "credenciales"; el resto (5xx, red), "servicio".
 */
export function traducirError(error: Pick<AuthError, "status">): ResultadoAutenticacion {
  const estado = error.status ?? 0;
  if (estado === 429) return { ok: false, motivo: "limite" };
  if (estado >= 400 && estado < 500) return { ok: false, motivo: "credenciales" };
  return { ok: false, motivo: "servicio" };
}

export class ProveedorAutenticacionSupabase implements ProveedorAutenticacion {
  constructor(private readonly supabase: ClienteSupabase) {}

  async enviarEnlace(correo: string, urlRetorno: string): Promise<ResultadoAutenticacion> {
    const { error } = await this.supabase.auth.signInWithOtp({
      email: correo,
      // No crea cuentas: solo el superadministrador da de alta usuarios (HU-02).
      options: { shouldCreateUser: false, emailRedirectTo: urlRetorno },
    });
    return error ? traducirError(error) : { ok: true };
  }

  async ingresarConClave(correo: string, clave: string): Promise<ResultadoAutenticacion> {
    const { error } = await this.supabase.auth.signInWithPassword({
      email: correo,
      password: clave,
    });
    return error ? traducirError(error) : { ok: true };
  }

  async confirmarEnlace(datos: DatosEnlace): Promise<ResultadoAutenticacion> {
    const { error } =
      datos.tipo === "codigo"
        ? await this.supabase.auth.exchangeCodeForSession(datos.codigo)
        : await this.supabase.auth.verifyOtp({ token_hash: datos.tokenHash, type: datos.tipoOtp });
    return error ? traducirError(error) : { ok: true };
  }

  async cerrarSesion(): Promise<void> {
    await this.supabase.auth.signOut();
  }

  async cuentaActual(): Promise<{ id: string; correo: string } | null> {
    // getUser() consulta a Auth: detecta sesiones cerradas en otro dispositivo, a diferencia de getClaims().
    const { data, error } = await this.supabase.auth.getUser();
    if (error || !data.user) return null;
    return { id: data.user.id, correo: data.user.email ?? "" };
  }
}
