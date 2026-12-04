import { describe, expect, it } from "vitest";

import { panelUsuarios, quienAdministraUsuarios, vistaUsuario } from "./consultar-usuarios";
import { RegistroFalso } from "./falsos";
import { ProveedorCuentasFalso, RepositorioUsuariosFalso, usuarioFalso } from "./falsos-usuarios";
import {
  asignarRol,
  crearUsuario,
  desactivarUsuario,
  MENSAJE_DATOS,
  MENSAJE_SIN_PERMISO,
  reactivarUsuario,
  retirarRol,
} from "./gestionar-usuarios";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const PROGRAMA = ID(2);
const COHORTE = ID(3);
const SEDE = ID(4);

const superadmin = { usuarioId: ID(9), esSuperadministrador: true, programasAdministrados: [] };
const adminA = {
  usuarioId: ID(8),
  esSuperadministrador: false,
  programasAdministrados: [PROGRAMA],
};
const monitor = { usuarioId: ID(7), esSuperadministrador: false, programasAdministrados: [] };

function dependencias() {
  return {
    repo: new RepositorioUsuariosFalso(),
    cuentas: new ProveedorCuentasFalso(),
    registro: new RegistroFalso(),
  };
}

describe("crearUsuario", () => {
  const entrada = { correo: "Nueva.Persona@Ejemplo.test", nombre: "Nueva Persona" };

  it("crea la cuenta de Auth y luego el usuario con la sesión de quien la crea", async () => {
    const d = dependencias();

    const r = await crearUsuario(d, adminA, entrada);

    expect(r).toMatchObject({ ok: true, id: "cuenta-nueva" });
    expect(d.cuentas.llamadas).toEqual([
      { metodo: "crearCuenta", args: ["nueva.persona@ejemplo.test"] },
    ]);
    expect(d.repo.escrituras).toEqual([
      {
        metodo: "crearUsuario",
        args: [
          { id: "cuenta-nueva", correo: "nueva.persona@ejemplo.test", nombre: "Nueva Persona" },
        ],
      },
    ]);
  });

  it("quien no administra usuarios no llega a crear la cuenta", async () => {
    const d = dependencias();

    const r = await crearUsuario(d, monitor, entrada);

    expect(r).toEqual({ ok: false, mensaje: MENSAJE_SIN_PERMISO });
    expect(d.cuentas.llamadas).toEqual([]);
  });

  it("si el usuario no se puede guardar, borra la cuenta recién creada", async () => {
    const d = dependencias();
    d.repo.respuesta = { ok: false, motivo: "sin_permiso" };

    const r = await crearUsuario(d, adminA, entrada);

    expect(r.ok).toBe(false);
    expect(d.cuentas.llamadas.map((l) => l.metodo)).toEqual(["crearCuenta", "eliminarCuenta"]);
    expect(d.cuentas.llamadas[1]?.args).toEqual(["cuenta-nueva"]);
    expect(d.registro.eventos).toEqual([]);
  });

  it("si guardar el usuario lanza una excepción, también borra la cuenta y avisa del servicio", async () => {
    const d = dependencias();
    d.repo.crearUsuario = () => Promise.reject(new Error("red caída"));

    const r = await crearUsuario(d, adminA, entrada);

    expect(r).toEqual({
      ok: false,
      mensaje: "No pudimos guardar el cambio. Intenta de nuevo en unos minutos.",
    });
    expect(d.cuentas.llamadas.map((l) => l.metodo)).toEqual(["crearCuenta", "eliminarCuenta"]);
    expect(d.registro.eventos).toEqual([]);
  });

  it("si la excepción llega después de que la base guardó el usuario (timeout), no borra la cuenta ni anota nada", async () => {
    const d = dependencias();
    d.repo.crearUsuario = () => Promise.reject(new Error("timeout"));
    d.repo.detalles = [usuarioFalso({ id: "cuenta-nueva" })];

    const r = await crearUsuario(d, adminA, entrada);

    expect(r.ok).toBe(true);
    expect(d.cuentas.llamadas.map((l) => l.metodo)).toEqual(["crearCuenta"]);
    expect(d.registro.eventos).toEqual([]);
  });

  it("si tampoco se puede comprobar si el usuario quedó guardado, compensa como un error", async () => {
    const d = dependencias();
    d.repo.crearUsuario = () => Promise.reject(new Error("red caída"));
    d.repo.detalleUsuario = () => Promise.reject(new Error("red caída"));

    const r = await crearUsuario(d, adminA, entrada);

    expect(r.ok).toBe(false);
    expect(d.cuentas.llamadas.map((l) => l.metodo)).toEqual(["crearCuenta", "eliminarCuenta"]);
  });

  it.each([
    ["no se puede", false],
    ["lanza una excepción", new Error("Auth caído")],
  ])(
    "si el borrado de la cuenta %s, lo deja en el registro del servidor sin datos personales",
    async (_caso, respuestaEliminar) => {
      const d = dependencias();
      d.repo.respuesta = { ok: false, motivo: "servicio" };
      d.cuentas.respuestaEliminar = respuestaEliminar;

      const r = await crearUsuario(d, adminA, entrada);

      expect(r.ok).toBe(false);
      expect(d.registro.eventos).toEqual([
        { evento: "cuenta_sin_usuario", cuentaId: "cuenta-nueva" },
      ]);
      expect(JSON.stringify(d.registro.eventos)).not.toContain("ejemplo.test");
    },
  );

  it("un correo que ya tiene cuenta se marca en el campo", async () => {
    const d = dependencias();
    d.cuentas.respuestaCrear = { ok: false, motivo: "existe" };

    const r = await crearUsuario(d, superadmin, entrada);

    expect(r).toEqual({
      ok: false,
      mensaje: MENSAJE_DATOS,
      errores: { correo: "Ya existe una cuenta con ese correo." },
    });
    expect(d.repo.escrituras).toEqual([]);
  });
});

