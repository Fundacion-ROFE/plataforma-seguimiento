import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// Prueba estática (idea de proyecto-final-jc tests/seguridad-base.test.ts): la clave secreta de Supabase
// y el rol service_role nunca llegan al navegador (RNF-06).

const raiz = path.resolve(__dirname, "../..");

function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return archivos(ruta);
    return /\.(ts|tsx)$/.test(entrada.name) && !/\.test\.tsx?$/.test(entrada.name) ? [ruta] : [];
  });
}

const codigo = archivos(path.join(raiz, "src")).map((ruta) => ({
  ruta: path.relative(raiz, ruta).replaceAll("\\", "/"),
  texto: readFileSync(ruta, "utf8"),
}));

const SECRETO = /SUPABASE_SECRET_KEY|SERVICE_ROLE|service_role|sb_secret_/;
const esCliente = (texto: string) => /^\s*["']use client["']/.test(texto);

describe("secretos fuera del navegador", () => {
  it("hay código que revisar", () => {
    expect(codigo.length).toBeGreaterThan(10);
  });

  it("ningún componente de cliente menciona la clave secreta ni service_role", () => {
    const culpables = codigo.filter((a) => esCliente(a.texto) && SECRETO.test(a.texto));
    expect(culpables.map((a) => a.ruta)).toEqual([]);
  });

  it("todo archivo que usa la clave secreta importa server-only", () => {
    const culpables = codigo.filter(
      (a) => SECRETO.test(a.texto) && !/import ["']server-only["']/.test(a.texto),
    );
    expect(culpables.map((a) => a.ruta)).toEqual([]);
  });

  it("ninguna variable pública (NEXT_PUBLIC_*) parece un secreto", () => {
    const envEjemplo = readFileSync(path.join(raiz, ".env.example"), "utf8");
    const textos = [...codigo.map((a) => a.texto), envEjemplo].join("\n");
    const publicas = [...new Set(textos.match(/NEXT_PUBLIC_[A-Z0-9_]+/g) ?? [])];
    expect(publicas.filter((nombre) => /SECRET|SERVICE|PASSWORD|CLAVE/.test(nombre))).toEqual([]);
  });

  it("los componentes de cliente no importan el cliente de servidor de Supabase", () => {
    const culpables = codigo.filter(
      (a) =>
        esCliente(a.texto) && /@\/shared\/supabase\/servidor|["']server-only["']/.test(a.texto),
    );
    expect(culpables.map((a) => a.ruta)).toEqual([]);
  });
});
