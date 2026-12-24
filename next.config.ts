import type { NextConfig } from "next";

// Cabeceras de seguridad comunes (tomadas de convocatoria-jc). La Content-Security-Policy con nonce la
// pone src/proxy.ts en cada página (src/shared/seguridad/csp.ts).
const cabecerasSeguridad = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // ExcelJS solo corre en el servidor: se carga con Node, sin empaquetarlo. Su dependencia unzipper
  // (0.12.5, forzada por seguridad en package.json) nombra @aws-sdk/client-s3, que no se usa ni se instala,
  // y el empaquetador fallaría al buscarlo.
  serverExternalPackages: ["exceljs"],
  experimental: {
    serverActions: {
      // La importación de participantes (HU-04) sube un Excel de hasta 5 MB; se deja margen para el
      // formulario multipart. El caso de uso vuelve a rechazar archivos de más de 5 MB.
      bodySizeLimit: "6mb",
    },
  },
  // Sin cacheComponents ni partialPrefetching: el prerenderizado parcial no es compatible con la CSP con
  // nonce (src/proxy.ts) y todas las páginas leen la sesión. Ver docs/decisiones/0004.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: cabecerasSeguridad }];
  },
};

export default nextConfig;
