import { IngresoConClave, IngresoConEnlace } from "../domain/credenciales";
import type { ProveedorAutenticacion } from "./puertos";

// Casos de uso de ingreso. Los mensajes no revelan si un correo tiene cuenta (evita enumeración).

export type ErroresCampos = Partial<Record<"correo" | "clave", string>>;

export type ResultadoIngreso =
  { ok: true; mensaje?: string } | { ok: false; mensaje: string; errores?: ErroresCampos };

export const MENSAJE_ENLACE_ENVIADO =
  "Si el correo está registrado en la plataforma, te enviamos un enlace para entrar. Revisa tu bandeja de entrada.";
export const MENSAJE_CREDENCIALES = "El correo o la contraseña no son correctos.";
export const MENSAJE_SERVICIO =
  "No pudimos conectarnos en este momento. Intenta de nuevo en unos minutos.";
export const MENSAJE_DATOS = "Revisa los datos marcados.";
export const MENSAJE_LIMITE =
  "Hubo demasiados intentos de ingreso. Espera unos minutos e intenta de nuevo.";

function erroresDe(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const errores: ErroresCampos = {};
  for (const issue of issues) {
    const campo = issue.path[0];
    if ((campo === "correo" || campo === "clave") && !errores[campo])
      errores[campo] = issue.message;
  }
  return errores;
}

export async function iniciarSesionConEnlace(
  proveedor: ProveedorAutenticacion,
  entrada: unknown,
  urlRetorno: string,
): Promise<ResultadoIngreso> {
  const datos = IngresoConEnlace.safeParse(entrada);
  if (!datos.success) {
    return { ok: false, mensaje: MENSAJE_DATOS, errores: erroresDe(datos.error.issues) };
  }
  const resultado = await proveedor.enviarEnlace(datos.data.correo, urlRetorno);
  // Se responde igual si el correo no tiene cuenta ("credenciales") o si Supabase limitó los envíos a
  // ese correo ("limite", que solo ocurre con correos que existen): así no se puede saber qué correos
  // tienen cuenta. Solo un fallo del servicio, que afecta a cualquier correo, se informa.
  if (!resultado.ok && resultado.motivo === "servicio") {
    return { ok: false, mensaje: MENSAJE_SERVICIO };
  }
  return { ok: true, mensaje: MENSAJE_ENLACE_ENVIADO };
}

export async function iniciarSesionConClave(
  proveedor: ProveedorAutenticacion,
  entrada: unknown,
): Promise<ResultadoIngreso> {
  const datos = IngresoConClave.safeParse(entrada);
  if (!datos.success) {
    return { ok: false, mensaje: MENSAJE_DATOS, errores: erroresDe(datos.error.issues) };
  }
  const resultado = await proveedor.ingresarConClave(datos.data.correo, datos.data.clave);
  if (resultado.ok) return { ok: true };
  const mensajes = {
    credenciales: MENSAJE_CREDENCIALES,
    limite: MENSAJE_LIMITE,
    servicio: MENSAJE_SERVICIO,
  } as const;
  return { ok: false, mensaje: mensajes[resultado.motivo] };
}
