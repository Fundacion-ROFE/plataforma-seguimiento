import { describe, expect, it } from "vitest";

import {
  inicioPorRol,
  puedeVerVistaDe,
  ROLES,
  rolesDe,
  rolesDesdeClaim,
  VISTA_INICIAL,
  VISTA_SIN_ACCESO,
} from "./rol";

describe("inicioPorRol (criterio 2 de HU-01: cada rol llega a su vista inicial)", () => {
  it.each([
    ["superadministrador", "/plataforma"],
    ["administrador_programa", "/programa"],
    ["coordinador", "/sedes"],
    ["consulta", "/indicadores"],
    ["monitor_sede", "/pendientes"],
    ["monitor_sesion", "/sesiones"],
  ] as const)("%s llega a %s", (rol, vista) => {
    expect(inicioPorRol([rol])).toBe(vista);
  });

  it("cada rol tiene una vista distinta", () => {
    expect(new Set(ROLES.map((rol) => VISTA_INICIAL[rol])).size).toBe(ROLES.length);
  });

  it("sin roles lleva a la vista de sin acceso (criterio 1)", () => {
    expect(inicioPorRol([])).toBe(VISTA_SIN_ACCESO);
  });

  it("con varios roles gana el de mayor alcance, sin importar el orden", () => {
    expect(inicioPorRol(["monitor_sesion", "monitor_sede"])).toBe("/pendientes");
    expect(inicioPorRol(["monitor_sede", "coordinador"])).toBe("/sedes");
    expect(inicioPorRol(["consulta", "superadministrador", "monitor_sede"])).toBe("/plataforma");
    expect(inicioPorRol(["monitor_sede", "consulta"])).toBe("/indicadores");
  });

  it("ignora valores que no son roles", () => {
    expect(inicioPorRol(["admin", 42, null, "MONITOR_SEDE"])).toBe(VISTA_SIN_ACCESO);
    expect(inicioPorRol(["intruso", "monitor_sesion"])).toBe("/sesiones");
  });
});

describe("rolesDe", () => {
  it("quita repetidos y ordena por alcance", () => {
    expect(rolesDe(["monitor_sesion", "coordinador", "monitor_sesion"])).toEqual([
      "coordinador",
      "monitor_sesion",
    ]);
  });
});

describe("puedeVerVistaDe", () => {
  it("solo con el rol exacto", () => {
    expect(puedeVerVistaDe(["monitor_sede"], "monitor_sede")).toBe(true);
    expect(puedeVerVistaDe(["monitor_sede"], "coordinador")).toBe(false);
    expect(puedeVerVistaDe(["superadministrador"], "coordinador")).toBe(false);
    expect(puedeVerVistaDe([], "monitor_sesion")).toBe(false);
  });
});

describe("rolesDesdeClaim (claim roles_app del Auth Hook)", () => {
  it("lee los roles del claim", () => {
    const claim = [
      { rol: "monitor_sesion", programa_id: null, cohorte_id: null, sede_id: null },
      { rol: "monitor_sede", programa_id: null, cohorte_id: null, sede_id: "s1" },
    ];
    expect(rolesDesdeClaim(claim)).toEqual(["monitor_sede", "monitor_sesion"]);
  });

  it.each([undefined, null, "superadministrador", {}, [null, "x", { otro: 1 }]])(
    "tolera un claim ausente o mal formado: %j",
    (claim) => {
      expect(rolesDesdeClaim(claim)).toEqual([]);
    },
  );
});
