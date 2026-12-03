import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { beforeAll, describe, expect, inject, it } from "vitest";

import type { Rol } from "@/modules/acceso";
import { buscarPersonas } from "@/modules/personas/application/buscar-personas";
import { RepositorioPersonasSupabase } from "@/modules/personas/infrastructure/repositorio-personas-supabase";
import type { Database } from "@/shared/tipos/base-datos";

import { alcanceDe, prepararAlcance, type AlcancePrueba } from "../soporte/alcance-prueba";

// HU-05 contra Supabase local real, con el caso de uso y la sesión de cada rol (clave publicable, como el
// navegador). Criterio: "encuentra con o sin puntos, espacios o mayúsculas". Además, cada rol solo
// encuentra a quienes puede ver y un celular compartido puede devolver varias personas.
// Personas, cuentas y programa ficticios, únicos por corrida; las personas se crean con la conexión
// directa a Postgres porque la API no escribe personas en HU-05.

const { url, clavePublicable, claveSecreta, urlBase } = inject("supabaseLocal");
const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient<Database>(url, claveSecreta, opciones);
const CLAVE = `Clave-Prueba-${crypto.randomUUID()}`;
const sufijo = crypto.randomUUID().slice(0, 6);

/** n dígitos al azar (el primero nunca es 0). */
const digitos = (n: number) =>
  String(1 + Math.floor(Math.random() * 9)) +
  Array.from({ length: n - 1 }, () => Math.floor(Math.random() * 10)).join("");

// Ana (BOG) y Bruno (MED) comparten celular; Dario (BOG) tiene cédula de Panamá.
const ana = { documento: `9${digitos(9)}`, correo: `ana.${sufijo}@db-prueba.test` };
const bruno = { documento: `9${digitos(9)}`, correo: `bruno.${sufijo}@db-prueba.test` };
const dario = {
  documento: `8-${digitos(3)}-${digitos(4)}`,
  correo: `dario.${sufijo}@db-prueba.test`,
};
const celularCompartido = `3${digitos(9)}`;

let alcance: AlcancePrueba;
type Sesion = Awaited<ReturnType<typeof cuentaCon>>;
let coordinacion: Sesion;
let administracion: Sesion;
let monitorSesion: Sesion;

async function prepararPersonas() {
  const base = new Client({ connectionString: urlBase });
  await base.connect();
  try {
    await base.query(
      `insert into public.cohorte_sedes (cohorte_id, sede_id)
       select $1, id from public.sedes where codigo = 'MED'`,
      [alcance.cohorteId],
    );
    await base.query(
      `with tipos as (
         select t.id, p.codigo || '/' || t.codigo as clave
         from public.tipos_documento t join public.paises p on p.id = t.pais_id
       ), nuevas as (
         insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos, correo, celular)
         select tipos.id, v.numero, v.nombres, 'Ficticia', v.correo, v.celular
         from (values
           ('CO/cc', $1, 'Ana', $2, $7, 'BOG'),
           ('CO/cc', $3, 'Bruno', $4, $7, 'MED'),
           ('PA/cedula', $5, 'Dario', $6, null, 'BOG')
         ) as v (tipo, numero, nombres, correo, celular, sede)
         join tipos on tipos.clave = v.tipo
         returning id, correo
       )
       insert into public.inscripciones (persona_id, cohorte_id, sede_id)
       select nuevas.id, $8, s.id
       from nuevas
       join (values ($2, 'BOG'), ($4, 'MED'), ($6, 'BOG')) as d (correo, sede) on d.correo = nuevas.correo
       join public.sedes s on s.codigo = d.sede`,
      [
        ana.documento,
        ana.correo,
        bruno.documento,
        bruno.correo,
        dario.documento,
        dario.correo,
        `+57${celularCompartido}`,
        alcance.cohorteId,
      ],
    );
  } finally {
    await base.end();
  }
}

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
  return { repo: new RepositorioPersonasSupabase(cliente) };
}

async function nombresHallados(sesion: Sesion, termino: string) {
  const r = await buscarPersonas(sesion.repo, { termino });
  if (!r.ok) throw new Error(r.mensaje);
  return r.personas.map((p) => p.nombres).sort();
}

beforeAll(async () => {
  alcance = await prepararAlcance(urlBase, `${sufijo}p`);
  await prepararPersonas();
  coordinacion = await cuentaCon("coordinacion-personas", "coordinador");
  administracion = await cuentaCon("admin-personas", "administrador_programa");
  monitorSesion = await cuentaCon("monitor-sesion-personas", "monitor_sesion");
});

describe("HU-05 · criterio: encuentra con o sin puntos, espacios o mayúsculas", () => {
  const conPuntos = (d: string) => d.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  it.each([
    ["el documento tal cual", () => ana.documento],
    ["el documento con puntos", () => conPuntos(ana.documento)],
    [
      "el documento con espacios alrededor y en medio",
      () => ` ${ana.documento.slice(0, 4)} ${ana.documento.slice(4)} `,
    ],
    ["el correo en mayúsculas y con espacios", () => ` ${ana.correo.toUpperCase()} `],
    [
      "el celular con indicativo y espacios",
      () => `+57 ${celularCompartido.slice(0, 3)} ${celularCompartido.slice(3)}`,
    ],
  ])("la coordinación encuentra a Ana por %s", async (_caso, termino) => {
    expect(await nombresHallados(coordinacion, termino())).toEqual(["Ana"]);
  });

  it.each([
    ["con guiones", () => dario.documento],
    ["sin guiones ni espacios", () => dario.documento.replace(/-/g, "")],
    ["con espacios en vez de guiones", () => dario.documento.replace(/-/g, " ")],
  ])("encuentra la cédula de Panamá %s", async (_caso, termino) => {
    expect(await nombresHallados(coordinacion, termino())).toEqual(["Dario"]);
  });

  it("devuelve también la inscripción con su ciudad", async () => {
    const r = await buscarPersonas(coordinacion.repo, { termino: ana.correo });

    expect(r.ok && r.personas[0]?.inscripciones).toEqual([
      expect.objectContaining({ anio: 2030, ciudad: "Bogotá", estado: "seleccionado" }),
    ]);
  });
});

describe("HU-05 · cada rol encuentra solo a quienes puede ver", () => {
  it("la coordinación de BOG no encuentra a Bruno, de otra ciudad, ni por su documento", async () => {
    expect(await nombresHallados(coordinacion, bruno.documento)).toEqual([]);
  });

  it("por un celular compartido, la coordinación ve solo a Ana; la administración, a los dos", async () => {
    expect(await nombresHallados(coordinacion, celularCompartido)).toEqual(["Ana"]);
    expect(await nombresHallados(administracion, celularCompartido)).toEqual(["Ana", "Bruno"]);
  });

  it("el monitor de sesión no encuentra personas", async () => {
    expect(await nombresHallados(monitorSesion, ana.documento)).toEqual([]);
  });
});
