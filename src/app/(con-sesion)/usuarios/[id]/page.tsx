import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DetalleUsuario, usuarios, type OpcionesAlcance } from "@/modules/acceso";
import { estructura } from "@/modules/estructura";

import { exigirAdministracionDeUsuarios } from "../../sesion";
import { asignarRol, desactivarUsuario, reactivarUsuario, retirarRol } from "../acciones";

export const metadata: Metadata = { title: "Usuario · Plataforma de Seguimiento" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PaginaUsuario({ params }: { params: Promise<{ id: string }> }) {
  const { quien } = await exigirAdministracionDeUsuarios();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [vista, panel] = await Promise.all([
    usuarios.usuario(quien, id),
    estructura.panel({
      usuarioId: quien.usuarioId,
      esSuperadministrador: quien.esSuperadministrador,
    }),
  ]);
  if (!vista) notFound();
  // Alcance que puede elegir: sus programas y las cohortes abiertas de ellos (en una cohorte cerrada no
  // se asignan roles). La base valida que la sede participe en la cohorte.
  const opciones: OpcionesAlcance = {
    programas: panel.programas.map((p) => ({ valor: p.id, texto: p.nombre })),
    cohortes: panel.cohortes
      .filter((c) => c.estado !== "cerrada")
      .map((c) => ({ valor: c.id, texto: `${c.programa} ${c.anio}` })),
    sedes: panel.sedesActivas.map((s) => ({ valor: s.id, texto: `${s.codigo} · ${s.nombre}` })),
  };
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
      <Link href="/usuarios" className="underline">
        ← Volver a usuarios
      </Link>
      <h1 className="text-2xl font-semibold">Usuario</h1>
      <DetalleUsuario
        vista={vista}
        opciones={opciones}
        acciones={{
          asignarRol,
          retirarRol,
          desactivar: desactivarUsuario,
          reactivar: reactivarUsuario,
        }}
      />
    </main>
  );
}
