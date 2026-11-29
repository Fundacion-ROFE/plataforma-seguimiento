import { BarraSesion } from "@/modules/acceso";

import { cerrarSesion } from "./acciones";
import { sesionRequerida } from "./sesion";

export default async function LayoutConSesion({ children }: { children: React.ReactNode }) {
  const sesion = await sesionRequerida();
  return (
    <>
      <BarraSesion sesion={sesion} accionCerrar={cerrarSesion} />
      {children}
    </>
  );
}
