"use client";

import { useRef, useState, useTransition } from "react";

import type {
  ResultadoConfirmacion,
  ResultadoVistaPrevia,
  VistaPrevia,
} from "../application/importar-participantes";
import type { CohorteParaImportar } from "../application/puertos-importacion";
import type { EstadoFila } from "../domain/importacion";

export type AccionesImportacion = {
  previsualizar: (datos: FormData) => Promise<ResultadoVistaPrevia>;
  confirmar: (datos: FormData) => Promise<ResultadoConfirmacion>;
  descargar: (
    datos: FormData,
  ) => Promise<{ ok: true; nombre: string; base64: string } | { ok: false; mensaje: string }>;
};

const CLASE_CAMPO =
  "focus-visible:outline-marca-naranja min-h-11 rounded-lg border border-current/40 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2";
const CLASE_BOTON =
  "focus-visible:outline-marca-naranja min-h-11 rounded-lg px-4 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60";

const ETIQUETA_ESTADO: Record<EstadoFila, string> = {
  valida: "Válida",
  duplicada: "Duplicada",
  error: "Con error",
};
const CLASE_ESTADO: Record<EstadoFila, string> = {
  valida: "border-green-700 text-green-800",
  duplicada: "border-amber-700 text-amber-800",
  error: "border-red-700 text-red-800",
};

type Filtro = EstadoFila | "todas";
type Mensaje = { tipo: "error" | "exito"; texto: string };

function descargarArchivo(nombre: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}

