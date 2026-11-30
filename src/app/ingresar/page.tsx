import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { acceso, FormularioIngreso, resolverVistaInicial } from "@/modules/acceso";

import { ingresarConClave, ingresarConEnlace } from "./acciones";

export const metadata: Metadata = { title: "Ingresar · Plataforma de Seguimiento" };

const ERRORES = new Map<string, string>([
  ["enlace", "El enlace no es válido o ya venció. Pide uno nuevo."],
  ["limite", "Hubo demasiados intentos de ingreso. Intenta de nuevo en unos minutos."],
  ["servicio", "No pudimos conectarnos en este momento. Intenta de nuevo en unos minutos."],
]);

export default async function PaginaIngresar({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Con una sesión válida (verificada en Auth, no solo el token), va directo a su vista.
  const sesion = await acceso.sesionActual();
  if (sesion) redirect(resolverVistaInicial(sesion));
  const { error } = await searchParams;
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Plataforma de Seguimiento</h1>
        <p className="text-marca-azul/80">Fundación ROFÉ · Jóvenes creaTIvos</p>
      </div>
      <FormularioIngreso
        accionEnlace={ingresarConEnlace}
        accionClave={ingresarConClave}
        errorInicial={typeof error === "string" ? ERRORES.get(error) : undefined}
      />
    </main>
  );
}
