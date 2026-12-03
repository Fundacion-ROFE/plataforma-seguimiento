import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, inject, it } from "vitest";

import { quienAdministraUsuarios } from "@/modules/acceso/application/consultar-usuarios";
import {
  asignarRol,
  crearUsuario,
  desactivarUsuario,
  reactivarUsuario,
  retirarRol,
} from "@/modules/acceso/application/gestionar-usuarios";
import { obtenerSesionActual } from "@/modules/acceso/application/sesion-actual";
import { rolesDesdeClaim, type Rol } from "@/modules/acceso";
import { ProveedorAutenticacionSupabase } from "@/modules/acceso/infrastructure/proveedor-autenticacion-supabase";
import { RegistroFalso } from "@/modules/acceso/application/falsos";
import { ProveedorCuentasSupabase } from "@/modules/acceso/infrastructure/proveedor-cuentas-supabase";
import { RepositorioAccesoSupabase } from "@/modules/acceso/infrastructure/repositorio-acceso-supabase";
import { RepositorioUsuariosSupabase } from "@/modules/acceso/infrastructure/repositorio-usuarios-supabase";
import type { Database } from "@/shared/tipos/base-datos";

import { alcanceDe, prepararAlcance, type AlcancePrueba } from "../soporte/alcance-prueba";

// HU-02 contra Supabase local real, con los casos de uso y la sesión de cada rol:
// 1. "El cambio de rol aplica en la siguiente acción del usuario": la persona conserva la MISMA sesión
//    (el token no se renueva) y aun así gana o pierde el acceso en su siguiente consulta, también al
//    desactivar su cuenta.
// 2. "Queda en el historial": la auditoría guarda quién asignó, retiró, creó y desactivó.
// Cuentas, programas y cohortes ficticios, únicos por corrida.

const { url, clavePublicable, claveSecreta, urlBase } = inject("supabaseLocal");
const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient<Database>(url, claveSecreta, opciones);
const cuentasAuth = new ProveedorCuentasSupabase(admin);
const registro = new RegistroFalso();
const CLAVE = `Clave-Prueba-${crypto.randomUUID()}`;
const sufijo = crypto.randomUUID().slice(0, 6);

type Sesion = Awaited<ReturnType<typeof entrar>>;

async function entrar(correo: string) {
  const cliente = createClient<Database>(url, clavePublicable, opciones);
  const { data, error } = await cliente.auth.signInWithPassword({ email: correo, password: CLAVE });
  if (error || !data.session) throw error ?? new Error("Sin sesión");
  const claims = JSON.parse(
    Buffer.from(data.session.access_token.split(".")[1] ?? "", "base64url").toString("utf8"),
  ) as Record<string, unknown>;
  const repo = new RepositorioUsuariosSupabase(cliente);
  const id = data.user.id;
  return { id, cliente, claims, repo };
}

