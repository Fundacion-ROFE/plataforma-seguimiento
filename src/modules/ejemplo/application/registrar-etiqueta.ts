import { crearEtiqueta, type Etiqueta } from "../domain/etiqueta";
import type { RepositorioEtiquetas } from "./puertos";

// Capa application: casos de uso. Validan la entrada con el dominio y coordinan los puertos.
// Las pantallas y los webhooks siempre pasan por aquí; nunca escriben directo en la base.

export type ResultadoRegistro =
  { ok: true; etiqueta: Etiqueta } | { ok: false; error: string; motivo: "invalida" | "duplicada" };

export async function registrarEtiqueta(
  repositorio: RepositorioEtiquetas,
  texto: string,
): Promise<ResultadoRegistro> {
  const creada = crearEtiqueta(texto);
  if (!creada.ok) {
    return { ok: false, error: creada.error, motivo: "invalida" };
  }
  if (await repositorio.existe(creada.etiqueta)) {
    return { ok: false, error: "La etiqueta ya existe.", motivo: "duplicada" };
  }
  await repositorio.guardar(creada.etiqueta);
  return { ok: true, etiqueta: creada.etiqueta };
}
