import "server-only";

import type { EventoSeguridad, RegistroSeguridad } from "../application/puertos";

/**
 * Registra los eventos de seguridad como una línea JSON en el registro del servidor (en Vercel, los
 * logs de la función; en un servidor propio, la salida del proceso). Sin correo, IP ni datos personales.
 */
export class RegistroSeguridadConsola implements RegistroSeguridad {
  registrar(evento: EventoSeguridad): void {
    console.warn(
      JSON.stringify({ ambito: "seguridad", fecha: new Date().toISOString(), ...evento }),
    );
  }
}
