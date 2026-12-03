import type { Metadata } from "next";

import { PanelUsuariosVista, usuarios } from "@/modules/acceso";

import { exigirAdministracionDeUsuarios } from "../sesion";
import { crearUsuario } from "./acciones";

export const metadata: Metadata = { title: "Usuarios · Plataforma de Seguimiento" };

// Usuarios que ve quien administra (superadministrador: todos; administrador de programa: los de sus
// programas y las cuentas sin rol) y alta de cuentas. Pantalla mínima de HU-02.
export default async function PaginaUsuarios() {
  const { quien } = await exigirAdministracionDeUsuarios();
  const panel = await usuarios.panel(quien);
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-semibold">Usuarios y roles</h1>
      <PanelUsuariosVista
        panel={panel}
        accionCrear={crearUsuario}
        rutaUsuario={(id) => `/usuarios/${id}`}
      />
    </main>
  );
}
