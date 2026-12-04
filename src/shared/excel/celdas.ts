// Texto de una celda de Excel tal como la entrega ExcelJS (sin importar ExcelJS: solo la forma del
// valor). Adaptado de cellText de validation-jc (src/lib/excel.ts), con fechas en AAAA-MM-DD y números
// enteros sin ".0" ni notación científica (documentos y celulares que Excel guardó como número).

type ValorCelda =
  | null
  | undefined
  | string
  | number
  | boolean
  | Date
  | { richText: { text: string }[] }
  | { text: unknown; hyperlink?: string }
  | { formula?: string; sharedFormula?: string; result?: unknown }
  | { error: string }
  | object;

function numeroATexto(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (Number.isInteger(n)) return BigInt(n).toString();
  return String(n);
}

/** Texto de la celda, sin espacios en los extremos. Vacío si la celda está vacía o tiene un error. */
export function textoCelda(valor: ValorCelda): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "string") return valor.trim();
  if (typeof valor === "number") return numeroATexto(valor);
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  if (valor instanceof Date)
    return Number.isNaN(valor.getTime()) ? "" : valor.toISOString().slice(0, 10);
  if ("richText" in valor && Array.isArray(valor.richText))
    return valor.richText
      .map((r) => r.text)
      .join("")
      .trim();
  if ("text" in valor) return textoCelda(valor.text as ValorCelda);
  if ("result" in valor) return textoCelda(valor.result as ValorCelda);
  return "";
}
