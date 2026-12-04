import { describe, expect, it } from "vitest";

import { aPersona, traducirErrorCorreccion } from "./repositorio-personas-supabase";

describe("aPersona", () => {
  it("arma el tipo de documento con su país y ordena las inscripciones de la más reciente", () => {
    const persona = aPersona({
      id: "p-1",
      nombres: "Ana",
      apellidos: "Ficticia",
      tipo_documento_id: "t-cc",
      numero_documento: "1000000001",
      correo: "ana.ficticia@ejemplo.test",
      celular: "+573000000001",
      celular_alterno: null,
      tipo: { nombre: "Cédula de Ciudadanía", pais: { codigo: "CO" } },
      inscripciones: [
        {
          estado: "egresado",
          cohorte: { anio: 2026, programa: { nombre: "Jóvenes creaTIvos" } },
          sede: { nombre: "Bogotá" },
          grupo: { codigo: "BOG-01" },
        },
        {
          estado: "activo",
          cohorte: { anio: 2027, programa: { nombre: "Jóvenes creaTIvos" } },
          sede: { nombre: "Bogotá" },
          grupo: null,
        },
      ],
    });

    expect(persona.tipoDocumento).toBe("Cédula de Ciudadanía (CO)");
    expect(persona.inscripciones).toEqual([
      {
        programa: "Jóvenes creaTIvos",
        anio: 2027,
        ciudad: "Bogotá",
        grupo: null,
        estado: "activo",
      },
      {
        programa: "Jóvenes creaTIvos",
        anio: 2026,
        ciudad: "Bogotá",
        grupo: "BOG-01",
        estado: "egresado",
      },
    ]);
  });
});

describe("traducirErrorCorreccion", () => {
  it.each([
    ["23505", "duplicado"],
    ["P0002", "no_encontrado"],
    ["42501", "no_encontrado"],
    ["22023", "invalido"],
    ["23514", "invalido"],
    ["54000", "limite"],
    ["XX000", "servicio"],
    [undefined, "servicio"],
  ])("el código %s es %s", (codigo, motivo) => {
    expect(traducirErrorCorreccion(codigo)).toEqual({ ok: false, motivo });
  });
});
