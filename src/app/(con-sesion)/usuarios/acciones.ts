"use server";

import { revalidatePath } from "next/cache";

import {
  usuarios,
  type QuienAdministraUsuarios,
  type ResultadoOperacionUsuarios,
} from "@/modules/acceso";

import { exigirAdministracionDeUsuarios } from "../sesion";

// Server Actions de usuarios y roles. Solo orquestan: exigen un rol que administre usuarios (leído de la
// base), pasan los datos del formulario al caso de uso (que valida) y refrescan las pantallas. La base
// vuelve a decidir con RLS y deja todo en la auditoría.

type Resultado = ResultadoOperacionUsuarios;
type Accion = (anterior: Resultado | null, datos: FormData) => Promise<Resultado>;

const texto = (datos: FormData, campo: string) => datos.get(campo) ?? undefined;

function conRefresco(
  ejecutar: (quien: QuienAdministraUsuarios, datos: FormData) => Promise<Resultado>,
): Accion {
  return async (_anterior, datos) => {
    const { quien } = await exigirAdministracionDeUsuarios();
    const resultado = await ejecutar(quien, datos);
    if (resultado.ok) revalidatePath("/usuarios", "layout");
    return resultado;
  };
}

export const crearUsuario: Accion = conRefresco((quien, d) =>
  usuarios.crear(quien, { correo: texto(d, "correo"), nombre: texto(d, "nombre") }),
);

export const asignarRol: Accion = conRefresco((quien, d) =>
  usuarios.asignarRol(quien, {
    usuarioId: texto(d, "usuarioId"),
    rol: texto(d, "rol"),
    programaId: texto(d, "programaId"),
    cohorteId: texto(d, "cohorteId"),
    sedeId: texto(d, "sedeId"),
  }),
);

export const retirarRol: Accion = conRefresco((_quien, d) =>
  usuarios.retirarRol({ usuarioId: texto(d, "usuarioId"), rolId: texto(d, "rolId") }),
);

export const desactivarUsuario: Accion = conRefresco((quien, d) =>
  usuarios.desactivar(quien, { usuarioId: texto(d, "usuarioId") }),
);

export const reactivarUsuario: Accion = conRefresco((quien, d) =>
  usuarios.reactivar(quien, { usuarioId: texto(d, "usuarioId") }),
);
