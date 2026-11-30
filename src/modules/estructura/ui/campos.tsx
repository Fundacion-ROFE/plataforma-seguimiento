// Campos de formulario accesibles (etiqueta visible asociada, foco visible, 44 px de alto).

const CLASE_CAMPO =
  "focus-visible:outline-marca-naranja min-h-11 rounded-lg border border-current/40 px-3 focus-visible:outline-2 focus-visible:outline-offset-2";

export function Campo({
  etiqueta,
  ayuda,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  etiqueta: string;
  name: string;
  ayuda?: string;
}) {
  const id = props.id ?? `campo-${props.name}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {etiqueta}
      </label>
      <input
        id={id}
        aria-describedby={ayuda ? `${id}-ayuda` : undefined}
        className={CLASE_CAMPO}
        {...props}
      />
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-marca-azul/80 text-sm">
          {ayuda}
        </p>
      )}
    </div>
  );
}

export function Selector({
  etiqueta,
  opciones,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  etiqueta: string;
  name: string;
  opciones: { valor: string; texto: string }[];
}) {
  const id = props.id ?? `campo-${props.name}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {etiqueta}
      </label>
      <select id={id} className={`${CLASE_CAMPO} bg-white`} {...props}>
        <option value="">Elige una opción</option>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Oculto({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}
