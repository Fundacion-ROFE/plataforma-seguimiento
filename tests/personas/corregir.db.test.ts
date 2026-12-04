import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

import type { Rol } from "@/modules/acceso";
import { buscarPersonas } from "@/modules/personas/application/buscar-personas";
import {
  MENSAJE_DUPLICADO,
  MENSAJE_LIMITE_CORRECCION,
  MENSAJE_NO_ENCONTRADA,
  corregirDocumento,
} from "@/modules/personas/application/corregir-documento";
import type { TipoDocumentoDisponible } from "@/modules/personas/domain/correccion-documento";
import { RepositorioPersonasSupabase } from "@/modules/personas/infrastructure/repositorio-personas-supabase";
import type { Database } from "@/shared/tipos/base-datos";

import { alcanceDe, prepararAlcance, type AlcancePrueba } from "../soporte/alcance-prueba";

// HU-06 contra Supabase local real, con el caso de uso y la sesión de cada rol (clave publicable, como el
// navegador). Criterio: "el historial queda igual y el cambio queda auditado". Además, el aviso de
// posible duplicado solo aparece si el número es de OTRA persona: pasar de tarjeta de identidad a cédula
// con el mismo número (al cumplir 18 años) se guarda sin aviso.
// Personas, cuentas y programa ficticios, únicos por corrida; las personas se crean con la conexión
// directa a Postgres porque la API no crea personas (llega con HU-04).

const { url, clavePublicable, claveSecreta, urlBase } = inject("supabaseLocal");
const opciones = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient<Database>(url, claveSecreta, opciones);
const CLAVE = `Clave-Prueba-${crypto.randomUUID()}`;
const sufijo = crypto.randomUUID().slice(0, 6);

/** n dígitos al azar (el primero nunca es 0). */
const digitos = (n: number) =>
  String(1 + Math.floor(Math.random() * 9)) +
  Array.from({ length: n - 1 }, () => Math.floor(Math.random() * 10)).join("");

// Lucía tiene tarjeta de identidad; Mario, cédula con un número mal digitado; Nora, cédula.
const lucia = { documento: `9${digitos(9)}`, correo: `lucia.${sufijo}@db-prueba.test` };
const mario = { documento: `9${digitos(9)}`, correo: `mario.${sufijo}@db-prueba.test` };
const nora = { documento: `9${digitos(9)}`, correo: `nora.${sufijo}@db-prueba.test` };
const marioCorregido = `9${digitos(9)}`;

let alcance: AlcancePrueba;
let base: Client;
const ids: Record<"lucia" | "mario" | "nora", string> = { lucia: "", mario: "", nora: "" };
let usuarioCoordinacion = "";
let tipos: TipoDocumentoDisponible[] = [];
type Sesion = Awaited<ReturnType<typeof cuentaCon>>;
let coordinacion: Sesion;
let monitorSede: Sesion;

const tipo = (codigo: string) => {
  const t = tipos.find((x) => x.pais === "CO" && x.codigo === codigo);
  if (!t) throw new Error(`Sin tipo CO/${codigo}`);
  return t.id;
};

