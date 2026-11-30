import { z } from "zod";

import type { DatosEnlace } from "./puertos";

// Parámetros que puede traer el enlace de ingreso enviado por correo. Se valida con Zod estricto:
// cualquier parámetro extra, valor vacío, demasiado largo o con caracteres raros se rechaza.
const Valor = z
  .string()
  .min(1)
  .max(512)
  .regex(/^[A-Za-z0-9_-]+$/);

const Enlace = z.union([
  // Flujo PKCE (plantilla de correo por defecto de Supabase): ?code=…
  z
    .strictObject({ code: Valor })
    .transform(({ code }): DatosEnlace => ({ tipo: "codigo", codigo: code })),
  // Plantilla con token_hash: ?token_hash=…&type=email|magiclink
  z
    .strictObject({ token_hash: Valor, type: z.enum(["email", "magiclink"]) })
    .transform(({ token_hash, type }): DatosEnlace => ({
      tipo: "token",
      tokenHash: token_hash,
      tipoOtp: type,
    })),
]);

/** Lee y valida los parámetros del enlace. null si no son exactamente uno de los dos formatos. */
export function datosEnlaceDesdeUrl(parametros: URLSearchParams): DatosEnlace | null {
  const claves = [...parametros.keys()];
  if (new Set(claves).size !== claves.length) return null; // parámetros repetidos
  const resultado = Enlace.safeParse(Object.fromEntries(parametros));
  return resultado.success ? resultado.data : null;
}
