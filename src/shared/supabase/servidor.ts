// Cliente de Supabase para Server Components, Server Actions y Route Handlers.
// Usa la clave publicable y la sesión del usuario (cookies): todo pasa por RLS.
// Crear uno nuevo en cada petición; nunca compartirlo entre peticiones.
import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { entornoPublico } from "@/shared/config/entorno";
import type { Database } from "@/shared/tipos/base-datos";

export async function crearClienteServidor() {
  const almacen = await cookies();
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } = entornoPublico();

  return createServerClient<Database>(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return almacen.getAll();
        },
        setAll(porGuardar) {
          try {
            for (const { name, value, options } of porGuardar) almacen.set(name, value, options);
          } catch {
            // En un Server Component no se pueden escribir cookies; src/proxy.ts renueva la sesión.
          }
        },
      },
    },
  );
}

export type ClienteSupabase = Awaited<ReturnType<typeof crearClienteServidor>>;
