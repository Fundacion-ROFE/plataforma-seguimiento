import { IngresoConClave, IngresoConEnlace } from "../domain/credenciales";
import type { LimitadorIntentos, MetodoIngreso, ProveedorAutenticacion } from "./puertos";

// Casos de uso de ingreso. Los mensajes no revelan si un correo tiene cuenta (evita enumeración).
// Antes de llamar a Supabase Auth se aplica el límite de intentos por correo y por IP del cliente: Auth
// solo ve la IP del servidor, así que su propio límite es uno para todos (docs/decisiones/0004).

export type ErroresCampos = Partial<Record<"correo" | "clave", string>>;

export type ResultadoIngreso =
  { ok: true; mensaje?: string } | { ok: false; mensaje: string; errores?: ErroresCampos };

export type DependenciasIngreso = {
  proveedor: ProveedorAutenticacion;
  limitador: LimitadorIntentos;
};

export const MENSAJE_ENLACE_ENVIADO =
  "Si el correo está registrado en la plataforma, te enviamos un enlace para entrar. Revisa tu bandeja de entrada.";
export const MENSAJE_CREDENCIALES = "El correo o la contraseña no son correctos.";
export const MENSAJE_SERVICIO =
  "No pudimos conectarnos en este momento. Intenta de nuevo en unos minutos.";
export const MENSAJE_DATOS = "Revisa los datos marcados.";
export const SUFIJO_BLOQUEO = "Intenta de nuevo en unos minutos.";
/** Al superar el límite: el mismo mensaje genérico de siempre, más el aviso de esperar. */
export const MENSAJE_ENLACE_BLOQUEADO = `${MENSAJE_ENLACE_ENVIADO} ${SUFIJO_BLOQUEO}`;
export const MENSAJE_CLAVE_BLOQUEADA = `${MENSAJE_CREDENCIALES} ${SUFIJO_BLOQUEO}`;

function erroresDe(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const errores: ErroresCampos = {};
  for (const issue of issues) {
    const campo = issue.path[0];
    if ((campo === "correo" || campo === "clave") && !errores[campo])
      errores[campo] = issue.message;
  }
  return errores;
}

/** "permitido", "bloqueado" o "error" si no se pudo consultar el límite (no se deja pasar). */
async function consultarLimite(
  limitador: LimitadorIntentos,
  metodo: MetodoIngreso,
  correo: string,
  ip: string | null,
): Promise<"permitido" | "bloqueado" | "error"> {
  try {
    return (await limitador.registrar(metodo, correo, ip)) ? "permitido" : "bloqueado";
  } catch {
    return "error";
  }
}

export async function iniciarSesionConEnlace(
  { proveedor, limitador }: DependenciasIngreso,
  entrada: unknown,
  urlRetorno: string,
  ip: string | null,
): Promise<ResultadoIngreso> {
  const datos = IngresoConEnlace.safeParse(entrada);
  if (!datos.success) {
    return { ok: false, mensaje: MENSAJE_DATOS, errores: erroresDe(datos.error.issues) };
  }
  // El límite cuenta todos los correos por igual, exista o no la cuenta: bloquear no revela nada.
  const limite = await consultarLimite(limitador, "enlace", datos.data.correo, ip);
  if (limite === "error") return { ok: false, mensaje: MENSAJE_SERVICIO };
  if (limite === "bloqueado") return { ok: false, mensaje: MENSAJE_ENLACE_BLOQUEADO };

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
  { proveedor, limitador }: DependenciasIngreso,
  entrada: unknown,
  ip: string | null,
): Promise<ResultadoIngreso> {
  const datos = IngresoConClave.safeParse(entrada);
  if (!datos.success) {
    return { ok: false, mensaje: MENSAJE_DATOS, errores: erroresDe(datos.error.issues) };
  }
  const limite = await consultarLimite(limitador, "clave", datos.data.correo, ip);
  if (limite === "error") return { ok: false, mensaje: MENSAJE_SERVICIO };
  if (limite === "bloqueado") return { ok: false, mensaje: MENSAJE_CLAVE_BLOQUEADA };

  const resultado = await proveedor.ingresarConClave(datos.data.correo, datos.data.clave);
  if (resultado.ok) return { ok: true };
  const mensajes = {
    credenciales: MENSAJE_CREDENCIALES,
    limite: MENSAJE_CLAVE_BLOQUEADA,
    servicio: MENSAJE_SERVICIO,
  } as const;
  return { ok: false, mensaje: mensajes[resultado.motivo] };
}
