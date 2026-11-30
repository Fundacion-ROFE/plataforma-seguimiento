import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { entornoPublico, reiniciarEntorno } from "./entorno";

const VALIDO = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_ficticia",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
};

describe("entornoPublico", () => {
  beforeEach(() => reiniciarEntorno());
  afterEach(() => {
    vi.unstubAllEnvs();
    reiniciarEntorno();
  });

  it("devuelve las variables válidas", () => {
    for (const [clave, valor] of Object.entries(VALIDO)) vi.stubEnv(clave, valor);

    expect(entornoPublico()).toEqual(VALIDO);
  });

  it("falla con un mensaje claro si falta una variable", () => {
    for (const [clave, valor] of Object.entries(VALIDO)) vi.stubEnv(clave, valor);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");

    expect(() => entornoPublico()).toThrow(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rechaza URLs que no son http o https", () => {
    for (const [clave, valor] of Object.entries(VALIDO)) vi.stubEnv(clave, valor);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "javascript:alert(1)");

    expect(() => entornoPublico()).toThrow(/NEXT_PUBLIC_APP_URL/);
  });
});
