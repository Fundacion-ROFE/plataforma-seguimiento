// Cliente de Supabase con la clave secreta (rol service_role): se salta RLS. SOLO servidor y solo para
// operaciones que no pueden hacerse con la sesión del usuario (por ejemplo, el límite de intentos de
// ingreso, que corre antes de que haya sesión). Nunca exponerlo ni pasarlo a componentes de cliente.
import "server-only";

import { createClient } from "@supabase/supabase-js";

import { entornoPublico } from "@/shared/config/entorno";
import { claveSecretaSupabase } from "@/shared/config/entorno-servidor";
import type { Database } from "@/shared/tipos/base-datos";

export function crearClienteAdmin() {
  return createClient<Database>(entornoPublico().NEXT_PUBLIC_SUPABASE_URL, claveSecretaSupabase(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type ClienteAdmin = ReturnType<typeof crearClienteAdmin>;
