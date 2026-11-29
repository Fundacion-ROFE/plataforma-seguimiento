import type { Metadata } from "next";

import { VistaProvisional } from "@/modules/acceso";

import { exigirVistaDe } from "../sesion";

export const metadata: Metadata = { title: "Sesiones de hoy · Plataforma de Seguimiento" };

// Vista inicial de: monitor de sesión.
export default async function Pagina() {
  await exigirVistaDe("monitor_sesion");
  return (
    <VistaProvisional
      titulo="Sesiones de hoy"
      descripcion="Sesiones de hoy del programa, con su estado y quién las acompaña."
    />
  );
}