async function prepararPersonas() {
  const { rows } = await base.query<{ id: string; correo: string }>(
    `with tipos as (
       select t.id, t.codigo from public.tipos_documento t
       join public.paises p on p.id = t.pais_id where p.codigo = 'CO'
     ), nuevas as (
       insert into public.personas (tipo_documento_id, numero_documento, nombres, apellidos, correo)
       select tipos.id, v.numero, v.nombres, 'Ficticia', v.correo
       from (values ('ti', $1, 'Lucía', $2), ('cc', $3, 'Mario', $4), ('cc', $5, 'Nora', $6))
         as v (tipo, numero, nombres, correo)
       join tipos on tipos.codigo = v.tipo
       returning id, correo
     ), inscritas as (
       insert into public.inscripciones (persona_id, cohorte_id, sede_id)
       select id, $7, $8 from nuevas
     )
     select id, correo from nuevas`,
    [
      lucia.documento,
      lucia.correo,
      mario.documento,
      mario.correo,
      nora.documento,
      nora.correo,
      alcance.cohorteId,
      alcance.sedeId,
    ],
  );
  for (const fila of rows) {
    if (fila.correo === lucia.correo) ids.lucia = fila.id;
    if (fila.correo === mario.correo) ids.mario = fila.id;
    if (fila.correo === nora.correo) ids.nora = fila.id;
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
  return { usuarioId: data.user.id, repo: new RepositorioPersonasSupabase(cliente) };
}

/** Documento actual de una persona, leído directo de la base. */
async function documentoDe(id: string) {
  const { rows } = await base.query<{ tipo: string; numero: string }>(
    `select t.codigo as tipo, p.numero_documento as numero
     from public.personas p join public.tipos_documento t on t.id = p.tipo_documento_id
     where p.id = $1`,
    [id],
  );
  return rows[0];
}

/** Correcciones de una persona en la auditoría, en orden. */
async function correccionesDe(id: string) {
  const { rows } = await base.query<{
    antes: Record<string, unknown>;
    despues: Record<string, unknown>;
    motivo: string | null;
    usuario_id: string | null;
  }>(
    `select antes, despues, motivo, usuario_id from public.auditoria
     where tabla = 'personas' and registro_id = $1 and accion = 'actualizacion' order by id`,
    [id],
  );
  return rows;
}

async function idsHallados(sesion: Sesion, termino: string) {
  const r = await buscarPersonas(sesion.repo, { termino });
  if (!r.ok) throw new Error(r.mensaje);
  return r.personas.map((p) => p.id);
}

beforeAll(async () => {
  alcance = await prepararAlcance(urlBase, `${sufijo}c`);
  base = new Client({ connectionString: urlBase });
  await base.connect();
  await prepararPersonas();
  coordinacion = await cuentaCon("coordinacion-correccion", "coordinador");
  usuarioCoordinacion = coordinacion.usuarioId;
  monitorSede = await cuentaCon("monitor-sede-correccion", "monitor_sede");
  tipos = await coordinacion.repo.tiposDocumento();
});

afterAll(async () => {
  await base.end();
});

describe("HU-06 · criterio: el historial queda igual y el cambio queda auditado", () => {
  it("al cumplir 18 años, pasa de tarjeta de identidad a cédula con el mismo número, sin aviso de duplicado", async () => {
    const r = await corregirDocumento(coordinacion.repo, {
      personaId: ids.lucia,
      tipoDocumentoId: tipo("cc"),
      numero: lucia.documento,
      motivo: "Cumplió 18 años y ya tiene cédula",
    });

    expect(r.ok).toBe(true);
    expect(await documentoDe(ids.lucia)).toEqual({ tipo: "cc", numero: lucia.documento });
    expect(await correccionesDe(ids.lucia)).toEqual([
      {
        antes: { tipo_documento_id: tipo("ti") },
        despues: { tipo_documento_id: tipo("cc") },
        motivo: "Cumplió 18 años y ya tiene cédula",
        usuario_id: usuarioCoordinacion,
      },
    ]);
  });

  it("corrige un número mal digitado: la misma persona, con su inscripción, se encuentra por el nuevo", async () => {
    const r = await corregirDocumento(coordinacion.repo, {
      personaId: ids.mario,
      tipoDocumentoId: tipo("cc"),
      numero: marioCorregido.replace(/\B(?=(\d{3})+(?!\d))/g, "."),
      motivo: "Número mal digitado en el Excel",
    });

    expect(r.ok).toBe(true);
    expect(await idsHallados(coordinacion, marioCorregido)).toEqual([ids.mario]);
    expect(await idsHallados(coordinacion, mario.documento)).toEqual([]);
    const encontrada = await coordinacion.repo.obtener(ids.mario);
    expect(encontrada?.inscripciones).toEqual([
      expect.objectContaining({ anio: 2030, ciudad: "Bogotá" }),
    ]);
    expect(await correccionesDe(ids.mario)).toEqual([
      {
        antes: { numero_documento: mario.documento, documento_busqueda: mario.documento },
        despues: { numero_documento: marioCorregido, documento_busqueda: marioCorregido },
        motivo: "Número mal digitado en el Excel",
        usuario_id: usuarioCoordinacion,
      },
    ]);
  });
});

describe("HU-06 · posible duplicado: solo si el número es de otra persona", () => {
  it.each([
    ["con el mismo tipo", "cc"],
    ["con otro tipo del mismo país", "ti"],
  ])("no guarda el número de Nora %s y avisa", async (_caso, codigo) => {
    const r = await corregirDocumento(coordinacion.repo, {
      personaId: ids.lucia,
      tipoDocumentoId: tipo(codigo),
      numero: nora.documento,
      motivo: "Número mal digitado en el Excel",
    });

    expect(r).toEqual({
      ok: false,
      mensaje: MENSAJE_DUPLICADO,
      errores: { numero: MENSAJE_DUPLICADO },
    });
    expect(await documentoDe(ids.lucia)).toEqual({ tipo: "cc", numero: lucia.documento });
    expect(await correccionesDe(ids.lucia)).toHaveLength(1);
  });
});

describe("HU-06 · los intentos rechazados quedan registrados", () => {
  it("cada aviso de duplicado queda en la auditoría con quién y el motivo, sin el número probado", async () => {
    const { rows } = await base.query<{ usuario_id: string; despues: unknown }>(
      `select usuario_id, despues from public.auditoria
       where tabla = 'personas' and registro_id = $1 and accion = 'correccion_rechazada'`,
      [ids.lucia],
    );

    expect(rows).toEqual([
      { usuario_id: usuarioCoordinacion, despues: { causa: "posible_duplicado" } },
      { usuario_id: usuarioCoordinacion, despues: { causa: "posible_duplicado" } },
    ]);
    expect(JSON.stringify(rows)).not.toContain(nora.documento);
  });
});

describe("HU-06 · límite de intentos rechazados", () => {
  it("8 intentos en paralelo con un número que ya existe: solo 5 responden, el resto espera una hora", async () => {
    const insistente = await cuentaCon("coordinacion-limite", "coordinador");

    const resultados = await Promise.all(
      Array.from({ length: 8 }, () =>
        corregirDocumento(insistente.repo, {
          personaId: ids.nora,
          tipoDocumentoId: tipo("cc"),
          numero: lucia.documento,
          motivo: "Número mal digitado en el Excel",
        }),
      ),
    );

    const mensajes = resultados.map((r) => r.mensaje);
    expect(mensajes.filter((m) => m === MENSAJE_DUPLICADO)).toHaveLength(5);
    expect(mensajes.filter((m) => m === MENSAJE_LIMITE_CORRECCION)).toHaveLength(3);
    expect(await documentoDe(ids.nora)).toEqual({ tipo: "cc", numero: nora.documento });
  });
});

describe("HU-06 · quién corrige", () => {
  it("el monitor de sede de la misma Ciudad no corrige datos personales (lo hará con una novedad)", async () => {
    const r = await corregirDocumento(monitorSede.repo, {
      personaId: ids.nora,
      tipoDocumentoId: tipo("cc"),
      numero: `9${digitos(9)}`,
      motivo: "Número mal digitado en el Excel",
    });

    expect(r).toEqual({ ok: false, mensaje: MENSAJE_NO_ENCONTRADA });
    expect(await documentoDe(ids.nora)).toEqual({ tipo: "cc", numero: nora.documento });
  });
});
