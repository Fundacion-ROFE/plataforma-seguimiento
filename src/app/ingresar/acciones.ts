"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { acceso, resolverVistaInicial, type ResultadoIngreso } from "@/modules/acceso";
import { entornoPublico } from "@/shared/config/entorno";
import { configuracionIp } from "@/shared/config/entorno-servidor";
import { ipParaLimite } from "@/shared/http/ip-cliente";

// Server Actions del formulario de ingreso. Solo orquestan: validan y deciden en el módulo acceso.
// La URL de retorno sale de la configuración, nunca de la cabecera Host (evita inyección de host).
// La IP del cliente sale solo de la cabecera de confianza configurada (IP_CABECERA_CLIENTE).

async function ipDeLaPeticion(): Promise<string | null> {
  return ipParaLimite(await headers(), configuracionIp());
}

export async function ingresarConEnlace(
  _anterior: ResultadoIngreso | null,
  datos: FormData,
): Promise<ResultadoIngreso> {
  const urlRetorno = new URL("/auth/confirmar", entornoPublico().NEXT_PUBLIC_APP_URL).toString();
  return acceso.ingresarConEnlace(
    { correo: datos.get("correo") },
    urlRetorno,
    await ipDeLaPeticion(),
  );
}

export async function ingresarConClave(
  _anterior: ResultadoIngreso | null,
  datos: FormData,
): Promise<ResultadoIngreso> {
  const resultado = await acceso.ingresarConClave(
    { correo: datos.get("correo"), clave: datos.get("clave") },
    await ipDeLaPeticion(),
  );
  if (!resultado.ok) return resultado;
  // Con la sesión recién creada, va directo a la vista de sus roles según la base.
  const sesion = await acceso.sesionActual();
  redirect(sesion ? resolverVistaInicial(sesion) : "/ingresar");
}
