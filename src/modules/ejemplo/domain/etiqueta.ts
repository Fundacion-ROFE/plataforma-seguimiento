// Capa domain: entidades, objetos de valor y reglas puras. No depende de Supabase, React ni Next.
// Solo puede importar de src/shared.

export type Etiqueta = {
  readonly valor: string;
};

export type ResultadoEtiqueta = { ok: true; etiqueta: Etiqueta } | { ok: false; error: string };

const LONGITUD_MAXIMA = 40;

/** Crea una etiqueta normalizada (sin espacios sobrantes, en minúsculas). */
export function crearEtiqueta(texto: string): ResultadoEtiqueta {
  const valor = texto.trim().replace(/\s+/g, " ").toLowerCase();
  if (valor.length === 0) {
    return { ok: false, error: "La etiqueta no puede estar vacía." };
  }
  if (valor.length > LONGITUD_MAXIMA) {
    return { ok: false, error: `La etiqueta no puede superar ${LONGITUD_MAXIMA} caracteres.` };
  }
  return { ok: true, etiqueta: { valor } };
}
