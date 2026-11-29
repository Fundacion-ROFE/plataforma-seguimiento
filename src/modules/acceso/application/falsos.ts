import type {
  DatosEnlace,
  PerfilAcceso,
  ProveedorAutenticacion,
  RepositorioAcceso,
  ResultadoAutenticacion,
} from "./puertos";

// Implementaciones en memoria de los puertos, solo para pruebas.

export class ProveedorFalso implements ProveedorAutenticacion {
  readonly llamadas: { metodo: string; args: unknown[] }[] = [];
  cuenta: { id: string; correo: string } | null = null;
  respuesta: ResultadoAutenticacion = { ok: true };

  async enviarEnlace(correo: string, urlRetorno: string) {
    this.llamadas.push({ metodo: "enviarEnlace", args: [correo, urlRetorno] });
    return this.respuesta;
  }

  async ingresarConClave(correo: string, clave: string) {
    this.llamadas.push({ metodo: "ingresarConClave", args: [correo, clave] });
    return this.respuesta;
  }

  async confirmarEnlace(datos: DatosEnlace) {
    this.llamadas.push({ metodo: "confirmarEnlace", args: [datos] });
    return this.respuesta;
  }

  async cerrarSesion() {
    this.llamadas.push({ metodo: "cerrarSesion", args: [] });
    this.cuenta = null;
  }

  async cuentaActual() {
    return this.cuenta;
  }
}

export class RepositorioFalso implements RepositorioAcceso {
  constructor(private readonly perfiles: Record<string, PerfilAcceso> = {}) {}

  async perfilDe(usuarioId: string) {
    return this.perfiles[usuarioId] ?? null;
  }
}
