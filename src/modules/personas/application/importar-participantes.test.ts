import { describe, expect, it, vi } from "vitest";

import type { ContextoImportacion, FilaNormalizada, VerificacionFila } from "../domain/importacion";
import type { FilaCruda, LecturaPlantilla } from "../domain/plantilla-importacion";
import {
  MENSAJE_SIN_PERMISO,
  TAMANO_MAXIMO,
  confirmarImportacion,
  descargarVistaPrevia,
  previsualizarImportacion,
  type ArchivoSubido,
  type DependenciasImportacion,
} from "./importar-participantes";
import type {
  RepositorioImportacion,
  ResultadoImportacionRepositorio,
} from "./puertos-importacion";

// Datos ficticios. Repositorio y lector en memoria.
const COHORTE = "8b4c1d2e-0000-4000-a000-000000000001";

const contexto: ContextoImportacion = {
  cohorte: { id: COHORTE, anio: 2027, estado: "planeada", programa: "Jóvenes creaTIvos" },
  sedes: [{ id: "s-bog", nombre: "Bogotá", codigo: "BOG", pais: "CO", paisNombre: "Colombia" }],
  grupos: [{ id: "g-bog-01", codigo: "BOG-01", sedeId: "s-bog" }],
  tipos: [
    {
      id: "t-cc",
      pais: "CO",
      codigo: "cc",
      nombre: "Cédula de Ciudadanía",
      formato: "numerico",
      minimo: 6,
      maximo: 10,
    },
  ],
  aliados: [{ id: "a-visa", nombre: "Visa" }],
  monitores: [{ usuarioId: "m-bog", correo: "monitor@ejemplo.test", sedeId: "s-bog" }],
};

const cruda = (n: number, numero: string, correo: string): FilaCruda => ({
  fila: n,
  valores: {
    programa: "Jóvenes creaTIvos",
    cohorte: "2027",
    pais: "Colombia",
    ciudad: "Bogotá",
    grupo: "BOG-01",
    tipoDocumento: "CC",
    numeroDocumento: numero,
    nombres: "Nombre",
    apellidos: "Ficticio",
    correo,
    celular: `30000000${String(n).padStart(2, "0")}`,
    fechaNacimiento: "2008-01-15",
    genero: "Masculino",
    situacionEscolar: "Ya soy bachiller",
    ruta: "Sin ruta",
    monitor: "monitor@ejemplo.test",
  },
});

class RepoEnMemoria implements RepositorioImportacion {
  importadas: FilaNormalizada[][] = [];
  verificacion: (filas: readonly FilaNormalizada[]) => VerificacionFila[] = (filas) =>
    filas.map((f) => ({
      fila: f.fila,
      personaExistente: false,
      yaInscrita: false,
      documentoOtroTipo: false,
      correoDeOtra: false,
      celularDeOtra: false,
      fueraDeAlcance: false,
      coincide: false,
      difiere: [],
    }));
  resultado: ResultadoImportacionRepositorio | null = null;
  contextoDisponible: ContextoImportacion | null = contexto;

  cohortes = async () => [{ id: COHORTE, anio: 2027, programa: "Jóvenes creaTIvos" }];
  contexto = async () => this.contextoDisponible;
  verificar = async (_c: string, filas: readonly FilaNormalizada[]) => this.verificacion(filas);
  importar = async (_c: string, filas: readonly FilaNormalizada[]) => {
    this.importadas.push([...filas]);
    return (
      this.resultado ?? {
        ok: true as const,
        importacionId: "i1",
        personasCreadas: filas.length,
        personasReutilizadas: 0,
        inscripcionesCreadas: filas.length,
      }
    );
  };
}

const archivo = (contenido = "libro", nombre = "participantes.xlsx"): ArchivoSubido => ({
  nombre,
  tamano: contenido.length,
  bytes: async () => new TextEncoder().encode(contenido).buffer as ArrayBuffer,
});

