"use client";

import Link from "next/link";
import { useActionState } from "react";

import { formatearCelular } from "@/shared/validacion/celular";

import type { ResultadoBusqueda } from "../application/buscar-personas";
import { ETIQUETA_ESTADO_INSCRIPCION, type PersonaEncontrada } from "../domain/persona";

export type AccionBuscarPersonas = (
  anterior: ResultadoBusqueda | null,
  datos: FormData,
) => Promise<ResultadoBusqueda>;

const CLASE_CAMPO =
  "focus-visible:outline-marca-naranja min-h-11 rounded-lg border border-current/40 px-3 focus-visible:outline-2 focus-visible:outline-offset-2";

function FichaPersona({
  persona,
  puedeCorregir,
}: {
  persona: PersonaEncontrada;
  puedeCorregir: boolean;
}) {
  const titulo = `persona-${persona.id}`;
  return (
    <li aria-labelledby={titulo} className="border-marca-azul/15 rounded-lg border p-4">
      <h3 id={titulo} className="text-lg font-semibold">
        {persona.nombres} {persona.apellidos}
      </h3>
      <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
        <dt className="font-medium">Documento</dt>
        <dd>
          {persona.tipoDocumento} · {persona.numeroDocumento}
        </dd>
        <dt className="font-medium">Correo</dt>
        <dd className="break-all">{persona.correo ?? "Sin correo"}</dd>
        <dt className="font-medium">Celular</dt>
        <dd>
          {persona.celular ? formatearCelular(persona.celular) : "Sin celular"}
          {persona.celularAlterno && ` · alterno ${formatearCelular(persona.celularAlterno)}`}
        </dd>
      </dl>
      <h4 className="mt-3 font-medium">Inscripciones</h4>
      {persona.inscripciones.length === 0 ? (
        <p>Sin inscripciones que puedas ver.</p>
      ) : (
        <ul className="list-disc pl-5">
          {persona.inscripciones.map((i) => (
            <li key={`${i.programa}-${i.anio}-${i.ciudad}`}>
              {i.programa} {i.anio} · Ciudad: {i.ciudad}
              {i.grupo ? ` · Grupo ${i.grupo}` : ""} · {ETIQUETA_ESTADO_INSCRIPCION[i.estado]}
            </li>
          ))}
        </ul>
      )}
      {puedeCorregir && (
        <p className="mt-3">
          <Link
            href={`/personas/${persona.id}/documento`}
            className="focus-visible:outline-marca-naranja underline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Corregir el documento
            <span className="sr-only">
              {" "}
              de {persona.nombres} {persona.apellidos}
            </span>
          </Link>
        </p>
      )}
    </li>
  );
}

/**
 * Buscador de personas por documento, correo o celular (pantalla mínima de HU-05). Con `puedeCorregir`,
 * cada resultado enlaza a la corrección del documento (HU-06); la base decide si de verdad puede.
 */
export function BuscadorPersonas({
  accion,
  puedeCorregir = false,
}: {
  accion: AccionBuscarPersonas;
  puedeCorregir?: boolean;
}) {
  const [estado, buscar, buscando] = useActionState(accion, null);

  return (
    <div className="flex flex-col gap-6">
      <search>
        <form action={buscar} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor="termino" className="text-sm font-medium">
              Documento, correo o celular
            </label>
            <input
              id="termino"
              name="termino"
              type="search"
              required
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              aria-describedby="termino-ayuda"
              className={CLASE_CAMPO}
            />
            <p id="termino-ayuda" className="text-marca-azul/80 text-sm">
              Con o sin puntos, espacios, guiones, mayúsculas o indicativo del país.
            </p>
          </div>
          <div className="sm:pb-7">
            <button
              type="submit"
              disabled={buscando}
              className="bg-marca-azul focus-visible:outline-marca-naranja min-h-11 rounded-lg px-4 font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
            >
              {buscando ? "Buscando…" : "Buscar"}
            </button>
          </div>
        </form>
      </search>

      <section aria-labelledby="titulo-resultados" className="flex flex-col gap-3">
        <h2 id="titulo-resultados" className="sr-only">
          Resultados
        </h2>
        <div role={estado && !estado.ok ? "alert" : "status"} className="min-h-6">
          {estado && <p className={estado.ok ? "" : "text-red-700"}>{estado.mensaje}</p>}
        </div>
        {estado?.ok && estado.personas.length > 0 && (
          <ul className="flex flex-col gap-3">
            {estado.personas.map((p) => (
              <FichaPersona key={p.id} persona={p} puedeCorregir={puedeCorregir} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
