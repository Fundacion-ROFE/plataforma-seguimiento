import { describe, expect, it } from "vitest";

import { asegurarSupabaseLocal, SupabaseNoLocalError } from "./barrera-supabase-local";

describe("asegurarSupabaseLocal", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"])(
    "acepta Supabase local: %s",
    (url) => {
      expect(asegurarSupabaseLocal(url)).toBe(url);
    },
  );

  it.each([
    "https://abcdefgh.supabase.co",
    "https://localhost.otro-dominio.test",
    "http://127.0.0.1.nip.io:54321",
    "no-es-url",
    "",
    undefined,
  ])("bloquea todo lo que no sea local: %s", (url) => {
    expect(() => asegurarSupabaseLocal(url)).toThrow(SupabaseNoLocalError);
  });
});
