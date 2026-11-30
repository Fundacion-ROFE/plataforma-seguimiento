import type { Rol } from "../domain/rol";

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

export type MetodoIngreso = "clave" | "enlace";

export interface LimitadorIntentos {
  /**
   * Registra un intento de ingreso y dice si se permite. Cuenta por correo (según el método) y por IP
   * del cliente; los límites viven en la base (privado.limites_intento). `ip` null = desconocida.
   * Lanza un error si no puede consultar el límite (el caso de uso no deja pasar sin límite).
   */
  registrar(metodo: MetodoIngreso, correo: string, ip: string | null): Promise<boolean>;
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
