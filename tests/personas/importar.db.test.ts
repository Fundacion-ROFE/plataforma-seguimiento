import { createClient } from "@supabase/supabase-js";
import ExcelJS from "exceljs";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

import type { Rol } from "@/modules/acceso";
import {
  confirmarImportacion,
  previsualizarImportacion,
  type ArchivoSubido,
  type DependenciasImportacion,
} from "@/modules/personas/application/importar-participantes";
import { COLUMNAS_PLANTILLA } from "@/modules/personas/domain/plantilla-importacion";
import { leerPlantillaExcel } from "@/modules/personas/infrastructure/lector-plantilla-excel";
import { RepositorioImportacionSupabase } from "@/modules/personas/infrastructure/repositorio-importacion-supabase";
import type { Database } from "@/shared/tipos/base-datos";

import { alcanceDe, prepararAlcance, type AlcancePrueba } from "../soporte/alcance-prueba";

// HU-04 contra Supabase local real, con el lector de Excel, los casos de uso y la sesión de cada rol
// (clave publicable, como el navegador). Criterio: "muestra filas válidas, duplicadas y con error antes
// de guardar; nada se guarda sin confirmar". Además: la persona que ya existe se reutiliza sin cambiar
// sus datos, una persona de otro programa con otros datos no se inscribe, las columnas de Q10 nunca
// llegan a la base y confirmar dos veces no duplica nada.
// Personas, cuentas y programa ficticios, únicos por corrida.

const { url, clavePublicable, claveSecreta, urlBase } = inject("supabaseLocal");
const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient<Database>(url, claveSecreta, opciones);
const CLAVE = `Clave-Prueba-${crypto.randomUUID()}`;
const sufijo = crypto.randomUUID().slice(0, 6);
const CLAVE_Q10 = `q10-ficticia-${sufijo}`;

/** n dígitos al azar (el primero nunca es 0). */
const digitos = (n: number) =>
  String(1 + Math.floor(Math.random() * 9)) +
  Array.from({ length: n - 1 }, () => Math.floor(Math.random() * 10)).join("");

const nueva1 = { documento: `9${digitos(9)}`, correo: `nueva1.${sufijo}@db-prueba.test` };
const nueva2 = { documento: `9${digitos(9)}`, correo: `nueva2.${sufijo}@db-prueba.test` };
const existente = { documento: `9${digitos(9)}`, correo: `existente.${sufijo}@db-prueba.test` };
const ajena = { documento: `9${digitos(9)}`, correo: `ajena.${sufijo}@db-prueba.test` };

let alcance: AlcancePrueba;
let base: Client;
let programa = "";
let correoMonitor = "";
let excel: ArrayBuffer;
type Sesion = Awaited<ReturnType<typeof cuentaCon>>;
let administracion: Sesion;
let coordinacion: Sesion;

/** Cuenta con un rol en el alcance de prueba (preparada con la clave secreta) y su sesión. */
async function cuentaCon(nombre: string, rol: Rol) {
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
  const cliente = createClient<Database>(url, clavePublicable, opciones);
  const sesion = await cliente.auth.signInWithPassword({ email: correo, password: CLAVE });
  if (sesion.error) throw sesion.error;
  return { usuarioId: data.user.id, correo, repo: new RepositorioImportacionSupabase(cliente) };
}

const dependencias = (sesion: Sesion): DependenciasImportacion => ({
  repo: sesion.repo,
  leer: leerPlantillaExcel,
  hoy: () => new Date(),
});

const archivo = (): ArchivoSubido => ({
  nombre: "participantes.xlsx",
  tamano: excel.byteLength,
  bytes: async () => excel.slice(0),
});

/**
 * El Excel de la plantilla con 6 filas: 3 válidas, 1 duplicada en el archivo, 1 con error y 1 de una
 * persona de otro programa con otros datos (duplicada).
 */
async function prepararExcel(): Promise<ArrayBuffer> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet("Plantilla importación");
  hoja.getRow(4).values = [
    ...Object.values(COLUMNAS_PLANTILLA).map((n) => n[0]!),
    "Usuario Q10",
    "Contraseña Q10",
  ];
  const fila = (p: { documento: string; correo: string }, nombres: string, celular: string) => [
    programa,
    2030,
    "Colombia",
    "Bogotá",
    "BOG-01",
    "CC",
    Number(p.documento),
    nombres,
    "Ficticia",
    p.correo,
    Number(`57${celular}`),
    null,
    new Date(Date.UTC(2008, 0, 15)),
    "Femenino",
    "Colegio",
    "11",
    "Colegio de prueba",
    "Visa",
    "Ruta básica",
    correoMonitor,
    `usuario.${sufijo}`,
    CLAVE_Q10,
  ];
  hoja.getRow(5).values = fila(nueva1, "Nueva Uno", `3${digitos(9)}`);
  hoja.getRow(6).values = fila(nueva2, "Nueva Dos", `3${digitos(9)}`);
  hoja.getRow(7).values = fila(existente, "Otro Nombre", `3${digitos(9)}`);
  hoja.getRow(8).values = fila(
    { documento: nueva1.documento, correo: `repetida.${sufijo}@db-prueba.test` },
    "Repetida",
    `3${digitos(9)}`,
  );
  hoja.getRow(9).values = fila(
    { documento: `9${digitos(9)}`, correo: `error.${sufijo}@db-prueba.test` },
    "Con Error",
    "12345",
  );
  hoja.getRow(10).values = fila(
    { documento: ajena.documento, correo: `ajena-excel.${sufijo}@db-prueba.test` },
    "Otro Nombre",
    `3${digitos(9)}`,
  );
  return (await libro.xlsx.writeBuffer()) as ArrayBuffer;
}

