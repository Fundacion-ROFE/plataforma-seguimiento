import type { VistaCohorte } from "../application/consultar-estructura";
import { ETIQUETA_ESTADO_COHORTE, siguienteEstado } from "../domain/cohorte";
import { Campo, Oculto, Selector } from "@/shared/ui/campos";
import { FormularioAccion, type AccionFormulario } from "@/shared/ui/formulario-accion";

export type AccionesCohorte = {
  agregarSede: AccionFormulario;
  crearGrupo: AccionFormulario;
  cambiarEstado: AccionFormulario;
  reabrir: AccionFormulario;
};

/** Detalle de una cohorte: sedes, grupos y acciones según el estado y el rol (provisional). */
export function DetalleCohorte({
  vista,
  acciones,
}: {
  vista: VistaCohorte;
  acciones: AccionesCohorte;
}) {
  const { cohorte } = vista;
  const cerrada = cohorte.estado === "cerrada";
  const siguiente = siguienteEstado(cohorte.estado);
  const nombreSede = new Map(cohorte.sedesDeLaCohorte.map((s) => [s.id, s.codigo]));

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="titulo-datos" className="flex flex-col gap-1">
        <h2 id="titulo-datos" className="text-lg font-semibold">
          {cohorte.programa} {cohorte.anio} · {ETIQUETA_ESTADO_COHORTE[cohorte.estado]}
        </h2>
        <p>
          Del {cohorte.fechaInicio} al {cohorte.fechaFin}
          {cohorte.fechaCorteInicio ? ` · Corte de inicio: ${cohorte.fechaCorteInicio}` : ""}
        </p>
        {cerrada && (
          <p className="text-marca-azul/80 text-sm">
            Cohorte cerrada: su estructura (fechas, sedes y grupos) ya no se modifica. Se sigue
            consultando.
          </p>
        )}
      </section>

      <section aria-labelledby="titulo-sedes" className="flex flex-col gap-3">
        <h2 id="titulo-sedes" className="text-lg font-semibold">
          Sedes ({cohorte.sedesDeLaCohorte.length})
        </h2>
        <ul className="list-disc pl-5">
          {cohorte.sedesDeLaCohorte.map((s) => (
            <li key={s.id}>
              {s.nombre} ({s.codigo}) · {s.pais}
            </li>
          ))}
        </ul>
        {vista.puedeAdministrar && !cerrada && vista.sedesDisponibles.length > 0 && (
          <FormularioAccion accion={acciones.agregarSede} textoBoton="Agregar sede">
            <Oculto name="cohorteId" value={cohorte.id} />
            <Selector
              id="sede-agregar"
              name="sedeId"
              etiqueta="Sede"
              required
              opciones={vista.sedesDisponibles.map((s) => ({
                valor: s.id,
                texto: `${s.nombre} (${s.codigo})`,
              }))}
            />
          </FormularioAccion>
        )}
      </section>

      <section aria-labelledby="titulo-grupos" className="flex flex-col gap-3">
        <h2 id="titulo-grupos" className="text-lg font-semibold">
          Grupos ({cohorte.listaGrupos.length})
        </h2>
        {cohorte.listaGrupos.length === 0 ? (
          <p>Todavía no hay grupos.</p>
        ) : (
          <ul className="list-disc pl-5">
            {cohorte.listaGrupos.map((g) => (
              <li key={g.id}>
                {g.codigo} · sede {nombreSede.get(g.sedeId)}
                {g.activo ? "" : " (inactivo)"}
              </li>
            ))}
          </ul>
        )}
        {vista.puedeAdministrar && !cerrada && (
          <FormularioAccion
            accion={acciones.crearGrupo}
            textoBoton="Crear grupo"
            etiquetas={{ sedeId: "Sede", codigo: "Código" }}
          >
            <Oculto name="cohorteId" value={cohorte.id} />
            <Selector
              id="sede-grupo"
              name="sedeId"
              etiqueta="Sede del grupo"
              required
              opciones={cohorte.sedesDeLaCohorte.map((s) => ({
                valor: s.id,
                texto: `${s.nombre} (${s.codigo})`,
              }))}
            />
            <Campo
              name="codigo"
              etiqueta="Código (opcional)"
              ayuda="Déjalo vacío para usar el siguiente libre de la sede, por ejemplo BOG-03."
              autoComplete="off"
            />
          </FormularioAccion>
        )}
      </section>

      {vista.puedeAdministrar && siguiente && (
        <section aria-labelledby="titulo-estado" className="flex flex-col gap-3">
          <h2 id="titulo-estado" className="text-lg font-semibold">
            Estado
          </h2>
          {siguiente === "cerrada" && (
            <p className="text-sm">
              Al cerrarla, su estructura ya no se podrá modificar. Solo el superadministrador puede
              reabrirla, con un motivo.
            </p>
          )}
          <FormularioAccion
            accion={acciones.cambiarEstado}
            textoBoton={siguiente === "cerrada" ? "Cerrar la cohorte" : "Pasar a en curso"}
          >
            <Oculto name="cohorteId" value={cohorte.id} />
            <Oculto name="estado" value={siguiente} />
          </FormularioAccion>
        </section>
      )}

      {vista.puedeReabrir && (
        <section aria-labelledby="titulo-reabrir" className="flex max-w-xl flex-col gap-3">
          <h2 id="titulo-reabrir" className="text-lg font-semibold">
            Reabrir la cohorte
          </h2>
          <p className="text-sm">
            La cohorte vuelve a estar en curso. El motivo queda en el historial.
          </p>
          <FormularioAccion
            accion={acciones.reabrir}
            textoBoton="Reabrir"
            etiquetas={{ motivo: "Motivo" }}
          >
            <Oculto name="cohorteId" value={cohorte.id} />
            <Campo name="motivo" etiqueta="Motivo" required minLength={10} maxLength={500} />
          </FormularioAccion>
        </section>
      )}
    </div>
  );
}
