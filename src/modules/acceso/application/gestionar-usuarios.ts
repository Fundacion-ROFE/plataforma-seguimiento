import type { z } from "zod";

import {
  CambioEstadoUsuario,
  NuevaAsignacion,
  NuevoUsuario,
  RetiroRol,
  puedeAdministrarUsuarios,
  rolesQuePuedeAsignar,
  type QuienAdministraUsuarios,
} from "../domain/asignacion";
import { ETIQUETA_ROL } from "../domain/rol";
import type {
  ProveedorCuentas,
  RegistroSeguridad,
  RepositorioUsuarios,
  ResultadoEscrituraUsuarios,
} from "./puertos";

// Casos de uso de usuarios y roles (HU-02). Validan con el dominio, llaman al repositorio con la sesión
// de quien hace el cambio (RLS decide y la auditoría sabe quién fue) y devuelven mensajes claros. La
// cuenta de Supabase Auth la crea y bloquea el proveedor de cuentas, en el servidor.

export type ResultadoOperacion =
  | { ok: true; id?: string; mensaje: string }
  | { ok: false; mensaje: string; errores?: Record<string, string> };

export const MENSAJE_DATOS = "Revisa los datos marcados.";
export const MENSAJE_SIN_PERMISO = "No tienes permiso para hacer este cambio.";

type Motivo = Exclude<ResultadoEscrituraUsuarios, { ok: true }>["motivo"];

const MENSAJES_ERROR: Record<Motivo, string> = {
  duplicado: "Ya existe un registro igual.",
  sin_permiso: MENSAJE_SIN_PERMISO,
  bloqueado: "Una regla de la plataforma impide este cambio.",
  invalido: "Los datos no cumplen las reglas de los roles.",
  no_encontrado: "No se encontró el registro, o no tienes permiso para cambiarlo.",
  servicio: "No pudimos guardar el cambio. Intenta de nuevo en unos minutos.",
};

function traducir(
  resultado: ResultadoEscrituraUsuarios,
  exito: string,
  propios: Partial<Record<Motivo, string>> = {},
): ResultadoOperacion {
  if (resultado.ok) return { ok: true, id: resultado.id, mensaje: exito };
  return { ok: false, mensaje: propios[resultado.motivo] ?? MENSAJES_ERROR[resultado.motivo] };
}

function erroresDe(error: z.ZodError): Record<string, string> {
  const errores: Record<string, string> = {};
  for (const issue of error.issues) {
    const campo = String(issue.path[0] ?? "_");
    errores[campo] ??= issue.message;
  }
  return errores;
}

async function ejecutar<T extends z.ZodType>(
  esquema: T,
  entrada: unknown,
  accion: (datos: z.infer<T>) => Promise<ResultadoOperacion>,
): Promise<ResultadoOperacion> {
  const datos = esquema.safeParse(entrada);
  if (!datos.success) return { ok: false, mensaje: MENSAJE_DATOS, errores: erroresDe(datos.error) };
  return accion(datos.data);
}

export type DependenciasUsuarios = {
  repo: RepositorioUsuarios;
  cuentas: ProveedorCuentas;
  registro: RegistroSeguridad;
};

/**
 * Guarda el usuario. Una excepción (por ejemplo, una falla de red o un timeout) no dice si la base lo
 * guardó: antes de darlo por fallido se comprueba si la fila quedó. Si quedó, el usuario está creado y
 * la cuenta no se borra; si no se puede saber, cuenta como error del servicio.
 */
async function guardarUsuario(
  repo: RepositorioUsuarios,
  datos: { id: string; correo: string; nombre: string },
): Promise<ResultadoEscrituraUsuarios> {
  try {
    return await repo.crearUsuario(datos);
  } catch {
    try {
      if (await repo.detalleUsuario(datos.id)) return { ok: true, id: datos.id };
    } catch {
      // Sin respuesta de la base: se trata como no guardado.
    }
    return { ok: false, motivo: "servicio" };
  }
}

/**
 * Compensación: borra la cuenta de Auth cuyo usuario no se guardó, para que no quede una cuenta sin
 * fila. Si no puede borrarla (falla o excepción), lo deja en el registro del servidor para borrarla a
 * mano, sin datos personales.
 */
async function borrarCuentaSinUsuario(
  { cuentas, registro }: DependenciasUsuarios,
  cuentaId: string,
): Promise<void> {
  let borrada: boolean;
  try {
    borrada = await cuentas.eliminarCuenta(cuentaId);
  } catch {
    borrada = false;
  }
  if (!borrada) registro.registrar({ evento: "cuenta_sin_usuario", cuentaId });
}

/**
 * Crea la cuenta de Auth (confirmada, sin contraseña: entra con el enlace) y su usuario con la sesión de
 * quien la crea. Si el usuario no se puede guardar, aunque sea por una excepción, borra la cuenta recién
 * creada.
 */
