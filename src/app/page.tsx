import { redirect } from "next/navigation";

import { acceso, resolverVistaInicial } from "@/modules/acceso";

// "/" no tiene contenido: lleva a cada quien a su vista inicial según sus roles en la base.
// (El proxy suele resolverlo antes con el token; esta es la comprobación definitiva.)
export default async function Inicio() {
  const sesion = await acceso.sesionActual();
  redirect(sesion ? resolverVistaInicial(sesion) : "/ingresar");
}
