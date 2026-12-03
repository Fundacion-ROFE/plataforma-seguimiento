import { execSync } from "node:child_process";

import type { TestProject } from "vitest/node";

import { asegurarSupabaseLocal } from "./barrera-supabase-local";

// globalSetup de vitest.db.config.mts: obtiene la URL, las claves y la conexión a Postgres de Supabase
// LOCAL con `supabase status` (no lee .env.local) y se las pasa a las pruebas con provide/inject.
// Si la URL o la conexión no son locales, las pruebas no corren.

export type SupabaseLocal = {
  url: string;
  clavePublicable: string;
  claveSecreta: string;
  /** Conexión directa a Postgres local, para pruebas que necesitan varias transacciones a la vez. */
  urlBase: string;
};

declare module "vitest" {
  export interface ProvidedContext {
    supabaseLocal: SupabaseLocal;
  }
}

export default function configurar(proyecto: TestProject) {
  let salida: string;
  try {
    salida = execSync("npx supabase status -o json", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error("Supabase local no está arriba. Levántalo con `npm run db:iniciar`.");
  }
  const estado = JSON.parse(salida.slice(salida.indexOf("{"))) as Record<string, string>;
  const url = asegurarSupabaseLocal(estado.API_URL);
  const clavePublicable = estado.PUBLISHABLE_KEY;
  const claveSecreta = estado.SECRET_KEY;
  const urlBase = asegurarSupabaseLocal(estado.DB_URL);
  if (!clavePublicable || !claveSecreta) {
    throw new Error("`supabase status` no devolvió las claves locales.");
  }
  proyecto.provide("supabaseLocal", { url, clavePublicable, claveSecreta, urlBase });
}
