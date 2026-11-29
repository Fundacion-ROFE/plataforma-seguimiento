/** Contenido provisional de una vista inicial por rol, mientras llegan las pantallas aprobadas. */
export function VistaProvisional({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-2 px-4 py-8">
      <h1 className="text-2xl font-semibold">{titulo}</h1>
      <p className="text-marca-azul/80">{descripcion}</p>
      <p className="text-marca-azul/70 mt-4 text-sm">
        Vista provisional de HU-01. El contenido llega en las historias de las fases siguientes.
      </p>
    </main>
  );
}