async function contar(sql: string, parametros: unknown[]): Promise<number> {
  const { rows } = await base.query<{ n: string }>(sql, parametros);
  return Number(rows[0]?.n ?? 0);
}

const personasDeLaPrueba = () =>
  contar(`select count(*) as n from public.personas where correo like $1`, [
    `%.${sufijo}@db-prueba.test`,
  ]);
const inscripcionesDeLaCohorte = () =>
  contar(`select count(*) as n from public.inscripciones where cohorte_id = $1`, [
    alcance.cohorteId,
  ]);

beforeAll(async () => {
  alcance = await prepararAlcance(urlBase, sufijo);
  base = new Client({ connectionString: urlBase });
  await base.connect();
  const { rows } = await base.query<{ nombre: string }>(
    `select nombre from public.programas where id = $1`,
    [alcance.programaId],
  );
  programa = rows[0]!.nombre;
  await base.query(
    `insert into public.grupos (cohorte_id, sede_id, codigo) values ($1, $2, 'BOG-01')`,
    [alcance.cohorteId, alcance.sedeId],
  );
  // La persona que ya existe, con otro nombre que el del Excel: inscrita en otra cohorte del mismo
  // programa (está en el alcance del administrador), sin inscripción en la cohorte de la importación.
  // La persona ajena no tiene inscripciones en el programa (fuera del alcance).
  const personas = await base.query<{ id: string; correo: string }>(
    `insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos, correo)
     select t.id, d.numero, d.nombres, 'Ficticia', d.correo
     from public.tipos_documento t join public.paises p on p.id = t.pais_id,
          (values ($1, 'Registrada', $2), ($3, 'Ajena', $4)) as d (numero, nombres, correo)
     where p.codigo = 'CO' and t.codigo = 'cc'
     returning id, correo`,
    [existente.documento, existente.correo, ajena.documento, ajena.correo],
  );
  await base.query(
    `with otra as (
       insert into public.cohortes (programa_id, anio, fecha_inicio, fecha_fin)
       values ($1, 2031, '2031-03-01', '2031-11-29') returning id
     ), enlace as (
       insert into public.cohorte_sedes (cohorte_id, sede_id) select id, $2 from otra returning cohorte_id
     )
     insert into public.inscripciones (persona_id, cohorte_id, sede_id)
     select $3, cohorte_id, $2 from enlace`,
    [
      alcance.programaId,
      alcance.sedeId,
      personas.rows.find((p) => p.correo === existente.correo)!.id,
    ],
  );
  administracion = await cuentaCon("admin-importa", "administrador_programa");
  coordinacion = await cuentaCon("coordina-importa", "coordinador");
  const monitor = await cuentaCon("monitor-importa", "monitor_sede");
  correoMonitor = monitor.correo;
  excel = await prepararExcel();
}, 60_000);

afterAll(async () => {
  await base?.end();
});

