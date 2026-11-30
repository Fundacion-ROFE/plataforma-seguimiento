import "server-only";

import type { ClienteAdmin } from "@/shared/supabase/admin";

import type { LimitadorIntentos, MetodoIngreso } from "../application/puertos";

/**
 * Límite de intentos en Postgres (privado.registrar_intento_ingreso, vía el envoltorio público que solo
 * puede llamar service_role). Corre antes de que haya sesión, por eso usa el cliente con la clave secreta.
 */
export class LimitadorIntentosSupabase implements LimitadorIntentos {
  constructor(private readonly admin: ClienteAdmin) {}

  async registrar(
    metodo: MetodoIngreso,
    correo: string | null,
    ip: string | null,
  ): Promise<boolean> {
    const { data, error } = await this.admin.rpc("registrar_intento_ingreso", {
      p_metodo: metodo,
      p_correo: correo ?? "",
      p_ip: ip ?? "",
    });
    if (error)
      throw new Error(`[acceso] No se pudo consultar el límite de intentos: ${error.message}`);
    return data === true;
  }
}
