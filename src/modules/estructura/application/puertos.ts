import type { DatosNuevaCohorte } from "../domain/cohorte";
import type { Aliado, CohorteDetalle, CohorteResumen, Pais, Programa, Sede } from "../domain/tipos";

// Puerto del módulo estructura. La infraestructura lo implementa con la sesión del usuario (RLS decide
// y la auditoría sabe quién hizo cada cambio); las pruebas, en memoria.

/**
 * Resultado de una escritura. Los motivos traducen los errores de la base:
 * duplicado (único), sin_permiso (RLS), cerrada (cohorte cerrada o cambio de estado no permitido),
 * invalido (restricción o dato), no_encontrado, servicio (cualquier otro fallo).
 */
export type ResultadoEscritura =
  | { ok: true; id?: string }
  | {
      ok: false;
      motivo: "duplicado" | "sin_permiso" | "cerrada" | "invalido" | "no_encontrado" | "servicio";
      detalle?: string;
    };

export interface RepositorioEstructura {
  listarPaises(): Promise<Pais[]>;
  listarProgramas(): Promise<Programa[]>;
  listarSedes(): Promise<Sede[]>;
  listarAliados(): Promise<Aliado[]>;
  listarCohortes(): Promise<CohorteResumen[]>;
  detalleCohorte(id: string): Promise<CohorteDetalle | null>;
  /** Programas que administra el usuario (rol administrador_programa activo). */
  programasAdministrados(usuarioId: string): Promise<string[]>;

  crearPrograma(datos: { codigo: string; nombre: string }): Promise<ResultadoEscritura>;
  crearSede(datos: { paisId: string; codigo: string; nombre: string }): Promise<ResultadoEscritura>;
  crearAliado(datos: { nombre: string }): Promise<ResultadoEscritura>;
  crearCohorte(datos: DatosNuevaCohorte): Promise<ResultadoEscritura>;
  cambiarEstadoCohorte(id: string, estado: "en_curso" | "cerrada"): Promise<ResultadoEscritura>;
  reabrirCohorte(id: string, motivo: string): Promise<ResultadoEscritura>;
  agregarSede(cohorteId: string, sedeId: string): Promise<ResultadoEscritura>;
  crearGrupo(datos: {
    cohorteId: string;
    sedeId: string;
    codigo: string;
  }): Promise<ResultadoEscritura>;
}
