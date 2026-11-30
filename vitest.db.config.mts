import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// En pruebas, "server-only" se reemplaza por su archivo vacío (en la app lo resuelve Next).
const servidorSolo = fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url));

// Pruebas contra Supabase local (permisos por rol, RLS, Auth, integraciones).
// Requieren `npm run db:iniciar`. La URL y las claves salen de `supabase status` (globalSetup), con una
// barrera que impide correrlas contra un proyecto en la nube. Se corren en serie: comparten la base.
export default defineConfig({
  resolve: { tsconfigPaths: true, alias: { "server-only": servidorSolo } },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts", "tests/**/*.db.test.ts"],
    globalSetup: ["./tests/soporte/configurar-supabase-local.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
