import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  claveSecretaSupabase,
  configuracionIp,
  reiniciarEntornoServidor,
} from "./entorno-servidor";

describe("entorno de servidor", () => {
  beforeEach(() => {
    reiniciarEntornoServidor();
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv("IP_CABECERA_CLIENTE", "");
    vi.stubEnv("IP_PROXIES_CONFIABLES", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    reiniciarEntornoServidor();
  });

  it("sin configuración de IP no lee ninguna cabecera y asume un proxy", () => {
    expect(configuracionIp()).toEqual({ cabecera: undefined, proxiesConfiables: 1 });
  });

  it("lee la cabecera en minúsculas y el número de proxies", () => {
    vi.stubEnv("IP_CABECERA_CLIENTE", "X-Forwarded-For");
    vi.stubEnv("IP_PROXIES_CONFIABLES", "2");

    expect(configuracionIp()).toEqual({ cabecera: "x-forwarded-for", proxiesConfiables: 2 });
  });

  it.each([
    ["IP_CABECERA_CLIENTE", "x forwarded"],
    ["IP_PROXIES_CONFIABLES", "0"],
    ["IP_PROXIES_CONFIABLES", "uno"],
  ])("rechaza %s=%s", (clave, valor) => {
    vi.stubEnv(clave, valor);

    expect(() => configuracionIp()).toThrow(new RegExp(clave));
  });

  it("falla con un mensaje claro si falta la clave secreta", () => {
    expect(() => claveSecretaSupabase()).toThrow(/SUPABASE_SECRET_KEY/);
  });
});
