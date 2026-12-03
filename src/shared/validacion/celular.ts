// Celulares de Colombia, Ecuador, Panamá y Uruguay en formato internacional E.164 (RF-06, regla R-06).
// Funciones puras. Unifica proyecto-final-jc (src/lib/contacto/celular.ts: primer dígito móvil, "00" y
// 0 inicial) con los indicativos y longitudes de convocatoria-jc (src/shared/config/paises.ts), que
// también están en la tabla `paises` (una prueba contra la base comprueba que coinciden).

export type CodigoPais = "CO" | "EC" | "PA" | "UY";

type ReglaCelular = {
  indicativo: string;
  /** Dígitos del número nacional (sin indicativo ni 0 inicial). */
  digitos: number;
  /** Forma del número nacional de un celular (primer dígito móvil). */
  movil: RegExp;
  /** El país escribe sus celulares con un 0 inicial (Ecuador "099…", Uruguay "099…"). */
  ceroInicial: boolean;
  /** Cómo se parte el número nacional para mostrarlo. */
  grupos: number[];
};

export const CELULAR_POR_PAIS: Record<CodigoPais, ReglaCelular> = {
  CO: { indicativo: "57", digitos: 10, movil: /^3\d{9}$/, ceroInicial: false, grupos: [3, 3, 4] },
  EC: { indicativo: "593", digitos: 9, movil: /^9\d{8}$/, ceroInicial: true, grupos: [2, 3, 4] },
  PA: { indicativo: "507", digitos: 8, movil: /^6\d{7}$/, ceroInicial: false, grupos: [4, 4] },
  UY: { indicativo: "598", digitos: 8, movil: /^9\d{7}$/, ceroInicial: true, grupos: [2, 3, 3] },
};

const PAISES = Object.keys(CELULAR_POR_PAIS) as CodigoPais[];

const repetido = (d: string) => /^(\d)\1+$/.test(d);

/** E.164 del número nacional en ese país, o null si no tiene la forma de un celular de allí. */
function enPais(pais: CodigoPais, nacional: string): string | null {
  const r = CELULAR_POR_PAIS[pais];
  const sinCero = r.ceroInicial && nacional.startsWith("0") ? nacional.slice(1) : nacional;
  if (!r.movil.test(sinCero) || repetido(sinCero)) return null;
  return `+${r.indicativo}${sinCero}`;
}

/** Quita separadores y reconoce el prefijo internacional ("+" o "00"). null si quedan otros caracteres. */
function limpiar(texto: string): { digitos: string; conIndicativo: boolean } | null {
  const limpio = texto.replace(/[\s\-.()]/g, "");
  let digitos = limpio;
  let conIndicativo = false;
  if (limpio.startsWith("+")) {
    digitos = limpio.slice(1);
    conIndicativo = true;
  } else if (limpio.startsWith("00")) {
    digitos = limpio.slice(2);
    conIndicativo = true;
  }
  return /^\d{6,15}$/.test(digitos) ? { digitos, conIndicativo } : null;
}

/** Con indicativo: el país cuyo indicativo coincide (57, 593, 507 y 598 no se solapan). */
function conIndicativo(digitos: string): string | null {
  for (const pais of PAISES) {
    const { indicativo } = CELULAR_POR_PAIS[pais];
    if (digitos.startsWith(indicativo)) return enPais(pais, digitos.slice(indicativo.length));
  }
  return null;
}

/**
 * Normaliza un celular para guardarlo en E.164 ("+573001234567"), o null si no es válido.
 * - El indicativo escrito (con "+", con "00" o sin ellos si trae el largo completo) manda.
 * - Sin indicativo se usa `pais` (el de la persona). Se tolera el 0 inicial de Ecuador y Uruguay.
 */
export function normalizarCelular(texto: string, pais: CodigoPais | null): string | null {
  const l = limpiar(texto);
  if (!l) return null;
  const explicito = conIndicativo(l.digitos);
  if (explicito || l.conIndicativo) return explicito;
  return pais ? enPais(pais, l.digitos) : null;
}

/**
 * Celulares E.164 que puede ser lo que alguien escribió en el buscador, sin saber el país de la persona:
 * el número con su indicativo si lo trae, o el número nacional en cada país donde tenga la forma de un
 * celular ("61234567" solo puede ser de Panamá; "91234567", solo de Uruguay). Vacío si no parece un celular.
 */
export function candidatosCelular(texto: string): string[] {
  const l = limpiar(texto);
  if (!l) return [];
  const candidatos = new Set<string>();
  const explicito = conIndicativo(l.digitos);
  if (explicito) candidatos.add(explicito);
  if (!l.conIndicativo) {
    for (const pais of PAISES) {
      const e164 = enPais(pais, l.digitos);
      if (e164) candidatos.add(e164);
    }
  }
  return [...candidatos];
}

/** "+573001234567" -> "+57 300 123 4567" para mostrar. Si no lo reconoce, lo devuelve igual. */
export function formatearCelular(e164: string): string {
  for (const pais of PAISES) {
    const r = CELULAR_POR_PAIS[pais];
    const prefijo = `+${r.indicativo}`;
    if (!e164.startsWith(prefijo) || e164.length !== prefijo.length + r.digitos) continue;
    const nacional = e164.slice(prefijo.length);
    let i = 0;
    const partes = r.grupos.map((g) => nacional.slice(i, (i += g)));
    return `${prefijo} ${partes.join(" ")}`;
  }
  return e164;
}
