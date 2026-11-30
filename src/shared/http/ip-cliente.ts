import { isIP } from "node:net";

// IP del cliente detrás de un proxy de confianza. Nunca se confía en lo que manda el navegador: solo se
// lee la cabecera que configura quien despliega (IP_CABECERA_CLIENTE) y, en listas como
// X-Forwarded-For, el valor que agregó el proxy de confianza contando desde la derecha
// (IP_PROXIES_CONFIABLES). Lo que esté más a la izquierda lo pudo escribir el cliente.
// Ver docs/decisiones/0004 (tabla de cabeceras para Vercel y Nginx).

export type ConfiguracionIp = {
  /** Nombre de la cabecera, en minúsculas. Sin configurar: no se lee ninguna (IP desconocida). */
  cabecera: string | undefined;
  /** Cuántos proxies de confianza agregan su valor al final de la lista (1 = el último valor). */
  proxiesConfiables: number;
};

/** IP del cliente según la configuración, o null si no hay una IP válida. */
export function ipCliente(cabeceras: Headers, configuracion: ConfiguracionIp): string | null {
  if (!configuracion.cabecera) return null;
  const valor = cabeceras.get(configuracion.cabecera);
  if (!valor) return null;
  const valores = valor
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const candidata = valores[valores.length - configuracion.proxiesConfiables];
  return candidata && isIP(candidata) !== 0 ? candidata : null;
}
