"use client";

import { useActionState, useId, useState } from "react";

import type { ResultadoIngreso } from "../application/iniciar-sesion";

export type AccionIngreso = (
  anterior: ResultadoIngreso | null,
  datos: FormData,
) => Promise<ResultadoIngreso | null>;

type Modo = "enlace" | "clave";

/**
 * Formulario de ingreso con correo: por enlace (sin contraseña) o con contraseña (RF-10).
 * Pantalla provisional para probar HU-01; el diseño final llega con los prototipos aprobados.
 */
export function FormularioIngreso({
  accionEnlace,
  accionClave,
  errorInicial,
}: {
  accionEnlace: AccionIngreso;
  accionClave: AccionIngreso;
  errorInicial?: string;
}) {
  const [modo, setModo] = useState<Modo>("enlace");
  const [estadoEnlace, enviarEnlace, enviandoEnlace] = useActionState(accionEnlace, null);
  const [estadoClave, enviarClave, enviandoClave] = useActionState(accionClave, null);
  const estado = modo === "enlace" ? estadoEnlace : estadoClave;
  const enviando = modo === "enlace" ? enviandoEnlace : enviandoClave;
  const ids = { correo: useId(), clave: useId(), errorCorreo: useId(), errorClave: useId() };
  const errores = estado && !estado.ok ? estado.errores : undefined;
  const mensaje = estado?.mensaje ?? errorInicial;
  const esError = estado ? !estado.ok : Boolean(errorInicial);

  return (
    <div className="w-full max-w-sm">
      <fieldset className="mb-6">
        <legend className="mb-2 text-sm font-medium">¿Cómo quieres entrar?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["enlace", "Con un enlace"],
              ["clave", "Con contraseña"],
            ] as const
          ).map(([valor, texto]) => (
            <label
              key={valor}
              className="has-checked:border-marca-azul has-checked:bg-marca-azul has-focus-visible:outline-marca-naranja flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-current/30 px-3 text-sm has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
            >
              <input
                type="radio"
                name="modo"
                value={valor}
                checked={modo === valor}
                onChange={() => setModo(valor)}
                className="sr-only"
              />
              {texto}
            </label>
          ))}
        </div>
      </fieldset>

      <form
        key={modo}
        action={modo === "enlace" ? enviarEnlace : enviarClave}
        noValidate
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.correo} className="text-sm font-medium">
            Correo
          </label>
          <input
            id={ids.correo}
            name="correo"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            aria-invalid={Boolean(errores?.correo)}
            aria-describedby={errores?.correo ? ids.errorCorreo : undefined}
            className="focus-visible:outline-marca-naranja min-h-11 rounded-lg border border-current/40 px-3 focus-visible:outline-2 focus-visible:outline-offset-2"
          />
          {errores?.correo && (
            <p id={ids.errorCorreo} className="text-sm text-red-700">
              {errores.correo}
            </p>
          )}
        </div>

        {modo === "clave" && (
          <div className="flex flex-col gap-1">
            <label htmlFor={ids.clave} className="text-sm font-medium">
              Contraseña
            </label>
            <input
              id={ids.clave}
              name="clave"
              type="password"
              autoComplete="current-password"
              required
              aria-invalid={Boolean(errores?.clave)}
              aria-describedby={errores?.clave ? ids.errorClave : undefined}
              className="focus-visible:outline-marca-naranja min-h-11 rounded-lg border border-current/40 px-3 focus-visible:outline-2 focus-visible:outline-offset-2"
            />
            {errores?.clave && (
              <p id={ids.errorClave} className="text-sm text-red-700">
                {errores.clave}
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="bg-marca-azul focus-visible:outline-marca-naranja min-h-11 rounded-lg px-4 font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
        >
          {enviando ? "Un momento…" : modo === "enlace" ? "Enviarme el enlace" : "Entrar"}
        </button>

        <p
          role={esError ? "alert" : "status"}
          className={`min-h-6 text-sm ${esError ? "text-red-700" : "text-marca-azul"}`}
        >
          {mensaje}
        </p>
      </form>
    </div>
  );
}