function TablaVistaPrevia({ vista, filtro }: { vista: VistaPrevia; filtro: Filtro }) {
  const filas = filtro === "todas" ? vista.filas : vista.filas.filter((f) => f.estado === filtro);
  if (filas.length === 0) return <p>No hay filas con ese estado.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">
          Vista previa de la importación: estado y detalle de cada fila del Excel
        </caption>
        <thead>
          <tr className="border-marca-azul/20 border-b">
            <th scope="col" className="p-2">
              Fila
            </th>
            <th scope="col" className="p-2">
              Estado
            </th>
            <th scope="col" className="p-2">
              Nombre
            </th>
            <th scope="col" className="p-2">
              Documento
            </th>
            <th scope="col" className="p-2">
              Ciudad y grupo
            </th>
            <th scope="col" className="p-2">
              Detalle
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.fila} className="border-marca-azul/10 border-b align-top">
              <td className="p-2">{f.fila}</td>
              <td className="p-2">
                <span
                  className={`inline-block rounded border px-2 py-0.5 font-medium ${CLASE_ESTADO[f.estado]}`}
                >
                  {ETIQUETA_ESTADO[f.estado]}
                </span>
              </td>
              <td className="p-2">{f.nombre}</td>
              <td className="p-2">{f.documento}</td>
              <td className="p-2">
                {f.ciudad}
                {f.grupo && ` · ${f.grupo}`}
              </td>
              <td className="p-2">
                {f.problemas.length + f.avisos.length === 0 ? (
                  "—"
                ) : (
                  <ul className="flex flex-col gap-1">
                    {f.problemas.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                    {f.avisos.map((a) => (
                      <li key={a} className="text-marca-azul/80">
                        Aviso: {a}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Importación de participantes con vista previa (pantalla mínima de HU-04, pantalla 18 de los
 * prototipos). Primero se revisa el Excel (nada se guarda); después se confirma, y el servidor vuelve a
 * revisar el mismo archivo y guarda solo las filas válidas.
 */
export function ImportadorParticipantes({
  cohortes,
  acciones,
}: {
  cohortes: CohorteParaImportar[];
  acciones: AccionesImportacion;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const [vista, setVista] = useState<VistaPrevia | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [pendiente, iniciar] = useTransition();

  const datosFormulario = () => new FormData(formulario.current ?? undefined);
  const reiniciar = () => {
    setVista(null);
    setMensaje(null);
  };

  const previsualizar = (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const datos = datosFormulario();
    iniciar(async () => {
      setMensaje(null);
      const r = await acciones.previsualizar(datos);
      setFiltro("todas");
      if (r.ok) setVista(r.vista);
      else {
        setVista(null);
        setMensaje({ tipo: "error", texto: r.mensaje });
      }
    });
  };

  const confirmar = () => {
    if (!vista) return;
    const datos = datosFormulario();
    datos.set("huella", vista.huella);
    iniciar(async () => {
      const r = await acciones.confirmar(datos);
      if (r.ok) {
        setVista(null);
        formulario.current?.reset();
        setMensaje({ tipo: "exito", texto: r.mensaje });
      } else {
        if (r.vista) setVista(r.vista);
        setMensaje({ tipo: "error", texto: r.mensaje });
      }
    });
  };

  const descargar = () => {
    const datos = datosFormulario();
    iniciar(async () => {
      const r = await acciones.descargar(datos);
      if (r.ok) descargarArchivo(r.nombre, r.base64);
      else setMensaje({ tipo: "error", texto: r.mensaje });
    });
  };

  if (cohortes.length === 0)
    return (
      <p>
        No tienes cohortes abiertas en las que puedas importar. Crea la cohorte en Estructura o pide
        el rol de administración del programa.
      </p>
    );

  return (
    <div className="flex flex-col gap-6">
      <form
        ref={formulario}
        onSubmit={previsualizar}
        aria-busy={pendiente}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="campo-cohorte" className="text-sm font-medium">
            Cohorte
          </label>
          <select
            id="campo-cohorte"
            name="cohorteId"
            required
            onChange={reiniciar}
            className={CLASE_CAMPO}
          >
            {cohortes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.programa} {c.anio}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="campo-archivo" className="text-sm font-medium">
            Excel de participantes
          </label>
          <input
            id="campo-archivo"
            name="archivo"
            type="file"
            required
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-describedby="campo-archivo-ayuda"
            onChange={reiniciar}
            className={CLASE_CAMPO}
          />
          <p id="campo-archivo-ayuda" className="text-marca-azul/80 text-sm">
            Con el formato de la hoja «Plantilla importación» (.xlsx, hasta 5 MB y 5.000 filas). Las
            columnas Usuario Q10 y Contraseña Q10 no se importan todavía.
          </p>
        </div>
        <div>
          <button
            type="submit"
            disabled={pendiente}
            className={`${CLASE_BOTON} bg-marca-azul text-white`}
          >
            {pendiente && !vista ? "Revisando…" : "Ver la vista previa"}
          </button>
        </div>
      </form>

      <div role="status" aria-live="polite">
        {mensaje && (
          <p
            className={`rounded-lg border p-3 ${
              mensaje.tipo === "error"
                ? "border-red-700 text-red-800"
                : "border-green-700 text-green-800"
            }`}
          >
            {mensaje.texto}
          </p>
        )}
      </div>

      {vista && (
        <section aria-labelledby="titulo-vista" className="flex flex-col gap-4">
          <h2 id="titulo-vista" className="text-xl font-semibold">
            Vista previa · {vista.cohorte.programa} {vista.cohorte.anio}
          </h2>
          <p>
            Todavía no se ha guardado nada. {vista.resumen.valida} filas válidas,{" "}
            {vista.resumen.duplicada} duplicadas y {vista.resumen.error} con error. Al confirmar se
            guardan solo las válidas; corrige las demás en el Excel y vuelve a importarlas.
          </p>
          {vista.avisos.length > 0 && (
            <ul className="border-marca-azul/20 list-disc rounded-lg border p-3 pl-8">
              {vista.avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="campo-filtro" className="text-sm font-medium">
                Mostrar
              </label>
              <select
                id="campo-filtro"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value as Filtro)}
                className={CLASE_CAMPO}
              >
                <option value="todas">Todas ({vista.filas.length})</option>
                <option value="valida">Válidas ({vista.resumen.valida})</option>
                <option value="duplicada">Duplicadas ({vista.resumen.duplicada})</option>
                <option value="error">Con error ({vista.resumen.error})</option>
              </select>
            </div>
            <button
              type="button"
              onClick={descargar}
              disabled={pendiente}
              className={`${CLASE_BOTON} border-marca-azul border`}
            >
              Descargar la vista previa
            </button>
            <button
              type="button"
              onClick={confirmar}
              disabled={pendiente || vista.resumen.valida === 0}
              className={`${CLASE_BOTON} bg-marca-naranja text-marca-azul`}
            >
              {pendiente
                ? "Guardando…"
                : `Confirmar y guardar ${vista.resumen.valida} filas válidas`}
            </button>
          </div>
          <TablaVistaPrevia vista={vista} filtro={filtro} />
        </section>
      )}
    </div>
  );
}
