import { type NextRequest } from "next/server";

import { inicioPorRol, rolesDesdeClaim } from "@/modules/acceso";
import { entornoPublico } from "@/shared/config/entorno";
import { nuevoNonce, politicaCSP } from "@/shared/seguridad/csp";
import { actualizarSesion, redirigirConSesion } from "@/shared/supabase/proxy";

// Proxy de Next 16 (antes "middleware"), en cada página:
// 1. CSP con un nonce nuevo por petición (Next lo aplica a sus scripts).
// 2. Renueva la sesión de Supabase.
// 3. Sin sesión, solo deja ver las rutas públicas; con sesión, orienta "/" a la vista inicial según el
//    claim roles_app del token. Esto solo orienta: cada página vuelve a comprobar la sesión y los roles
//    en la base (los permisos reales los aplica RLS). "/ingresar" no se redirige con el token: si la
//    sesión se cerró en Auth pero el token no ha vencido, la página lo detecta y no hay bucle.
// Las redirecciones usan NEXT_PUBLIC_APP_URL como base, nunca la cabecera Host.

const RUTAS_PUBLICAS = ["/ingresar", "/auth/confirmar"];

const esPublica = (ruta: string) =>
  RUTAS_PUBLICAS.some((publica) => ruta === publica || ruta.startsWith(`${publica}/`));

export async function proxy(peticion: NextRequest) {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_APP_URL } = entornoPublico();
  const nonce = nuevoNonce();
  const csp = politicaCSP(nonce, NEXT_PUBLIC_SUPABASE_URL, process.env.NODE_ENV === "development");

  // Lo que mande el navegador en estas cabeceras se reemplaza siempre.
  const cabeceras = new Headers(peticion.headers);
  cabeceras.set("x-nonce", nonce);
  cabeceras.set("Content-Security-Policy", csp);

  const { respuesta, claims } = await actualizarSesion(peticion, cabeceras);
  const ruta = peticion.nextUrl.pathname;

  let final = respuesta;
  if (!claims && !esPublica(ruta)) {
    final = redirigirConSesion(new URL("/ingresar", NEXT_PUBLIC_APP_URL), respuesta);
  } else if (claims && ruta === "/") {
    const vista = inicioPorRol(rolesDesdeClaim(claims.roles_app));
    final = redirigirConSesion(new URL(vista, NEXT_PUBLIC_APP_URL), respuesta);
  }

  final.headers.set("Content-Security-Policy", csp);
  return final;
}

export const config = {
  matcher: [
    {
      // Páginas: no los archivos estáticos ni las imágenes optimizadas.
      source:
        "/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|.*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|txt|xml|webmanifest|css|js|map|woff2?)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
