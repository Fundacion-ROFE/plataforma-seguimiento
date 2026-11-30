// Variables de entorno SOLO de servidor, validadas con Zod y leídas de forma perezosa.
// La clave secreta de Supabase nunca debe llegar al navegador: este archivo importa "server-only".
// En producción son obligatorias SUPABASE_SECRET_KEY e IP_CABECERA_CLIENTE: sin la cabecera de IP, todas
// las personas compartirían un solo cupo del límite de intentos. src/instrumentation.ts valida esto al
// arrancar, así la app no arranca en producción si faltan.
import "server-only";

import { z } from "zod";

import type { ConfiguracionIp } from "@/shared/http/ip-cliente";

const Esquema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    SUPABASE_SECRET_KEY: z.string().trim().min(1).optional(),
    IP_CABECERA_CLIENTE: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, { error: "Debe ser el nombre de una cabecera HTTP" })
      .optional(),
    IP_PROXIES_CONFIABLES: z.coerce.number().int().min(1).max(10).default(1),
  })
  .superRefine((entorno, contexto) => {
    if (entorno.NODE_ENV !== "production") return;
    for (const clave of ["SUPABASE_SECRET_KEY", "IP_CABECERA_CLIENTE"] as const) {
      if (!entorno[clave]) {
        contexto.addIssue({
          code: "custom",
          path: [clave],
          message: "Es obligatoria en producción (ver README y docs/decisiones/0004)",
        });
      }
    }
  });

type EntornoServidor = z.infer<typeof Esquema>;

let cache: EntornoServidor | undefined;

/** Variables de servidor validadas. Lanza un error claro si falta alguna obligatoria o es inválida. */
export function entornoServidor(): EntornoServidor {
  if (cache) return cache;
  const resultado = Esquema.safeParse({
    NODE_ENV: process.env.NODE_ENV || undefined,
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
