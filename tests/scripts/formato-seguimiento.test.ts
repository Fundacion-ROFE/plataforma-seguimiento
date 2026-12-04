import { describe, expect, it } from "vitest";

import {
  columnasLeidas,
  convertirFila,
  fechaIso,
  mapearSeguimiento,
  mensajeAgrupable,
  pareceEncabezadoSeguimiento,
  type ParametrosSeguimiento,
} from "../../scripts/importar-2026/formato-seguimiento";

// Hoja "Seguimiento" inventada con la forma de la copia del 2026 (datos ficticios).
const ENCABEZADOS = [
  "Grupo",
  "Nombres",
  "Apellidos",
  "E-mail",
  "ID",
  "Tipo ID",
  "Celular",
  "Celular Alterno",
  "Fecha Nacimiento",
  "Ciudad",
  "Grado",
  "Genero",
  "Pertenecen",
  "Institución",
  "Usuario",
  "Credencial",
  "E-mail",
  "Grado",
];

const parametros: ParametrosSeguimiento = {
  programa: "Jóvenes creaTIvos",
  cohorte: 2026,
  paisDeCiudad: (ciudad) =>
    (({ bogota: "Colombia", guayaquil: "Ecuador" }) as Record<string, string>)[
      ciudad.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    ],
  longitudFija: (pais, tipo) =>
    pais === "Ecuador" && tipo === "Cédula de Ciudadanía" ? 10 : undefined,
};

const mapa = mapearSeguimiento(ENCABEZADOS);

const fila = (cambios: Record<number, unknown> = {}) => {
  const base: unknown[] = [
    "BOG-01",
    "Ana María",
    "Ficticia",
    "ana@correo.test",
    1000000123,
    "Tarjeta de identidad",
    3000000001,
    null,
    new Date(Date.UTC(2009, 2, 7)),
    "Bogotá",
    "10",
    "Femenino",
    "Visa",
    "Colegio de Ejemplo",
    "usuario.q10.ficticio",
    "clave-q10-ficticia",
    "otro@correo.test",
    "",
  ];
  for (const [i, v] of Object.entries(cambios)) base[Number(i)] = v;
  return base;
};

describe("hoja Seguimiento", () => {
  it("ubica las columnas: el primer E-mail, los dos Grado y descarta Usuario y Credencial", () => {
    expect(mapa.faltantes).toEqual([]);
    expect(mapa.indices.correo).toBe(3);
    expect(mapa.grados).toEqual([10, 17]);
    expect(mapa.descartadas).toBe(2);
    expect(Object.values(mapa.indices)).not.toContain(14);
    expect(Object.values(mapa.indices)).not.toContain(15);
    expect(columnasLeidas(mapa)).not.toContain(14);
    expect(columnasLeidas(mapa)).not.toContain(15);
    expect(pareceEncabezadoSeguimiento(ENCABEZADOS)).toBe(true);
    expect(pareceEncabezadoSeguimiento(["Nombre", "Edad"])).toBe(false);
  });

  it("convierte una fila a la forma de la plantilla, sin Q10 ni ruta ni monitor", () => {
    const r = convertirFila(7, fila(), mapa, parametros);
    expect(r).toEqual({
      cerosRecuperados: false,
      cruda: {
        fila: 7,
        valores: {
          programa: "Jóvenes creaTIvos",
          cohorte: "2026",
          pais: "Colombia",
          ciudad: "Bogotá",
          grupo: "BOG-01",
          tipoDocumento: "Tarjeta de identidad",
          numeroDocumento: "1000000123",
          nombres: "Ana María",
          apellidos: "Ficticia",
          correo: "ana@correo.test",
          celular: "3000000001",
          fechaNacimiento: "2009-03-07",
          genero: "Femenino",
          situacionEscolar: "Colegio",
          grado: "10",
          institucion: "Colegio de Ejemplo",
          aliado: "Visa",
        },
      },
    });
    expect(JSON.stringify(r)).not.toContain("q10");
  });

  it("deriva la situación escolar de «Ya soy bachiller» y usa el segundo Grado si el primero está vacío", () => {
    expect(
      convertirFila(8, fila({ 10: "Ya soy bachiller" }), mapa, parametros)?.cruda.valores,
    ).toMatchObject({
      situacionEscolar: "Ya soy bachiller",
    });
    expect(
      convertirFila(8, fila({ 10: "Ya soy bachiller" }), mapa, parametros)?.cruda.valores.grado,
    ).toBeUndefined();
    expect(
      convertirFila(9, fila({ 10: null, 17: "11" }), mapa, parametros)?.cruda.valores,
    ).toMatchObject({
      situacionEscolar: "Colegio",
      grado: "11",
    });
  });

  it.each(["No bachiller", "Bachillerato en curso"])(
    "no toma «%s» como «Ya soy bachiller»",
    (grado) => {
      expect(convertirFila(8, fila({ 10: grado }), mapa, parametros)?.cruda.valores).toMatchObject({
        situacionEscolar: "Colegio",
        grado,
      });
    },
  );

  it("recupera el cero a la izquierda de una cédula de Ecuador que Excel guardó como número", () => {
    const r = convertirFila(
      10,
      fila({ 4: 912345678, 5: "Cédula de Ciudadanía", 9: "Guayaquil", 0: "GYL-01" }),
      mapa,
      parametros,
    );
    expect(r?.cerosRecuperados).toBe(true);
    expect(r?.cruda.valores.numeroDocumento).toBe("0912345678");
    expect(r?.cruda.valores.pais).toBe("Ecuador");
  });

  it("no rellena un documento que venía como texto ni uno sin longitud fija", () => {
    expect(
      convertirFila(
        11,
        fila({ 4: "912345678", 5: "Cédula de Ciudadanía", 9: "Guayaquil" }),
        mapa,
        parametros,
      )?.cruda.valores.numeroDocumento,
    ).toBe("912345678");
    expect(convertirFila(12, fila({ 4: 12345 }), mapa, parametros)?.cerosRecuperados).toBe(false);
  });

  it("ignora las filas vacías", () => {
    expect(convertirFila(13, [], mapa, parametros)).toBeNull();
  });

  it.each([
    [new Date(Date.UTC(2009, 2, 7)), "2009-03-07"],
    [39879, "2009-03-07"],
    [39462.75, "2008-01-15"],
    ["7/3/2009", "2009-03-07"],
    ["2009-03-07", "2009-03-07"],
    ["", ""],
  ])("fechaIso(%o) → %s", (valor, esperado) => {
    expect(fechaIso(valor)).toBe(esperado);
  });

  it("los mensajes de la consola no llevan correos ni filas", () => {
    expect(
      mensajeAgrupable("Revisa el correo: ¿quisiste decir ana@gmail.com? Corrígelo en el Excel."),
    ).toBe("Revisa el correo: ¿quisiste decir …? Corrígelo en el Excel.");
    expect(mensajeAgrupable("El correo se repite en el archivo (fila 6).")).toBe(
      "El correo se repite en el archivo (fila …).",
    );
  });
});
