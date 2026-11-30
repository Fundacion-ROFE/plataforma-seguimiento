"use server";

import { redirect } from "next/navigation";

import { acceso } from "@/modules/acceso";

export async function cerrarSesion(): Promise<void> {
  await acceso.cerrarSesion();
  redirect("/ingresar");
}
