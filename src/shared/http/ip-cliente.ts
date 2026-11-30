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

/**
 * Sujeto del límite por IP: la IPv4 tal cual (también si llega como ::ffff:a.b.c.d) y, en IPv6, el
 * prefijo /64. Una persona con una red IPv6 puede cambiar de dirección en cada intento dentro de su /64;
 * contando por prefijo no se salta el límite.
 */
export function sujetoLimiteIp(ip: string | null): string | null {
  if (!ip) return null;
  const sinZona = ip.split("%")[0] ?? ip;
  const version = isIP(sinZona);
  if (version === 4) return sinZona;
  if (version !== 6) return null;
  const mapeada = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(sinZona);
  if (mapeada?.[1] && isIP(mapeada[1]) === 4) return mapeada[1];
  return `${expandirIpv6(sinZona).slice(0, 4).join(":")}::/64`;
}

/** Los 8 grupos de una IPv6 válida, sin ceros a la izquierda (admite :: y una IPv4 al final). */
function expandirIpv6(ip: string): string[] {
  let texto = ip.toLowerCase();
  const ipv4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(texto)?.[1];
  if (ipv4) {
    const [a = 0, b = 0, c = 0, d = 0] = ipv4.split(".").map(Number);
    texto =
      texto.slice(0, -ipv4.length) +
      `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [izquierda = "", derecha] = texto.split("::");
  const partes = (s: string) => (s ? s.split(":") : []);
  const grupos =
    derecha === undefined
      ? partes(izquierda)
      : [
          ...partes(izquierda),
          ...Array<string>(8 - partes(izquierda).length - partes(derecha).length).fill("0"),
          ...partes(derecha),
        ];
  return grupos.map((g) => parseInt(g, 16).toString(16));
}

/** IP del cliente lista para el límite de intentos (cabecera de confianza + normalización). */
export function ipParaLimite(cabeceras: Headers, configuracion: ConfiguracionIp): string | null {
  return sujetoLimiteIp(ipCliente(cabeceras, configuracion));
}
