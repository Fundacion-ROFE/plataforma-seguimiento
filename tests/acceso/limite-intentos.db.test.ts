import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, inject, it } from "vitest";

import {
  iniciarSesionConClave,
  MENSAJE_CLAVE_BLOQUEADA,
  MENSAJE_CREDENCIALES,
} from "@/modules/acceso/application/iniciar-sesion";
import { LimitadorIntentosSupabase } from "@/modules/acceso/infrastructure/limitador-intentos-supabase";
import { ProveedorAutenticacionSupabase } from "@/modules/acceso/infrastructure/proveedor-autenticacion-supabase";
import type { Database } from "@/shared/tipos/base-datos";

// Límite de intentos de punta a punta contra Supabase local: caso de uso real, límite en Postgres
// (privado.registrar_intento_ingreso) y Supabase Auth real. Cuentas e IP ficticias, únicas por corrida.

const { url, clavePublicable, claveSecreta } = inject("supabaseLocal");
const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient<Database>(url, claveSecreta, opciones);
const CLAVE = `Clave-Prueba-${crypto.randomUUID()}`;
const sufijo = crypto.randomUUID().slice(0, 8);
// IP de documentación (RFC 5737), distinta en cada corrida para no chocar con corridas anteriores.
const IP = `192.0.2.${Math.floor(Math.random() * 250) + 1}`;

function dependencias() {
  return {
    proveedor: new ProveedorAutenticacionSupabase(
      createClient<Database>(url, clavePublicable, opciones),
    ),
    limitador: new LimitadorIntentosSupabase(admin),
    registro: { registrar: () => undefined },
  };
}

async function crearCuenta(nombre: string) {
  const correo = `${nombre}.${sufijo}@db-prueba.test`;
  const { error } = await admin.auth.admin.createUser({
    email: correo,
    password: CLAVE,
    email_confirm: true,
  });
  if (error) throw error;
  return correo;
}

let bloqueado: string;
let otro: string;

beforeAll(async () => {
  bloqueado = await crearCuenta("limite");
  otro = await crearCuenta("limite-otro");
});

describe("Límite de intentos con contraseña (5 por correo cada 15 minutos)", () => {
  it("los 5 primeros intentos fallidos llegan a Auth y dan el mensaje genérico", async () => {
    for (let i = 0; i < 5; i++) {
      const resultado = await iniciarSesionConClave(
        dependencias(),
        { correo: bloqueado, clave: "Clave-Equivocada-123!" },
        IP,
      );
      expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_CREDENCIALES });
    }
  });

  it("el sexto intento se bloquea aunque la contraseña sea correcta", async () => {
    const resultado = await iniciarSesionConClave(
      dependencias(),
      { correo: bloqueado, clave: CLAVE },
      IP,
    );

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_CLAVE_BLOQUEADA });
  });

  it("un correo bloqueado no afecta a otro, ni siquiera desde la misma IP", async () => {
    const resultado = await iniciarSesionConClave(
      dependencias(),
      { correo: otro, clave: CLAVE },
      IP,
    );

    expect(resultado).toEqual({ ok: true });
  });

  it("solo el servidor puede llamar el límite: con la clave publicable se rechaza", async () => {
    const publico = createClient<Database>(url, clavePublicable, opciones);

    const { error } = await publico.rpc("registrar_intento_ingreso", {
      p_metodo: "clave",
      p_correo: otro,
      p_ip: IP,
    });

    expect(error?.code).toBe("42501");
  });
});

describe("Límite al abrir enlaces de ingreso (/auth/confirmar, 30 por IP cada 15 minutos)", () => {
  it("el enlace 31 desde la misma IP se bloquea sin llamar a Auth; otra IP sigue", async () => {
    const limitador = new LimitadorIntentosSupabase(admin);
    const ipConfirmar = `198.51.100.${Math.floor(Math.random() * 250) + 1}`;

    const permitidos = [];
    for (let i = 0; i < 30; i++)
      permitidos.push(await limitador.registrar("confirmar", null, ipConfirmar));

    expect(permitidos.every(Boolean)).toBe(true);
    expect(await limitador.registrar("confirmar", null, ipConfirmar)).toBe(false);
    expect(await limitador.registrar("confirmar", null, "203.0.113.200")).toBe(true);
  });
});
