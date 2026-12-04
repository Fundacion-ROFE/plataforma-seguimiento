import { describe, expect, it } from "vitest";

import {
  AVISO_SIN_RUTA_NI_MONITOR,
  aplicarVerificacion,
  fechaNacimientoValida,
  quitarDecimalDeExcel,
  resumir,
  revisarFilas,
  validarFila,
  type ContextoImportacion,
  type VerificacionFila,
} from "./importacion";
import {
  COLUMNAS_PLANTILLA,
  esFilaDeEjemplo,
  mapearEncabezados,
  pareceEncabezado,
  type CampoPlantilla,
  type FilaCruda,
} from "./plantilla-importacion";

// Datos ficticios.
const contexto: ContextoImportacion = {
  cohorte: { id: "c1", anio: 2027, estado: "planeada", programa: "Jóvenes creaTIvos" },
  sedes: [
    { id: "s-bog", nombre: "Bogotá", codigo: "BOG", pais: "CO", paisNombre: "Colombia" },
    { id: "s-gye", nombre: "Guayaquil", codigo: "GYL", pais: "EC", paisNombre: "Ecuador" },
  ],
  grupos: [
    { id: "g-bog-01", codigo: "BOG-01", sedeId: "s-bog" },
    { id: "g-gyl-01", codigo: "GYL-01", sedeId: "s-gye" },
  ],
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
    {
      id: "t-ti",
      pais: "CO",
      codigo: "ti",
      nombre: "Tarjeta de identidad",
      formato: "numerico",
      minimo: 6,
      maximo: 11,
    },
    {
      id: "t-ec",
      pais: "EC",
      codigo: "cedula",
      nombre: "Cédula de Ciudadanía",
      formato: "numerico",
      minimo: 10,
      maximo: 10,
    },
  ],
  aliados: [{ id: "a-visa", nombre: "Visa" }],
  monitores: [{ usuarioId: "m-bog", correo: "monitor.bog@ejemplo.test", sedeId: "s-bog" }],
};

const HOY = new Date("2027-02-01T12:00:00Z");
const PLANTILLA = { rutaYMonitorObligatorios: true };

const valores = (cambios: Partial<Record<CampoPlantilla, string>> = {}) => ({
  programa: "Jovenes Creativos",
  cohorte: "2027",
  pais: "Colombia",
  ciudad: "Bogotá",
  grupo: "bog-01",
  tipoDocumento: "CC",
  numeroDocumento: "1.000.000.001",
  nombres: "  Ana   María ",
  apellidos: "Ejemplo",
  correo: " Ana.Ejemplo@Correo.test ",
  celular: "300 000 0001",
  celularAlterno: "",
  fechaNacimiento: "2008-01-15",
  genero: "Femenino",
  situacionEscolar: "Colegio",
  grado: "11",
  institucion: "Colegio de Ejemplo",
  aliado: "VISA",
  ruta: "Ruta básica",
  monitor: "Monitor.Bog@ejemplo.test",
  ...cambios,
});
const fila = (n: number, cambios: Partial<Record<CampoPlantilla, string>> = {}): FilaCruda => ({
  fila: n,
  valores: valores(cambios),
});

describe("plantilla de importación", () => {
  const encabezados = [
    ...Object.values(COLUMNAS_PLANTILLA).map((nombres) => nombres[0]!),
    "Usuario Q10",
    "Contraseña Q10",
  ];

  it("ubica cada columna de la plantilla y reconoce las de Q10 sin mapearlas", () => {
    const mapa = mapearEncabezados(encabezados);
    expect(mapa.faltantes).toEqual([]);
    expect(mapa.columnasQ10).toBe(true);
    expect(mapa.indices.correo).toBe(9);
    expect(Object.values(mapa.indices)).not.toContain(20);
    expect(Object.values(mapa.indices)).not.toContain(21);
    expect(pareceEncabezado(encabezados)).toBe(true);
  });

  it("acepta encabezados sin tildes ni mayúsculas y reporta los obligatorios que faltan", () => {
    const mapa = mapearEncabezados([
      "PROGRAMA",
      "cohorte",
      "Pais",
      "ciudad",
      "Numero de documento",
    ]);
    expect(mapa.indices.pais).toBe(2);
    expect(mapa.indices.numeroDocumento).toBe(4);
    expect(mapa.faltantes).toContain("Grupo");
    expect(mapa.faltantes).not.toContain("Celular alterno");
    expect(mapa.columnasQ10).toBe(false);
    expect(pareceEncabezado(["Nombre", "Edad"])).toBe(false);
  });

  it("reconoce la fila de ejemplo ficticia de la plantilla", () => {
    expect(
      esFilaDeEjemplo({
        fila: 5,
        valores: { correo: "ana.ejemplo@correo.com", numeroDocumento: "1000000000" },
      }),
    ).toBe(true);
    expect(esFilaDeEjemplo(fila(6))).toBe(false);
  });
});