describe("asignarRol y retirarRol", () => {
  const asignacion = { usuarioId: ID(1), rol: "coordinador", cohorteId: COHORTE, sedeId: SEDE };

  it("el administrador asigna un rol delegable con su alcance", async () => {
    const repo = new RepositorioUsuariosFalso();

    const r = await asignarRol(repo, adminA, { ...asignacion, programaId: "" });

    expect(r).toEqual({ ok: true, id: undefined, mensaje: "Rol de Coordinación asignado." });
    expect(repo.escrituras[0]?.args).toEqual([
      { usuarioId: ID(1), rol: "coordinador", cohorteId: COHORTE, sedeId: SEDE },
    ]);
  });

  it("el administrador no asigna roles de administración (ni llega a la base)", async () => {
    const repo = new RepositorioUsuariosFalso();

    const r = await asignarRol(repo, adminA, {
      usuarioId: ID(1),
      rol: "administrador_programa",
      programaId: PROGRAMA,
    });

    expect(r).toMatchObject({ ok: false, errores: { rol: "No puedes asignar ese rol." } });
    expect(repo.escrituras).toEqual([]);
  });

  it.each([
    ["duplicado", "ya tiene ese rol"],
    ["bloqueado", "cohorte está cerrada"],
    ["invalido", "sede no participa"],
    ["sin_permiso", "No puedes asignar ese rol"],
  ] as const)("traduce el error %s de la base", async (motivo, texto) => {
    const repo = new RepositorioUsuariosFalso();
    repo.respuesta = { ok: false, motivo };

    const r = await asignarRol(repo, superadmin, asignacion);

    expect(r.ok).toBe(false);
    expect(r.mensaje).toContain(texto);
  });

  it("retirar explica el último superadministrador y el rol que ya no está", async () => {
    const repo = new RepositorioUsuariosFalso();
    const entrada = { usuarioId: ID(1), rolId: ID(5) };

    repo.respuesta = { ok: false, motivo: "bloqueado" };
    const bloqueado = await retirarRol(repo, entrada);
    repo.respuesta = { ok: false, motivo: "no_encontrado" };
    const noEncontrado = await retirarRol(repo, entrada);
    repo.respuesta = { ok: true };
    const retirado = await retirarRol(repo, entrada);

    expect(bloqueado.mensaje).toContain("último superadministrador");
    expect(noEncontrado.mensaje).toContain("ya estaba retirado");
    expect(retirado).toMatchObject({ ok: true, mensaje: "Rol retirado." });
  });
});