describe("HU-04 · importar participantes con vista previa", () => {
  let huella = "";

  it("la vista previa muestra válidas, duplicadas y con error, y no guarda nada", async () => {
    const r = await previsualizarImportacion(
      dependencias(administracion),
      { puedeImportar: true },
      { cohorteId: alcance.cohorteId, archivo: archivo() },
    );
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.vista.resumen).toEqual({ valida: 3, duplicada: 2, error: 1 });
    expect(r.vista.filas.map((f) => [f.fila, f.estado])).toEqual([
      [5, "valida"],
      [6, "valida"],
      [7, "valida"],
      [8, "duplicada"],
      [9, "error"],
      [10, "duplicada"],
    ]);
    expect(r.vista.filas[2]!.avisos).toEqual([
      "La persona ya existe en la plataforma: se crea solo su inscripción.",
      "Sus datos registrados difieren del Excel en: nombres, celular, fecha de nacimiento. No se sobrescriben.",
    ]);
    expect(r.vista.filas[5]!.problemas).toEqual([
      "El documento ya es de una persona de otro programa con otros nombres o fecha de nacimiento: pide al superadministrador que lo revise.",
    ]);
    expect(r.vista.avisos[0]).toContain("Usuario Q10 y Contraseña Q10 no se importan");
    expect(JSON.stringify(r.vista)).not.toContain(CLAVE_Q10);
    huella = r.vista.huella;

    expect(await personasDeLaPrueba()).toBe(2);
    expect(await inscripcionesDeLaCohorte()).toBe(0);
    expect(
      await contar(`select count(*) as n from public.importaciones where cohorte_id = $1`, [
        alcance.cohorteId,
      ]),
    ).toBe(0);
  });

  it("al confirmar guarda solo las filas válidas, reutiliza a la persona existente y deja la traza", async () => {
    const r = await confirmarImportacion(
      dependencias(administracion),
      { puedeImportar: true },
      { cohorteId: alcance.cohorteId, archivo: archivo(), huella },
    );
    expect(r).toMatchObject({
      ok: true,
      personasCreadas: 2,
      personasReutilizadas: 1,
      inscripcionesCreadas: 3,
    });
    expect(await personasDeLaPrueba()).toBe(4);
    expect(
      await contar(
        `select count(*) as n from public.inscripciones i join public.personas p on p.id = i.persona_id
         where i.cohorte_id = $1 and p.correo = $2`,
        [alcance.cohorteId, ajena.correo],
      ),
    ).toBe(0);
    expect(
      await contar(
        `select count(*) as n from public.inscripciones
         where cohorte_id = $1 and ruta = 'basica' and monitor_sede_id is not null
           and aliado_id is not null and importacion_id is not null`,
        [alcance.cohorteId],
      ),
    ).toBe(3);
    const { rows } = await base.query<{ nombres: string }>(
      `select nombres from public.personas where correo = $1`,
      [existente.correo],
    );
    expect(rows[0]?.nombres).toBe("Registrada");
    expect(
      await contar(
        `select count(*) as n from public.importaciones
         where cohorte_id = $1 and usuario_id = $2 and inscripciones_creadas = 3`,
        [alcance.cohorteId, administracion.usuarioId],
      ),
    ).toBe(1);
    expect(
      await contar(
        `select count(*) as n from public.auditoria
         where usuario_id = $1 and accion = 'insercion' and tabla in ('personas', 'inscripciones')
           and motivo like 'Importación de participantes (%'`,
        [administracion.usuarioId],
      ),
    ).toBe(5);
  });

  it("las credenciales de Q10 nunca llegan a la base", async () => {
    expect(
      await contar(
        `select count(*) as n from public.auditoria
         where coalesce(antes::text, '') || coalesce(despues::text, '') || coalesce(motivo, '') like $1`,
        [`%${CLAVE_Q10}%`],
      ),
    ).toBe(0);
    expect(
      await contar(
        `select count(*) as n from public.personas p
         where to_jsonb(p)::text like $1 or to_jsonb(p)::text like $2`,
        [`%${CLAVE_Q10}%`, `%usuario.${sufijo}%`],
      ),
    ).toBe(0);
  });

  it("confirmar otra vez el mismo archivo no guarda nada (la vista previa cambió)", async () => {
    const r = await confirmarImportacion(
      dependencias(administracion),
      { puedeImportar: true },
      { cohorteId: alcance.cohorteId, archivo: archivo(), huella },
    );
    expect(r).toMatchObject({
      ok: false,
      vista: { resumen: { valida: 0, duplicada: 5, error: 1 } },
    });
    expect(await inscripcionesDeLaCohorte()).toBe(3);
  });

  it("el coordinador no importa: la base no le da la cohorte", async () => {
    expect(await coordinacion.repo.cohortes()).toEqual([]);
    const r = await previsualizarImportacion(
      dependencias(coordinacion),
      { puedeImportar: true },
      { cohorteId: alcance.cohorteId, archivo: archivo() },
    );
    expect(r).toEqual({ ok: false, mensaje: "Elige una cohorte en la que puedas importar." });
    const directo = await coordinacion.repo.importar(alcance.cohorteId, []);
    expect(directo).toMatchObject({ ok: false, motivo: "sin_permiso" });
  });

  it("cada vista previa y cada importación cuentan para el límite de uso, sin datos de las filas", async () => {
    const { rows } = await base.query<{ filas: number[] }>(
      `select array_agg((despues ->> 'filas')::int order by id) as filas from public.auditoria
       where usuario_id = $1 and accion = 'uso_importacion'`,
      [administracion.usuarioId],
    );
    // Vista previa (4 filas sin errores), confirmación (4, más 3 al guardar) y la segunda confirmación (4).
    expect(rows[0]?.filas).toEqual([4, 4, 3, 4]);
  });
});
