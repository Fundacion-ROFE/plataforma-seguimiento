"use server";

import { revalidatePath } from "next/cache";

import { estructura, type ResultadoOperacion } from "@/modules/estructura";

import { exigirAdministracionDeEstructura } from "../sesion";

// Server Actions de estructura. Solo orquestan: exigen un rol que administre estructura, pasan los
// datos del formulario al caso de uso (que valida) y refrescan las pantallas. La base vuelve a decidir
// con RLS: un administrador de programa no puede tocar cohortes de otros programas.

type Accion = (anterior: ResultadoOperacion | null, datos: FormData) => Promise<ResultadoOperacion>;

const texto = (datos: FormData, campo: string) => datos.get(campo) ?? undefined;

function conRefresco(ejecutar: (datos: FormData) => Promise<ResultadoOperacion>): Accion {
  return async (_anterior, datos) => {
    await exigirAdministracionDeEstructura();
    const resultado = await ejecutar(datos);
    if (resultado.ok) revalidatePath("/estructura", "layout");
    return resultado;
  };
}

export const crearCohorte: Accion = conRefresco((d) =>
  estructura.crearCohorte({
    programaId: texto(d, "programaId"),
    anio: texto(d, "anio"),
    fechaInicio: texto(d, "fechaInicio"),
    fechaFin: texto(d, "fechaFin"),
    fechaCorteInicio: texto(d, "fechaCorteInicio"),
    sedeIds: d.getAll("sedeIds"),
  }),
);

export const agregarSede: Accion = conRefresco((d) =>
  estructura.agregarSede({ cohorteId: texto(d, "cohorteId"), sedeId: texto(d, "sedeId") }),
);

export const crearGrupo: Accion = conRefresco((d) =>
  estructura.crearGrupo({
    cohorteId: texto(d, "cohorteId"),
    sedeId: texto(d, "sedeId"),
    codigo: texto(d, "codigo"),
  }),
);

export const cambiarEstado: Accion = conRefresco((d) =>
  estructura.cambiarEstadoCohorte({ cohorteId: texto(d, "cohorteId"), estado: texto(d, "estado") }),
);

export const reabrir: Accion = conRefresco((d) =>
  estructura.reabrirCohorte({ cohorteId: texto(d, "cohorteId"), motivo: texto(d, "motivo") }),
);

export const crearPrograma: Accion = conRefresco((d) =>
  estructura.crearPrograma({ codigo: texto(d, "codigo"), nombre: texto(d, "nombre") }),
);

export const crearSede: Accion = conRefresco((d) =>
  estructura.crearSede({
    paisId: texto(d, "paisId"),
    codigo: texto(d, "codigo"),
    nombre: texto(d, "nombre"),
  }),
);

export const crearAliado: Accion = conRefresco((d) =>
  estructura.crearAliado({ nombre: texto(d, "nombre") }),
);
