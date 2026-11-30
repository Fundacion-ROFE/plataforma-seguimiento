import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Plataforma de Seguimiento · Fundación ROFÉ",
  description: "Seguimiento de participantes de Jóvenes creaTIvos y JC ON",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Todas las páginas se renderizan por petición: la CSP usa un nonce nuevo en cada una (src/proxy.ts),
  // y una página estática tendría scripts sin nonce. Ver docs/decisiones/0004.
  await connection();
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
