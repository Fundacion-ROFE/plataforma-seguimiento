import { NextResponse, type NextRequest } from "next/server";

import { acceso, datosEnlaceDesdeUrl } from "@/modules/acceso";
import { entornoPublico } from "@/shared/config/entorno";

// Destino del enlace de ingreso enviado por correo: canjea el enlace por una sesión y lleva a "/",
// que redirige a la vista inicial. Nunca redirige a una URL que venga en el enlace, y la base de la
// redirección es NEXT_PUBLIC_APP_URL (no la cabecera Host). Sin caché: la respuesta lleva cookies de sesión.
export async function GET(peticion: NextRequest) {
  const { ok } = await acceso.confirmarEnlace(datosEnlaceDesdeUrl(peticion.nextUrl.searchParams));
  const destino = ok ? "/" : "/ingresar?error=enlace";
  const respuesta = NextResponse.redirect(new URL(destino, entornoPublico().NEXT_PUBLIC_APP_URL));
  respuesta.headers.set("Cache-Control", "no-store");
  return respuesta;
}
