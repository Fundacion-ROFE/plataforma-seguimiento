import type { Metadata } from "next";
import Link from "next/link";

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
    >
      <p className="mt-4">
        <Link href="/personas" className="font-medium underline">
          Buscar una persona
        </Link>
      </p>
    </VistaProvisional>
  );
}
