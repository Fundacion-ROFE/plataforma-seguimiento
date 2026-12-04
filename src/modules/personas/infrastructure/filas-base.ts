import type { Json } from "@/shared/tipos/base-datos";

import type { FilaNormalizada } from "../domain/importacion";

// Filas de la importación con los nombres de columna que esperan verificar_importacion e
// importar_participantes (jsonb_to_recordset). Sin "server-only": también la usa el script de carga del
// 2026 (scripts/importar-2026.ts), que corre fuera de Next contra Supabase local.

/** Filas con los nombres de columna de la base (jsonb_to_recordset). */
export function aFilasBase(filas: readonly FilaNormalizada[]): Json {
  return filas.map((f) => ({
    fila: f.fila,
    tipo_documento_id: f.tipoDocumentoId,
    numero_documento: f.numeroDocumento,
    nombres: f.nombres,
    apellidos: f.apellidos,
    correo: f.correo,
    celular: f.celular,
    celular_alterno: f.celularAlterno,
    fecha_nacimiento: f.fechaNacimiento,
    genero: f.genero,
    situacion_escolar: f.situacionEscolar,
    grado: f.grado,
    institucion: f.institucion,
    sede_id: f.sedeId,
    grupo_id: f.grupoId,
    aliado_id: f.aliadoId,
    ruta: f.ruta,
    monitor_sede_id: f.monitorSedeId,
  }));
}
