import Link from "next/link";

import type { PanelEstructura } from "../application/consultar-estructura";
import { ETIQUETA_ESTADO_COHORTE } from "../domain/cohorte";
import { Campo, Selector } from "@/shared/ui/campos";
import { FormularioAccion, type AccionFormulario } from "@/shared/ui/formulario-accion";

/** Cohortes que puede administrar quien entra, y formulario para crear una nueva (provisional). */
export function PanelCohortes({
  panel,
  accionCrear,
  rutaCohorte,
}: {
  panel: PanelEstructura;
  accionCrear: AccionFormulario;
  rutaCohorte: (id: string) => string;
}) {
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="titulo-cohortes" className="flex flex-col gap-3">
        <h2 id="titulo-cohortes" className="text-lg font-semibold">
          Cohortes
        </h2>
        {panel.cohortes.length === 0 ? (
          <p>Todavía no hay cohortes en tus programas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Cohortes que puedes administrar</caption>
              <thead>
                <tr className="border-marca-azul/20 border-b">
                  <th scope="col" className="py-2 pr-4">
                    Programa
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    Año
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    Estado
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    Sedes
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    Grupos
                  </th>
                </tr>
              </thead>
              <tbody>
                {panel.cohortes.map((c) => (
                  <tr key={c.id} className="border-marca-azul/10 border-b">
                    <td className="py-2 pr-4">{c.programa}</td>
                    <td className="py-2 pr-4">
                      <Link href={rutaCohorte(c.id)} className="font-medium underline">
                        {c.anio}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{ETIQUETA_ESTADO_COHORTE[c.estado]}</td>
                    <td className="py-2 pr-4">{c.sedes}</td>
                    <td className="py-2 pr-4">{c.grupos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {panel.programas.length > 0 && (
        <section aria-labelledby="titulo-nueva" className="flex max-w-xl flex-col gap-3">
          <h2 id="titulo-nueva" className="text-lg font-semibold">
            Nueva cohorte
          </h2>
          <p className="text-marca-azul/80 text-sm">
            Crear una cohorte nueva no cambia las anteriores. Nace planeada.
          </p>
          <FormularioAccion
            accion={accionCrear}
            textoBoton="Crear cohorte"
            etiquetas={{
              programaId: "Programa",
              anio: "Año",
              fechaInicio: "Inicio",
              fechaFin: "Fin",
              fechaCorteInicio: "Corte de inicio",
              sedeIds: "Sedes",
            }}
          >
            <Selector
              name="programaId"
              etiqueta="Programa"
              required
              opciones={panel.programas.map((p) => ({ valor: p.id, texto: p.nombre }))}
            />
            <Campo name="anio" etiqueta="Año" type="number" min={2020} max={2100} required />
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo name="fechaInicio" etiqueta="Inicio" type="date" required />
              <Campo name="fechaFin" etiqueta="Fin" type="date" required />
              <Campo name="fechaCorteInicio" etiqueta="Corte de inicio (opcional)" type="date" />
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Sedes que participan</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {panel.sedesActivas.map((s) => (
                  <label key={s.id} className="flex min-h-11 items-center gap-2">
                    <input type="checkbox" name="sedeIds" value={s.id} className="size-5" />
                    {s.nombre} ({s.codigo}) · {s.pais}
                  </label>
                ))}
              </div>
            </fieldset>
          </FormularioAccion>
        </section>
      )}
    </div>
  );
}
