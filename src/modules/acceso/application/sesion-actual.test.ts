import { describe, expect, it } from "vitest";

import { datosEnlaceDesdeUrl } from "./datos-enlace";
import { LimitadorFalso, ProveedorFalso, RegistroFalso, RepositorioFalso } from "./falsos";
import {
  cerrarSesion,
  confirmarEnlace,
  obtenerSesionActual,
  resolverVistaInicial,
} from "./sesion-actual";

const CUENTA = { id: "u-1", correo: "persona@ejemplo.test" };

function proveedorCon(cuenta: typeof CUENTA | null) {
  const proveedor = new ProveedorFalso();
  proveedor.cuenta = cuenta;
  return proveedor;
}

describe("obtenerSesionActual", () => {
  it("sin sesión devuelve null", async () => {
    expect(await obtenerSesionActual(proveedorCon(null), new RepositorioFalso())).toBeNull();
  });

  it("una cuenta de Auth sin usuario en la plataforma queda sin roles (criterio 1)", async () => {
    const sesion = await obtenerSesionActual(proveedorCon(CUENTA), new RepositorioFalso());

    expect(sesion).toEqual({ usuarioId: "u-1", correo: CUENTA.correo, nombre: null, roles: [] });
    expect(resolverVistaInicial(sesion!)).toBe("/sin-acceso");
  });

  it("un usuario desactivado pierde sus roles", async () => {
    const repositorio = new RepositorioFalso({
      "u-1": { nombre: "Persona", activo: false, roles: ["coordinador"] },
    });

    const sesion = await obtenerSesionActual(proveedorCon(CUENTA), repositorio);

    expect(sesion?.roles).toEqual([]);
    expect(resolverVistaInicial(sesion!)).toBe("/sin-acceso");
  });

  it("un usuario activo conserva sus roles y llega a su vista (criterio 2)", async () => {
    const repositorio = new RepositorioFalso({
      "u-1": { nombre: "Persona", activo: true, roles: ["monitor_sede", "monitor_sesion"] },
    });

    const sesion = await obtenerSesionActual(proveedorCon(CUENTA), repositorio);

    expect(sesion).toMatchObject({ nombre: "Persona", roles: ["monitor_sede", "monitor_sesion"] });
    expect(resolverVistaInicial(sesion!)).toBe("/pendientes");
  });
});

function dependenciasEnlace(maximo?: number) {
  return {
    proveedor: new ProveedorFalso(),
    limitador: new LimitadorFalso(maximo),
    registro: new RegistroFalso(),
  };
}

const ENLACE = { tipo: "codigo", codigo: "abc" } as const;
const IP = "203.0.113.7";

describe("confirmarEnlace", () => {
  it("sin datos de enlace válidos no llama a Auth ni gasta intentos", async () => {
    const deps = dependenciasEnlace();

    expect(await confirmarEnlace(deps, null, IP)).toEqual({ ok: false, motivo: "enlace" });
    expect(deps.proveedor.llamadas).toEqual([]);
    expect(deps.limitador.llamadas).toEqual([]);
  });

  it("registra el intento por IP (sin correo) y canjea el enlace", async () => {
    const deps = dependenciasEnlace();

    expect(await confirmarEnlace(deps, ENLACE, IP)).toEqual({ ok: true });
    expect(deps.limitador.llamadas).toEqual([{ metodo: "confirmar", correo: null, ip: IP }]);
    expect(deps.proveedor.llamadas).toEqual([{ metodo: "confirmarEnlace", args: [ENLACE] }]);
  });

  it("un enlace vencido o inválido para Auth vuelve como error de enlace", async () => {
    const deps = dependenciasEnlace();
    deps.proveedor.respuesta = { ok: false, motivo: "credenciales" };

    expect(await confirmarEnlace(deps, ENLACE, IP)).toEqual({ ok: false, motivo: "enlace" });
  });

  it("al superar el límite por IP no llama a Auth y lo deja registrado", async () => {
    const deps = dependenciasEnlace(0);

    expect(await confirmarEnlace(deps, ENLACE, IP)).toEqual({ ok: false, motivo: "limite" });
    expect(deps.proveedor.llamadas).toEqual([]);
    expect(deps.registro.eventos).toEqual([{ evento: "ingreso_bloqueado", metodo: "confirmar" }]);
  });

  it("si no se puede consultar el límite, no deja pasar", async () => {
    const deps = dependenciasEnlace();
    deps.limitador.falla = true;

    expect(await confirmarEnlace(deps, ENLACE, IP)).toEqual({ ok: false, motivo: "servicio" });
    expect(deps.proveedor.llamadas).toEqual([]);
  });
});

describe("cerrarSesion", () => {
  it("cerrar sesión deja sin cuenta", async () => {
    const proveedor = proveedorCon(CUENTA);

    await cerrarSesion(proveedor);

    expect(await proveedor.cuentaActual()).toBeNull();
  });
});

describe("datosEnlaceDesdeUrl", () => {
  it("lee el código PKCE", () => {
    expect(datosEnlaceDesdeUrl(new URLSearchParams("code=abc123"))).toEqual({
      tipo: "codigo",
      codigo: "abc123",
    });
  });

  it("lee el token_hash con su tipo", () => {
    expect(datosEnlaceDesdeUrl(new URLSearchParams("token_hash=h1&type=email"))).toEqual({
      tipo: "token",
      tokenHash: "h1",
      tipoOtp: "email",
    });
  });

  it.each([
    "",
    "token_hash=h1",
    "token_hash=h1&type=recovery",
    "type=email",
    "next=https://otro.test",
    "code=abc&next=https://otro.test",
    "code=abc&code=def",
    "code=",
    "code=abc%3Cscript%3E",
    `code=${"a".repeat(513)}`,
  ])("rechaza parámetros incompletos o de otro tipo: %s", (consulta) => {
    expect(datosEnlaceDesdeUrl(new URLSearchParams(consulta))).toBeNull();
  });
});
