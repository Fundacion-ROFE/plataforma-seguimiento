import "server-only";

import { crearClienteAdmin } from "@/shared/supabase/admin";
import { crearClienteServidor } from "@/shared/supabase/servidor";

import { iniciarSesionConClave, iniciarSesionConEnlace } from "../application/iniciar-sesion";
import type { DatosEnlace } from "../application/puertos";
import {
  panelUsuarios,
  quienAdministraUsuarios,
  vistaUsuario,
} from "../application/consultar-usuarios";
import {
  asignarRol,
  crearUsuario,
  desactivarUsuario,
  reactivarUsuario,
  retirarRol,
} from "../application/gestionar-usuarios";
import { cerrarSesion, confirmarEnlace, obtenerSesionActual } from "../application/sesion-actual";
import type { QuienAdministraUsuarios } from "../domain/asignacion";
import type { Rol } from "../domain/rol";
import { LimitadorIntentosSupabase } from "./limitador-intentos-supabase";
import { ProveedorCuentasSupabase } from "./proveedor-cuentas-supabase";
import { ProveedorAutenticacionSupabase } from "./proveedor-autenticacion-supabase";
import { RegistroSeguridadConsola } from "./registro-seguridad-consola";
import { RepositorioAccesoSupabase } from "./repositorio-acceso-supabase";
import { RepositorioUsuariosSupabase } from "./repositorio-usuarios-supabase";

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

/** Usuarios y roles: repositorio con la sesión de quien administra; cuentas de Auth con la clave secreta. */
async function dependenciasUsuarios() {
  return {
    repo: new RepositorioUsuariosSupabase(await crearClienteServidor()),
    cuentas: new ProveedorCuentasSupabase(crearClienteAdmin()),
    registro: new RegistroSeguridadConsola(),
  };
}

async function repoUsuarios() {
  return new RepositorioUsuariosSupabase(await crearClienteServidor());
}

export const usuarios = {
  quienAdministra: async (sesion: { usuarioId: string; roles: readonly Rol[] }) =>
    quienAdministraUsuarios(await repoUsuarios(), sesion),
  panel: async (quien: QuienAdministraUsuarios) => panelUsuarios(await repoUsuarios(), quien),
  usuario: async (quien: QuienAdministraUsuarios, id: string) =>
    vistaUsuario(await repoUsuarios(), quien, id),

  crear: async (quien: QuienAdministraUsuarios, entrada: unknown) =>
    crearUsuario(await dependenciasUsuarios(), quien, entrada),
  asignarRol: async (quien: QuienAdministraUsuarios, entrada: unknown) =>
    asignarRol(await repoUsuarios(), quien, entrada),
  retirarRol: async (entrada: unknown) => retirarRol(await repoUsuarios(), entrada),
  desactivar: async (quien: QuienAdministraUsuarios, entrada: unknown) =>
    desactivarUsuario(await dependenciasUsuarios(), quien, entrada),
  reactivar: async (quien: QuienAdministraUsuarios, entrada: unknown) =>
    reactivarUsuario(await dependenciasUsuarios(), quien, entrada),
};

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
