import { describe, expect, it } from "vitest";

import { ipCliente, ipParaLimite, sujetoLimiteIp } from "./ip-cliente";

const conCabeceras = (valores: Record<string, string>) => new Headers(valores);

describe("ipCliente", () => {
  it("sin cabecera configurada no lee ninguna (no confía en el navegador)", () => {
    const cabeceras = conCabeceras({
      "x-forwarded-for": "203.0.113.7",
      "x-real-ip": "203.0.113.7",
    });

    expect(ipCliente(cabeceras, { cabecera: undefined, proxiesConfiables: 1 })).toBeNull();
  });

  it("Nginx con X-Real-IP: lee el valor que pone el proxy", () => {
    const cabeceras = conCabeceras({ "x-real-ip": "198.51.100.20" });

    expect(ipCliente(cabeceras, { cabecera: "x-real-ip", proxiesConfiables: 1 })).toBe(
      "198.51.100.20",
    );
  });

  it("X-Forwarded-For: toma el último valor (el que agregó el proxy de confianza), no el primero", () => {
    // El cliente mandó "1.1.1.1" para suplantar; el proxy agregó la IP real al final.
    const cabeceras = conCabeceras({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" });

    expect(ipCliente(cabeceras, { cabecera: "x-forwarded-for", proxiesConfiables: 1 })).toBe(
      "203.0.113.7",
    );
  });

  it("con dos proxies de confianza toma el penúltimo valor", () => {
    const cabeceras = conCabeceras({
      "x-forwarded-for": "1.1.1.1, 203.0.113.7, 10.0.0.2",
    });

    expect(ipCliente(cabeceras, { cabecera: "x-forwarded-for", proxiesConfiables: 2 })).toBe(
      "203.0.113.7",
    );
  });

  it("Vercel (x-vercel-forwarded-for, un solo valor)", () => {
    const cabeceras = conCabeceras({ "x-vercel-forwarded-for": "203.0.113.7" });

    expect(ipCliente(cabeceras, { cabecera: "x-vercel-forwarded-for", proxiesConfiables: 1 })).toBe(
      "203.0.113.7",
    );
  });

  it("acepta IPv6", () => {
    const cabeceras = conCabeceras({ "x-real-ip": "2001:db8::1" });

    expect(ipCliente(cabeceras, { cabecera: "x-real-ip", proxiesConfiables: 1 })).toBe(
      "2001:db8::1",
    );
  });

  it.each([
    ["sin la cabecera", {}],
    ["vacía", { "x-real-ip": "" }],
    ["texto que no es IP", { "x-real-ip": "no-es-ip" }],
    ["IP con puerto", { "x-real-ip": "203.0.113.7:443" }],
    ["inyección", { "x-real-ip": "203.0.113.7; drop table" }],
  ])("devuelve null si la cabecera viene %s", (_caso, valores) => {
    expect(
      ipCliente(conCabeceras(valores), { cabecera: "x-real-ip", proxiesConfiables: 1 }),
    ).toBeNull();
  });

  it("devuelve null si hay menos valores que proxies de confianza", () => {
    const cabeceras = conCabeceras({ "x-forwarded-for": "203.0.113.7" });

    expect(ipCliente(cabeceras, { cabecera: "x-forwarded-for", proxiesConfiables: 2 })).toBeNull();
  });
});

describe("sujetoLimiteIp (lo que cuenta el límite por IP)", () => {
  it.each([
    ["203.0.113.7", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["::FFFF:203.0.113.7", "203.0.113.7"],
    ["2001:db8:abcd:12:1:2:3:4", "2001:db8:abcd:12::/64"],
    ["2001:0db8:abcd:0012:ffff:ffff:ffff:ffff", "2001:db8:abcd:12::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    ["64:ff9b::192.0.2.33", "64:ff9b:0:0::/64"],
  ])("%s → %s", (ip, sujeto) => {
    expect(sujetoLimiteIp(ip)).toBe(sujeto);
  });

  it("dos direcciones de la misma red /64 cuentan como una sola", () => {
    expect(sujetoLimiteIp("2001:db8:1:2::aaaa")).toBe(sujetoLimiteIp("2001:db8:1:2:ffff::1"));
    expect(sujetoLimiteIp("2001:db8:1:2::aaaa")).not.toBe(sujetoLimiteIp("2001:db8:1:3::aaaa"));
  });

  it.each([null, "", "no-es-ip"])("devuelve null para %j", (ip) => {
    expect(sujetoLimiteIp(ip)).toBeNull();
  });

  it("ipParaLimite combina la cabecera de confianza con la normalización", () => {
    const cabeceras = new Headers({ "x-real-ip": "2001:db8:1:2::99" });

    expect(ipParaLimite(cabeceras, { cabecera: "x-real-ip", proxiesConfiables: 1 })).toBe(
      "2001:db8:1:2::/64",
    );
  });
});
