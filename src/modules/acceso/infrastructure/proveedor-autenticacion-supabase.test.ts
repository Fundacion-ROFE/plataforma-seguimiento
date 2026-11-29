import { describe, expect, it } from "vitest";

import { traducirError } from "./proveedor-autenticacion-supabase";

describe("traducirError", () => {
  it.each([
    [429, "limite"],
    [400, "credenciales"],
    [403, "credenciales"],
    [422, "credenciales"],
    [500, "servicio"],
    [503, "servicio"],
    [undefined, "servicio"],
  ] as const)("estado %s → %s", (status, motivo) => {
    expect(traducirError({ status })).toEqual({ ok: false, motivo });
  });
});
