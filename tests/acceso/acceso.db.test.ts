import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, inject, it } from "vitest";

import { inicioPorRol, rolesDesdeClaim, type Rol } from "@/modules/acceso";
import type { Database } from "@/shared/tipos/base-datos";

import { alcanceDe, prepararAlcance, type AlcancePrueba } from "../soporte/alcance-prueba";

// HU-01 contra Supabase local real: Auth, Auth Hook y RLS con la clave publicable, como el navegador.
// Crea sus propias cuentas ficticias (@db-prueba.test); la clave secreta solo prepara los datos.

const { url, clavePublicable, claveSecreta, urlBase } = inject("supabaseLocal");
const CLAVE = `Clave-Prueba-${crypto.randomUUID()}`;
const sufijo = crypto.randomUUID().slice(0, 8);

const admin = createClient<Database>(url, claveSecreta, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const nuevoCliente = () =>
  createClient<Database>(url, clavePublicable, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

async function crearCuenta(nombre: string, roles: Rol[], activo = true) {
  const correo = `${nombre}.${sufijo}@db-prueba.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email: correo,
    password: CLAVE,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("No se creó la cuenta");
  const id = data.user.id;
  const usuario = await admin.from("usuarios").insert({
    id,
    correo,
    nombre: `Prueba ${nombre}`,
    activo,
    desactivado_en: activo ? null : new Date().toISOString(),
  });
  if (usuario.error) throw usuario.error;
  if (roles.length > 0) {
    const asignados = await admin
      .from("roles_asignados")
      .insert(roles.map((rol) => ({ usuario_id: id, rol, ...alcanceDe(rol, alcance) })));
    if (asignados.error) throw asignados.error;
  }
  return { id, correo };
}

async function entrar(correo: string) {
  const cliente = nuevoCliente();
  const { data, error } = await cliente.auth.signInWithPassword({ email: correo, password: CLAVE });
  if (error || !data.session) throw error ?? new Error("Sin sesión");
  const claims = JSON.parse(
    Buffer.from(data.session.access_token.split(".")[1] ?? "", "base64url").toString("utf8"),
  ) as Record<string, unknown>;
  return { cliente, claims };
}

let cuentas: Record<string, { id: string; correo: string }>;
let alcance: AlcancePrueba;

beforeAll(async () => {
  alcance = await prepararAlcance(urlBase, sufijo);
  cuentas = {
    superadmin: await crearCuenta("superadmin", ["superadministrador"]),
    monitor: await crearCuenta("monitor", ["monitor_sede"]),
    doble: await crearCuenta("doble", ["monitor_sesion", "monitor_sede"]),
    sinRol: await crearCuenta("sinrol", []),
    desactivado: await crearCuenta("desactivado", ["coordinador"], false),
  };
});

describe("HU-01 · criterio 1: un correo sin rol no ve datos", () => {
  it("sin sesión (anon) no se puede leer ninguna tabla de acceso", async () => {
    const anon = nuevoCliente();

    const usuarios = await anon.from("usuarios").select("id");
    const roles = await anon.from("roles_asignados").select("id");

    expect(usuarios.error?.code).toBe("42501");
    expect(roles.error?.code).toBe("42501");
  });

  it("una cuenta sin rol entra, pero solo ve su propia cuenta y ningún rol", async () => {
    const { cliente, claims } = await entrar(cuentas.sinRol!.correo);

    const usuarios = await cliente.from("usuarios").select("id");
    const roles = await cliente.from("roles_asignados").select("id");

    expect(claims.roles_app).toEqual([]);
    expect(usuarios.data?.map((u) => u.id)).toEqual([cuentas.sinRol!.id]);
    expect(roles.data).toEqual([]);
    expect(inicioPorRol(rolesDesdeClaim(claims.roles_app))).toBe("/sin-acceso");
  });

  it("una cuenta desactivada queda sin roles aunque los tenga asignados", async () => {
    const { cliente, claims } = await entrar(cuentas.desactivado!.correo);

    const { data } = await cliente.rpc("roles_vigentes" as never);

    expect(claims.roles_app).toEqual([]);
    // La función de apoyo vive en el esquema privado, que la API no expone.
    expect(data).toBeNull();
  });

  it("nadie puede asignarse un rol desde la API", async () => {
    const { cliente } = await entrar(cuentas.sinRol!.correo);

    const { error } = await cliente
      .from("roles_asignados")
      .insert({ usuario_id: cuentas.sinRol!.id, rol: "superadministrador" });

    expect(error?.code).toBe("42501");
  });

  it("no se pueden crear cuentas por registro abierto", async () => {
    const { error } = await nuevoCliente().auth.signUp({
      email: `intruso.${sufijo}@db-prueba.test`,
      password: CLAVE,
    });

    expect(error?.code).toBe("signup_disabled");
  });
});

describe("HU-01 · criterio 2: al entrar, cada rol llega a su vista inicial", () => {
  it.each([
    ["superadmin", "/plataforma"],
    ["monitor", "/pendientes"],
    ["doble", "/pendientes"],
  ] as const)("%s: el token trae sus roles y lo lleva a %s", async (cuenta, vista) => {
    const { claims } = await entrar(cuentas[cuenta]!.correo);

    expect(inicioPorRol(rolesDesdeClaim(claims.roles_app))).toBe(vista);
  });

  it("el monitor solo ve su cuenta y sus roles; el superadministrador ve todo", async () => {
    const monitor = await entrar(cuentas.monitor!.correo);
    const superadmin = await entrar(cuentas.superadmin!.correo);

    const rolesMonitor = await monitor.cliente.from("roles_asignados").select("rol");
    const cuentasVistas = await superadmin.cliente
      .from("usuarios")
      .select("id")
      .in(
        "id",
        Object.values(cuentas).map((c) => c.id),
      );

    expect(rolesMonitor.data).toEqual([{ rol: "monitor_sede" }]);
    expect(cuentasVistas.data).toHaveLength(Object.keys(cuentas).length);
  });
});

describe("Diseño de la decisión 0004", () => {
  it("un rol retirado deja de aplicar en la siguiente consulta, aunque el token siga vigente", async () => {
    const cuenta = await crearCuenta("retirado", ["coordinador"]);
    const { cliente, claims } = await entrar(cuenta.correo);
    expect(rolesDesdeClaim(claims.roles_app)).toEqual(["coordinador"]);

    await admin.from("roles_asignados").update({ activo: false }).eq("usuario_id", cuenta.id);
    const { data } = await cliente.from("roles_asignados").select("rol").eq("activo", true);

    expect(data).toEqual([]);
  });

  it("el enlace de ingreso no crea cuentas para correos desconocidos (error 4xx, no 429)", async () => {
    const { error } = await nuevoCliente().auth.signInWithOtp({
      email: `desconocido.${sufijo}@db-prueba.test`,
      options: { shouldCreateUser: false },
    });

    expect(error?.status).toBeGreaterThanOrEqual(400);
    expect(error?.status).toBeLessThan(500);
    expect(error?.status).not.toBe(429);
  });

  it("cerrar sesión invalida la sesión en el servidor", async () => {
    const { cliente } = await entrar(cuentas.monitor!.correo);

    await cliente.auth.signOut();
    const { data } = await cliente.auth.getUser();

    expect(data.user).toBeNull();
  });
});
