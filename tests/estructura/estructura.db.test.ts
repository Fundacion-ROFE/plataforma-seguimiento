import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, inject, it } from "vitest";

import {
  agregarSedeACohorte,
  cambiarEstadoCohorte,
  crearCohorte,
  crearGrupo,
  crearPrograma,
  reabrirCohorte,
} from "@/modules/estructura/application/gestionar-estructura";
import { RepositorioEstructuraSupabase } from "@/modules/estructura/infrastructure/repositorio-estructura-supabase";
import type { Database } from "@/shared/tipos/base-datos";

// HU-03 contra Supabase local real: "las cohortes anteriores siguen intactas y consultables".
// Casos de uso reales con la sesión de cada rol (RLS y auditoría de verdad). Cuentas y programas
// ficticios, únicos por corrida.

const { url, clavePublicable, claveSecreta } = inject("supabaseLocal");
const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient<Database>(url, claveSecreta, opciones);
const CLAVE = `Clave-Prueba-${crypto.randomUUID()}`;
const sufijo = crypto.randomUUID().slice(0, 6).toUpperCase();

type Rol = Database["public"]["Enums"]["rol_plataforma"];

async function cuenta(nombre: string, rol: Rol, programaId: string | null = null) {
  const correo = `${nombre}.${sufijo.toLowerCase()}@db-prueba.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email: correo,
    password: CLAVE,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("Sin cuenta");
  const id = data.user.id;
  const u = await admin.from("usuarios").insert({ id, correo, nombre: `Prueba ${nombre}` });
  if (u.error) throw u.error;
  const r = await admin
    .from("roles_asignados")
    .insert({ usuario_id: id, rol, programa_id: programaId });
  if (r.error) throw r.error;
  const cliente = createClient<Database>(url, clavePublicable, opciones);
  const s = await cliente.auth.signInWithPassword({ email: correo, password: CLAVE });
  if (s.error) throw s.error;
  return { id, repo: new RepositorioEstructuraSupabase(cliente), cliente };
}

let superadmin: Awaited<ReturnType<typeof cuenta>>;
let adminA: Awaited<ReturnType<typeof cuenta>>;
let adminB: Awaited<ReturnType<typeof cuenta>>;
let programaA: string;
let sedes: Record<string, string>;
let cohorte2026: string;
let cohorte2027: string;

async function idPrograma(codigo: string) {
  const programas = await superadmin.repo.listarProgramas();
  const id = programas.find((p) => p.codigo === codigo)?.id;
  if (!id) throw new Error(`Sin programa ${codigo}`);
  return id;
}

beforeAll(async () => {
  superadmin = await cuenta("super-est", "superadministrador");
  expect(
    (await crearPrograma(superadmin.repo, { codigo: `PA-${sufijo}`, nombre: "Prueba A" })).ok,
  ).toBe(true);
  expect(
    (await crearPrograma(superadmin.repo, { codigo: `PB-${sufijo}`, nombre: "Prueba B" })).ok,
  ).toBe(true);
  programaA = await idPrograma(`PA-${sufijo}`);
  const programaB = await idPrograma(`PB-${sufijo}`);
  adminA = await cuenta("admin-a", "administrador_programa", programaA);
  adminB = await cuenta("admin-b", "administrador_programa", programaB);
  sedes = Object.fromEntries((await adminA.repo.listarSedes()).map((s) => [s.codigo, s.id]));

  // Cohorte 2026 completa y cerrada, hecha por el administrador del programa.
  const c26 = await crearCohorte(adminA.repo, {
    programaId: programaA,
    anio: 2026,
    fechaInicio: "2026-03-02",
    fechaFin: "2026-11-27",
    fechaCorteInicio: "2026-04-06",
    sedeIds: [sedes.BOG, sedes.MED],
  });
  if (!c26.ok || !c26.id) throw new Error(c26.mensaje);
  cohorte2026 = c26.id;
  await crearGrupo(adminA.repo, { cohorteId: cohorte2026, sedeId: sedes.BOG });
  await crearGrupo(adminA.repo, { cohorteId: cohorte2026, sedeId: sedes.MED });
  await cambiarEstadoCohorte(adminA.repo, { cohorteId: cohorte2026, estado: "en_curso" });
  const cierre = await cambiarEstadoCohorte(adminA.repo, {
    cohorteId: cohorte2026,
    estado: "cerrada",
  });
  expect(cierre.ok).toBe(true);
});

describe("HU-03 · criterio: las cohortes anteriores siguen intactas y consultables", () => {
  it("crear y configurar la cohorte 2027 no cambia nada de la 2026", async () => {
    const antes = await adminA.repo.detalleCohorte(cohorte2026);
    const auditoriaAntes = await superadmin.cliente
      .from("auditoria")
      .select("id")
      .eq("registro_id", cohorte2026);

    const c27 = await crearCohorte(adminA.repo, {
      programaId: programaA,
      anio: 2027,
      fechaInicio: "2027-03-01",
      fechaFin: "2027-11-26",
      sedeIds: [sedes.BOG, sedes.BAQ],
    });
    expect(c27.ok).toBe(true);
    cohorte2027 = c27.ok ? (c27.id ?? "") : "";
    expect(
      (await agregarSedeACohorte(adminA.repo, { cohorteId: cohorte2027, sedeId: sedes.MED })).ok,
    ).toBe(true);
    expect((await crearGrupo(adminA.repo, { cohorteId: cohorte2027, sedeId: sedes.BOG })).ok).toBe(
      true,
    );
    expect(
      (await cambiarEstadoCohorte(adminA.repo, { cohorteId: cohorte2027, estado: "en_curso" })).ok,
    ).toBe(true);

    const despues = await adminA.repo.detalleCohorte(cohorte2026);
    const auditoriaDespues = await superadmin.cliente
      .from("auditoria")
      .select("id")
      .eq("registro_id", cohorte2026);
    expect(despues).toEqual(antes);
    expect(auditoriaDespues.data).toEqual(auditoriaAntes.data);
  });

  it("la cohorte 2026 se sigue consultando, con sus sedes y grupos", async () => {
    const lista = await adminA.repo.listarCohortes();
    const c26 = lista.find((c) => c.id === cohorte2026);

    expect(c26).toMatchObject({ anio: 2026, estado: "cerrada", sedes: 2, grupos: 2 });
    expect(
      (await adminA.repo.detalleCohorte(cohorte2026))?.listaGrupos.map((g) => g.codigo),
    ).toEqual(["BOG-01", "MED-01"]);
  });

  it("la estructura de una cohorte cerrada no se modifica", async () => {
    const sede = await agregarSedeACohorte(adminA.repo, {
      cohorteId: cohorte2026,
      sedeId: sedes.BAQ,
    });
    const grupo = await crearGrupo(adminA.repo, { cohorteId: cohorte2026, sedeId: sedes.BOG });

    expect(sede).toMatchObject({ ok: false, mensaje: expect.stringContaining("cerrada") });
    expect(grupo).toMatchObject({ ok: false, mensaje: expect.stringContaining("cerrada") });
  });
});

describe("Permisos y reapertura (decisión 0005)", () => {
  it("el administrador de otro programa no puede cambiar estas cohortes", async () => {
    const r = await cambiarEstadoCohorte(adminB.repo, {
      cohorteId: cohorte2027,
      estado: "cerrada",
    });

    expect(r.ok).toBe(false);
    expect((await adminA.repo.detalleCohorte(cohorte2027))?.estado).toBe("en_curso");
  });

  it("el administrador de programa no reabre; el superadministrador sí, con motivo en la auditoría", async () => {
    const motivo = "Se cerró antes de cargar las notas finales";

    const negado = await reabrirCohorte(adminA.repo, { cohorteId: cohorte2026, motivo });
    const reabierta = await reabrirCohorte(superadmin.repo, { cohorteId: cohorte2026, motivo });
    const historial = await superadmin.cliente
      .from("auditoria")
      .select("usuario_id, motivo, antes, despues")
      .eq("registro_id", cohorte2026)
      .not("motivo", "is", null);

    expect(negado).toEqual({
      ok: false,
      mensaje: "Solo el superadministrador puede reabrir una cohorte cerrada.",
    });
    expect(reabierta.ok).toBe(true);
    expect((await adminA.repo.detalleCohorte(cohorte2026))?.estado).toBe("en_curso");
    expect(historial.data).toEqual([
      {
        usuario_id: superadmin.id,
        motivo,
        antes: { estado: "cerrada" },
        despues: { estado: "en_curso" },
      },
    ]);
  });
});
