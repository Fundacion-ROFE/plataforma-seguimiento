import type { Aliado, CohorteDetalle, CohorteResumen, Pais, Programa, Sede } from "../domain/tipos";
import type { RepositorioEstructura } from "./puertos";

// Consultas para las pantallas de estructura. Quién administra qué: el superadministrador, todo; el
// administrador de programa, sus programas. La base lo vuelve a exigir con RLS al escribir.

export type QuienAdministra = { usuarioId: string; esSuperadministrador: boolean };

export type PanelEstructura = {
  /** Programas en los que puede crear cohortes. */
  programas: Programa[];
  /** Cohortes que puede administrar, de la más reciente a la más antigua. */
  cohortes: CohorteResumen[];
  sedesActivas: Sede[];
};

async function programasDe(repo: RepositorioEstructura, quien: QuienAdministra) {
  const programas = (await repo.listarProgramas()).filter((p) => p.activo);
  if (quien.esSuperadministrador) return programas;
  const propios = new Set(await repo.programasAdministrados(quien.usuarioId));
  return programas.filter((p) => propios.has(p.id));
}

export async function panelEstructura(
  repo: RepositorioEstructura,
  quien: QuienAdministra,
): Promise<PanelEstructura> {
  const [programas, cohortes, sedes] = await Promise.all([
    programasDe(repo, quien),
    repo.listarCohortes(),
    repo.listarSedes(),
  ]);
  const ids = new Set(programas.map((p) => p.id));
  return {
    programas,
    cohortes: cohortes
      .filter((c) => quien.esSuperadministrador || ids.has(c.programaId))
      .sort((a, b) => b.anio - a.anio || a.programa.localeCompare(b.programa)),
    sedesActivas: sedes.filter((s) => s.activo),
  };
}

export type VistaCohorte = {
  cohorte: CohorteDetalle;
  /** Sedes activas que todavía no participan en la cohorte. */
  sedesDisponibles: Sede[];
  puedeAdministrar: boolean;
  puedeReabrir: boolean;
};

export async function vistaCohorte(
  repo: RepositorioEstructura,
  quien: QuienAdministra,
  cohorteId: string,
): Promise<VistaCohorte | null> {
  const [cohorte, sedes] = await Promise.all([repo.detalleCohorte(cohorteId), repo.listarSedes()]);
  if (!cohorte) return null;
  const propios = quien.esSuperadministrador
    ? []
    : await repo.programasAdministrados(quien.usuarioId);
  const enCohorte = new Set(cohorte.sedesDeLaCohorte.map((s) => s.id));
  return {
    cohorte,
    sedesDisponibles: sedes.filter((s) => s.activo && !enCohorte.has(s.id)),
    puedeAdministrar: quien.esSuperadministrador || propios.includes(cohorte.programaId),
    puedeReabrir: quien.esSuperadministrador && cohorte.estado === "cerrada",
  };
}

export type Catalogos = { paises: Pais[]; programas: Programa[]; sedes: Sede[]; aliados: Aliado[] };

export async function catalogos(repo: RepositorioEstructura): Promise<Catalogos> {
  const [paises, programas, sedes, aliados] = await Promise.all([
    repo.listarPaises(),
    repo.listarProgramas(),
    repo.listarSedes(),
    repo.listarAliados(),
  ]);
  return { paises, programas, sedes, aliados };
}
