import type { EstadoCohorte } from "./cohorte";

// Vistas de lectura de la estructura que usan los casos de uso y las pantallas.

export type Pais = { id: string; codigo: string; nombre: string };
export type Programa = { id: string; codigo: string; nombre: string; activo: boolean };
export type Sede = { id: string; codigo: string; nombre: string; pais: string; activo: boolean };
export type Aliado = { id: string; nombre: string; activo: boolean };

export type CohorteResumen = {
  id: string;
  programaId: string;
  programa: string;
  anio: number;
  estado: EstadoCohorte;
  fechaInicio: string;
  fechaFin: string;
  sedes: number;
  grupos: number;
};

export type Grupo = { id: string; codigo: string; sedeId: string; activo: boolean };

export type CohorteDetalle = CohorteResumen & {
  fechaCorteInicio: string | null;
  sedesDeLaCohorte: Sede[];
  listaGrupos: Grupo[];
};
