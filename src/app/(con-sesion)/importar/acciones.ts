"use server";

import {
  importacionParticipantes,
  type ArchivoSubido,
  type ResultadoConfirmacion,
  type ResultadoVistaPrevia,
} from "@/modules/personas";

import { exigirImportacionDeParticipantes } from "../sesion";

// Server Actions de la importación de participantes (HU-04). Solo orquestan: exigen el rol y pasan el
// archivo al caso de uso; la base decide en qué cohortes puede importar cada sesión. El contenido del
// Excel nunca se registra.

function archivoDe(datos: FormData): ArchivoSubido | null {
  const archivo = datos.get("archivo");
  if (!(archivo instanceof File)) return null;
  return { nombre: archivo.name, tamano: archivo.size, bytes: () => archivo.arrayBuffer() };
}

export async function previsualizarImportacion(datos: FormData): Promise<ResultadoVistaPrevia> {
  const { quien } = await exigirImportacionDeParticipantes();
  return importacionParticipantes.previsualizar(quien, {
    cohorteId: datos.get("cohorteId"),
    archivo: archivoDe(datos),
  });
}

export async function confirmarImportacion(datos: FormData): Promise<ResultadoConfirmacion> {
  const { quien } = await exigirImportacionDeParticipantes();
  return importacionParticipantes.confirmar(quien, {
    cohorteId: datos.get("cohorteId"),
    archivo: archivoDe(datos),
    huella: datos.get("huella"),
  });
}

export async function descargarVistaPrevia(
  datos: FormData,
): Promise<{ ok: true; nombre: string; base64: string } | { ok: false; mensaje: string }> {
  const { quien } = await exigirImportacionDeParticipantes();
  const r = await importacionParticipantes.descargar(quien, {
    cohorteId: datos.get("cohorteId"),
    archivo: archivoDe(datos),
  });
  return r.ok ? { ok: true, nombre: r.nombre, base64: Buffer.from(r.bytes).toString("base64") } : r;
}
