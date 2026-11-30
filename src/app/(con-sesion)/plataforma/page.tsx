import type { Metadata } from "next";

import { VistaProvisional } from "@/modules/acceso";

import { exigirVistaDe } from "../sesion";

export const metadata: Metadata = { title: "Salud de la plataforma · Plataforma de Seguimiento" };

// Vista inicial de: superadministración.
export default async function Pagina() {
  await exigirVistaDe("superadministrador");
  return (
    <VistaProvisional
      titulo="Salud de la plataforma"
      descripcion="Sincronizaciones, errores e integraciones de toda la plataforma."
    />
  );
}
