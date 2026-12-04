import type { Metadata } from "next";
import Link from "next/link";

import { VistaProvisional } from "@/modules/acceso";

import { exigirVistaDe } from "../sesion";

export const metadata: Metadata = { title: "Estado de la cohorte · Plataforma de Seguimiento" };

// Vista inicial de: administración de programa.
export default async function Pagina() {
  await exigirVistaDe("administrador_programa");
  return (
    <VistaProvisional
      titulo="Estado de la cohorte"
      descripcion="Corte de inicio, importaciones y horarios por cerrar de tu programa."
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
