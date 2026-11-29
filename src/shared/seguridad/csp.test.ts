import { describe, expect, it } from "vitest";

import { nuevoNonce, politicaCSP } from "./csp";

const directiva = (csp: string, nombre: string) =>
  csp.split("; ").find((d) => d.startsWith(`${nombre} `)) ?? "";

describe("politicaCSP", () => {
  it("permite scripts solo con el nonce de la petición", () => {
    const csp = politicaCSP("abc123", "http://127.0.0.1:54321");

    expect(directiva(csp, "script-src")).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("solo en desarrollo agrega 'unsafe-eval'", () => {
    expect(politicaCSP("n", "http://127.0.0.1:54321", true)).toContain("'unsafe-eval'");
  });

  it("deja conectar con Supabase local (http y ws)", () => {
    const csp = politicaCSP("n", "http://127.0.0.1:54321");

    expect(directiva(csp, "connect-src")).toBe(
      "connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321",
    );
  });

  it("deja conectar con Supabase en la nube (https y wss)", () => {
    const csp = politicaCSP("n", "https://proyecto.supabase.co");

    expect(directiva(csp, "connect-src")).toBe(
      "connect-src 'self' https://proyecto.supabase.co wss://proyecto.supabase.co",
    );
  });

  it("bloquea objetos, marcos y formularios hacia otros sitios", () => {
    const csp = politicaCSP("n", "http://127.0.0.1:54321");

    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("base-uri 'self'");
  });
});

describe("nuevoNonce", () => {
  it("es distinto en cada petición", () => {
    const nonces = new Set(Array.from({ length: 50 }, () => nuevoNonce()));

    expect(nonces.size).toBe(50);
  });
});
