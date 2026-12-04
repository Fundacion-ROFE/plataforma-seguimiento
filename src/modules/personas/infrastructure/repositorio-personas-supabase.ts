import "server-only";

import type { ClienteSupabase } from "@/shared/supabase/servidor";

import type { CriteriosBusqueda } from "../domain/busqueda";
import type { TipoDocumentoDisponible } from "../domain/correccion-documento";
import {
  ESTADOS_INSCRIPCION,
  type EstadoInscripcion,
  type InscripcionResumen,
  type PersonaEncontrada,
} from "../domain/persona";
import type { RepositorioPersonas, ResultadoCorreccionRepositorio } from "../application/puertos";
import type { FormatoDocumento } from "../domain/tipos-documento";

// Personas con la sesión de quien busca o corrige. buscar_personas y corregir_documento son security
// invoker: RLS decide a quién devuelven o corrigen, y las inscripciones incrustadas también pasan por RLS
// (solo las de su alcance).

const COLUMNAS = `id, nombres, apellidos, tipo_documento_id, numero_documento, correo, celular,
  celular_alterno,
  tipo:tipos_documento!personas_tipo_documento_id_fkey(nombre, pais:paises(codigo)),
  inscripciones(estado,
    cohorte:cohortes!inscripciones_cohorte_id_fkey(anio, programa:programas(nombre)),
    sede:sedes!inscripciones_sede_id_fkey(nombre),
    grupo:grupos!inscripciones_grupo_de_la_sede(codigo))`;

export type FilaPersona = {
  id: string;
  nombres: string;
  apellidos: string;
  tipo_documento_id: string;
  numero_documento: string;
  correo: string | null;
  celular: string | null;
  celular_alterno: string | null;
  tipo: { nombre: string; pais: { codigo: string } | null } | null;
  inscripciones: {
    estado: string;
    cohorte: { anio: number; programa: { nombre: string } | null } | null;
    sede: { nombre: string } | null;
    grupo: { codigo: string } | null;
  }[];
};

const esEstado = (v: string): v is EstadoInscripcion =>
  (ESTADOS_INSCRIPCION as readonly string[]).includes(v);

/** Convierte una fila de la base en la persona que ve quien busca (inscripciones más recientes primero). */
export function aPersona(fila: FilaPersona): PersonaEncontrada {
  const inscripciones: InscripcionResumen[] = fila.inscripciones
    .map((i) => ({
      programa: i.cohorte?.programa?.nombre ?? "",
      anio: i.cohorte?.anio ?? 0,
      ciudad: i.sede?.nombre ?? "",
      grupo: i.grupo?.codigo ?? null,
      estado: esEstado(i.estado) ? i.estado : "seleccionado",
    }))
    .sort((a, b) => b.anio - a.anio || a.programa.localeCompare(b.programa, "es"));
  const pais = fila.tipo?.pais?.codigo;
  return {
    id: fila.id,
    nombres: fila.nombres,
    apellidos: fila.apellidos,
    tipoDocumentoId: fila.tipo_documento_id,
    tipoDocumento: fila.tipo ? `${fila.tipo.nombre}${pais ? ` (${pais})` : ""}` : "",
    numeroDocumento: fila.numero_documento,
    correo: fila.correo,
    celular: fila.celular,
    celularAlterno: fila.celular_alterno,
    inscripciones,
  };
}

type FilaTipo = {
  id: string;
  codigo: string;
  nombre: string;
  formato: string;
  minimo: number;
  maximo: number;
  pais: { codigo: string } | null;
};

const FORMATOS: readonly FormatoDocumento[] = ["numerico", "alfanumerico", "cedula_pa"];
const esFormato = (v: string): v is FormatoDocumento => (FORMATOS as readonly string[]).includes(v);

/** Errores de corregir_documento: posible duplicado, sin permiso o no existe, y datos que la base rechaza. */
export function traducirErrorCorreccion(
  codigo: string | undefined,
): ResultadoCorreccionRepositorio {
  const motivos: Record<string, Exclude<ResultadoCorreccionRepositorio, { ok: true }>["motivo"]> = {
    "23505": "duplicado",
    P0002: "no_encontrado",
    "42501": "no_encontrado",
    "22023": "invalido",
    "23514": "invalido",
    "54000": "limite",
  };
  return { ok: false, motivo: (codigo && motivos[codigo]) || "servicio" };
}

export class RepositorioPersonasSupabase implements RepositorioPersonas {
  constructor(private readonly supabase: ClienteSupabase) {}

  async buscar(criterios: CriteriosBusqueda): Promise<PersonaEncontrada[]> {
    const { data, error } = await this.supabase
      .rpc("buscar_personas", {
        ...(criterios.documento ? { p_documento: criterios.documento } : {}),
        ...(criterios.correo ? { p_correo: criterios.correo } : {}),
        ...(criterios.celulares.length > 0 ? { p_celulares: criterios.celulares } : {}),
      })
      .select(COLUMNAS)
      .overrideTypes<FilaPersona[], { merge: false }>();
    if (error) throw new Error(`[personas] No se pudo buscar: ${error.message}`);
    return (data ?? []).map(aPersona);
  }

  async obtener(id: string): Promise<PersonaEncontrada | null> {
    const { data, error } = await this.supabase
      .from("personas")
      .select(COLUMNAS)
      .eq("id", id)
      .overrideTypes<FilaPersona[], { merge: false }>();
    if (error) throw new Error(`[personas] No se pudo leer la persona: ${error.message}`);
    const fila = data?.[0];
    return fila ? aPersona(fila) : null;
  }

  async tiposDocumento(): Promise<TipoDocumentoDisponible[]> {
    const { data, error } = await this.supabase
      .from("tipos_documento")
      .select("id, codigo, nombre, formato, minimo, maximo, pais:paises(codigo)")
      .eq("activo", true)
      .overrideTypes<FilaTipo[], { merge: false }>();
    if (error)
      throw new Error(`[personas] No se pudieron leer los tipos de documento: ${error.message}`);
    return (data ?? [])
      .flatMap((t) =>
        t.pais && esFormato(t.formato)
          ? [
              {
                id: t.id,
                codigo: t.codigo,
                nombre: t.nombre,
                formato: t.formato,
                minimo: t.minimo,
                maximo: t.maximo,
                pais: t.pais.codigo,
              },
            ]
          : [],
      )
      .sort((a, b) => a.pais.localeCompare(b.pais) || a.nombre.localeCompare(b.nombre, "es"));
  }

  async corregirDocumento(c: {
    personaId: string;
    tipoDocumentoId: string;
    numero: string;
    motivo: string;
  }): Promise<ResultadoCorreccionRepositorio> {
    const { data, error } = await this.supabase.rpc("corregir_documento", {
      p_persona_id: c.personaId,
      p_tipo_documento_id: c.tipoDocumentoId,
      p_numero_documento: c.numero,
      p_motivo: c.motivo,
    });
    if (error) return traducirErrorCorreccion(error.code);
    // El posible duplicado no es un error: la base lo devuelve para dejar registrado el intento.
    return data === "posible_duplicado" ? { ok: false, motivo: "duplicado" } : { ok: true };
  }
}
