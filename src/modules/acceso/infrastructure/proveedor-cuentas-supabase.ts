import "server-only";

import type { ClienteAdmin } from "@/shared/supabase/admin";

import type { ProveedorCuentas, ResultadoCuenta } from "../application/puertos";

// Cuentas de Supabase Auth con la API de administración (clave secreta, solo servidor). Nunca escribe
// en las tablas de la plataforma: eso lo hace la sesión de quien administra, para que la auditoría sepa
// quién fue (decisión 0006).

/** Un bloqueo de 100 años equivale a "sin fecha de fin"; "none" lo quita. */
const BLOQUEO_INDEFINIDO = "876000h";

export class ProveedorCuentasSupabase implements ProveedorCuentas {
  constructor(private readonly admin: ClienteAdmin) {}

  async crearCuenta(correo: string): Promise<ResultadoCuenta> {
    const { data, error } = await this.admin.auth.admin.createUser({
      email: correo,
      email_confirm: true,
    });
    if (error?.code === "email_exists") return { ok: false, motivo: "existe" };
    if (error || !data.user) return { ok: false, motivo: "servicio" };
    return { ok: true, id: data.user.id };
  }

  async eliminarCuenta(id: string): Promise<boolean> {
    const { error } = await this.admin.auth.admin.deleteUser(id);
    return !error;
  }

  async bloquearIngreso(id: string): Promise<boolean> {
    const { error } = await this.admin.auth.admin.updateUserById(id, {
      ban_duration: BLOQUEO_INDEFINIDO,
    });
    return !error;
  }

  async desbloquearIngreso(id: string): Promise<boolean> {
    const { error } = await this.admin.auth.admin.updateUserById(id, { ban_duration: "none" });
    return !error;
  }
}
