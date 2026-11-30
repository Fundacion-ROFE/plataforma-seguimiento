// Renovación de la sesión de Supabase en src/proxy.ts: lee las cookies de la petición, renueva el token
// si hace falta y escribe las cookies y cabeceras anti-caché en la respuesta.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { entornoPublico } from "@/shared/config/entorno";
import type { Database } from "@/shared/tipos/base-datos";

export type ResultadoSesion = {
  /** Respuesta que continúa la petición, con las cookies renovadas. */
  respuesta: NextResponse;
  /** Claims del token verificado, o null si no hay sesión válida. */
  claims: Record<string, unknown> | null;
};

/**
 * Renueva la sesión y devuelve los claims verificados del token (getClaims verifica la firma).
 * `cabecerasPeticion` permite pasar cabeceras extra a la página (por ejemplo, la CSP con nonce).
 */
export async function actualizarSesion(
  peticion: NextRequest,
  cabecerasPeticion: Headers,
): Promise<ResultadoSesion> {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } = entornoPublico();
  let respuesta = NextResponse.next({ request: { headers: cabecerasPeticion } });

  const supabase = createServerClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return peticion.cookies.getAll();
        },
        setAll(porGuardar, cabecerasAntiCache) {
          for (const { name, value } of porGuardar) peticion.cookies.set(name, value);
          respuesta = NextResponse.next({ request: { headers: cabecerasPeticion } });
          for (const { name, value, options } of porGuardar) {
            respuesta.cookies.set(name, value, options);
          }
          for (const [clave, valor] of Object.entries(cabecerasAntiCache)) {
            respuesta.headers.set(clave, valor);
          }
        },
      },
    },
  );

  // No poner código entre la creación del cliente y getClaims(): podría cerrar sesiones al azar.
  const { data } = await supabase.auth.getClaims();
  return { respuesta, claims: (data?.claims as Record<string, unknown> | undefined) ?? null };
}

/** Redirige conservando las cookies y cabeceras anti-caché que haya escrito la renovación. */
export function redirigirConSesion(destino: URL, base: NextResponse): NextResponse {
  const redireccion = NextResponse.redirect(destino);
  for (const cookie of base.cookies.getAll()) redireccion.cookies.set(cookie);
  for (const clave of ["cache-control", "expires", "pragma"]) {
    const valor = base.headers.get(clave);
    if (valor) redireccion.headers.set(clave, valor);
  }
  return redireccion;
}
