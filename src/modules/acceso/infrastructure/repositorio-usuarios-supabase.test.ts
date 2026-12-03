import { describe, expect, it } from "vitest";

import { traducirError } from "./repositorio-usuarios-supabase";

describe("traducirError (usuarios y roles)", () => {
  it.each([
    ["23505", "duplicado"],
    ["42501", "sin_permiso"],
    ["55000", "bloqueado"],
    ["23514", "invalido"],
    ["23503", "invalido"],
    ["P0002", "no_encontrado"],
    ["XX000", "servicio"],
  ])("el código %s es %s", (code, motivo) => {
    expect(traducirError({ code, message: "detalle" })).toEqual({
      ok: false,
      motivo,
      detalle: "detalle",
    });
  });
});
