import type { CriteriosBusqueda } from "../domain/busqueda";
import type { TipoDocumentoDisponible } from "../domain/correccion-documento";
import type { PersonaEncontrada } from "../domain/persona";
import type { RepositorioPersonas, ResultadoCorreccionRepositorio } from "./puertos";

// Repositorio de personas en memoria, solo para pruebas: registra las llamadas y devuelve lo que se le
// configure (o falla).

export class RepositorioPersonasFalso implements RepositorioPersonas {
  readonly consultas: CriteriosBusqueda[] = [];
  readonly correcciones: Parameters<RepositorioPersonas["corregirDocumento"]>[0][] = [];
  personas: PersonaEncontrada[] = [];
  tipos: TipoDocumentoDisponible[] = [];
  respuestaCorreccion: ResultadoCorreccionRepositorio = { ok: true };
  falla = false;

  async buscar(criterios: CriteriosBusqueda) {
    this.consultas.push(criterios);
    if (this.falla) throw new Error("base caída");
    return this.personas;
  }
  async obtener(id: string) {
    if (this.falla) throw new Error("base caída");
    return this.personas.find((p) => p.id === id) ?? null;
  }
  async tiposDocumento() {
    if (this.falla) throw new Error("base caída");
    return this.tipos;
  }
  async corregirDocumento(c: Parameters<RepositorioPersonas["corregirDocumento"]>[0]) {
    this.correcciones.push(c);
    return this.respuestaCorreccion;
  }
}
