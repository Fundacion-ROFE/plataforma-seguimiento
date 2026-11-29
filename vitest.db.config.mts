import { defineConfig } from "vitest/config";

// Pruebas contra Supabase local (permisos por rol, RLS, integraciones).
// Requieren `npm run db:iniciar`. Se corren en serie porque comparten la misma base.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts", "tests/**/*.db.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
