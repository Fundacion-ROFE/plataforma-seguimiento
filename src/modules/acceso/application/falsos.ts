import type {
  DatosEnlace,
  EventoSeguridad,
  LimitadorIntentos,
  MetodoIngreso,
  PerfilAcceso,
  ProveedorAutenticacion,
  RegistroSeguridad,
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

/** Limitador en memoria: permite `maximo` intentos por método y correo; puede simular un fallo. */
export class LimitadorFalso implements LimitadorIntentos {
  readonly llamadas: { metodo: MetodoIngreso; correo: string | null; ip: string | null }[] = [];
  falla = false;

  constructor(private readonly maximo = Number.POSITIVE_INFINITY) {}

  async registrar(metodo: MetodoIngreso, correo: string | null, ip: string | null) {
    if (this.falla) throw new Error("base caída");
    const previos = this.llamadas.filter((l) => l.metodo === metodo && l.correo === correo).length;
    this.llamadas.push({ metodo, correo, ip });
    return previos < this.maximo;
  }
}

/** Registro de seguridad en memoria. */
export class RegistroFalso implements RegistroSeguridad {
  readonly eventos: EventoSeguridad[] = [];

  registrar(evento: EventoSeguridad) {
    this.eventos.push(evento);
  }
}
