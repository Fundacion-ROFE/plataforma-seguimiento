import {
  CorreccionDocumento,
  prepararDocumento,
  type TipoDocumentoDisponible,
} from "../domain/correccion-documento";
import type { PersonaEncontrada } from "../domain/persona";
import type { RepositorioPersonas } from "./puertos";

// Casos de uso de HU-06: corregir el documento de una persona (por ejemplo, de tarjeta de identidad a
// cédula, o un número mal digitado) sin cambiar su id, así su historial sigue completo. Consulta y
// corrige con la sesión de quien corrige: RLS decide a quién puede corregir y la base exige el motivo,
// lo deja en la auditoría con el valor anterior y el nuevo, y rechaza un posible duplicado.

export type ResultadoCorreccion =
  { ok: true; mensaje: string } | { ok: false; mensaje: string; errores?: Record<string, string> };

export const MENSAJE_NO_ENCONTRADA =
  "No encontramos a esa persona o no puedes corregir su documento.";
export const MENSAJE_DATOS_CORRECCION = "Revisa los datos marcados.";
export const MENSAJE_DUPLICADO =
  "Ese documento ya está registrado para otra persona. Puede ser un duplicado: no se guardó el " +
  "cambio. La unión de personas duplicadas llegará más adelante.";
export const MENSAJE_LIMITE_CORRECCION =
  "Hiciste varios intentos con documentos que ya están registrados. Por seguridad, espera una hora " +
  "antes de corregir otro documento.";
export const MENSAJE_ERROR_CORRECCION =
  "No pudimos guardar la corrección. Intenta de nuevo en unos minutos.";

export type DatosCorreccion = { persona: PersonaEncontrada; tipos: TipoDocumentoDisponible[] };

/** Persona y tipos de documento activos para el formulario, o null si la sesión no la ve. */
export async function datosParaCorregir(
  repo: RepositorioPersonas,
  personaId: string,
): Promise<DatosCorreccion | null> {
  const [persona, tipos] = await Promise.all([repo.obtener(personaId), repo.tiposDocumento()]);
  return persona ? { persona, tipos } : null;
}

export async function corregirDocumento(
  repo: RepositorioPersonas,
  entrada: unknown,
): Promise<ResultadoCorreccion> {
  const datos = CorreccionDocumento.safeParse(entrada);
  if (!datos.success) {
    const errores: Record<string, string> = {};
    for (const i of datos.error.issues) {
      const campo = String(i.path[0] ?? "");
      if (campo === "personaId") return { ok: false, mensaje: MENSAJE_NO_ENCONTRADA };
      errores[campo] ??= i.message;
    }
    return { ok: false, mensaje: MENSAJE_DATOS_CORRECCION, errores };
  }
  const d = datos.data;

  let contexto: DatosCorreccion | null;
  try {
    contexto = await datosParaCorregir(repo, d.personaId);
  } catch {
    return { ok: false, mensaje: MENSAJE_ERROR_CORRECCION };
  }
  if (!contexto) return { ok: false, mensaje: MENSAJE_NO_ENCONTRADA };
  const { persona, tipos } = contexto;

  const tipo = tipos.find((t) => t.id === d.tipoDocumentoId);
  if (!tipo) {
    return {
      ok: false,
      mensaje: MENSAJE_DATOS_CORRECCION,
      errores: { tipoDocumentoId: "Elige un tipo de documento activo." },
    };
  }
  const documento = prepararDocumento(tipo, persona, d.numero);
  if (!documento.ok) {
    return {
      ok: false,
      mensaje: MENSAJE_DATOS_CORRECCION,
      errores: { [documento.campo]: documento.mensaje },
    };
  }

  let resultado;
  try {
    resultado = await repo.corregirDocumento({
      personaId: persona.id,
      tipoDocumentoId: tipo.id,
      numero: documento.numero,
      motivo: d.motivo,
    });
  } catch {
    return { ok: false, mensaje: MENSAJE_ERROR_CORRECCION };
  }
  if (resultado.ok) {
    return {
      ok: true,
      mensaje: `Documento de ${persona.nombres} ${persona.apellidos} corregido. Su historial sigue completo y el cambio quedó registrado con el motivo.`,
    };
  }
  switch (resultado.motivo) {
    case "duplicado":
      return { ok: false, mensaje: MENSAJE_DUPLICADO, errores: { numero: MENSAJE_DUPLICADO } };
    case "no_encontrado":
      return { ok: false, mensaje: MENSAJE_NO_ENCONTRADA };
    case "limite":
      return { ok: false, mensaje: MENSAJE_LIMITE_CORRECCION };
    case "invalido":
      return {
        ok: false,
        mensaje: MENSAJE_DATOS_CORRECCION,
        errores: { numero: "El tipo o el número del documento no son válidos. Revísalos." },
      };
    default:
      return { ok: false, mensaje: MENSAJE_ERROR_CORRECCION };
  }
}
