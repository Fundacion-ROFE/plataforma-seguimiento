import Link from "next/link";

import type { PanelUsuarios } from "../application/consultar-usuarios";
import { Campo } from "@/shared/ui/campos";
import { FormularioAccion, type AccionFormulario } from "@/shared/ui/formulario-accion";

/** Usuarios que ve quien administra y formulario para crear una cuenta (provisional, HU-02). */
export function PanelUsuariosVista({
  panel,
  accionCrear,
  rutaUsuario,
}: {
  panel: PanelUsuarios;
  accionCrear: AccionFormulario;
  rutaUsuario: (id: string) => string;
}) {
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="titulo-usuarios" className="flex flex-col gap-3">
        <h2 id="titulo-usuarios" className="text-lg font-semibold">
          Usuarios
        </h2>
        {panel.usuarios.length === 0 ? (
          <p>Todavía no hay usuarios que puedas administrar.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Usuarios que puedes administrar</caption>
              <thead>
                <tr className="border-marca-azul/20 border-b">
                  <th scope="col" className="py-2 pr-4">
                    Nombre
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    Correo
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    Estado
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    Roles vigentes
                  </th>
                </tr>
              </thead>
              <tbody>
                {panel.usuarios.map((u) => (
                  <tr key={u.id} className="border-marca-azul/10 border-b">
                    <td className="py-2 pr-4">
                      <Link href={rutaUsuario(u.id)} className="font-medium underline">
                        {u.nombre}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{u.correo}</td>
                    <td className="py-2 pr-4">{u.activo ? "Activa" : "Desactivada"}</td>
                    <td className="py-2 pr-4">{u.rolesVigentes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {panel.puedeCrear && (
        <section aria-labelledby="titulo-nuevo" className="flex max-w-xl flex-col gap-3">
          <h2 id="titulo-nuevo" className="text-lg font-semibold">
            Nueva cuenta
          </h2>
          <p className="text-marca-azul/80 text-sm">
            La cuenta nace sin contraseña ni roles: la persona entra pidiendo el enlace de ingreso
            con su correo. Después asígnale un rol.
          </p>
          <FormularioAccion
            accion={accionCrear}
            textoBoton="Crear cuenta"
            etiquetas={{ correo: "Correo", nombre: "Nombre" }}
          >
            <Campo name="nombre" etiqueta="Nombre completo" autoComplete="off" required />
            <Campo name="correo" etiqueta="Correo" type="email" autoComplete="off" required />
          </FormularioAccion>
        </section>
      )}
    </div>
  );
}
