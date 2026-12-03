import { TerminoBusqueda, interpretarBusqueda } from "../domain/busqueda";
import type { PersonaEncontrada } from "../domain/persona";
import type { RepositorioPersonas } from "./puertos";

// Caso de uso de HU-05: buscar a alguien por documento, correo o celular. Normaliza lo escrito igual que
// al guardar y consulta con la sesión de quien busca, así solo encuentra a quienes puede ver su rol.

export type ResultadoBusqueda =
  { ok: true; mensaje: string; personas: PersonaEncontrada[] } | { ok: false; mensaje: string };

export const MENSAJE_NO_BUSCABLE =
  "Escribe un documento (al menos 5 caracteres), un correo completo o un celular.";
export const MENSAJE_ERROR_BUSQUEDA = "No pudimos buscar en este momento. Intenta de nuevo.";

export async function buscarPersonas(
  repo: RepositorioPersonas,
  entrada: unknown,
): Promise<ResultadoBusqueda> {
  const datos = TerminoBusqueda.safeParse(entrada);
  if (!datos.success) {
    return { ok: false, mensaje: datos.error.issues[0]?.message ?? MENSAJE_NO_BUSCABLE };
  }
  const criterios = interpretarBusqueda(datos.data.termino);
  if (!criterios) return { ok: false, mensaje: MENSAJE_NO_BUSCABLE };

  let personas: PersonaEncontrada[];
  try {
    personas = await repo.buscar(criterios);
  } catch {
    return { ok: false, mensaje: MENSAJE_ERROR_BUSQUEDA };
  }
  const mensaje =
    personas.length === 0
      ? "No encontramos a nadie con ese dato entre las personas que puedes ver."
      : personas.length === 1
        ? "Encontramos 1 persona."
        : `Encontramos ${personas.length} personas.`;
  return { ok: true, mensaje, personas };
}
