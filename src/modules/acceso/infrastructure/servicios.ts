import "server-only";

import { crearClienteServidor } from "@/shared/supabase/servidor";

import { iniciarSesionConClave, iniciarSesionConEnlace } from "../application/iniciar-sesion";
import type { DatosEnlace } from "../application/puertos";
import { cerrarSesion, confirmarEnlace, obtenerSesionActual } from "../application/sesion-actual";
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
  async ingresarConEnlace(entrada: unknown, urlRetorno: string) {
    return iniciarSesionConEnlace((await dependencias()).proveedor, entrada, urlRetorno);
  },
  async ingresarConClave(entrada: unknown) {
    return iniciarSesionConClave((await dependencias()).proveedor, entrada);
  },
  async confirmarEnlace(datos: DatosEnlace | null) {
    return confirmarEnlace((await dependencias()).proveedor, datos);
  },
  async cerrarSesion() {
    await cerrarSesion((await dependencias()).proveedor);
  },
};