export async function crearUsuario(
  dependencias: DependenciasUsuarios,
  quien: QuienAdministraUsuarios,
  entrada: unknown,
): Promise<ResultadoOperacion> {
  if (!puedeAdministrarUsuarios(quien)) return { ok: false, mensaje: MENSAJE_SIN_PERMISO };
  const { repo, cuentas } = dependencias;
  return ejecutar(NuevoUsuario, entrada, async (d) => {
    const cuenta = await cuentas.crearCuenta(d.correo);
    if (!cuenta.ok) {
      return cuenta.motivo === "existe"
        ? {
            ok: false,
            mensaje: MENSAJE_DATOS,
            errores: { correo: "Ya existe una cuenta con ese correo." },
          }
        : { ok: false, mensaje: MENSAJES_ERROR.servicio };
    }
    const guardado = await guardarUsuario(repo, {
      id: cuenta.id,
      correo: d.correo,
      nombre: d.nombre,
    });
    if (!guardado.ok) await borrarCuentaSinUsuario(dependencias, cuenta.id);
    return traducir(
      guardado.ok ? { ok: true, id: cuenta.id } : guardado,
      `Cuenta de ${d.nombre} creada. Puede entrar pidiendo el enlace de ingreso con su correo.`,
      { duplicado: "Ya existe un usuario con ese correo." },
    );
  });
}

export const asignarRol = (
  repo: RepositorioUsuarios,
  quien: QuienAdministraUsuarios,
  entrada: unknown,
) =>
  ejecutar(NuevaAsignacion, entrada, async (a) => {
    if (!rolesQuePuedeAsignar(quien).includes(a.rol)) {
      return { ok: false, mensaje: MENSAJE_DATOS, errores: { rol: "No puedes asignar ese rol." } };
    }
    return traducir(await repo.asignarRol(a), `Rol de ${ETIQUETA_ROL[a.rol]} asignado.`, {
      duplicado: "La persona ya tiene ese rol con ese alcance.",
      bloqueado: "La cohorte está cerrada: no se le asignan roles nuevos.",
      invalido: "La sede no participa en esa cohorte.",
      sin_permiso: "No puedes asignar ese rol con ese alcance a esta persona.",
    });
  });

export const retirarRol = (repo: RepositorioUsuarios, entrada: unknown) =>
  ejecutar(RetiroRol, entrada, async (d) =>
    traducir(await repo.retirarRol(d.usuarioId, d.rolId), "Rol retirado.", {
      bloqueado: "No se puede retirar el último superadministrador activo.",
      no_encontrado: "Ese rol ya estaba retirado, o no tienes permiso para retirarlo.",
    }),
  );

/** Solo el superadministrador. Desactiva en la base (pierde el acceso al instante) y bloquea el ingreso. */
export async function desactivarUsuario(
  { repo, cuentas }: DependenciasUsuarios,
  quien: QuienAdministraUsuarios,
  entrada: unknown,
): Promise<ResultadoOperacion> {
  if (!quien.esSuperadministrador) return { ok: false, mensaje: MENSAJE_SIN_PERMISO };
  return ejecutar(CambioEstadoUsuario, entrada, async (d) => {
    if (d.usuarioId === quien.usuarioId) {
      return { ok: false, mensaje: "No puedes desactivar tu propia cuenta." };
    }
    const resultado = await repo.cambiarEstadoUsuario(d.usuarioId, false);
    if (!resultado.ok) {
      return traducir(resultado, "", {
        bloqueado: "No se puede desactivar al último superadministrador activo.",
      });
    }
    if (!(await cuentas.bloquearIngreso(d.usuarioId))) {
      return {
        ok: false,
        mensaje:
          "La cuenta quedó desactivada y ya no ve datos, pero no pudimos bloquear su ingreso. Vuelve a intentarlo.",
      };
    }
    return { ok: true, mensaje: "Cuenta desactivada: pierde el acceso en su siguiente acción." };
  });
}

/** Solo el superadministrador. Reactiva en la base y vuelve a permitir el ingreso. */
export async function reactivarUsuario(
  { repo, cuentas }: DependenciasUsuarios,
  quien: QuienAdministraUsuarios,
  entrada: unknown,
): Promise<ResultadoOperacion> {
  if (!quien.esSuperadministrador) return { ok: false, mensaje: MENSAJE_SIN_PERMISO };
  return ejecutar(CambioEstadoUsuario, entrada, async (d) => {
    const resultado = await repo.cambiarEstadoUsuario(d.usuarioId, true);
    if (!resultado.ok) return traducir(resultado, "");
    if (!(await cuentas.desbloquearIngreso(d.usuarioId))) {
      return {
        ok: false,
        mensaje:
          "La cuenta quedó activa, pero no pudimos permitir su ingreso. Vuelve a intentarlo.",
      };
    }
    return { ok: true, mensaje: "Cuenta reactivada." };
  });
}
