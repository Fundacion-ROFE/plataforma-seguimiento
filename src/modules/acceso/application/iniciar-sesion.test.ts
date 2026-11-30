import { describe, expect, it } from "vitest";

import { LimitadorFalso, ProveedorFalso, RegistroFalso } from "./falsos";
import {
  iniciarSesionConClave,
  iniciarSesionConEnlace,
  MENSAJE_CLAVE_BLOQUEADA,
  MENSAJE_CREDENCIALES,
  MENSAJE_ENLACE_BLOQUEADO,
  MENSAJE_ENLACE_ENVIADO,
  MENSAJE_SERVICIO,
} from "./iniciar-sesion";

const RETORNO = "http://localhost:3000/auth/confirmar";
const IP = "203.0.113.7";

function dependencias(maximo?: number) {
  return {
    proveedor: new ProveedorFalso(),
    limitador: new LimitadorFalso(maximo),
    registro: new RegistroFalso(),
  };
}

describe("iniciarSesionConEnlace", () => {
  it("normaliza el correo, registra el intento con la IP y envía el enlace", async () => {
    const deps = dependencias();

    const resultado = await iniciarSesionConEnlace(
      deps,
      { correo: "  Ana.Ficticia@Ejemplo.TEST " },
      RETORNO,
      IP,
    );

    expect(resultado).toEqual({ ok: true, mensaje: MENSAJE_ENLACE_ENVIADO });
    expect(deps.limitador.llamadas).toEqual([
      { metodo: "enlace", correo: "ana.ficticia@ejemplo.test", ip: IP },
    ]);
    expect(deps.proveedor.llamadas).toEqual([
      { metodo: "enviarEnlace", args: ["ana.ficticia@ejemplo.test", RETORNO] },
    ]);
  });

  it("responde igual si el correo no tiene cuenta (no revela qué correos existen)", async () => {
    const deps = dependencias();
    deps.proveedor.respuesta = { ok: false, motivo: "credenciales" };

    const resultado = await iniciarSesionConEnlace(
      deps,
      { correo: "nadie@ejemplo.test" },
      RETORNO,
      IP,
    );

    expect(resultado).toEqual({ ok: true, mensaje: MENSAJE_ENLACE_ENVIADO });
  });

  it("responde igual si Supabase limitó los envíos a ese correo (el 429 solo ocurre con cuentas existentes)", async () => {
    const deps = dependencias();
    deps.proveedor.respuesta = { ok: false, motivo: "limite" };

    const resultado = await iniciarSesionConEnlace(
      deps,
      { correo: "existe@ejemplo.test" },
      RETORNO,
      IP,
    );

    expect(resultado).toEqual({ ok: true, mensaje: MENSAJE_ENLACE_ENVIADO });
  });

  it("al superar el límite da el mensaje genérico más el aviso de esperar, sin llamar a Auth", async () => {
    const deps = dependencias(3);
    for (let i = 0; i < 3; i++) {
      await iniciarSesionConEnlace(deps, { correo: "a@ejemplo.test" }, RETORNO, IP);
    }

    const resultado = await iniciarSesionConEnlace(deps, { correo: "a@ejemplo.test" }, RETORNO, IP);

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_ENLACE_BLOQUEADO });
    expect(MENSAJE_ENLACE_BLOQUEADO).toBe(
      `${MENSAJE_ENLACE_ENVIADO} Intenta de nuevo en unos minutos.`,
    );
    expect(deps.proveedor.llamadas).toHaveLength(3);
  });

  it("si no se puede consultar el límite, no deja pasar", async () => {
    const deps = dependencias();
    deps.limitador.falla = true;

    const resultado = await iniciarSesionConEnlace(deps, { correo: "a@ejemplo.test" }, RETORNO, IP);

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_SERVICIO });
    expect(deps.proveedor.llamadas).toEqual([]);
  });

  it("avisa si el servicio falla", async () => {
    const deps = dependencias();
    deps.proveedor.respuesta = { ok: false, motivo: "servicio" };

    const resultado = await iniciarSesionConEnlace(deps, { correo: "a@ejemplo.test" }, RETORNO, IP);

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_SERVICIO });
  });

  it.each([{}, { correo: "" }, { correo: "no-es-correo" }, { correo: 123 }, null])(
    "rechaza datos inválidos sin gastar intentos ni llamar a Auth: %j",
    async (entrada) => {
      const deps = dependencias();

      const resultado = await iniciarSesionConEnlace(deps, entrada, RETORNO, IP);

      expect(resultado.ok).toBe(false);
      expect(deps.limitador.llamadas).toEqual([]);
      expect(deps.proveedor.llamadas).toEqual([]);
    },
  );

  it("da el error en el campo correo", async () => {
    const resultado = await iniciarSesionConEnlace(
      dependencias(),
      { correo: "sin-arroba" },
      RETORNO,
      IP,
    );

    expect(resultado).toMatchObject({ ok: false, errores: { correo: expect.any(String) } });
  });

  it("rechaza campos extra", async () => {
    const deps = dependencias();

    const resultado = await iniciarSesionConEnlace(
      deps,
      { correo: "a@ejemplo.test", rol: "superadministrador" },
      RETORNO,
      IP,
    );

    expect(resultado.ok).toBe(false);
    expect(deps.proveedor.llamadas).toEqual([]);
  });
});