describe("validarFila", () => {
  it("normaliza una fila válida a los ids y formatos que guarda la base", () => {
    const r = validarFila(contexto, fila(6), PLANTILLA, HOY);
    expect(r.problemas).toEqual([]);
    expect(r.datos).toEqual({
      fila: 6,
      tipoDocumentoId: "t-cc",
      numeroDocumento: "1000000001",
      nombres: "Ana María",
      apellidos: "Ejemplo",
      correo: "ana.ejemplo@correo.test",
      celular: "+573000000001",
      celularAlterno: null,
      fechaNacimiento: "2008-01-15",
      genero: "femenino",
      situacionEscolar: "colegio",
      grado: "11",
      institucion: "Colegio de Ejemplo",
      sedeId: "s-bog",
      grupoId: "g-bog-01",
      aliadoId: "a-visa",
      ruta: "basica",
      monitorSedeId: "m-bog",
    });
  });

  it("acepta el tipo de documento por nombre y la Ciudad por código", () => {
    const r = validarFila(
      contexto,
      fila(6, { tipoDocumento: "tarjeta de identidad", ciudad: "BOG" }),
      PLANTILLA,
      HOY,
    );
    expect(r.datos?.tipoDocumentoId).toBe("t-ti");
  });

  it.each([
    [{ programa: "JC ON" }, "El programa no es Jóvenes creaTIvos."],
    [{ cohorte: "2026" }, "La cohorte no es 2027."],
    [{ pais: "Panamá" }, "El país no tiene Ciudades en esta cohorte."],
    [{ ciudad: "Guayaquil" }, "La Ciudad no participa en esta cohorte en ese país."],
    [
      { grupo: "BOG-09" },
      "El grupo no existe en esa Ciudad de la cohorte: créalo primero en Estructura.",
    ],
    [{ tipoDocumento: "cedula" }, "El tipo de documento no existe en ese país."],
    [{ numeroDocumento: "12AB" }, "El número de documento no tiene el formato de su tipo."],
    [{ correo: "ana@" }, "El correo no tiene un formato válido."],
    [{ celular: "12345" }, "El celular no es un celular válido de un país de la plataforma."],
    [
      { fechaNacimiento: "2008-02-30" },
      "La fecha de nacimiento no es una fecha válida (AAAA-MM-DD).",
    ],
    [{ genero: "Otro" }, "El género no es Femenino, Masculino ni No binario."],
    [
      { situacionEscolar: "Universidad" },
      "La situación escolar no es Colegio ni Ya soy bachiller.",
    ],
    [{ grado: "" }, "Falta el grado (está en el colegio)."],
    [{ aliado: "Otro aliado" }, "El aliado no está en el catálogo de aliados."],
    [{ ruta: "Ruta rápida" }, "La ruta no es Ruta básica, Ruta avanzada ni Sin ruta."],
    [{ ruta: "" }, "Falta la ruta."],
    [{ monitor: "" }, "Falta el monitor de ciudad."],
    [
      { monitor: "otro@ejemplo.test" },
      "El monitor de ciudad no es monitor de sede vigente de esa Ciudad en la cohorte.",
    ],
    [{ nombres: "" }, "Falta los nombres."],
  ] as const)("marca el error de %o", (cambios, mensaje) => {
    const r = validarFila(contexto, fila(6, cambios), PLANTILLA, HOY);
    expect(r.datos).toBeUndefined();
    expect(r.problemas).toContain(mensaje);
  });

  it("sugiere el correo bien escrito sin bloquear la fila", () => {
    const r = validarFila(contexto, fila(6, { correo: "ana@gmial.com" }), PLANTILLA, HOY);
    expect(r.datos?.correo).toBe("ana@gmial.com");
    expect(r.avisos).toEqual([
      "Revisa el correo: ¿quisiste decir ana@gmail.com? Corrígelo en el Excel.",
    ]);
  });

  it("el bachiller no lleva grado y el celular alterno igual al celular no se guarda", () => {
    const r = validarFila(
      contexto,
      fila(6, {
        situacionEscolar: "Ya soy bachiller",
        grado: "11",
        celularAlterno: "+57 300 000 0001",
      }),
      PLANTILLA,
      HOY,
    );
    expect(r.datos?.situacionEscolar).toBe("bachiller");
    expect(r.datos?.grado).toBeNull();
    expect(r.datos?.celularAlterno).toBeNull();
    expect(r.avisos).toContain("El celular alterno es igual al celular: no se guarda.");
  });

  it("usa el país de la fila para el celular sin indicativo", () => {
    const r = validarFila(
      contexto,
      fila(6, {
        pais: "Ecuador",
        ciudad: "Guayaquil",
        grupo: "GYL-01",
        tipoDocumento: "Cédula de Ciudadanía",
        numeroDocumento: "1710034065",
        celular: "099 123 4567",
        monitor: "",
        ruta: "",
      }),
      { rutaYMonitorObligatorios: false },
      HOY,
    );
    expect(r.problemas).toEqual([]);
    expect(r.datos?.celular).toBe("+593991234567");
    expect(r.datos?.tipoDocumentoId).toBe("t-ec");
    expect(r.datos?.ruta).toBeNull();
    expect(r.datos?.monitorSedeId).toBeNull();
    expect(r.avisos).toContain(AVISO_SIN_RUTA_NI_MONITOR);
  });
});

