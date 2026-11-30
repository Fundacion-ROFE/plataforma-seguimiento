import { z } from "zod";

// Programas, sedes, aliados y grupos: formatos de código y esquemas de los formularios.

/** Código de sede: tres letras, con sufijo de país cuando hace falta distinguir (COL-UY, PAY-UY). */
export const CODIGO_SEDE = /^[A-Z]{3}(-[A-Z]{2})?$/;
/** Código de programa: mayúsculas, números y guiones (JC, JC-ON). */
export const CODIGO_PROGRAMA = /^[A-Z][A-Z0-9-]{1,19}$/;

/** Un código de grupo es el de su sede seguido de dos dígitos: BOG-01, COL-UY-02. */
export function codigoGrupoValido(codigoSede: string, codigo: string): boolean {
  return new RegExp(`^${codigoSede.replace(/[-]/g, "\\-")}-\\d{2}$`).test(codigo);
}

/** Siguiente código libre de grupo para una sede (BOG-01, BOG-02, …), o null si se acabaron los 99. */
export function siguienteCodigoGrupo(
  codigoSede: string,
  existentes: readonly string[],
): string | null {
  const usados = new Set(existentes);
  for (let n = 1; n <= 99; n++) {
    const codigo = `${codigoSede}-${String(n).padStart(2, "0")}`;
    if (!usados.has(codigo)) return codigo;
  }
  return null;
}

const Nombre = z
  .string({ error: "Escribe el nombre." })
  .trim()
  .min(2, { error: "Escribe el nombre." })
  .max(80, { error: "El nombre no puede superar 80 caracteres." });

const Id = z.uuid({ error: "Elige una opción válida." });

export const NuevoPrograma = z.strictObject({
  codigo: z
    .string({ error: "Escribe el código." })
    .trim()
    .toUpperCase()
    .regex(CODIGO_PROGRAMA, { error: "Usa mayúsculas, números y guiones, por ejemplo JC-ON." }),
  nombre: Nombre,
});

export const NuevaSede = z.strictObject({
  paisId: Id,
  codigo: z.string({ error: "Escribe el código." }).trim().toUpperCase().regex(CODIGO_SEDE, {
    error: "Usa tres letras, con sufijo de país si hace falta (BOG, COL-UY).",
  }),
  nombre: Nombre,
});

export const NuevoAliado = z.strictObject({ nombre: Nombre });

export const NuevoGrupo = z.strictObject({
  cohorteId: Id,
  sedeId: Id,
  /** Si no se escribe, se usa el siguiente libre de la sede. */
  codigo: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().toUpperCase().max(12).optional(),
  ),
});
