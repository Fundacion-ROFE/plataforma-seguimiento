// Variables de entorno públicas, validadas con Zod (patrón de convocatoria-jc src/shared/config/env.ts).
// Se leen de forma perezosa, al usarlas, para que `next build` funcione aunque falten.
// Las NEXT_PUBLIC_* se nombran una por una porque Next las reemplaza en el código al compilar.
// La clave secreta de Supabase NO va aquí: solo la usa código de servidor que la necesite (HU-02).
import { z } from "zod";

const Esquema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(1),
  NEXT_PUBLIC_APP_URL: z.url({ protocol: /^https?$/ }),
});

export type EntornoPublico = z.infer<typeof Esquema>;

let cache: EntornoPublico | undefined;

/** Variables públicas validadas. Lanza un error claro si falta alguna o es inválida. */
export function entornoPublico(): EntornoPublico {
  if (cache) return cache;
  const resultado = Esquema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`[entorno] Variables de entorno inválidas: ${detalle}. Revisa .env.local.`);
  }
  cache = resultado.data;
  return cache;
}

/** Solo para pruebas: vuelve a leer process.env en la próxima llamada. */
export function reiniciarEntorno(): void {
  cache = undefined;
}
