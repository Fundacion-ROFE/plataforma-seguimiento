import type { Metadata } from "next";

import { BuscadorPersonas } from "@/modules/personas";

import { exigirBusquedaDePersonas, puedeCorregirDocumentos } from "../sesion";
import { buscarPersonas } from "./acciones";

export const metadata: Metadata = { title: "Buscar una persona · Plataforma de Seguimiento" };

// Búsqueda por documento, correo o celular (HU-05). Pantalla mínima hasta la tabla de seguimiento
// (pantalla 3 de los prototipos), que tendrá el mismo buscador.
export default async function PaginaPersonas() {
  const sesion = await exigirBusquedaDePersonas();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Buscar una persona</h1>
      <p className="text-marca-azul/80">
        Encuentra a alguien por su documento, correo o celular, entre las personas inscritas en tu
        programa o en tus ciudades.
      </p>
      <BuscadorPersonas
        accion={buscarPersonas}
        puedeCorregir={puedeCorregirDocumentos(sesion.roles)}
      />
    </main>
  );
}
