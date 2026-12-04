import {
  alfanumerico,
  cedulaEcuador,
  cedulaPanama,
  cedulaUruguay,
  dniArgentina,
  numerico,
} from "@/shared/validacion/documento";

// Reglas de cada tipo de documento (tabla tipos_documento, los mismos de la app de convocatoria). Las
// usan el importador (HU-04) y la corrección del documento (HU-06) al guardar; HU-05 las deja listas.

export type FormatoDocumento = "numerico" | "alfanumerico" | "cedula_pa";

export type ReglaDocumento = {
  /** Código del país: CO, EC, PA o UY. */
  pais: string;
  /** Código del tipo en ese país: cc, ti, cedula, ci, pasaporte… */
  codigo: string;
  formato: FormatoDocumento;
  minimo: number;
  maximo: number;
};

/**
 * Número de documento como se guarda (personas.numero_documento):
 * - numérico: solo dígitos;
 * - alfanumérico: letras y dígitos en mayúsculas;
 * - cédula de Panamá: en mayúsculas, sin espacios ni puntos y con sus guiones (8-123-4567), porque
 *   quitarlos puede juntar dos cédulas distintas. El tomo y el asiento van sin ceros a la izquierda
 *   (8-0123-004567 es 8-123-4567), para que la misma cédula no quede dos veces.
 */
export function normalizarNumeroDocumento(formato: FormatoDocumento, valor: string): string {
  if (formato === "numerico") return valor.replace(/\D/g, "");
  if (formato === "cedula_pa")
    return valor
      .toUpperCase()
      .replace(/[^0-9A-Z-]/g, "")
      .split("-")
      .map((parte, i) => (i > 0 && /^\d+$/.test(parte) ? parte.replace(/^0+(?=\d)/, "") : parte))
      .join("-");
  return valor.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

/**
 * Valida el número escrito según su tipo: forma y longitud, más el dígito verificador de la cédula de
 * Ecuador y de la de Uruguay, la estructura de la cédula de Panamá y el DNI argentino.
 */
export function numeroDocumentoValido(regla: ReglaDocumento, valor: string): boolean {
  if (regla.formato === "cedula_pa") return cedulaPanama(valor);
  if (regla.pais === "EC" && regla.codigo === "cedula") return cedulaEcuador(valor);
  if (regla.pais === "UY" && regla.codigo === "ci") return cedulaUruguay(valor);
  if (regla.pais === "UY" && regla.codigo === "dni_ar") return dniArgentina(valor);
  return regla.formato === "numerico"
    ? numerico(valor, regla.minimo, regla.maximo)
    : alfanumerico(valor, regla.minimo, regla.maximo);
}
