import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { resolverVistaInicial, VISTA_SIN_ACCESO } from "@/modules/acceso";

import { sesionRequerida } from "../sesion";

export const metadata: Metadata = { title: "Sin acceso · Plataforma de Seguimiento" };

// Cuenta sin roles vigentes (criterio 1 de HU-01: no ve datos). Si ya tiene un rol, va a su vista.
export default async function PaginaSinAcceso() {
  const sesion = await sesionRequerida();
  const vista = resolverVistaInicial(sesion);
  if (vista !== VISTA_SIN_ACCESO) redirect(vista);
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-4 py-10">
      <h1 className="text-2xl font-semibold">Tu cuenta aún no tiene acceso</h1>
      <p>
        Entraste correctamente, pero tu cuenta no tiene un rol asignado en la plataforma o está
        desactivada. Pide a la coordinación del programa que te asigne un rol.
      </p>
    </main>
  );
}
