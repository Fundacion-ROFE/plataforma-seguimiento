import { describe, expect, it } from "vitest";

import type { TipoDocumentoDisponible } from "../domain/correccion-documento";
import type { PersonaEncontrada } from "../domain/persona";
import {
  MENSAJE_DATOS_CORRECCION,
  MENSAJE_DUPLICADO,
  MENSAJE_ERROR_CORRECCION,
  MENSAJE_LIMITE_CORRECCION,
  MENSAJE_NO_ENCONTRADA,
  corregirDocumento,
  datosParaCorregir,
} from "./corregir-documento";
import { RepositorioPersonasFalso } from "./falsos-personas";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const TI: TipoDocumentoDisponible = {
  id: ID(1),
  nombre: "Tarjeta de Identidad",
  pais: "CO",
  codigo: "ti",
  formato: "numerico",
  minimo: 10,
  maximo: 11,
};
const CC: TipoDocumentoDisponible = {
  ...TI,
  id: ID(2),
  nombre: "Cédula de Ciudadanía",
  codigo: "cc",
  minimo: 6,
  maximo: 10,
};
const CEDULA_EC: TipoDocumentoDisponible = {
  id: ID(3),
  nombre: "Cédula",
  pais: "EC",
  codigo: "cedula",
  formato: "numerico",
  minimo: 10,
  maximo: 10,
};

const ana: PersonaEncontrada = {
  id: ID(10),
  nombres: "Ana",
  apellidos: "Ficticia",
  tipoDocumentoId: TI.id,
  tipoDocumento: "Tarjeta de Identidad (CO)",
  numeroDocumento: "1000000001",
  correo: null,
  celular: null,
  celularAlterno: null,
  inscripciones: [],
};

const MOTIVO = "Cumplió 18 años y ya tiene cédula";

function repositorio() {
  const repo = new RepositorioPersonasFalso();
  repo.personas = [ana];
  repo.tipos = [TI, CC, CEDULA_EC];
  return repo;
}

describe("corregirDocumento (HU-06)", () => {
  it("pasa de tarjeta de identidad a cédula con el mismo número, sin aviso", async () => {
    const repo = repositorio();

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: CC.id,
      numero: "1.000.000.001",
      motivo: `  ${MOTIVO}  `,
    });

    expect(r.ok).toBe(true);
    expect(repo.correcciones).toEqual([
      { personaId: ana.id, tipoDocumentoId: CC.id, numero: "1000000001", motivo: MOTIVO },
    ]);
  });

  it("corrige un número mal digitado, normalizado como se guarda", async () => {
    const repo = repositorio();

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: TI.id,
      numero: " 1000 000 010 ",
      motivo: "Número mal digitado en el Excel",
    });

    expect(r.ok).toBe(true);
    expect(repo.correcciones[0]?.numero).toBe("1000000010");
  });

  it("exige un motivo de al menos 10 caracteres y no llama a la base", async () => {
    const repo = repositorio();

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: CC.id,
      numero: "1000000001",
      motivo: " corto ",
    });

    expect(r).toEqual({
      ok: false,
      mensaje: MENSAJE_DATOS_CORRECCION,
      errores: { motivo: "Escribe un motivo de al menos 10 caracteres." },
    });
    expect(repo.correcciones).toEqual([]);
  });

  it("rechaza el mismo documento que ya tiene", async () => {
    const repo = repositorio();

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: TI.id,
      numero: "1000000001",
      motivo: MOTIVO,
    });

    expect(r.ok === false && r.errores).toEqual({
      numero: "Es el mismo documento que ya tiene: no hay nada que corregir.",
    });
    expect(repo.correcciones).toEqual([]);
  });

  it("valida el número según el tipo elegido (dígito verificador de la cédula de Ecuador)", async () => {
    const repo = repositorio();

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: CEDULA_EC.id,
      numero: "1710034066",
      motivo: "Es de Ecuador, no de Colombia",
    });

    expect(r.ok === false && r.errores).toEqual({
      numero: "El número no es válido para Cédula (EC).",
    });
  });

  it("un tipo que no está activo no se puede elegir", async () => {
    const repo = repositorio();

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: ID(99),
      numero: "1000000001",
      motivo: MOTIVO,
    });

    expect(r.ok === false && r.errores).toEqual({
      tipoDocumentoId: "Elige un tipo de documento activo.",
    });
  });

  it("si el documento es de otra persona, avisa del posible duplicado y no se guarda", async () => {
    const repo = repositorio();
    repo.respuestaCorreccion = { ok: false, motivo: "duplicado" };

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: CC.id,
      numero: "1000000002",
      motivo: "Número mal digitado en el Excel",
    });

    expect(r).toEqual({
      ok: false,
      mensaje: MENSAJE_DUPLICADO,
      errores: { numero: MENSAJE_DUPLICADO },
    });
  });

  it.each([
    ["una persona que la sesión no ve", ID(77)],
    ["un id que no es un uuid", "1 or 1=1"],
  ])("responde igual ante %s", async (_caso, personaId) => {
    const repo = repositorio();

    const r = await corregirDocumento(repo, {
      personaId,
      tipoDocumentoId: CC.id,
      numero: "1000000001",
      motivo: MOTIVO,
    });

    expect(r).toEqual({ ok: false, mensaje: MENSAJE_NO_ENCONTRADA });
    expect(repo.correcciones).toEqual([]);
  });

  it("con demasiados intentos rechazados, pide esperar", async () => {
    const repo = repositorio();
    repo.respuestaCorreccion = { ok: false, motivo: "limite" };

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: CC.id,
      numero: "1000000001",
      motivo: MOTIVO,
    });

    expect(r).toEqual({ ok: false, mensaje: MENSAJE_LIMITE_CORRECCION });
  });

  it("si la base no deja corregir (RLS), responde como no encontrada", async () => {
    const repo = repositorio();
    repo.respuestaCorreccion = { ok: false, motivo: "no_encontrado" };

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: CC.id,
      numero: "1000000001",
      motivo: MOTIVO,
    });

    expect(r).toEqual({ ok: false, mensaje: MENSAJE_NO_ENCONTRADA });
  });

  it("una falla de la base es un error del servicio", async () => {
    const repo = repositorio();
    repo.falla = true;

    const r = await corregirDocumento(repo, {
      personaId: ana.id,
      tipoDocumentoId: CC.id,
      numero: "1000000001",
      motivo: MOTIVO,
    });

    expect(r).toEqual({ ok: false, mensaje: MENSAJE_ERROR_CORRECCION });
  });

  it("no acepta campos de más", async () => {
    const r = await corregirDocumento(repositorio(), {
      personaId: ana.id,
      tipoDocumentoId: CC.id,
      numero: "1000000001",
      motivo: MOTIVO,
      nombres: "Otro",
    });

    expect(r.ok).toBe(false);
  });
});

describe("datosParaCorregir", () => {
  it("devuelve la persona y los tipos activos, o null si la sesión no la ve", async () => {
    const repo = repositorio();

    expect(await datosParaCorregir(repo, ana.id)).toEqual({
      persona: ana,
      tipos: [TI, CC, CEDULA_EC],
    });
    expect(await datosParaCorregir(repo, ID(77))).toBeNull();
  });
});
