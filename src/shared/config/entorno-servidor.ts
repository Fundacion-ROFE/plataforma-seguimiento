// Variables de entorno SOLO de servidor, validadas con Zod y leídas de forma perezosa.
// La clave secreta de Supabase nunca debe llegar al navegador: este archivo importa "server-only".
import "server-only";

import { z } from "zod";

import type { ConfiguracionIp } from "@/shared/http/ip-cliente";

const Esquema = z.object({
  SUPABASE_SECRET_KEY: z.string().trim().min(1).optional(),
  IP_CABECERA_CLIENTE: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, { error: "Debe ser el nombre de una cabecera HTTP" })
    .optional(),
  IP_PROXIES_CONFIABLES: z.coerce.number().int().min(1).max(10).default(1),
});

type EntornoServidor = z.infer<typeof Esquema>;

let cache: EntornoServidor | undefined;

function entornoServidor(): EntornoServidor {
  if (cache) return cache;
  const resultado = Esquema.safeParse({
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || undefined,
    IP_CABECERA_CLIENTE: process.env.IP_CABECERA_CLIENTE || undefined,
    IP_PROXIES_CONFIABLES: process.env.IP_PROXIES_CONFIABLES || undefined,
  });
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`[entorno] Variables de servidor inválidas: ${detalle}.`);
  }
  cache = resultado.data;
  return cache;
}

/** Clave secreta de Supabase. Lanza un error claro si falta. */
export function claveSecretaSupabase(): string {
  const clave = entornoServidor().SUPABASE_SECRET_KEY;
  if (!clave) throw new Error("[entorno] Falta SUPABASE_SECRET_KEY (solo servidor).");
  return clave;
}

/** De qué cabecera leer la IP del cliente y cuántos proxies de confianza hay delante. */
export function configuracionIp(): ConfiguracionIp {
  const { IP_CABECERA_CLIENTE, IP_PROXIES_CONFIABLES } = entornoServidor();
  return { cabecera: IP_CABECERA_CLIENTE, proxiesConfiables: IP_PROXIES_CONFIABLES };
}

/** Solo para pruebas: vuelve a leer process.env en la próxima llamada. */
export function reiniciarEntornoServidor(): void {
  cache = undefined;
}
