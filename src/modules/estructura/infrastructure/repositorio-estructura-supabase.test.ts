import { describe, expect, it } from "vitest";

import { traducirError } from "./repositorio-estructura-supabase";

describe("traducirError (estructura)", () => {
  it.each([
    ["23505", "duplicado"],
    ["42501", "sin_permiso"],
    ["55000", "cerrada"],
    ["23514", "invalido"],
    ["23503", "invalido"],
    ["22023", "invalido"],
    ["P0002", "no_encontrado"],
    ["XX000", "servicio"],
  ])("código %s → %s", (code, motivo) => {
    expect(traducirError({ code, message: "detalle" })).toEqual({
      ok: false,
      motivo,
      detalle: "detalle",
    });
  });
});
