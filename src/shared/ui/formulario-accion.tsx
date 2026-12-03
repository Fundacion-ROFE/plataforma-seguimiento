"use client";

import { useActionState } from "react";

/** Resultado de un caso de uso que se muestra en un formulario: mensaje y, si falla, errores por campo. */
export type ResultadoFormulario =
  | { ok: true; id?: string; mensaje: string }
  | { ok: false; mensaje: string; errores?: Record<string, string> };

export type AccionFormulario = (
  anterior: ResultadoFormulario | null,
  datos: FormData,
) => Promise<ResultadoFormulario | null>;

/**
 * Formulario provisional: envía la Server Action, muestra el resultado y los errores por campo. Lo usan
 * las pantallas mínimas (HU-02, HU-03) hasta que lleguen las de los prototipos aprobados.
 */
export function FormularioAccion({
  accion,
  textoBoton,
  children,
  etiquetas = {},
}: {
  accion: AccionFormulario;
  textoBoton: string;
  children: React.ReactNode;
  /** Nombre legible de cada campo, para listar sus errores. */
  etiquetas?: Record<string, string>;
}) {
  const [estado, enviar, enviando] = useActionState(accion, null);
  const errores = estado && !estado.ok ? Object.entries(estado.errores ?? {}) : [];

  return (
    <form action={enviar} noValidate className="flex flex-col gap-3">
      {children}
      <div>
        <button
          type="submit"
          disabled={enviando}
          className="bg-marca-azul focus-visible:outline-marca-naranja min-h-11 rounded-lg px-4 font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {enviando ? "Guardando…" : textoBoton}
        </button>
      </div>
      <div role={estado && !estado.ok ? "alert" : "status"} className="min-h-6 text-sm">
        {estado && (
          <p className={estado.ok ? "text-green-800" : "text-red-700"}>{estado.mensaje}</p>
        )}
        {errores.length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-red-700">
            {errores.map(([campo, mensaje]) => (
              <li key={campo}>
                {etiquetas[campo] ? `${etiquetas[campo]}: ` : ""}
                {mensaje}
              </li>
            ))}
          </ul>
        )}
      </div>
    </form>
  );
}
