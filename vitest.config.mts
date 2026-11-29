import { defineConfig } from "vitest/config";

// Pruebas unitarias: rápidas, sin base de datos. Las que usan Supabase local van en *.db.test.ts
// y se corren con `npm run test:db` (vitest.db.config.mts).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    exclude: ["**/*.db.test.{ts,tsx}", "node_modules/**"],
    testTimeout: 30_000,
  },
});
