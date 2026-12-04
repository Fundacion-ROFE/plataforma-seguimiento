import "server-only";

import type { ClienteSupabase } from "@/shared/supabase/servidor";

import type { CriteriosBusqueda } from "../domain/busqueda";
import {
  ESTADOS_INSCRIPCION,
  type EstadoInscripcion,
  type InscripcionResumen,
  type PersonaEncontrada,
} from "../domain/persona";
import type { RepositorioPersonas } from "../application/puertos";

// Personas con la sesión de quien busca. La función buscar_personas es security invoker: RLS decide a
// quién devuelve, y las inscripciones incrustadas también pasan por RLS (solo las de su alcance).

const COLUMNAS = `id, nombres, apellidos, numero_documento, correo, celular, celular_alterno,
  tipo:tipos_documento!personas_tipo_documento_id_fkey(nombre, pais:paises(codigo)),
  inscripciones(estado,
    cohorte:cohortes!inscripciones_cohorte_id_fkey(anio, programa:programas(nombre)),
    sede:sedes!inscripciones_sede_id_fkey(nombre),
    grupo:grupos!inscripciones_grupo_de_la_sede(codigo))`;

export type FilaPersona = {
  id: string;
  nombres: string;
  apellidos: string;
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
    tipoDocumento: fila.tipo ? `${fila.tipo.nombre}${pais ? ` (${pais})` : ""}` : "",
    numeroDocumento: fila.numero_documento,
    correo: fila.correo,
    celular: fila.celular,
    celularAlterno: fila.celular_alterno,
    inscripciones,
  };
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
}
