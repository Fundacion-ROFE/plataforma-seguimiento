// Arranca `next dev` contra Supabase LOCAL sin necesitar .env.local: toma la URL y la clave publicable
// de `supabase status` (valores locales, no secretos) y las pasa como variables de entorno.
// Uso: npm run dev:local (con Supabase local arriba: npm run db:iniciar).
import { execSync, spawn } from "node:child_process";

let estado;
try {
  const salida = execSync("npx supabase status -o json", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  estado = JSON.parse(salida.slice(salida.indexOf("{")));
} catch {
  console.error("Supabase local no está arriba. Levántalo con `npm run db:iniciar`.");
  process.exit(1);
}

const host = new URL(estado.API_URL).hostname;
if (!["127.0.0.1", "localhost"].includes(host)) {
  console.error(`BLOQUEADO: dev:local solo usa Supabase local, no ${host}.`);
  process.exit(1);
}

const hijo = spawn("npx", ["next", "dev"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: estado.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: estado.PUBLISHABLE_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  },
});
hijo.on("exit", (codigo) => process.exit(codigo ?? 0));
