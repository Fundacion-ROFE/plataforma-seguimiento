import type { Metadata } from "next";
import Link from "next/link";

import { CatalogosEstructura, estructura } from "@/modules/estructura";

import { exigirVistaDe } from "../../sesion";
import { crearAliado, crearPrograma, crearSede } from "../acciones";

export const metadata: Metadata = {
  title: "Programas, sedes y aliados · Plataforma de Seguimiento",
};

// Catálogos globales de la estructura: solo el superadministrador (RLS lo exige también al escribir).
export default async function PaginaCatalogos() {
  await exigirVistaDe("superadministrador");
  const datos = await estructura.catalogos();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
      <Link href="/estructura" className="underline">
        ← Volver a estructura
      </Link>
      <h1 className="text-2xl font-semibold">Programas, sedes y aliados</h1>
      <CatalogosEstructura datos={datos} acciones={{ crearPrograma, crearSede, crearAliado }} />
    </main>
  );
}
