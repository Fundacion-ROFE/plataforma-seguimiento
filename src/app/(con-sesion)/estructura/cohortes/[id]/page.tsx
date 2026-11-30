import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DetalleCohorte, estructura } from "@/modules/estructura";

import { exigirAdministracionDeEstructura } from "../../../sesion";
import { agregarSede, cambiarEstado, crearGrupo, reabrir } from "../../acciones";

export const metadata: Metadata = { title: "Cohorte · Plataforma de Seguimiento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaCohorte({ params }: { params: Promise<{ id: string }> }) {
  const { quien } = await exigirAdministracionDeEstructura();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const vista = await estructura.cohorte(quien, id);
  if (!vista) notFound();
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
      <Link href="/estructura" className="underline">
        ← Volver a estructura
      </Link>
      <h1 className="text-2xl font-semibold">Cohorte</h1>
      <DetalleCohorte
        vista={vista}
        acciones={{ agregarSede, crearGrupo, cambiarEstado, reabrir }}
      />
    </main>
  );
}
