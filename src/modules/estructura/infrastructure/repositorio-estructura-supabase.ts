import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";

import type { ClienteSupabase } from "@/shared/supabase/servidor";

import type { RepositorioEstructura, ResultadoEscritura } from "../application/puertos";
import type { DatosNuevaCohorte } from "../domain/cohorte";
import type { CohorteResumen, Sede } from "../domain/tipos";

// Repositorio de estructura con la sesión del usuario: RLS decide quién lee y escribe, y la auditoría
// registra quién hizo cada cambio.

/** Traduce un error de Postgres/PostgREST al motivo del puerto. */
export function traducirError(error: Pick<PostgrestError, "code" | "message">): ResultadoEscritura {
  const motivos: Record<string, Exclude<ResultadoEscritura, { ok: true }>["motivo"]> = {
    "23505": "duplicado",
    "42501": "sin_permiso",
    "55000": "cerrada",
    "23514": "invalido",
    "23503": "invalido",
    "22023": "invalido",
    "22007": "invalido",
    "22P02": "invalido",
    P0002: "no_encontrado",
  };
  return { ok: false, motivo: motivos[error.code] ?? "servicio", detalle: error.message };
}

type Conteo = { count: number }[] | null;
const contar = (filas: Conteo) => filas?.[0]?.count ?? 0;

type FilaSede = {
  id: string;
  codigo: string;
  nombre: string;
  activo: boolean;
  pais: { nombre: string } | null;
};
const aSede = (s: FilaSede): Sede => ({
  id: s.id,
  codigo: s.codigo,
  nombre: s.nombre,
  activo: s.activo,
  pais: s.pais?.nombre ?? "",
});

const COLUMNAS_SEDE = "id, codigo, nombre, activo, pais:paises(nombre)";

export class RepositorioEstructuraSupabase implements RepositorioEstructura {
  constructor(private readonly supabase: ClienteSupabase) {}

  private falla(contexto: string, error: PostgrestError): never {
    throw new Error(`[estructura] No se pudo leer ${contexto}: ${error.message}`);
  }

  async listarPaises() {
    const { data, error } = await this.supabase
      .from("paises")
      .select("id, codigo, nombre")
      .order("nombre");
    if (error) this.falla("los países", error);
    return data;
  }

  async listarProgramas() {
    const { data, error } = await this.supabase
      .from("programas")
      .select("id, codigo, nombre, activo")
      .order("nombre");
    if (error) this.falla("los programas", error);
    return data;
  }

  async listarSedes() {
    const { data, error } = await this.supabase.from("sedes").select(COLUMNAS_SEDE).order("codigo");
    if (error) this.falla("las sedes", error);
    return (data as FilaSede[]).map(aSede);
  }

  async listarAliados() {
    const { data, error } = await this.supabase
      .from("aliados")
      .select("id, nombre, activo")
      .order("nombre");
    if (error) this.falla("los aliados", error);
    return data;
  }

  async listarCohortes(): Promise<CohorteResumen[]> {
    const { data, error } = await this.supabase
      .from("cohortes")
      .select(
        "id, programa_id, anio, estado, fecha_inicio, fecha_fin, programa:programas(nombre), cohorte_sedes(count), grupos(count)",
      )
      .order("anio", { ascending: false });
    if (error) this.falla("las cohortes", error);
    return data.map((c) => ({
      id: c.id,
      programaId: c.programa_id,
      programa: c.programa?.nombre ?? "",
      anio: c.anio,
      estado: c.estado,
      fechaInicio: c.fecha_inicio,
      fechaFin: c.fecha_fin,
      sedes: contar(c.cohorte_sedes as Conteo),
      grupos: contar(c.grupos as Conteo),
    }));
  }