describe("desactivar y reactivar", () => {
  const entrada = { usuarioId: ID(1) };

  it("solo el superadministrador desactiva; desactiva en la base y bloquea el ingreso", async () => {
    const d = dependencias();

    const negado = await desactivarUsuario(d, adminA, entrada);
    const hecho = await desactivarUsuario(d, superadmin, entrada);

    expect(negado).toEqual({ ok: false, mensaje: MENSAJE_SIN_PERMISO });
    expect(hecho.ok).toBe(true);
    expect(d.repo.escrituras).toEqual([{ metodo: "cambiarEstadoUsuario", args: [ID(1), false] }]);
    expect(d.cuentas.llamadas).toEqual([{ metodo: "bloquearIngreso", args: [ID(1)] }]);
  });

  it("nadie desactiva su propia cuenta", async () => {
    const d = dependencias();

    const r = await desactivarUsuario(d, superadmin, { usuarioId: superadmin.usuarioId });

    expect(r).toEqual({ ok: false, mensaje: "No puedes desactivar tu propia cuenta." });
    expect(d.repo.escrituras).toEqual([]);
  });

  it("si la base no deja desactivar, no bloquea el ingreso", async () => {
    const d = dependencias();
    d.repo.respuesta = { ok: false, motivo: "bloqueado" };

    const r = await desactivarUsuario(d, superadmin, entrada);

    expect(r.mensaje).toContain("último superadministrador");
    expect(d.cuentas.llamadas).toEqual([]);
  });

  it("si el bloqueo falla, avisa que la cuenta ya no ve datos y que se reintente", async () => {
    const d = dependencias();
    d.cuentas.respuestaBloqueo = false;

    const r = await desactivarUsuario(d, superadmin, entrada);

    expect(r.ok).toBe(false);
    expect(r.mensaje).toContain("ya no ve datos");
  });

  it("reactivar vuelve a permitir el ingreso", async () => {
    const d = dependencias();

    const r = await reactivarUsuario(d, superadmin, entrada);

    expect(r).toEqual({ ok: true, mensaje: "Cuenta reactivada." });
    expect(d.repo.escrituras).toEqual([{ metodo: "cambiarEstadoUsuario", args: [ID(1), true] }]);
    expect(d.cuentas.llamadas).toEqual([{ metodo: "desbloquearIngreso", args: [ID(1)] }]);
  });
});

describe("consultas", () => {
  it("quién administra sale de los roles de la sesión y de sus programas", async () => {
    const repo = new RepositorioUsuariosFalso();
    repo.administrados = { [ID(8)]: [PROGRAMA] };

    expect(
      await quienAdministraUsuarios(repo, { usuarioId: ID(8), roles: ["administrador_programa"] }),
    ).toEqual(adminA);
    expect(
      await quienAdministraUsuarios(repo, { usuarioId: ID(7), roles: ["monitor_sede"] }),
    ).toEqual(monitor);
  });

  it("el panel lista primero las cuentas activas, por nombre", async () => {
    const repo = new RepositorioUsuariosFalso();
    repo.usuarios = [
      { id: "1", correo: "c@x.test", nombre: "Carla", activo: false, rolesVigentes: 1 },
      { id: "2", correo: "b@x.test", nombre: "Beto", activo: true, rolesVigentes: 0 },
      { id: "3", correo: "a@x.test", nombre: "Ana", activo: true, rolesVigentes: 2 },
    ];

    const panel = await panelUsuarios(repo, adminA);

    expect(panel.usuarios.map((u) => u.nombre)).toEqual(["Ana", "Beto", "Carla"]);
    expect(panel.puedeCrear).toBe(true);
  });

  it("la vista de un usuario dice qué roles puede retirar y si puede cambiar su estado", async () => {
    const repo = new RepositorioUsuariosFalso();
    const rol = (id: string, r: "coordinador" | "administrador_programa", activo = true) => ({
      id,
      rol: r,
      programaId: PROGRAMA,
      programa: "Jóvenes creaTIvos",
      cohorte: r === "coordinador" ? "JC 2027" : null,
      sede: r === "coordinador" ? "BOG" : null,
      activo,
      creadoEn: "2026-12-01T00:00:00Z",
      retiradoEn: activo ? null : "2026-12-02T00:00:00Z",
    });
    repo.detalles = [
      usuarioFalso({
        id: ID(1),
        roles: [
          rol("r1", "coordinador"),
          rol("r2", "administrador_programa"),
          rol("r3", "coordinador", false),
        ],
      }),
    ];

    const deAdmin = await vistaUsuario(repo, adminA, ID(1));
    const deSuper = await vistaUsuario(repo, superadmin, ID(1));
    const propia = await vistaUsuario(repo, { ...superadmin, usuarioId: ID(1) }, ID(1));

    expect(deAdmin).toMatchObject({ retirables: ["r1"], puedeCambiarEstado: false });
    expect(deSuper).toMatchObject({ retirables: ["r1", "r2"], puedeCambiarEstado: true });
    expect(propia?.puedeCambiarEstado).toBe(false);
    expect(await vistaUsuario(repo, adminA, ID(2))).toBeNull();
  });

  it("a una cuenta desactivada no se le ofrecen roles nuevos", async () => {
    const repo = new RepositorioUsuariosFalso();
    repo.detalles = [usuarioFalso({ id: ID(1), activo: false })];

    expect((await vistaUsuario(repo, superadmin, ID(1)))?.rolesAsignables).toEqual([]);
  });
});
