import type { Asignacion } from "../domain/asignacion";
import type { Rol } from "../domain/rol";
import type { UsuarioDetalle, UsuarioResumen } from "../domain/usuarios";

// Puertos del módulo acceso. La infraestructura los implementa con Supabase; las pruebas, en memoria.

/**
 * credenciales: la cuenta no existe, la clave no coincide o el enlace venció.
 * limite: Supabase Auth limitó los envíos o intentos (429).
 * servicio: fallo del servidor o de la red.
 */
export type ResultadoAutenticacion =
  { ok: true } | { ok: false; motivo: "credenciales" | "limite" | "servicio" };

export interface ProveedorAutenticacion {
  /** Envía un enlace de ingreso solo si la cuenta existe (no crea cuentas). */
  enviarEnlace(correo: string, urlRetorno: string): Promise<ResultadoAutenticacion>;
  ingresarConClave(correo: string, clave: string): Promise<ResultadoAutenticacion>;
  /** Canjea el enlace recibido por correo (código PKCE o token_hash) por una sesión. */
  confirmarEnlace(datos: DatosEnlace): Promise<ResultadoAutenticacion>;
  cerrarSesion(): Promise<void>;
  /** Cuenta de la sesión actual verificada, o null si no hay sesión. */
  cuentaActual(): Promise<{ id: string; correo: string } | null>;
}

/** clave y enlace cuentan por correo y por IP; confirmar (abrir el enlace del correo), solo por IP. */
export type MetodoIngreso = "clave" | "enlace" | "confirmar";

export interface LimitadorIntentos {
  /**
   * Registra un intento y dice si se permite. Los límites viven en la base (privado.limites_intento).
   * `correo` null en "confirmar". `ip` null = desconocida.
   * Lanza un error si no puede consultar el límite (el caso de uso no deja pasar sin límite).
   */
  registrar(metodo: MetodoIngreso, correo: string | null, ip: string | null): Promise<boolean>;
}

/**
 * Eventos de seguridad. Nunca llevan correo, IP ni otros datos personales. `cuentaId` es solo el
 * identificador interno de la cuenta de Auth, para poder borrarla a mano.
 */
export type EventoSeguridad =
  | { evento: "ingreso_bloqueado"; metodo: MetodoIngreso }
  | { evento: "limite_no_disponible"; metodo: MetodoIngreso; detalle: string }
  | { evento: "cuenta_sin_usuario"; cuentaId: string };

export interface RegistroSeguridad {
  registrar(evento: EventoSeguridad): void;
}

export type DatosEnlace =
  | { tipo: "codigo"; codigo: string }
  | { tipo: "token"; tokenHash: string; tipoOtp: "email" | "magiclink" };

export type PerfilAcceso = {
  nombre: string;
  activo: boolean;
  /** Roles activos asignados (sin filtrar por el estado del usuario). */
  roles: readonly Rol[];
};

export interface RepositorioAcceso {
  /** Perfil y roles de la cuenta, leídos de la base con RLS. null si la cuenta no tiene usuario. */
  perfilDe(usuarioId: string): Promise<PerfilAcceso | null>;
}

// ---------------------------------------------------------------------------------------------------
// Usuarios y roles (HU-02)
// ---------------------------------------------------------------------------------------------------

/**
 * duplicado: ya existe (correo o el mismo rol con el mismo alcance).
 * sin_permiso: RLS o los permisos de columna lo negaron.
 * bloqueado: una regla de la base lo impide (cohorte cerrada, último superadministrador, cuenta propia,
 * rol retirado).
 * invalido: el alcance no cumple (sede fuera de la cohorte, alcance que no corresponde al rol).
 * no_encontrado: no existe o quien consulta no lo ve.
 */
export type ResultadoEscrituraUsuarios =
  | { ok: true; id?: string }
  | {
      ok: false;
      motivo: "duplicado" | "sin_permiso" | "bloqueado" | "invalido" | "no_encontrado" | "servicio";
      detalle?: string;
    };

export interface RepositorioUsuarios {
  /** Usuarios que ve quien consulta (RLS decide). */
  listarUsuarios(): Promise<UsuarioResumen[]>;
  detalleUsuario(id: string): Promise<UsuarioDetalle | null>;
  /** Programas que administra el usuario (rol administrador_programa vigente). */
  programasAdministrados(usuarioId: string): Promise<string[]>;
  crearUsuario(datos: {
    id: string;
    correo: string;
    nombre: string;
  }): Promise<ResultadoEscrituraUsuarios>;
  cambiarEstadoUsuario(id: string, activo: boolean): Promise<ResultadoEscrituraUsuarios>;
  asignarRol(asignacion: Asignacion): Promise<ResultadoEscrituraUsuarios>;
  /** Retira un rol vigente del usuario; no_encontrado si no existe, ya estaba retirado o no lo ve. */
  retirarRol(usuarioId: string, rolId: string): Promise<ResultadoEscrituraUsuarios>;
}

export type ResultadoCuenta =
  { ok: true; id: string } | { ok: false; motivo: "existe" | "servicio" };

/** Cuentas de Supabase Auth. Solo en el servidor, con la clave secreta. */
export interface ProveedorCuentas {
  /** Crea la cuenta confirmada y sin contraseña: la persona entra con el enlace de ingreso. */
  crearCuenta(correo: string): Promise<ResultadoCuenta>;
  /** Borra una cuenta recién creada cuyo usuario no se pudo guardar (compensación). */
  eliminarCuenta(id: string): Promise<boolean>;
  /** Impide (o vuelve a permitir) que la cuenta inicie sesión. */
  bloquearIngreso(id: string): Promise<boolean>;
  desbloquearIngreso(id: string): Promise<boolean>;
}