function preparar(lectura: LecturaPlantilla) {
  const repo = new RepoEnMemoria();
  const leer = vi.fn(async () => lectura);
  const deps: DependenciasImportacion = { repo, leer, hoy: () => new Date("2027-02-01T12:00:00Z") };
  return { repo, leer, deps };
}

const LECTURA: LecturaPlantilla = {
  ok: true,
  filas: [
    cruda(6, "1000000001", "uno@correo.test"),
    cruda(7, "1000000001", "dos@correo.test"),
    cruda(8, "", "tres@correo.test"),
  ],
  columnasQ10: true,
  filaEjemploIgnorada: true,
};
const ADMIN = { puedeImportar: true };

describe("previsualizarImportacion", () => {
  it("clasifica filas válidas, duplicadas y con error, con los avisos del archivo, sin guardar", async () => {
    const { repo, deps } = preparar(LECTURA);
    const r = await previsualizarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
    });
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.vista.resumen).toEqual({ valida: 1, duplicada: 1, error: 1 });
    expect(r.vista.filas.map((f) => f.estado)).toEqual(["valida", "duplicada", "error"]);
    expect(r.vista.avisos).toEqual([
      expect.stringContaining("Usuario Q10 y Contraseña Q10 no se importan"),
      "Se ignoró la fila de ejemplo de la plantilla.",
    ]);
    expect(r.vista.filas[0]).not.toHaveProperty("datos");
    expect(repo.importadas).toEqual([]);
  });

  it.each([
    [{ puedeImportar: false }, COHORTE, archivo(), MENSAJE_SIN_PERMISO],
    [ADMIN, "no-es-uuid", archivo(), "Elige una cohorte en la que puedas importar."],
    [ADMIN, COHORTE, null, "Elige el archivo de Excel."],
    [ADMIN, COHORTE, archivo("x", "datos.csv"), "El archivo tiene que ser un Excel (.xlsx)."],
    [ADMIN, COHORTE, { ...archivo(), tamano: TAMANO_MAXIMO + 1 }, "El archivo pesa más de 5 MB."],
  ])("rechaza antes de leer: %o %s", async (quien, cohorteId, subido, mensaje) => {
    const { leer, deps } = preparar(LECTURA);
    expect(await previsualizarImportacion(deps, quien, { cohorteId, archivo: subido })).toEqual({
      ok: false,
      mensaje,
    });
    expect(leer).not.toHaveBeenCalled();
  });

  it("una cohorte que no puede importar (la base no la devuelve) se rechaza", async () => {
    const { repo, deps } = preparar(LECTURA);
    repo.contextoDisponible = null;
    const r = await previsualizarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
    });
    expect(r).toEqual({ ok: false, mensaje: "Elige una cohorte en la que puedas importar." });
  });

  it("dice qué columnas faltan", async () => {
    const { deps } = preparar({ ok: false, motivo: "encabezados", faltantes: ["Grupo", "Ruta"] });
    const r = await previsualizarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
    });
    expect(r).toEqual({
      ok: false,
      mensaje: "Faltan columnas de la plantilla. Faltan: Grupo, Ruta.",
    });
  });

  it("una falla de la base no expone detalles", async () => {
    const { repo, deps } = preparar(LECTURA);
    repo.verificar = async () => {
      throw new Error("detalle interno");
    };
    const r = await previsualizarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
    });
    expect(r).toEqual({
      ok: false,
      mensaje: "No pudimos revisar el archivo. Intenta de nuevo en unos minutos.",
    });
  });
});

