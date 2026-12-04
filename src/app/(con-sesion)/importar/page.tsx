import type { Metadata } from "next";

import { ImportadorParticipantes, importacionParticipantes } from "@/modules/personas";

import { exigirImportacionDeParticipantes } from "../sesion";
import { confirmarImportacion, descargarVistaPrevia, previsualizarImportacion } from "./acciones";

export const metadata: Metadata = { title: "Importar participantes · Plataforma de Seguimiento" };

// Importación del Excel de participantes con vista previa (HU-04). Pantalla mínima hasta la tanda de
// diseño de la pantalla 18 (importar y exportar).
export default async function PaginaImportar() {
  await exigirImportacionDeParticipantes();
  const cohortes = await importacionParticipantes.cohortes();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Importar participantes</h1>
      <p className="text-marca-azul/80">
        Carga una cohorte completa desde el Excel. Primero revisas la vista previa con las filas
        válidas, duplicadas y con error; nada se guarda hasta que confirmes.
      </p>
      <ImportadorParticipantes
        cohortes={cohortes}
        acciones={{
          previsualizar: previsualizarImportacion,
          confirmar: confirmarImportacion,
          descargar: descargarVistaPrevia,
        }}
      />
    </main>
  );
}
