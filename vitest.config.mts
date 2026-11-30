import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// En pruebas, "server-only" se reemplaza por su archivo vacío (en la app lo resuelve Next).
const servidorSolo = fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url));

// Pruebas unitarias: rápidas, sin base de datos. Las que usan Supabase local van en *.db.test.ts
// y se corren con `npm run test:db` (vitest.db.config.mts).
export default defineConfig({
  resolve: { tsconfigPaths: true, alias: { "server-only": servidorSolo } },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    exclude: ["**/*.db.test.{ts,tsx}", "node_modules/**"],
    testTimeout: 30_000,
  },
});
