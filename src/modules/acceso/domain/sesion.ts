import type { Rol } from "./rol";

/** Usuario que inició sesión, con sus roles vigentes leídos de la base (no del token). */
export type SesionUsuario = {
  readonly usuarioId: string;
  readonly correo: string;
  /** Nombre en la plataforma; null si la cuenta de Auth no tiene fila en usuarios. */
  readonly nombre: string | null;
  /** Roles activos. Vacío si no tiene, si su usuario está desactivado o si no existe en usuarios. */
  readonly roles: readonly Rol[];
};