  async detalleCohorte(id: string) {
    const { data, error } = await this.supabase
      .from("cohortes")
      .select(
        `id, programa_id, anio, estado, fecha_inicio, fecha_fin, fecha_corte_inicio,
         programa:programas(nombre),
         cohorte_sedes(sede:sedes(${COLUMNAS_SEDE})),
         grupos(id, codigo, sede_id, activo)`,
      )
      .eq("id", id)
      .maybeSingle();
    if (error) this.falla("la cohorte", error);
    if (!data) return null;
    const sedes = (data.cohorte_sedes as unknown as { sede: FilaSede }[])
      .map((cs) => aSede(cs.sede))
      .sort((a, b) => a.codigo.localeCompare(b.codigo));
    const grupos = data.grupos
      .map((g) => ({ id: g.id, codigo: g.codigo, sedeId: g.sede_id, activo: g.activo }))
      .sort((a, b) => a.codigo.localeCompare(b.codigo));
    return {
      id: data.id,
      programaId: data.programa_id,
      programa: data.programa?.nombre ?? "",
      anio: data.anio,
      estado: data.estado,
      fechaInicio: data.fecha_inicio,
      fechaFin: data.fecha_fin,
      fechaCorteInicio: data.fecha_corte_inicio,
      sedes: sedes.length,
      grupos: grupos.length,
      sedesDeLaCohorte: sedes,
      listaGrupos: grupos,
    };
  }

  async programasAdministrados(usuarioId: string) {
    const { data, error } = await this.supabase
      .from("roles_asignados")
      .select("programa_id")
      .eq("usuario_id", usuarioId)
      .eq("rol", "administrador_programa")
      .eq("activo", true)
      .not("programa_id", "is", null);
    if (error) this.falla("los programas administrados", error);
    return data.flatMap((r) => (r.programa_id ? [r.programa_id] : []));
  }

  private async insertar(
    consulta: PromiseLike<{ data: { id: string } | null; error: PostgrestError | null }>,
  ): Promise<ResultadoEscritura> {
    const { data, error } = await consulta;
    if (error) return traducirError(error);
    return data ? { ok: true, id: data.id } : { ok: false, motivo: "sin_permiso" };
  }

  crearPrograma(datos: { codigo: string; nombre: string }) {
    return this.insertar(this.supabase.from("programas").insert(datos).select("id").single());
  }

  crearSede(datos: { paisId: string; codigo: string; nombre: string }) {
    return this.insertar(
      this.supabase
        .from("sedes")
        .insert({ pais_id: datos.paisId, codigo: datos.codigo, nombre: datos.nombre })
        .select("id")
        .single(),
    );
  }

  crearAliado(datos: { nombre: string }) {
    return this.insertar(this.supabase.from("aliados").insert(datos).select("id").single());
  }

  async crearCohorte(datos: DatosNuevaCohorte): Promise<ResultadoEscritura> {
    const { data, error } = await this.supabase.rpc("crear_cohorte", {
      p_programa_id: datos.programaId,
      p_anio: datos.anio,
      p_fecha_inicio: datos.fechaInicio,
      p_fecha_fin: datos.fechaFin,
      p_sede_ids: datos.sedeIds,
      ...(datos.fechaCorteInicio ? { p_fecha_corte_inicio: datos.fechaCorteInicio } : {}),
    });
    if (error) return traducirError(error);
    return { ok: true, id: data };
  }

  async cambiarEstadoCohorte(
    id: string,
    estado: "en_curso" | "cerrada",
  ): Promise<ResultadoEscritura> {
    const { data, error } = await this.supabase
      .from("cohortes")
      .update({ estado })
      .eq("id", id)
      .select("id");
    if (error) return traducirError(error);
    return data.length > 0 ? { ok: true, id } : { ok: false, motivo: "no_encontrado" };
  }

  async reabrirCohorte(id: string, motivo: string): Promise<ResultadoEscritura> {
    const { error } = await this.supabase.rpc("reabrir_cohorte", {
      p_cohorte_id: id,
      p_motivo: motivo,
    });
    return error ? traducirError(error) : { ok: true, id };
  }

  agregarSede(cohorteId: string, sedeId: string) {
    return this.insertar(
      this.supabase
        .from("cohorte_sedes")
        .insert({ cohorte_id: cohorteId, sede_id: sedeId })
        .select("id")
        .single(),
    );
  }

  crearGrupo(datos: { cohorteId: string; sedeId: string; codigo: string }) {
    return this.insertar(
      this.supabase
        .from("grupos")
        .insert({ cohorte_id: datos.cohorteId, sede_id: datos.sedeId, codigo: datos.codigo })
        .select("id")
        .single(),
    );
  }
}
