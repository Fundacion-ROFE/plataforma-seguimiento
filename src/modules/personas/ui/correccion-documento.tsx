import { Campo, Oculto, Selector } from "@/shared/ui/campos";
import { FormularioAccion, type AccionFormulario } from "@/shared/ui/formulario-accion";

import type { DatosCorreccion } from "../application/corregir-documento";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO, textoTipoDocumento } from "../domain/correccion-documento";
import { ETIQUETA_ESTADO_INSCRIPCION } from "../domain/persona";

const CLASE_CAMPO =
  "focus-visible:outline-marca-naranja min-h-11 rounded-lg border border-current/40 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2";

const ETIQUETAS = {
  tipoDocumentoId: "Tipo de documento",
  numero: "Número",
  motivo: "Motivo",
};

/**
 * Corrección del documento de una persona (pantalla mínima de HU-06): su documento actual, sus
 * inscripciones (la sede se llama "Ciudad") y el formulario con el tipo, el número y el motivo.
 */
export function CorreccionDocumento({
  datos: { persona, tipos },
  accion,
}: {
  datos: DatosCorreccion;
  accion: AccionFormulario;
}) {
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="titulo-persona" className="flex flex-col gap-2">
        <h2 id="titulo-persona" className="text-xl font-semibold">
          {persona.nombres} {persona.apellidos}
        </h2>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-[max-content_1fr]">
          <dt className="font-medium">Documento actual</dt>
          <dd>
            {persona.tipoDocumento} · {persona.numeroDocumento}
          </dd>
          <dt className="font-medium">Inscripciones</dt>
          <dd>
            {persona.inscripciones.length === 0 ? (
              "Sin inscripciones que puedas ver."
            ) : (
              <ul>
                {persona.inscripciones.map((i) => (
                  <li key={`${i.programa}-${i.anio}-${i.ciudad}`}>
                    {i.programa} {i.anio} · Ciudad: {i.ciudad} ·{" "}
                    {ETIQUETA_ESTADO_INSCRIPCION[i.estado]}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </dl>
      </section>

      <section aria-labelledby="titulo-correccion" className="flex flex-col gap-3">
        <h2 id="titulo-correccion" className="text-xl font-semibold">
          Documento corregido
        </h2>
        <p className="text-marca-azul/80">
          La persona conserva todo su historial. El cambio queda registrado con el documento
          anterior, el nuevo, quién lo hizo y el motivo.
        </p>
        <FormularioAccion accion={accion} textoBoton="Guardar la corrección" etiquetas={ETIQUETAS}>
          <Oculto name="personaId" value={persona.id} />
          <Selector
            etiqueta={ETIQUETAS.tipoDocumentoId}
            name="tipoDocumentoId"
            required
            defaultValue={persona.tipoDocumentoId}
            opciones={tipos.map((t) => ({ valor: t.id, texto: textoTipoDocumento(t) }))}
          />
          <Campo
            etiqueta={ETIQUETAS.numero}
            name="numero"
            required
            maxLength={30}
            autoComplete="off"
            spellCheck={false}
            defaultValue={persona.numeroDocumento}
            ayuda="Con o sin puntos y espacios. La cédula de Panamá, con sus guiones (8-123-4567)."
          />
          <div className="flex flex-col gap-1">
            <label htmlFor="campo-motivo" className="text-sm font-medium">
              {ETIQUETAS.motivo}
            </label>
            <textarea
              id="campo-motivo"
              name="motivo"
              required
              minLength={MOTIVO_MINIMO}
              maxLength={MOTIVO_MAXIMO}
              rows={3}
              aria-describedby="campo-motivo-ayuda"
              className={CLASE_CAMPO}
            />
            <p id="campo-motivo-ayuda" className="text-marca-azul/80 text-sm">
              Por qué se corrige, por ejemplo: «Cumplió 18 años y ya tiene cédula» (de{" "}
              {MOTIVO_MINIMO} a {MOTIVO_MAXIMO} caracteres).
            </p>
          </div>
        </FormularioAccion>
      </section>
    </div>
  );
}
