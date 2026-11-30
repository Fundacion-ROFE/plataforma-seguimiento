// Content-Security-Policy (adaptada de proyecto-final-jc src/lib/csp.ts). La pone src/proxy.ts en cada
// página con un nonce nuevo por petición.
// - script-src: nonce + 'strict-dynamic' (Next mete scripts en línea distintos por página). En desarrollo,
//   'unsafe-eval' porque React lo usa para depurar; en producción no.
// - style-src: 'unsafe-inline' porque React escribe atributos style="…" al renderizar en el servidor y un
//   nonce no cubre atributos. Solo estilos: no ejecuta código.
// - connect-src: la propia app y Supabase (https para la API y Auth, wss para Realtime).

export function politicaCSP(nonce: string, urlSupabase: string, desarrollo = false): string {
  const supabase = new URL(urlSupabase);
  const realtime = `${supabase.protocol === "https:" ? "wss:" : "ws:"}//${supabase.host}`;
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${desarrollo ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    `connect-src 'self' ${supabase.origin} ${realtime}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Nonce aleatorio y único por petición (base64 de un UUID v4). */
export function nuevoNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}