describe("revisarFilas y aplicarVerificacion", () => {
  it("marca como duplicadas las filas que repiten documento (con otro tipo) o correo en el archivo", () => {
    const filas = revisarFilas(
      contexto,
      [
        fila(6),
        fila(7, { tipoDocumento: "TI", correo: "otra@correo.test", celular: "3000000002" }),
        fila(8, { numeroDocumento: "1000000008", celular: "3000000003" }),
        fila(9, { numeroDocumento: "", correo: "x@correo.test" }),
      ],
      PLANTILLA,
      HOY,
    );
    expect(filas.map((f) => f.estado)).toEqual(["valida", "duplicada", "duplicada", "error"]);
    expect(filas[1]!.problemas).toEqual(["El documento se repite en el archivo (fila 6)."]);
    expect(filas[2]!.problemas).toEqual(["El correo se repite en el archivo (fila 6)."]);
    expect(filas[1]!.datos).toBeUndefined();
    expect(resumir(filas)).toEqual({ valida: 1, duplicada: 2, error: 1 });
  });

  const base: VerificacionFila = {
    fila: 6,
    personaExistente: false,
    yaInscrita: false,
    documentoOtroTipo: false,
    correoDeOtra: false,
    celularDeOtra: false,
    fueraDeAlcance: false,
    coincide: false,
    difiere: [],
  };
  const revisada = () => revisarFilas(contexto, [fila(6)], PLANTILLA, HOY);

  it("persona existente: se reutiliza y avisa qué datos difieren, sin sobrescribirlos", () => {
    const [f] = aplicarVerificacion(revisada(), [
      { ...base, personaExistente: true, difiere: ["nombres", "fecha_nacimiento"] },
    ]);
    expect(f!.estado).toBe("valida");
    expect(f!.avisos).toEqual([
      "La persona ya existe en la plataforma: se crea solo su inscripción.",
      "Sus datos registrados difieren del Excel en: nombres, fecha de nacimiento. No se sobrescriben.",
    ]);
  });

  it.each([
    [{ personaExistente: true, yaInscrita: true }, "La persona ya está inscrita en esta cohorte."],
    [
      { documentoOtroTipo: true },
      "El número de documento ya es de otra persona con otro tipo de documento del mismo país: puede ser un duplicado.",
    ],
    [{ correoDeOtra: true }, "El correo ya es de otra persona."],
  ])("es duplicada si la base dice %o", (cambios, mensaje) => {
    const [f] = aplicarVerificacion(revisada(), [{ ...base, ...cambios }]);
    expect(f!.estado).toBe("duplicada");
    expect(f!.problemas).toEqual([mensaje]);
    expect(f!.datos).toBeUndefined();
  });

  it("persona de otro programa (fuera del alcance) que coincide: se reutiliza sin decir en qué difiere", () => {
    const [f] = aplicarVerificacion(revisada(), [
      { ...base, personaExistente: true, fueraDeAlcance: true, coincide: true },
    ]);
    expect(f!.estado).toBe("valida");
    expect(f!.avisos).toEqual([
      "La persona ya existe en otro programa: se crea solo su inscripción.",
    ]);
  });

  it("persona de otro programa que no coincide: es duplicada y se remite al superadministrador", () => {
    const [f] = aplicarVerificacion(revisada(), [
      { ...base, personaExistente: true, fueraDeAlcance: true, coincide: false },
    ]);
    expect(f!.estado).toBe("duplicada");
    expect(f!.problemas).toEqual([
      "El documento ya es de una persona de otro programa con otros nombres o fecha de nacimiento: pide al superadministrador que lo revise.",
    ]);
    expect(f!.datos).toBeUndefined();
  });

  it("el celular de otra persona solo se avisa (decisión 0007)", () => {
    const [f] = aplicarVerificacion(revisada(), [{ ...base, celularDeOtra: true }]);
    expect(f!.estado).toBe("valida");
    expect(f!.avisos).toEqual([
      "El celular ya está registrado para otra persona: revisa que sea el correcto.",
    ]);
  });
});

