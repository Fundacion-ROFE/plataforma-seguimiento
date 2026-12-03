import type { z } from "zod";

import {
  NuevaSede,
  NuevoAliado,
  NuevoGrupo,
  NuevoPrograma,
  codigoGrupoValido,
  siguienteCodigoGrupo,
} from "../domain/catalogos";
import {
  CambioEstadoCohorte,
  NuevaCohorte,
  ReaperturaCohorte,
  SedeParaCohorte,
  estaCerrada,
  transicionPermitida,
} from "../domain/cohorte";
import type { RepositorioEstructura, ResultadoEscritura } from "./puertos";

// Casos de uso de la estructura. Validan con el dominio, llaman al repositorio (que corre con la sesión
// del usuario: RLS decide quién puede) y devuelven mensajes claros en español.

export type ResultadoOperacion =
  | { ok: true; id?: string; mensaje: string }
  | { ok: false; mensaje: string; errores?: Record<string, string> };

export const MENSAJE_DATOS = "Revisa los datos marcados.";

const MENSAJES_ERROR: Record<Exclude<ResultadoEscritura, { ok: true }>["motivo"], string> = {
  duplicado: "Ya existe un registro con ese código, nombre o año.",
  sin_permiso: "No tienes permiso para hacer este cambio.",
  cerrada: "La cohorte está cerrada: su estructura no se puede modificar.",
  invalido: "Los datos no cumplen las reglas de la estructura.",
  no_encontrado: "No se encontró el registro, o no tienes permiso para cambiarlo.",
  servicio: "No pudimos guardar el cambio. Intenta de nuevo en unos minutos.",
};

function erroresDe(error: z.ZodError): Record<string, string> {
  const errores: Record<string, string> = {};
  for (const issue of error.issues) {
    const campo = String(issue.path[0] ?? "_");
    errores[campo] ??= issue.message;
  }
  return errores;
}

function traducir(resultado: ResultadoEscritura, exito: string): ResultadoOperacion {
  if (resultado.ok) return { ok: true, id: resultado.id, mensaje: exito };
  return { ok: false, mensaje: MENSAJES_ERROR[resultado.motivo] };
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

export const crearPrograma = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(NuevoPrograma, entrada, async (d) =>
    traducir(await repo.crearPrograma(d), `Programa ${d.codigo} creado.`),
  );

export const crearSede = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(NuevaSede, entrada, async (d) =>
    traducir(await repo.crearSede(d), `Sede ${d.codigo} creada.`),
  );

export const crearAliado = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(NuevoAliado, entrada, async (d) =>
    traducir(await repo.crearAliado(d), `Aliado ${d.nombre} creado.`),
  );

/** Códigos de las sedes pedidas que están desactivadas (las que no se ven las decide la base). */
async function sedesDesactivadas(repo: RepositorioEstructura, sedeIds: string[]) {
  const sedes = await repo.listarSedes();
  return sedes.filter((s) => sedeIds.includes(s.id) && !s.activo).map((s) => s.codigo);
}

/**
 * Programas y sedes desactivados no se usan en cohortes nuevas (la base también lo exige). Las cohortes
 * que ya los usan no cambian.
 */
export const crearCohorte = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(NuevaCohorte, entrada, async (d) => {
    const [programas, inactivas] = await Promise.all([
      repo.listarProgramas(),
      sedesDesactivadas(repo, d.sedeIds),
    ]);
    const errores: Record<string, string> = {};
    if (programas.some((p) => p.id === d.programaId && !p.activo)) {
      errores.programaId = "Ese programa está desactivado: no se le crean cohortes nuevas.";
    }
    if (inactivas.length > 0) {
      errores.sedeIds = `Estas sedes están desactivadas: ${inactivas.join(", ")}.`;
    }
    if (Object.keys(errores).length > 0) return { ok: false, mensaje: MENSAJE_DATOS, errores };
    return traducir(await repo.crearCohorte(d), `Cohorte ${d.anio} creada como planeada.`);
  });

export const cambiarEstadoCohorte = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(CambioEstadoCohorte, entrada, async (d) => {
    const cohorte = await repo.detalleCohorte(d.cohorteId);
    if (!cohorte) return { ok: false, mensaje: MENSAJES_ERROR.no_encontrado };
    if (!transicionPermitida(cohorte.estado, d.estado)) {
      return {
        ok: false,
        mensaje: estaCerrada(cohorte.estado)
          ? MENSAJES_ERROR.cerrada
          : "Ese cambio de estado no está permitido: planeada → en curso → cerrada.",
      };
    }
    const exito = d.estado === "cerrada" ? "Cohorte cerrada." : "Cohorte en curso.";
    return traducir(await repo.cambiarEstadoCohorte(d.cohorteId, d.estado), exito);
  });

/** Solo el superadministrador (lo exige la base); el motivo queda en la auditoría. */
export const reabrirCohorte = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(ReaperturaCohorte, entrada, async (d) => {
    const resultado = await repo.reabrirCohorte(d.cohorteId, d.motivo);
    if (!resultado.ok && resultado.motivo === "cerrada") {
      return {
        ok: false,
        mensaje: "Solo el superadministrador puede reabrir una cohorte cerrada.",
      };
    }
    return traducir(resultado, "Cohorte reabierta: vuelve a estar en curso.");
  });

export const agregarSedeACohorte = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(SedeParaCohorte, entrada, async (d) => {
    if ((await sedesDesactivadas(repo, [d.sedeId])).length > 0) {
      return {
        ok: false,
        mensaje: MENSAJE_DATOS,
        errores: { sedeId: "Esa sede está desactivada: no se agrega a cohortes." },
      };
    }
    return traducir(await repo.agregarSede(d.cohorteId, d.sedeId), "Sede agregada a la cohorte.");
  });

/** Crea un grupo SEDE-NN. Sin código, usa el siguiente libre de la sede. */
export const crearGrupo = (repo: RepositorioEstructura, entrada: unknown) =>
  ejecutar(NuevoGrupo, entrada, async (d) => {
    const cohorte = await repo.detalleCohorte(d.cohorteId);
    if (!cohorte) return { ok: false, mensaje: MENSAJES_ERROR.no_encontrado };
    if (estaCerrada(cohorte.estado)) return { ok: false, mensaje: MENSAJES_ERROR.cerrada };
    const sede = cohorte.sedesDeLaCohorte.find((s) => s.id === d.sedeId);
    if (!sede) {
      return {
        ok: false,
        mensaje: MENSAJE_DATOS,
        errores: { sedeId: "Esa sede no participa en la cohorte." },
      };
    }
    const existentes = cohorte.listaGrupos.map((g) => g.codigo);
    const codigo = d.codigo ?? siguienteCodigoGrupo(sede.codigo, existentes);
    if (!codigo) return { ok: false, mensaje: `La sede ${sede.codigo} ya tiene 99 grupos.` };
    if (!codigoGrupoValido(sede.codigo, codigo)) {
      return {
        ok: false,
        mensaje: MENSAJE_DATOS,
        errores: {
          codigo: `Debe ser ${sede.codigo} seguido de dos dígitos, por ejemplo ${sede.codigo}-01.`,
        },
      };
    }
    return traducir(
      await repo.crearGrupo({ cohorteId: d.cohorteId, sedeId: d.sedeId, codigo }),
      `Grupo ${codigo} creado.`,
    );
  });
