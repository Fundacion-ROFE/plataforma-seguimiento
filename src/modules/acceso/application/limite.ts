import type { LimitadorIntentos, MetodoIngreso, RegistroSeguridad } from "./puertos";

/**
 * Consulta el límite de intentos y deja constancia de los bloqueos y de los fallos del limitador
 * (sin correo ni IP). Devuelve "error" si no se pudo consultar: el caso de uso no deja pasar.
 */
export async function consultarLimite(
  limitador: LimitadorIntentos,
  registro: RegistroSeguridad,
  metodo: MetodoIngreso,
  correo: string | null,
  ip: string | null,
): Promise<"permitido" | "bloqueado" | "error"> {
  try {
    if (await limitador.registrar(metodo, correo, ip)) return "permitido";
    registro.registrar({ evento: "ingreso_bloqueado", metodo });
    return "bloqueado";
  } catch (error) {
    const detalle = error instanceof Error ? error.message : String(error);
    registro.registrar({ evento: "limite_no_disponible", metodo, detalle: detalle.slice(0, 300) });
    return "error";
  }
}
