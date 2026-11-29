import { describe, expect, it } from "vitest";

import { ProveedorFalso } from "./falsos";
import {
  iniciarSesionConClave,
  iniciarSesionConEnlace,
  MENSAJE_CREDENCIALES,
  MENSAJE_ENLACE_ENVIADO,
  MENSAJE_LIMITE,
  MENSAJE_SERVICIO,
} from "./iniciar-sesion";

const RETORNO = "http://localhost:3000/auth/confirmar";

describe("iniciarSesionConEnlace", () => {
  it("normaliza el correo y envía el enlace con la URL de retorno", async () => {
    const proveedor = new ProveedorFalso();

    const resultado = await iniciarSesionConEnlace(
      proveedor,
      { correo: "  Ana.Ficticia@Ejemplo.TEST " },
      RETORNO,
    );

    expect(resultado).toEqual({ ok: true, mensaje: MENSAJE_ENLACE_ENVIADO });
    expect(proveedor.llamadas).toEqual([
      { metodo: "enviarEnlace", args: ["ana.ficticia@ejemplo.test", RETORNO] },
    ]);
  });

  it("responde igual si el correo no tiene cuenta (no revela qué correos existen)", async () => {
    const proveedor = new ProveedorFalso();
    proveedor.respuesta = { ok: false, motivo: "credenciales" };

    const resultado = await iniciarSesionConEnlace(
      proveedor,
      { correo: "nadie@ejemplo.test" },
      RETORNO,
    );

    expect(resultado).toEqual({ ok: true, mensaje: MENSAJE_ENLACE_ENVIADO });
  });

  it("responde igual si Supabase limitó los envíos a ese correo (el 429 solo ocurre con cuentas existentes)", async () => {
    const proveedor = new ProveedorFalso();
    proveedor.respuesta = { ok: false, motivo: "limite" };

    const resultado = await iniciarSesionConEnlace(
      proveedor,
      { correo: "existe@ejemplo.test" },
      RETORNO,
    );

    expect(resultado).toEqual({ ok: true, mensaje: MENSAJE_ENLACE_ENVIADO });
  });

  it("avisa si el servicio falla", async () => {
    const proveedor = new ProveedorFalso();
    proveedor.respuesta = { ok: false, motivo: "servicio" };

    const resultado = await iniciarSesionConEnlace(
      proveedor,
      { correo: "a@ejemplo.test" },
      RETORNO,
    );

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_SERVICIO });
  });

  it.each([{}, { correo: "" }, { correo: "no-es-correo" }, { correo: 123 }, null])(
    "rechaza datos inválidos sin llamar al proveedor: %j",
    async (entrada) => {
      const proveedor = new ProveedorFalso();

      const resultado = await iniciarSesionConEnlace(proveedor, entrada, RETORNO);

      expect(resultado.ok).toBe(false);
      expect(proveedor.llamadas).toEqual([]);
    },
  );

  it("da el error en el campo correo", async () => {
    const resultado = await iniciarSesionConEnlace(
      new ProveedorFalso(),
      { correo: "sin-arroba" },
      RETORNO,
    );

    expect(resultado).toMatchObject({ ok: false, errores: { correo: expect.any(String) } });
  });

  it("rechaza campos extra", async () => {
    const proveedor = new ProveedorFalso();

    const resultado = await iniciarSesionConEnlace(
      proveedor,
      { correo: "a@ejemplo.test", rol: "superadministrador" },
      RETORNO,
    );

    expect(resultado.ok).toBe(false);
    expect(proveedor.llamadas).toEqual([]);
  });
});

describe("iniciarSesionConClave", () => {
  it("entra con correo normalizado y contraseña", async () => {
    const proveedor = new ProveedorFalso();

    const resultado = await iniciarSesionConClave(proveedor, {
      correo: "Monitor@Ejemplo.test",
      clave: "clave-ficticia",
    });

    expect(resultado).toEqual({ ok: true });
    expect(proveedor.llamadas[0]?.args).toEqual(["monitor@ejemplo.test", "clave-ficticia"]);
  });

  it("da un mensaje genérico si las credenciales no son correctas", async () => {
    const proveedor = new ProveedorFalso();
    proveedor.respuesta = { ok: false, motivo: "credenciales" };

    const resultado = await iniciarSesionConClave(proveedor, {
      correo: "a@ejemplo.test",
      clave: "otra",
    });

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_CREDENCIALES });
  });

  it("avisa si el servicio falla", async () => {
    const proveedor = new ProveedorFalso();
    proveedor.respuesta = { ok: false, motivo: "servicio" };

    const resultado = await iniciarSesionConClave(proveedor, {
      correo: "a@ejemplo.test",
      clave: "x",
    });

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_SERVICIO });
  });

  it("avisa si hubo demasiados intentos", async () => {
    const proveedor = new ProveedorFalso();
    proveedor.respuesta = { ok: false, motivo: "limite" };

    const resultado = await iniciarSesionConClave(proveedor, {
      correo: "a@ejemplo.test",
      clave: "x",
    });

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_LIMITE });
  });

  it("exige la contraseña", async () => {
    const proveedor = new ProveedorFalso();

    const resultado = await iniciarSesionConClave(proveedor, {
      correo: "a@ejemplo.test",
      clave: "",
    });

    expect(resultado).toMatchObject({ ok: false, errores: { clave: expect.any(String) } });
    expect(proveedor.llamadas).toEqual([]);
  });
});
