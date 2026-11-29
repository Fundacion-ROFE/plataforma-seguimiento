import type { Metadata } from "next";

import { VistaProvisional } from "@/modules/acceso";

import { exigirVistaDe } from "../sesion";

export const metadata: Metadata = { title: "Pendientes de hoy · Plataforma de Seguimiento" };

// Vista inicial de: monitor de sede.
export default async function Pagina() {
  await exigirVistaDe("monitor_sede");
  return (
    <VistaProvisional
      titulo="Pendientes de hoy"
      descripcion="Ausentes por comentar, evidencias, casos y novedades asignadas."
    />
  );
}