describe("confirmarImportacion", () => {
  async function vistaDe(deps: DependenciasImportacion, subido = archivo()) {
    const r = await previsualizarImportacion(deps, ADMIN, { cohorteId: COHORTE, archivo: subido });
    if (!r.ok) throw new Error(r.mensaje);
    return r.vista;
  }

  it("guarda solo las filas válidas de la vista previa revisada", async () => {
    const { repo, deps } = preparar(LECTURA);
    const vista = await vistaDe(deps);
    const r = await confirmarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
      huella: vista.huella,
    });
    expect(r).toMatchObject({ ok: true, inscripcionesCreadas: 1, personasCreadas: 1 });
    expect(repo.importadas).toHaveLength(1);
    expect(repo.importadas[0]!.map((f) => f.fila)).toEqual([6]);
    expect(repo.importadas[0]![0]).toMatchObject({
      grado: null,
      ruta: "sin_ruta",
      monitorSedeId: "m-bog",
    });
  });

  it("no guarda si el archivo no es el revisado", async () => {
    const { repo, deps } = preparar(LECTURA);
    const vista = await vistaDe(deps);
    const r = await confirmarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo("otro libro"),
      huella: vista.huella,
    });
    expect(r.ok).toBe(false);
    expect(repo.importadas).toEqual([]);
  });

  it("no guarda si la vista previa cambió (otra persona importó entretanto)", async () => {
    const { repo, deps } = preparar(LECTURA);
    const vista = await vistaDe(deps);
    repo.verificacion = (filas) =>
      filas.map((f) => ({
        fila: f.fila,
        personaExistente: true,
        yaInscrita: true,
        documentoOtroTipo: false,
        correoDeOtra: false,
        celularDeOtra: false,
        fueraDeAlcance: false,
        coincide: false,
        difiere: [],
      }));
    const r = await confirmarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
      huella: vista.huella,
    });
    expect(r).toMatchObject({
      ok: false,
      mensaje: expect.stringContaining("cambiaron desde que la revisaste"),
      vista: { resumen: { valida: 0, duplicada: 2, error: 1 } },
    });
    expect(repo.importadas).toEqual([]);
  });

  it("sin filas válidas no llama a la base", async () => {
    const { repo, deps } = preparar({ ...LECTURA, filas: [cruda(8, "", "x@correo.test")] });
    const vista = await vistaDe(deps);
    const r = await confirmarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
      huella: vista.huella,
    });
    expect(r).toMatchObject({ ok: false, mensaje: "No hay filas válidas para guardar." });
    expect(repo.importadas).toEqual([]);
  });

  it("traduce el rechazo de la base con la fila", async () => {
    const { repo, deps } = preparar(LECTURA);
    const vista = await vistaDe(deps);
    repo.resultado = { ok: false, motivo: "rechazada", fila: 6 };
    const r = await confirmarImportacion(deps, ADMIN, {
      cohorteId: COHORTE,
      archivo: archivo(),
      huella: vista.huella,
    });
    expect(r).toMatchObject({
      ok: false,
      mensaje:
        "Fila 6: La base rechazó una fila: no se guardó nada. Revisa la vista previa de nuevo.",
    });
  });

  it("sin permiso no revisa ni guarda", async () => {
    const { repo, leer, deps } = preparar(LECTURA);
    const r = await confirmarImportacion(
      deps,
      { puedeImportar: false },
      {
        cohorteId: COHORTE,
        archivo: archivo(),
        huella: "x",
      },
    );
    expect(r).toEqual({ ok: false, mensaje: MENSAJE_SIN_PERMISO });
    expect(leer).not.toHaveBeenCalled();
    expect(repo.importadas).toEqual([]);
  });
});

describe("descargarVistaPrevia", () => {
  it("devuelve un .xlsx con la vista previa", async () => {
    const { deps } = preparar(LECTURA);
    const r = await descargarVistaPrevia(deps, ADMIN, { cohorteId: COHORTE, archivo: archivo() });
    if (!r.ok) throw new Error(r.mensaje);
    expect(r.nombre).toBe("vista-previa-2027.xlsx");
    // Un .xlsx es un ZIP: empieza por "PK".
    expect(Array.from(r.bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
  });
});
