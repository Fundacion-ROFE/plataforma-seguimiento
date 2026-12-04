import type { Asignacion } from "../domain/asignacion";
import type { UsuarioDetalle, UsuarioResumen } from "../domain/usuarios";
import type {
  ProveedorCuentas,
  RepositorioUsuarios,
  ResultadoCuenta,
  ResultadoEscrituraUsuarios,
} from "./puertos";

// Repositorio de usuarios y proveedor de cuentas en memoria, solo para pruebas. Registran las llamadas
// y devuelven lo que se les configure.

export class RepositorioUsuariosFalso implements RepositorioUsuarios {
  readonly escrituras: { metodo: string; args: unknown[] }[] = [];
  respuesta: ResultadoEscrituraUsuarios = { ok: true };
  usuarios: UsuarioResumen[] = [];
  detalles: UsuarioDetalle[] = [];
  administrados: Record<string, string[]> = {};

  private escribir(metodo: string, ...args: unknown[]) {
    this.escrituras.push({ metodo, args });
    return Promise.resolve(this.respuesta);
  }

  listarUsuarios = async () => [...this.usuarios];
  detalleUsuario = async (id: string) => this.detalles.find((u) => u.id === id) ?? null;
  programasAdministrados = async (usuarioId: string) => this.administrados[usuarioId] ?? [];
  crearUsuario = (d: { id: string; correo: string; nombre: string }) =>
    this.escribir("crearUsuario", d);
  cambiarEstadoUsuario = (id: string, activo: boolean) =>
    this.escribir("cambiarEstadoUsuario", id, activo);
  asignarRol = (a: Asignacion) => this.escribir("asignarRol", a);
  retirarRol = (usuarioId: string, rolId: string) => this.escribir("retirarRol", usuarioId, rolId);
}

export class ProveedorCuentasFalso implements ProveedorCuentas {
  readonly llamadas: { metodo: string; args: unknown[] }[] = [];
  respuestaCrear: ResultadoCuenta = { ok: true, id: "cuenta-nueva" };
  /** `Error`: el borrado lanza esa excepción. */
  respuestaEliminar: boolean | Error = true;
  respuestaBloqueo = true;

  async crearCuenta(correo: string) {
    this.llamadas.push({ metodo: "crearCuenta", args: [correo] });
    return this.respuestaCrear;
  }
  async eliminarCuenta(id: string) {
    this.llamadas.push({ metodo: "eliminarCuenta", args: [id] });
    if (this.respuestaEliminar instanceof Error) throw this.respuestaEliminar;
    return this.respuestaEliminar;
  }
  async bloquearIngreso(id: string) {
    this.llamadas.push({ metodo: "bloquearIngreso", args: [id] });
    return this.respuestaBloqueo;
  }
  async desbloquearIngreso(id: string) {
    this.llamadas.push({ metodo: "desbloquearIngreso", args: [id] });
    return this.respuestaBloqueo;
  }
}

export function usuarioFalso(cambios: Partial<UsuarioDetalle> = {}): UsuarioDetalle {
  return {
    id: "u-1",
    correo: "persona@ejemplo.test",
    nombre: "Persona Ficticia",
    activo: true,
    desactivadoEn: null,
    roles: [],
    ...cambios,
  };
}
