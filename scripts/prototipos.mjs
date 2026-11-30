// Lee las exportaciones autocontenidas de Claude Design de docs/prototipos/ sin abrir archivos de varios MB.
//   node scripts/prototipos.mjs <archivo.html>            → lista las páginas en orden
//   node scripts/prototipos.mjs <archivo.html> <número>   → extrae el marcado de esa página (con sus datos
//                                                           de ejemplo) a la carpeta temporal del sistema y
//                                                           muestra su ruta y su texto visible
// Cada página es a su vez un paquete: su contenido está en la plantilla interna (__bundler/template), con
// la sintaxis de Claude Design ({{ }}, sc-if, sc-for). El aspecto visual se ve abriendo el archivo
// exportado en el navegador. Solo lee: no modifica el archivo exportado.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";

const [archivo, numero] = process.argv.slice(2);
if (!archivo) {
  console.error("Uso: node scripts/prototipos.mjs <archivo.html> [número de página]");
  process.exit(1);
}

/** Contenido JSON de un bloque <script type="__bundler/...">, o undefined si no está. */
function bloque(fuente, tipo) {
  const apertura = `<script type="__bundler/${tipo}">`;
  const inicio = fuente.indexOf(apertura);
  if (inicio === -1) return undefined;
  const desde = inicio + apertura.length;
  const fin = fuente.indexOf("</script>", desde);
  return JSON.parse(fuente.slice(desde, fin));
}

const html = readFileSync(archivo, "utf8");
const manifiesto = bloque(html, "manifest");
const orden = bloque(html, "page_order");
if (!manifiesto || !orden) {
  console.error("El archivo no tiene __bundler/manifest: ¿es una exportación de Claude Design?");
  process.exit(1);
}

/** Marcado de una página: la plantilla interna del paquete de esa página. */
function contenido(clave) {
  const entrada = manifiesto[clave];
  const datos = Buffer.from(entrada.data, "base64");
  const pagina = (entrada.compressed ? gunzipSync(datos) : datos).toString("utf8");
  const plantilla = bloque(pagina, "template");
  return typeof plantilla === "string" ? plantilla : pagina;
}

const titulo = (pagina) => /<title>([\s\S]*?)<\/title>/.exec(pagina)?.[1] ?? "(sin título)";
const texto = (pagina) =>
  pagina
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

if (numero === undefined) {
  orden.forEach((clave, i) => console.log(`${i}\t${titulo(contenido(clave))}`));
} else {
  const clave = orden[Number(numero)];
  if (!clave) {
    console.error(`No hay página ${numero}; el archivo tiene ${orden.length}.`);
    process.exit(1);
  }
  const pagina = contenido(clave);
  const salida = path.join(mkdtempSync(path.join(tmpdir(), "prototipo-")), `pagina-${numero}.html`);
  writeFileSync(salida, pagina);
  console.log(`# ${titulo(pagina)}\n# Marcado extraído en: ${salida}\n\n${texto(pagina)}`);
}
