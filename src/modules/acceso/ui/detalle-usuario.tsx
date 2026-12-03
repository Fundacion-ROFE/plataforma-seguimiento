import type { VistaUsuario } from "../application/consultar-usuarios";
import { ETIQUETA_ROL } from "../domain/rol";
import { textoAlcance, type RolAsignado } from "../domain/usuarios";
import { Oculto, Selector } from "@/shared/ui/campos";
import { FormularioAccion, type AccionFormulario } from "@/shared/ui/formulario-accion";

export type AccionesUsuario = {
  asignarRol: AccionFormulario;
  retirarRol: AccionFormulario;
  desactivar: AccionFormulario;
  reactivar: AccionFormulario;
};

type Opcion = { valor: string; texto: string };

/** Programas, cohortes abiertas y sedes activas para elegir el alcance de un rol. */
export type OpcionesAlcance = { programas: Opcion[]; cohortes: Opcion[]; sedes: Opcion[] };

const fecha = (iso: string) => iso.slice(0, 10);

function FilaRol({ rol, children }: { rol: RolAsignado; children?: React.ReactNode }) {
  return (
    <li className="border-marca-azul/10 flex flex-col gap-2 border-b py-3">
      <p>
        <span className="font-medium">{ETIQUETA_ROL[rol.rol]}</span> · {textoAlcance(rol)}
        <span className="text-marca-azul/80 block text-sm">
          Desde el {fecha(rol.creadoEn)}
          {rol.retiradoEn ? ` · retirado el ${fecha(rol.retiradoEn)}` : ""}
        </span>
      </p>
      {children}
    </li>
  );
}

/** Ficha de un usuario: roles vigentes e historial, asignar, retirar y desactivar (provisional, HU-02). */
export function DetalleUsuario({
  vista,
  opciones,
  acciones,
}: {
  vista: VistaUsuario;
  opciones: OpcionesAlcance;
  acciones: AccionesUsuario;
}) {
  const { usuario } = vista;
  const vigentes = usuario.roles.filter((r) => r.activo);
  const retirados = usuario.roles.filter((r) => !r.activo);
  const retirables = new Set(vista.retirables);

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="titulo-cuenta" className="flex flex-col gap-1">
        <h2 id="titulo-cuenta" className="text-lg font-semibold">
          {usuario.nombre}
        </h2>
        <p>{usuario.correo}</p>
        <p>
          {usuario.activo
            ? "Cuenta activa."
            : `Cuenta desactivada${usuario.desactivadoEn ? ` el ${fecha(usuario.desactivadoEn)}` : ""}: no ve datos ni puede entrar.`}
        </p>
        {vista.puedeCambiarEstado && (
          <div className="mt-2">
            <FormularioAccion
              accion={usuario.activo ? acciones.desactivar : acciones.reactivar}
              textoBoton={usuario.activo ? "Desactivar cuenta" : "Reactivar cuenta"}
            >
              <Oculto name="usuarioId" value={usuario.id} />
            </FormularioAccion>
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-vigentes" className="flex flex-col gap-2">
        <h2 id="titulo-vigentes" className="text-lg font-semibold">
          Roles vigentes ({vigentes.length})
        </h2>
        {vigentes.length === 0 ? (
          <p>Sin roles vigentes: no ve datos de la plataforma.</p>
        ) : (
          <ul>
            {vigentes.map((r) => (
              <FilaRol key={r.id} rol={r}>
                {retirables.has(r.id) && (
                  <FormularioAccion accion={acciones.retirarRol} textoBoton="Retirar este rol">
                    <Oculto name="usuarioId" value={usuario.id} />
                    <Oculto name="rolId" value={r.id} />
                  </FormularioAccion>
                )}
              </FilaRol>
            ))}
          </ul>
        )}
      </section>

      {vista.rolesAsignables.length > 0 && (
        <section aria-labelledby="titulo-asignar" className="flex max-w-xl flex-col gap-3">
          <h2 id="titulo-asignar" className="text-lg font-semibold">
            Asignar un rol
          </h2>
          <p className="text-marca-azul/80 text-sm">
            Administración de programa y dirección se asignan por programa; monitor de sesión, por
            cohorte; coordinación y monitor de sede, por cohorte y sede. El cambio aplica en la
            siguiente acción de la persona. Para cambiar un alcance, retira el rol y asigna otro.
          </p>
          <FormularioAccion
            accion={acciones.asignarRol}
            textoBoton="Asignar rol"
            etiquetas={{ rol: "Rol", programaId: "Programa", cohorteId: "Cohorte", sedeId: "Sede" }}
          >
            <Oculto name="usuarioId" value={usuario.id} />
            <Selector
              name="rol"
              etiqueta="Rol"
              required
              opciones={vista.rolesAsignables.map((r) => ({ valor: r, texto: ETIQUETA_ROL[r] }))}
            />
            <Selector
              name="programaId"
              etiqueta="Programa (si el rol es por programa)"
              opciones={opciones.programas}
            />
            <Selector
              name="cohorteId"
              etiqueta="Cohorte (si el rol es por cohorte)"
              opciones={opciones.cohortes}
            />
            <Selector
              name="sedeId"
              etiqueta="Sede (si el rol es por sede)"
              opciones={opciones.sedes}
            />
          </FormularioAccion>
        </section>
      )}

      <section aria-labelledby="titulo-historial" className="flex flex-col gap-2">
        <h2 id="titulo-historial" className="text-lg font-semibold">
          Roles retirados ({retirados.length})
        </h2>
        {retirados.length === 0 ? (
          <p>Ninguno.</p>
        ) : (
          <ul>
            {retirados.map((r) => (
              <FilaRol key={r.id} rol={r} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
