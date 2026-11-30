import "server-only";

import { crearClienteAdmin } from "@/shared/supabase/admin";
import { crearClienteServidor } from "@/shared/supabase/servidor";

import { iniciarSesionConClave, iniciarSesionConEnlace } from "../application/iniciar-sesion";
import type { DatosEnlace } from "../application/puertos";
import { cerrarSesion, confirmarEnlace, obtenerSesionActual } from "../application/sesion-actual";
import { LimitadorIntentosSupabase } from "./limitador-intentos-supabase";
import { ProveedorAutenticacionSupabase } from "./proveedor-autenticacion-supabase";
import { RegistroSeguridadConsola } from "./registro-seguridad-consola";
import { RepositorioAccesoSupabase } from "./repositorio-acceso-supabase";

// Casos de uso ya conectados a Supabase, para Server Components, Server Actions y Route Handlers.
// Cada llamada crea su propio cliente (nunca se comparte entre peticiones).

async function dependencias() {
  const supabase = await crearClienteServidor();
  return {
    proveedor: new ProveedorAutenticacionSupabase(supabase),
    repositorio: new RepositorioAccesoSupabase(supabase),
  };
}

/** Ingreso: proveedor con la sesión del usuario y límite de intentos con el cliente del servidor. */
async function dependenciasIngreso() {
  const { proveedor } = await dependencias();
  return {
    proveedor,
    limitador: new LimitadorIntentosSupabase(crearClienteAdmin()),
    registro: new RegistroSeguridadConsola(),
  };
}

export const acceso = {
  async sesionActual() {
    const { proveedor, repositorio } = await dependencias();
    return obtenerSesionActual(proveedor, repositorio);
  },
  // `ip`: IP del cliente para el límite (src/shared/http/ip-cliente.ts, ipParaLimite), o null.
  async ingresarConEnlace(entrada: unknown, urlRetorno: string, ip: string | null) {
    return iniciarSesionConEnlace(await dependenciasIngreso(), entrada, urlRetorno, ip);
  },
  async ingresarConClave(entrada: unknown, ip: string | null) {
    return iniciarSesionConClave(await dependenciasIngreso(), entrada, ip);
  },
  async confirmarEnlace(datos: DatosEnlace | null, ip: string | null) {
    return confirmarEnlace(await dependenciasIngreso(), datos, ip);
  },
  async cerrarSesion() {
    await cerrarSesion((await dependencias()).proveedor);
  },
};