/** Cuenta preparada con la clave secreta (solo para los roles que hacen la prueba). */
async function cuentaCon(nombre: string, rol: Rol, alcance: AlcancePrueba) {
  const correo = `${nombre}.${sufijo}@db-prueba.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email: correo,
    password: CLAVE,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("Sin cuenta");
  const u = await admin
    .from("usuarios")
    .insert({ id: data.user.id, correo, nombre: `Prueba ${nombre}` });
  if (u.error) throw u.error;
  const r = await admin
    .from("roles_asignados")
    .insert({ usuario_id: data.user.id, rol, ...alcanceDe(rol, alcance) });
  if (r.error) throw r.error;
  return entrar(correo);
}

const quien = (s: Sesion, roles: Rol[]) =>
  quienAdministraUsuarios(s.repo, { usuarioId: s.id, roles });

async function cohortesVisibles(s: Sesion) {
  const { data } = await s.cliente.from("cohortes").select("id");
  return (data ?? []).map((c) => c.id);
}

let alcance: AlcancePrueba;
let superadmin: Sesion;
let adminPrograma: Sesion;
let otroPrograma: Sesion;
let persona: Sesion;
let correoPersona: string;

beforeAll(async () => {
  alcance = await prepararAlcance(urlBase, `${sufijo}a`);
  const alcanceOtro = await prepararAlcance(urlBase, `${sufijo}b`);
  superadmin = await cuentaCon("super-roles", "superadministrador", alcance);
  adminPrograma = await cuentaCon("admin-roles", "administrador_programa", alcance);
  otroPrograma = await cuentaCon("otro-roles", "consulta", alcanceOtro);

  // La persona la crea el administrador de programa con el caso de uso real (cuenta sin contraseña).
  correoPersona = `persona.${sufijo}@db-prueba.test`;
  const creada = await crearUsuario(
    { repo: adminPrograma.repo, cuentas: cuentasAuth, registro },
    await quien(adminPrograma, ["administrador_programa"]),
    { correo: correoPersona, nombre: "Persona de Prueba" },
  );
  if (!creada.ok || !creada.id) throw new Error(creada.mensaje);
  // Solo para que la prueba pueda iniciar su sesión (en la app entraría con el enlace).
  await admin.auth.admin.updateUserById(creada.id, { password: CLAVE });
  persona = await entrar(correoPersona);
});

describe("HU-02 · delegación al administrador de programa", () => {
  it("ve a las cuentas sin rol y a su equipo, no al de otros programas", async () => {
    const vistos = (await adminPrograma.repo.listarUsuarios()).map((u) => u.id);

    expect(vistos).toContain(persona.id);
    expect(vistos).toContain(adminPrograma.id);
    expect(vistos).not.toContain(otroPrograma.id);
    expect(vistos).not.toContain(superadmin.id);
  });

  it("no asigna roles de administración", async () => {
    const r = await asignarRol(
      adminPrograma.repo,
      await quien(adminPrograma, ["administrador_programa"]),
      {
        usuarioId: persona.id,
        rol: "administrador_programa",
        programaId: alcance.programaId,
      },
    );

    expect(r.ok).toBe(false);
  });
});

describe("HU-02 · criterio 1: el cambio de rol aplica en la siguiente acción del usuario", () => {
  it("asignar, retirar y desactivar cambian el acceso sin renovar el token", async () => {
    const sesionPersona = () =>
      obtenerSesionActual(
        new ProveedorAutenticacionSupabase(persona.cliente),
        new RepositorioAccesoSupabase(persona.cliente),
      );
    const quienAdmin = await quien(adminPrograma, ["administrador_programa"]);
    const quienSuper = await quien(superadmin, ["superadministrador"]);
    expect(rolesDesdeClaim(persona.claims.roles_app)).toEqual([]);
    expect(await cohortesVisibles(persona)).toEqual([]);

    // Asignar: en la siguiente consulta ya ve la estructura, con el mismo token (que sigue sin roles).
    const asignado = await asignarRol(adminPrograma.repo, quienAdmin, {
      usuarioId: persona.id,
      rol: "monitor_sede",
      cohorteId: alcance.cohorteId,
      sedeId: alcance.sedeId,
    });
    expect(asignado.ok).toBe(true);
    expect(await cohortesVisibles(persona)).toContain(alcance.cohorteId);
    expect((await sesionPersona())?.roles).toEqual(["monitor_sede"]);

    // Retirar: en la siguiente consulta deja de verla.
    const detalle = await adminPrograma.repo.detalleUsuario(persona.id);
    const rolId = detalle?.roles.find((r) => r.activo)?.id ?? "";
    expect((await retirarRol(adminPrograma.repo, { usuarioId: persona.id, rolId })).ok).toBe(true);
    expect(await cohortesVisibles(persona)).toEqual([]);
    expect((await sesionPersona())?.roles).toEqual([]);

    // Desactivar con un rol vigente: pierde el acceso en su siguiente consulta aunque su token siga
    // vigente y conserve el rol, porque las funciones de apoyo excluyen a los usuarios inactivos.
    await asignarRol(adminPrograma.repo, quienAdmin, {
      usuarioId: persona.id,
      rol: "monitor_sesion",
      cohorteId: alcance.cohorteId,
    });
    expect(await cohortesVisibles(persona)).toContain(alcance.cohorteId);
    const desactivada = await desactivarUsuario(
      { repo: superadmin.repo, cuentas: cuentasAuth, registro },
      quienSuper,
      { usuarioId: persona.id },
    );
    expect(desactivada.ok).toBe(true);
    expect(await cohortesVisibles(persona)).toEqual([]);
    // Además, con el ingreso bloqueado, Auth ya no reconoce su sesión al pedir la cuenta actual.
    expect(await sesionPersona()).toBeNull();
    const rolesVigentes = await superadmin.cliente
      .from("roles_asignados")
      .select("rol")
      .eq("usuario_id", persona.id)
      .eq("activo", true);
    expect(rolesVigentes.data).toEqual([{ rol: "monitor_sesion" }]);

    // Y no puede volver a entrar (bloqueo en Supabase Auth) hasta que la reactiven.
    await expect(entrar(correoPersona)).rejects.toBeTruthy();
    const reactivada = await reactivarUsuario(
      { repo: superadmin.repo, cuentas: cuentasAuth, registro },
      quienSuper,
      { usuarioId: persona.id },
    );
    expect(reactivada.ok).toBe(true);
    const deNuevo = await entrar(correoPersona);
    expect(await cohortesVisibles(deNuevo)).toContain(alcance.cohorteId);
  });
});

describe("HU-02 · criterio 2: queda en el historial", () => {
  it("la auditoría guarda quién creó la cuenta, asignó, retiró, desactivó y reactivó", async () => {
    const { data: roles } = await superadmin.cliente
      .from("roles_asignados")
      .select("id")
      .eq("usuario_id", persona.id);
    const ids = [persona.id, ...(roles ?? []).map((r) => r.id)];
    const { data } = await superadmin.cliente
      .from("auditoria")
      .select("tabla, accion, usuario_id, antes, despues")
      .in("registro_id", ids)
      .order("id");

    const resumen = (data ?? []).map((a) => ({
      tabla: a.tabla,
      accion: a.accion,
      quien:
        a.usuario_id === superadmin.id
          ? "super"
          : a.usuario_id === adminPrograma.id
            ? "admin"
            : a.usuario_id,
      activo: (a.despues as { activo?: boolean } | null)?.activo,
    }));
    expect(resumen).toEqual([
      { tabla: "usuarios", accion: "insercion", quien: "admin", activo: true },
      { tabla: "roles_asignados", accion: "insercion", quien: "admin", activo: true },
      { tabla: "roles_asignados", accion: "actualizacion", quien: "admin", activo: false },
      { tabla: "roles_asignados", accion: "insercion", quien: "admin", activo: true },
      { tabla: "usuarios", accion: "actualizacion", quien: "super", activo: false },
      { tabla: "usuarios", accion: "actualizacion", quien: "super", activo: true },
    ]);
  });

  it("el administrador de programa no lee la auditoría", async () => {
    const { data } = await adminPrograma.cliente.from("auditoria").select("id").limit(1);

    expect(data).toEqual([]);
  });
});
