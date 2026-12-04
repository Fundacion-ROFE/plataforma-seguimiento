import type { Metadata } from "next";
import Link from "next/link";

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
    >
      <p className="mt-4">
        <Link href="/estructura" className="font-medium underline">
          Estructura: cohortes, sedes y grupos
        </Link>
      </p>
      <p className="mt-2">
        <Link href="/usuarios" className="font-medium underline">
          Usuarios y roles
        </Link>
      </p>
      <p className="mt-2">
        <Link href="/personas" className="font-medium underline">
          Buscar una persona
        </Link>
      </p>
      <p className="mt-2">
        <Link href="/importar" className="font-medium underline">
          Importar participantes
        </Link>
      </p>
    </VistaProvisional>
  );
}
