import type { Metadata } from "next";

import { VistaProvisional } from "@/modules/acceso";

import { exigirVistaDe } from "../sesion";

export const metadata: Metadata = { title: "Indicadores clave · Plataforma de Seguimiento" };

// Vista inicial de: dirección (consulta).
export default async function Pagina() {
  await exigirVistaDe("consulta");
  return (
    <VistaProvisional
      titulo="Indicadores clave"
      descripcion="Activos, retirados, avance, asistencia y comparación por año."
    />
  );
}
