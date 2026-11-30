import type { Metadata } from "next";
import Link from "next/link";

import { estructura, PanelCohortes } from "@/modules/estructura";

import { exigirAdministracionDeEstructura } from "../sesion";
import { crearCohorte } from "./acciones";

export const metadata: Metadata = { title: "Estructura · Plataforma de Seguimiento" };

// Cohortes que administra quien entra (superadministrador: todas; administrador de programa: las de
// sus programas) y formulario para crear una nueva. Pantalla mínima de HU-03.
export default async function PaginaEstructura() {
  const { quien } = await exigirAdministracionDeEstructura();
  const panel = await estructura.panel(quien);
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-semibold">Estructura</h1>
        {quien.esSuperadministrador && (
          <Link href="/estructura/catalogos" className="underline">
            Programas, sedes y aliados
          </Link>
        )}
      </div>
      <PanelCohortes
        panel={panel}
        accionCrear={crearCohorte}
        rutaCohorte={(id) => `/estructura/cohortes/${id}`}
      />
    </main>
  );
}
