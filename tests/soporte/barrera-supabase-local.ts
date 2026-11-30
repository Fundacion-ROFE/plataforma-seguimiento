// Barrera para pruebas contra la base (adaptada de validation-jc src/lib/testimonios/barrera.ts):
// las pruebas *.db.test.ts crean y modifican datos, así que solo corren contra Supabase LOCAL.

const HOSTS_LOCALES = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

export class SupabaseNoLocalError extends Error {}

/** Devuelve la URL si apunta a Supabase local; si no, lanza un error y la prueba no corre. */
export function asegurarSupabaseLocal(url: string | undefined): string {
  if (!url) {
    throw new SupabaseNoLocalError(
      "Falta la URL de Supabase. Levanta la base local con `npm run db:iniciar`.",
    );
  }
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    throw new SupabaseNoLocalError(`BLOQUEADO: la URL de Supabase no es válida (${url}).`);
  }
  if (!HOSTS_LOCALES.has(host)) {
    throw new SupabaseNoLocalError(
      `BLOQUEADO: las pruebas de base solo corren contra Supabase local (127.0.0.1 o localhost), no contra ${host}.`,
    );
  }
  return url;
}
