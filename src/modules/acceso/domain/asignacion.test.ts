import { describe, expect, it } from "vitest";

import {
  ALCANCE_POR_ROL,
  NuevaAsignacion,
  NuevoUsuario,
  puedeAdministrarUsuarios,
  puedeRetirar,
  rolesQuePuedeAsignar,
} from "./asignacion";
import { ROLES } from "./rol";
import { textoAlcance } from "./usuarios";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const USUARIO = ID(1);
const PROGRAMA = ID(2);
const COHORTE = ID(3);
const SEDE = ID(4);

const superadmin = { usuarioId: ID(9), esSuperadministrador: true, programasAdministrados: [] };
const adminA = {
  usuarioId: ID(8),
  esSuperadministrador: false,
  programasAdministrados: [PROGRAMA],
};
const sinAdministracion = {
  usuarioId: ID(7),
  esSuperadministrador: false,
  programasAdministrados: [],
};

describe("alcance que exige cada rol", () => {
  it("cubre todos los roles", () => {
    expect(Object.keys(ALCANCE_POR_ROL).sort()).toEqual([...ROLES].sort());
  });

  it.each([
    ["superadministrador", {}, {}],
    ["administrador_programa", { programaId: PROGRAMA }, { programaId: PROGRAMA }],
    ["consulta", { programaId: PROGRAMA }, { programaId: PROGRAMA }],
    ["coordinador", { cohorteId: COHORTE, sedeId: SEDE }, { cohorteId: COHORTE, sedeId: SEDE }],
    ["monitor_sede", { cohorteId: COHORTE, sedeId: SEDE }, { cohorteId: COHORTE, sedeId: SEDE }],
    ["monitor_sesion", { cohorteId: COHORTE }, { cohorteId: COHORTE }],
  ] as const)("%s: acepta su alcance", (rol, alcance, esperado) => {
    const r = NuevaAsignacion.safeParse({ usuarioId: USUARIO, rol, ...alcance });

    expect(r.data).toEqual({ usuarioId: USUARIO, rol, ...esperado });
  });

  it("descarta el alcance que no corresponde al rol (el formulario envía todos los selectores)", () => {
    const r = NuevaAsignacion.safeParse({
      usuarioId: USUARIO,
      rol: "monitor_sesion",
      programaId: PROGRAMA,
      cohorteId: COHORTE,
      sedeId: SEDE,
    });

    expect(r.data).toEqual({ usuarioId: USUARIO, rol: "monitor_sesion", cohorteId: COHORTE });
  });

  it.each([
    ["administrador_programa", { cohorteId: COHORTE }, "programaId"],
    ["consulta", { programaId: "" }, "programaId"],
    ["coordinador", { cohorteId: COHORTE }, "sedeId"],
    ["monitor_sede", { sedeId: SEDE }, "cohorteId"],
    ["monitor_sesion", {}, "cohorteId"],
  ] as const)("%s: exige %o completo (falta %s)", (rol, alcance, campo) => {
    const r = NuevaAsignacion.safeParse({ usuarioId: USUARIO, rol, ...alcance });

    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0])).toContain(campo);
  });

  it("rechaza roles desconocidos y campos extra", () => {
    expect(NuevaAsignacion.safeParse({ usuarioId: USUARIO, rol: "dueño" }).success).toBe(false);
    expect(
      NuevaAsignacion.safeParse({ usuarioId: USUARIO, rol: "superadministrador", creadoPor: ID(5) })
        .success,
    ).toBe(false);
  });
});

describe("quién asigna y retira", () => {
  it("el superadministrador asigna todos los roles; el administrador, solo los delegables", () => {
    expect(rolesQuePuedeAsignar(superadmin)).toEqual([...ROLES]);
    expect(rolesQuePuedeAsignar(adminA)).toEqual([
      "coordinador",
      "monitor_sede",
      "monitor_sesion",
      "consulta",
    ]);
    expect(rolesQuePuedeAsignar(sinAdministracion)).toEqual([]);
    expect(puedeAdministrarUsuarios(sinAdministracion)).toBe(false);
  });

  it("el administrador retira roles delegables de sus programas, no de otros ni de administración", () => {
    expect(puedeRetirar(adminA, { rol: "coordinador", programaId: PROGRAMA })).toBe(true);
    expect(puedeRetirar(adminA, { rol: "coordinador", programaId: ID(6) })).toBe(false);
    expect(puedeRetirar(adminA, { rol: "administrador_programa", programaId: PROGRAMA })).toBe(
      false,
    );
    expect(puedeRetirar(adminA, { rol: "superadministrador", programaId: null })).toBe(false);
    expect(puedeRetirar(superadmin, { rol: "superadministrador", programaId: null })).toBe(true);
  });
});

describe("NuevoUsuario y textoAlcance", () => {
  it("normaliza el correo y recorta el nombre", () => {
    expect(
      NuevoUsuario.safeParse({ correo: "  Persona@Ejemplo.TEST ", nombre: "  Persona Ficticia " })
        .data,
    ).toEqual({ correo: "persona@ejemplo.test", nombre: "Persona Ficticia" });
    expect(NuevoUsuario.safeParse({ correo: "no-es-correo", nombre: "X Y" }).success).toBe(false);
    expect(NuevoUsuario.safeParse({ correo: "a@b.test", nombre: " " }).success).toBe(false);
  });

  it("describe el alcance de un rol", () => {
    expect(textoAlcance({ programa: null, cohorte: null, sede: null })).toBe("Toda la plataforma");
    expect(textoAlcance({ programa: "Jóvenes creaTIvos", cohorte: null, sede: null })).toBe(
      "Jóvenes creaTIvos",
    );
    expect(textoAlcance({ programa: "Jóvenes creaTIvos", cohorte: "JC 2027", sede: "BOG" })).toBe(
      "JC 2027 · BOG",
    );
  });
});
