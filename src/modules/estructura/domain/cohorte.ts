import { z } from "zod";

// Cohortes: la edición de un programa en un año. Las reglas se repiten en la base (restricciones y
// disparadores de la migración estructura_programas_cohortes); aquí sirven para dar mensajes claros
// antes de llegar a ella. Ver docs/decisiones/0005.

export const ESTADOS_COHORTE = ["planeada", "en_curso", "cerrada"] as const;
export type EstadoCohorte = (typeof ESTADOS_COHORTE)[number];

export const ETIQUETA_ESTADO_COHORTE: Record<EstadoCohorte, string> = {
  planeada: "Planeada",
  en_curso: "En curso",
  cerrada: "Cerrada",
};

/** Cambios de estado que puede pedir quien administra la cohorte (reabrir es aparte). */
const TRANSICIONES: Record<EstadoCohorte, readonly EstadoCohorte[]> = {
  planeada: ["en_curso"],
  en_curso: ["cerrada"],
  cerrada: [],
};

export function transicionPermitida(de: EstadoCohorte, a: EstadoCohorte): boolean {
  return TRANSICIONES[de].includes(a);
}

export function siguienteEstado(estado: EstadoCohorte): EstadoCohorte | null {
  return TRANSICIONES[estado][0] ?? null;
}

/** Una cohorte cerrada no cambia su estructura (ella, sus sedes, sus grupos). */
export const estaCerrada = (estado: EstadoCohorte) => estado === "cerrada";

export const ANIO_MINIMO = 2020;
export const ANIO_MAXIMO = 2100;

const Id = z.uuid({ error: "Elige una opción válida." });

const Fecha = z.iso.date({ error: "Escribe una fecha válida (AAAA-MM-DD)." });

/** Campo opcional de formulario: el texto vacío cuenta como "sin valor". */
const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), esquema.optional());

export const NuevaCohorte = z
  .strictObject({
    programaId: Id,
    anio: z.coerce
      .number({ error: "Escribe el año." })
      .int({ error: "El año debe ser un número entero." })
      .min(ANIO_MINIMO, { error: `El año debe ser ${ANIO_MINIMO} o posterior.` })
      .max(ANIO_MAXIMO, { error: `El año debe ser ${ANIO_MAXIMO} o anterior.` }),
    fechaInicio: Fecha,
    fechaFin: Fecha,
    fechaCorteInicio: opcional(Fecha),
    sedeIds: z
      .array(Id)
      .min(1, { error: "Elige al menos una sede." })
      .max(50)
      .transform((ids) => [...new Set(ids)]),
  })
  .superRefine((c, ctx) => {
    if (c.fechaInicio >= c.fechaFin) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaFin"],
        message: "La fecha de fin debe ser posterior a la de inicio.",
      });
    }
    if (
      c.fechaCorteInicio &&
      (c.fechaCorteInicio < c.fechaInicio || c.fechaCorteInicio > c.fechaFin)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["fechaCorteInicio"],
        message: "El corte de inicio debe estar entre la fecha de inicio y la de fin.",
      });
    }
  });

export type DatosNuevaCohorte = z.infer<typeof NuevaCohorte>;

export const CambioEstadoCohorte = z.strictObject({
  cohorteId: Id,
  estado: z.enum(["en_curso", "cerrada"], { error: "Elige un estado válido." }),
});

export const ReaperturaCohorte = z.strictObject({
  cohorteId: Id,
  motivo: z
    .string({ error: "Escribe el motivo de la reapertura." })
    .trim()
    .min(10, { error: "El motivo debe tener al menos 10 caracteres." })
    .max(500, { error: "El motivo no puede superar 500 caracteres." }),
});

export const SedeParaCohorte = z.strictObject({ cohorteId: Id, sedeId: Id });
