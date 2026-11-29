import { ETIQUETA_ROL } from "../domain/rol";
import type { SesionUsuario } from "../domain/sesion";

/** Barra superior provisional: quién entró, con qué roles, y botón para cerrar sesión. */
export function BarraSesion({
  sesion,
  accionCerrar,
}: {
  sesion: SesionUsuario;
  accionCerrar: () => Promise<void>;
}) {
  const roles = sesion.roles.map((rol) => ETIQUETA_ROL[rol]).join(" + ") || "Sin rol asignado";
  return (
    <header className="border-marca-azul/15 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
      <div className="text-sm">
        <p className="font-medium">{sesion.nombre ?? sesion.correo}</p>
        <p className="text-marca-azul/80">{roles}</p>
      </div>
      <form action={accionCerrar}>
        <button
          type="submit"
          className="border-marca-azul/30 focus-visible:outline-marca-naranja min-h-11 rounded-lg border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Cerrar sesión
        </button>
      </form>
    </header>
  );
}