describe("iniciarSesionConClave", () => {
  it("entra con correo normalizado y contraseña, registrando el intento", async () => {
    const deps = dependencias();

    const resultado = await iniciarSesionConClave(
      deps,
      { correo: "Monitor@Ejemplo.test", clave: "clave-ficticia" },
      null,
    );

    expect(resultado).toEqual({ ok: true });
    expect(deps.limitador.llamadas).toEqual([
      { metodo: "clave", correo: "monitor@ejemplo.test", ip: null },
    ]);
    expect(deps.proveedor.llamadas[0]?.args).toEqual(["monitor@ejemplo.test", "clave-ficticia"]);
  });

  it("da un mensaje genérico si las credenciales no son correctas", async () => {
    const deps = dependencias();
    deps.proveedor.respuesta = { ok: false, motivo: "credenciales" };

    const resultado = await iniciarSesionConClave(
      deps,
      { correo: "a@ejemplo.test", clave: "otra" },
      IP,
    );

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_CREDENCIALES });
  });

  it("el sexto intento del mismo correo se bloquea sin llamar a Auth; otro correo sigue", async () => {
    const deps = dependencias(5);
    deps.proveedor.respuesta = { ok: false, motivo: "credenciales" };
    for (let i = 0; i < 5; i++) {
      await iniciarSesionConClave(deps, { correo: "a@ejemplo.test", clave: "mala" }, IP);
    }

    const sexto = await iniciarSesionConClave(
      deps,
      { correo: "a@ejemplo.test", clave: "mala" },
      IP,
    );
    const otro = await iniciarSesionConClave(deps, { correo: "b@ejemplo.test", clave: "mala" }, IP);

    expect(sexto).toEqual({ ok: false, mensaje: MENSAJE_CLAVE_BLOQUEADA });
    expect(deps.registro.eventos).toEqual([{ evento: "ingreso_bloqueado", metodo: "clave" }]);
    expect(MENSAJE_CLAVE_BLOQUEADA).toBe(
      `${MENSAJE_CREDENCIALES} Intenta de nuevo en unos minutos.`,
    );
    expect(otro).toEqual({ ok: false, mensaje: MENSAJE_CREDENCIALES });
    expect(deps.proveedor.llamadas).toHaveLength(6);
  });

  it("si Supabase Auth limita (429), da el mismo mensaje de bloqueo", async () => {
    const deps = dependencias();
    deps.proveedor.respuesta = { ok: false, motivo: "limite" };

    const resultado = await iniciarSesionConClave(
      deps,
      { correo: "a@ejemplo.test", clave: "x" },
      IP,
    );

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_CLAVE_BLOQUEADA });
  });

  it("si no se puede consultar el límite, no deja pasar", async () => {
    const deps = dependencias();
    deps.limitador.falla = true;

    const resultado = await iniciarSesionConClave(
      deps,
      { correo: "a@ejemplo.test", clave: "x" },
      IP,
    );

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_SERVICIO });
    expect(deps.proveedor.llamadas).toEqual([]);
    expect(deps.registro.eventos).toEqual([
      { evento: "limite_no_disponible", metodo: "clave", detalle: "base caída" },
    ]);
    expect(JSON.stringify(deps.registro.eventos)).not.toContain("a@ejemplo.test");
  });

  it("avisa si el servicio falla", async () => {
    const deps = dependencias();
    deps.proveedor.respuesta = { ok: false, motivo: "servicio" };

    const resultado = await iniciarSesionConClave(
      deps,
      { correo: "a@ejemplo.test", clave: "x" },
      IP,
    );

    expect(resultado).toEqual({ ok: false, mensaje: MENSAJE_SERVICIO });
  });

  it("exige la contraseña sin gastar intentos", async () => {
    const deps = dependencias();

    const resultado = await iniciarSesionConClave(
      deps,
      { correo: "a@ejemplo.test", clave: "" },
      IP,
    );

    expect(resultado).toMatchObject({ ok: false, errores: { clave: expect.any(String) } });
    expect(deps.limitador.llamadas).toEqual([]);
    expect(deps.proveedor.llamadas).toEqual([]);
  });
});
