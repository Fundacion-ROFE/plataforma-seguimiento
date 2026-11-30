import type { CohorteDetalle, Programa, Sede } from "../domain/tipos";
import type { RepositorioEstructura, ResultadoEscritura } from "./puertos";

// Repositorio de estructura en memoria, solo para pruebas. Registra las escrituras y devuelve lo que se
// le configure.

export class RepositorioEstructuraFalso implements RepositorioEstructura {
  readonly escrituras: { metodo: string; args: unknown[] }[] = [];
  respuesta: ResultadoEscritura = { ok: true, id: "nuevo" };
  programas: Programa[] = [];
  sedes: Sede[] = [];
  cohortes: CohorteDetalle[] = [];
  administrados: Record<string, string[]> = {};

  private escribir(metodo: string, ...args: unknown[]) {
    this.escrituras.push({ metodo, args });
    return Promise.resolve(this.respuesta);
  }

  listarPaises = async () => [];
  listarProgramas = async () => this.programas;
  listarSedes = async () => this.sedes;
  listarAliados = async () => [];
  listarCohortes = async () => this.cohortes;
  detalleCohorte = async (id: string) => this.cohortes.find((c) => c.id === id) ?? null;
  programasAdministrados = async (usuarioId: string) => this.administrados[usuarioId] ?? [];

  crearPrograma = (d: unknown) => this.escribir("crearPrograma", d);
  crearSede = (d: unknown) => this.escribir("crearSede", d);
  crearAliado = (d: unknown) => this.escribir("crearAliado", d);
  crearCohorte = (d: unknown) => this.escribir("crearCohorte", d);
  cambiarEstadoCohorte = (id: string, estado: string) =>
    this.escribir("cambiarEstadoCohorte", id, estado);
  reabrirCohorte = (id: string, motivo: string) => this.escribir("reabrirCohorte", id, motivo);
  agregarSede = (cohorteId: string, sedeId: string) =>
    this.escribir("agregarSede", cohorteId, sedeId);
  crearGrupo = (d: unknown) => this.escribir("crearGrupo", d);
}

export const sedeFalsa = (id: string, codigo: string, activo = true): Sede => ({
  id,
  codigo,
  nombre: codigo,
  pais: "Colombia",
  activo,
});

export function cohorteFalsa(cambios: Partial<CohorteDetalle> = {}): CohorteDetalle {
  return {
    id: "c-2027",
    programaId: "p-jc",
    programa: "Jóvenes creaTIvos",
    anio: 2027,
    estado: "planeada",
    fechaInicio: "2027-03-01",
    fechaFin: "2027-11-26",
    fechaCorteInicio: null,
    sedes: 0,
    grupos: 0,
    sedesDeLaCohorte: [],
    listaGrupos: [],
    ...cambios,
  };
}
