import type { Catalogos } from "../application/consultar-estructura";
import { Campo, Selector } from "@/shared/ui/campos";
import { FormularioAccion, type AccionFormulario } from "@/shared/ui/formulario-accion";

export type AccionesCatalogos = {
  crearPrograma: AccionFormulario;
  crearSede: AccionFormulario;
  crearAliado: AccionFormulario;
};

/** Programas, sedes y aliados (solo superadministrador; provisional). */
export function CatalogosEstructura({
  datos,
  acciones,
}: {
  datos: Catalogos;
  acciones: AccionesCatalogos;
}) {
  return (
    <div className="grid gap-10 lg:grid-cols-3">
      <section aria-labelledby="titulo-programas" className="flex flex-col gap-3">
        <h2 id="titulo-programas" className="text-lg font-semibold">
          Programas
        </h2>
        <ul className="list-disc pl-5">
          {datos.programas.map((p) => (
            <li key={p.id}>
              {p.nombre} ({p.codigo}){p.activo ? "" : " · inactivo"}
            </li>
          ))}
        </ul>
        <FormularioAccion
          accion={acciones.crearPrograma}
          textoBoton="Crear programa"
          etiquetas={{ codigo: "Código", nombre: "Nombre" }}
        >
          <Campo id="programa-codigo" name="codigo" etiqueta="Código" required autoComplete="off" />
          <Campo id="programa-nombre" name="nombre" etiqueta="Nombre" required autoComplete="off" />
        </FormularioAccion>
      </section>

      <section aria-labelledby="titulo-sedes" className="flex flex-col gap-3">
        <h2 id="titulo-sedes" className="text-lg font-semibold">
          Sedes
        </h2>
        <ul className="list-disc pl-5">
          {datos.sedes.map((s) => (
            <li key={s.id}>
              {s.nombre} ({s.codigo}) · {s.pais}
              {s.activo ? "" : " · inactiva"}
            </li>
          ))}
        </ul>
        <FormularioAccion
          accion={acciones.crearSede}
          textoBoton="Crear sede"
          etiquetas={{ paisId: "País", codigo: "Código", nombre: "Nombre" }}
        >
          <Selector
            name="paisId"
            etiqueta="País"
            required
            opciones={datos.paises.map((p) => ({ valor: p.id, texto: p.nombre }))}
          />
          <Campo
            id="sede-codigo"
            name="codigo"
            etiqueta="Código"
            ayuda="Tres letras, con sufijo de país si hace falta (BOG, COL-UY)."
            required
            autoComplete="off"
          />
          <Campo id="sede-nombre" name="nombre" etiqueta="Nombre" required autoComplete="off" />
        </FormularioAccion>
      </section>

      <section aria-labelledby="titulo-aliados" className="flex flex-col gap-3">
        <h2 id="titulo-aliados" className="text-lg font-semibold">
          Aliados
        </h2>
        <ul className="list-disc pl-5">
          {datos.aliados.map((a) => (
            <li key={a.id}>
              {a.nombre}
              {a.activo ? "" : " · inactivo"}
            </li>
          ))}
        </ul>
        <FormularioAccion
          accion={acciones.crearAliado}
          textoBoton="Crear aliado"
          etiquetas={{ nombre: "Nombre" }}
        >
          <Campo id="aliado-nombre" name="nombre" etiqueta="Nombre" required autoComplete="off" />
        </FormularioAccion>
      </section>
    </div>
  );
}