describe("datos que Excel o la digitación dañan", () => {
  it.each([
    ["1000000001.0", { texto: "1000000001", quitado: true }],
    ["AB123456.00", { texto: "AB123456", quitado: true }],
    ["1.000.000.001", { texto: "1.000.000.001", quitado: false }],
    ["1000000004.5", { decimales: true }],
    ["8-123-4567", { texto: "8-123-4567", quitado: false }],
  ])("quitarDecimalDeExcel(%j)", (texto, esperado) => {
    expect(quitarDecimalDeExcel(texto)).toEqual(esperado);
  });

  it("un documento con «.0» se guarda sin el dígito de más y avisa", () => {
    const r = validarFila(contexto, fila(5, { numeroDocumento: "1000000001.0" }), PLANTILLA, HOY);
    expect(r.datos?.numeroDocumento).toBe("1000000001");
    expect(r.avisos).toContain(
      "Se quitó el «.0» que Excel agregó al número de documento: revisa que esté bien.",
    );
  });

  it("un documento con decimales es un error", () => {
    const r = validarFila(contexto, fila(5, { numeroDocumento: "1000000004.5" }), PLANTILLA, HOY);
    expect(r.datos).toBeUndefined();
    expect(r.problemas).toEqual(["El número de documento tiene decimales: escríbelo sin ellos."]);
  });

  it("una cédula de Ecuador de 9 dígitos sugiere que Excel quitó el 0", () => {
    const r = validarFila(
      contexto,
      fila(5, {
        pais: "Ecuador",
        ciudad: "Guayaquil",
        grupo: "GYL-01",
        tipoDocumento: "Cédula de Ciudadanía",
        numeroDocumento: "912345678",
        monitor: "",
        celular: "0991234567",
      }),
      { rutaYMonitorObligatorios: false },
      HOY,
    );
    expect(r.problemas).toEqual([
      "El número de documento no tiene el formato de su tipo: si empieza por 0, Excel pudo quitarlo (escríbelo como texto).",
    ]);
  });

  it("un correo con espacios dentro es un error (no se juntan las palabras)", () => {
    const r = validarFila(contexto, fila(5, { correo: "ana ficticia@gmail.com" }), PLANTILLA, HOY);
    expect(r.problemas).toEqual(["El correo tiene espacios: corrígelo en el Excel."]);
  });

  it("un celular de otro país en una fila de Colombia se avisa", () => {
    const r = validarFila(contexto, fila(5, { celular: "+593 99 123 4567" }), PLANTILLA, HOY);
    expect(r.datos?.celular).toBe("+593991234567");
    expect(r.avisos).toContain(
      "El celular es de un país distinto al de la Ciudad: revisa el indicativo.",
    );
  });

  it("un celular repetido dentro del archivo se avisa sin bloquear", () => {
    const filas = revisarFilas(
      contexto,
      [fila(5), fila(6, { numeroDocumento: "1000000002", correo: "otra@correo.test" })],
      PLANTILLA,
      HOY,
    );
    expect(filas.map((f) => f.estado)).toEqual(["valida", "valida"]);
    expect(filas[1]!.avisos).toEqual([
      "El celular se repite en el archivo (fila 5): revisa que sea el correcto.",
    ]);
  });
});

describe("fechaNacimientoValida", () => {
  it.each([
    ["2008-01-15", true],
    ["2027-02-01", true],
    ["2027-02-02", false],
    ["1899-12-31", false],
    ["2024-02-29", true],
    ["2023-02-29", false],
    ["15/01/2008", false],
  ])("%s → %s", (texto, esperado) => {
    expect(fechaNacimientoValida(texto, HOY)).toBe(esperado);
  });
});
