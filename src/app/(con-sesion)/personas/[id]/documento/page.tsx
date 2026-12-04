import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CorreccionDocumento, personas } from "@/modules/personas";

import { exigirCorreccionDeDocumentos } from "../../../sesion";
import { corregirDocumento } from "../../acciones";

export const metadata: Metadata = {
  title: "Corregir el documento · Plataforma de Seguimiento",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Corrección del documento de una persona (HU-06). Pantalla mínima hasta la ficha del participante
// (pantalla 8 de los prototipos). Solo orquesta: la base decide a quién puede corregir cada rol.
export default async function PaginaCorreccionDocumento({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigirCorreccionDeDocumentos();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const datos = await personas.datosParaCorregir(id);
  if (!datos) notFound();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
      <Link href="/personas" className="underline">
        ← Volver a buscar una persona
      </Link>
      <h1 className="text-2xl font-semibold">Corregir el documento</h1>
      <CorreccionDocumento datos={datos} accion={corregirDocumento} />
    </main>
  );
}
