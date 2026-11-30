import type { Metadata } from "next";

import { VistaProvisional } from "@/modules/acceso";

import { exigirVistaDe } from "../sesion";

export const metadata: Metadata = { title: "Resumen de tus sedes · Plataforma de Seguimiento" };

// Vista inicial de: coordinación.
export default async function Pagina() {
  await exigirVistaDe("coordinador");
  return (
    <VistaProvisional
      titulo="Resumen de tus sedes"
      descripcion="Sesiones de hoy, casos nuevos, retiros por aprobar y novedades de tus sedes."
    />
  );
}
