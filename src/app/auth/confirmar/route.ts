import { NextResponse, type NextRequest } from "next/server";

import { acceso, datosEnlaceDesdeUrl } from "@/modules/acceso";
import { entornoPublico } from "@/shared/config/entorno";
import { configuracionIp } from "@/shared/config/entorno-servidor";
import { ipParaLimite } from "@/shared/http/ip-cliente";

// Destino del enlace de ingreso enviado por correo: canjea el enlace por una sesión y lleva a "/",
// que redirige a la vista inicial. Antes aplica el límite por IP (cada canje gasta una verificación de
// Supabase Auth). Nunca redirige a una URL que venga en el enlace, y la base de la redirección es
// NEXT_PUBLIC_APP_URL (no la cabecera Host). Sin caché: la respuesta lleva cookies de sesión.
const DESTINO_ERROR = {
  enlace: "/ingresar?error=enlace",
  limite: "/ingresar?error=limite",
  servicio: "/ingresar?error=servicio",
} as const;

export async function GET(peticion: NextRequest) {
  const resultado = await acceso.confirmarEnlace(
    datosEnlaceDesdeUrl(peticion.nextUrl.searchParams),
    ipParaLimite(peticion.headers, configuracionIp()),
  );
  const destino = resultado.ok ? "/" : DESTINO_ERROR[resultado.motivo];
  const respuesta = NextResponse.redirect(new URL(destino, entornoPublico().NEXT_PUBLIC_APP_URL));
  respuesta.headers.set("Cache-Control", "no-store");
  return respuesta;
}
