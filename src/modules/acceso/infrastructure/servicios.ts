import "server-only";

import { crearClienteAdmin } from "@/shared/supabase/admin";
import { crearClienteServidor } from "@/shared/supabase/servidor";

import { iniciarSesionConClave, iniciarSesionConEnlace } from "../application/iniciar-sesion";
import type { DatosEnlace } from "../application/puertos";
import { cerrarSesion, confirmarEnlace, obtenerSesionActual } from "../application/sesion-actual";
import { LimitadorIntentosSupabase } from "./limitador-intentos-supabase";
import { ProveedorAutenticacionSupabase } from "./proveedor-autenticacion-supabase";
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

export const acceso = {
  async sesionActual() {
    const { proveedor, repositorio } = await dependencias();
    return obtenerSesionActual(proveedor, repositorio);
  },
  /** `ip`: IP del cliente leída por el servidor (src/shared/http/ip-cliente.ts), o null. */
  async ingresarConEnlace(entrada: unknown, urlRetorno: string, ip: string | null) {
    const { proveedor } = await dependencias();
    const limitador = new LimitadorIntentosSupabase(crearClienteAdmin());
    return iniciarSesionConEnlace({ proveedor, limitador }, entrada, urlRetorno, ip);
  },
  async ingresarConClave(entrada: unknown, ip: string | null) {
    const { proveedor } = await dependencias();
    const limitador = new LimitadorIntentosSupabase(crearClienteAdmin());
    return iniciarSesionConClave({ proveedor, limitador }, entrada, ip);
  },
  async confirmarEnlace(datos: DatosEnlace | null) {
    return confirmarEnlace((await dependencias()).proveedor, datos);
  },
  async cerrarSesion() {
    await cerrarSesion((await dependencias()).proveedor);
  },
};
