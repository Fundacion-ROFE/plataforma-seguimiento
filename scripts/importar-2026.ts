// Carga de los participantes del 2026 desde la copia exportada del Google Sheets (HU-04).
//
// SOLO contra Supabase LOCAL: toma la conexión de `supabase status` y se niega a correr si no es
// localhost. Nunca imprime datos personales: solo conteos, números de fila y mensajes sin valores.
// Las columnas Usuario y Credencial (Q10) se descartan sin leerse.
//
// Uso (con Supabase local arriba):
//   npx tsx scripts/importar-2026.ts --archivo "<ruta>.xlsx" --programa "Jóvenes creaTIvos" --cohorte 2026
//   (simula y muestra el resumen; no guarda nada)
//   ... --aplicar                    guarda las filas válidas (todo o nada)
//   ... --superadmin <correo>        superadministrador local a nombre de quien queda la auditoría
//                                    (por defecto, el primero activo)
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";

import ExcelJS from "exceljs";
import { Client } from "pg";

import {
  aplicarVerificacion,
  resumir,
  revisarFilas,
  type ContextoImportacion,
  type FilaRevisada,
  type VerificacionFila,
} from "@/modules/personas/domain/importacion";
import { claveTexto, type FilaCruda } from "@/modules/personas/domain/plantilla-importacion";
import { aFilasBase } from "@/modules/personas/infrastructure/filas-base";
import { textoCelda } from "@/shared/excel/celdas";
import { comprobarXlsx } from "@/shared/excel/zip-seguro";

import {
  columnasLeidas,
  convertirFila,
  mapearSeguimiento,
  mensajeAgrupable,
  pareceEncabezadoSeguimiento,
} from "./importar-2026/formato-seguimiento";

const HOJA = "Seguimiento";

function salir(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

/** Conexión directa a Postgres LOCAL (de `supabase status`). Se niega si no es localhost. */
function urlBaseLocal(): string {
  let estado: { DB_URL?: string };
  try {
    const salida = execSync("npx supabase status -o json", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    estado = JSON.parse(salida.slice(salida.indexOf("{")));
  } catch {
    salir("Supabase local no está arriba. Levántalo con `npm run db:iniciar`.");
  }
  const url = estado.DB_URL;
  if (!url) salir("No se encontró la base local en `supabase status`.");
  const host = new URL(url).hostname;
  // URL devuelve IPv6 entre corchetes ("[::1]").
  if (!["127.0.0.1", "localhost", "[::1]", "::1"].includes(host))
    salir(`BLOQUEADO: este script solo carga en Supabase local, no en ${host}.`);
  return url;
}

/** Textos de una fila de encabezados (para ubicar las columnas). */
function encabezados(fila: ExcelJS.Row): string[] {
  const textos: string[] = [];
  fila.eachCell({ includeEmpty: true }, (celda, columna) => {
    textos[columna - 1] = textoCelda(celda.value);
  });
  return Array.from(textos, (t) => t ?? "");
}

/** Solo las columnas mapeadas de una fila de datos: Usuario y Credencial (Q10) nunca se leen. */
function celdas(fila: ExcelJS.Row, columnas: readonly number[]): unknown[] {
  const valores: unknown[] = [];
  for (const i of columnas) valores[i] = fila.getCell(i + 1).value;
  return valores;
}

function agrupar(filas: readonly FilaRevisada[], campo: "problemas" | "avisos") {
  const grupos = new Map<string, number[]>();
  for (const f of filas)
    for (const m of f[campo]) {
      const clave = mensajeAgrupable(m);
      grupos.set(clave, [...(grupos.get(clave) ?? []), f.fila]);
    }
  return [...grupos.entries()].sort((a, b) => b[1].length - a[1].length);
}

function imprimirGrupos(titulo: string, grupos: [string, number[]][]) {
  if (grupos.length === 0) return;
  console.log(`\n${titulo}:`);
  for (const [mensaje, filas] of grupos) {
    const muestra = filas.slice(0, 15).join(", ") + (filas.length > 15 ? ", …" : "");
    console.log(`  - ${mensaje} ×${filas.length} (filas ${muestra})`);
  }
}

async function principal() {
  const { values } = parseArgs({
    options: {
      archivo: { type: "string" },
      programa: { type: "string" },
      cohorte: { type: "string" },
      superadmin: { type: "string" },
      aplicar: { type: "boolean", default: false },
    },
  });
  const anio = Number(values.cohorte);
  if (!values.archivo || !values.programa || !Number.isInteger(anio))
    salir(
      'Uso: npx tsx scripts/importar-2026.ts --archivo "<ruta>.xlsx" --programa "<programa>" --cohorte <año> [--aplicar]',
    );
  if (!existsSync(values.archivo)) salir("No se encontró el archivo indicado.");

  const base = new Client({ connectionString: urlBaseLocal() });
  await base.connect();
  try {
    // Cohorte y superadministrador local (como postgres, antes de tomar la sesión).
    const cohortes = await base.query<{
      id: string;
      programa: string;
      anio: number;
      estado: string;
    }>(
      `select c.id, p.nombre as programa, c.anio, c.estado
       from public.cohortes c join public.programas p on p.id = c.programa_id where c.anio = $1`,
      [anio],
    );
    const cohorte = cohortes.rows.find(
      (c) => claveTexto(c.programa) === claveTexto(values.programa!),
    );
    if (!cohorte) salir(`No existe la cohorte ${values.programa} ${anio} en la base local.`);
    const superadmin = await base.query<{ id: string }>(
      `select u.id from public.usuarios u
       join public.roles_asignados r on r.usuario_id = u.id
       where r.rol = 'superadministrador' and r.activo and u.activo
         and ($1::text is null or u.correo = lower($1))
       order by u.creado_en limit 1`,
      [values.superadmin ?? null],
    );
    const usuarioId = superadmin.rows[0]?.id;
    if (!usuarioId) salir("No hay un superadministrador activo en la base local.");

    // Todo en una transacción con la sesión del superadministrador: la auditoría sabe quién fue.
    await base.query("begin");
    await base.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: usuarioId, role: "authenticated" }),
    ]);
    await base.query("set local role authenticated");
    const contexto = (
      await base.query<{ c: ContextoImportacion }>(`select public.contexto_importacion($1) as c`, [
        cohorte.id,
      ])
    ).rows[0]!.c;

    // Lectura de la hoja Seguimiento (las columnas de Q10 se descartan sin leerse).
    const libro = new ExcelJS.Workbook();
    const contenido = readFileSync(values.archivo);
    const comprobacion = comprobarXlsx(contenido);
    if (!comprobacion.ok)
      salir(
        comprobacion.motivo === "demasiadas"
          ? "El archivo tiene demasiadas filas."
          : "El archivo no es un .xlsx válido.",
      );
    await libro.xlsx.load(
      contenido.buffer.slice(contenido.byteOffset, contenido.byteOffset + contenido.byteLength),
    );
    const hoja = libro.worksheets.find((h) => claveTexto(h.name) === claveTexto(HOJA));
    if (!hoja) salir(`El archivo no tiene la hoja «${HOJA}».`);
    let filaEncabezado = 0;
    for (let n = 1; n <= Math.min(10, hoja.rowCount); n++) {
      if (pareceEncabezadoSeguimiento(encabezados(hoja.getRow(n)))) {
        filaEncabezado = n;
        break;
      }
    }
    if (!filaEncabezado) salir(`No se encontraron los encabezados de la hoja «${HOJA}».`);
    const mapa = mapearSeguimiento(encabezados(hoja.getRow(filaEncabezado)));
    if (mapa.faltantes.length > 0) salir(`Faltan columnas: ${mapa.faltantes.join(", ")}.`);
    const columnas = columnasLeidas(mapa);

    const paises = new Map<string, string>();
    for (const s of contexto.sedes) {
      paises.set(claveTexto(s.nombre), s.paisNombre);
      paises.set(claveTexto(s.codigo), s.paisNombre);
    }
    const codigoPais = new Map(contexto.sedes.map((s) => [claveTexto(s.paisNombre), s.pais]));
    const parametros = {
      programa: contexto.cohorte.programa,
      cohorte: contexto.cohorte.anio,
      paisDeCiudad: (ciudad: string) => paises.get(claveTexto(ciudad)),
      longitudFija: (pais: string, tipo: string) => {
        const t = contexto.tipos.find(
          (x) =>
            x.pais === codigoPais.get(claveTexto(pais)) &&
            (claveTexto(x.nombre) === claveTexto(tipo) ||
              claveTexto(x.codigo) === claveTexto(tipo)),
        );
        return t && t.minimo === t.maximo ? t.minimo : undefined;
      },
    };

    const filas: FilaCruda[] = [];
    let ceros = 0;
    hoja.eachRow({ includeEmpty: false }, (fila, n) => {
      if (n <= filaEncabezado) return;
      const convertida = convertirFila(n, celdas(fila, columnas), mapa, parametros);
      if (!convertida) return;
      filas.push(convertida.cruda);
      if (convertida.cerosRecuperados) ceros += 1;
    });

    const revisadas = revisarFilas(
      contexto,
      filas,
      { rutaYMonitorObligatorios: false },
      new Date(),
    );
    const validas = revisadas.flatMap((f) => (f.datos ? [f.datos] : []));
    const verificacion =
      validas.length === 0
        ? []
        : (
            await base.query<{ v: VerificacionFila[] }>(
              `select public.verificar_importacion($1, $2::jsonb) as v`,
              [cohorte.id, JSON.stringify(aFilasBase(validas))],
            )
          ).rows[0]!.v;
    const final = aplicarVerificacion(revisadas, verificacion);
    const resumen = resumir(final);

    console.log(
      `Cohorte: ${contexto.cohorte.programa} ${contexto.cohorte.anio} (${contexto.cohorte.estado})`,
    );
    console.log(
      `Hoja «${HOJA}»: ${filas.length} filas. Columnas de Q10 descartadas sin leer: ${mapa.descartadas}.`,
    );
    console.log(
      `Válidas: ${resumen.valida} · Duplicadas: ${resumen.duplicada} · Con error: ${resumen.error}`,
    );
    if (ceros > 0) console.log(`Documentos con ceros a la izquierda recuperados: ${ceros}`);
    imprimirGrupos("Duplicadas y errores", agrupar(final, "problemas"));
    imprimirGrupos("Avisos", agrupar(final, "avisos"));

    const aGuardar = final.flatMap((f) => (f.datos ? [f.datos] : []));
    if (!values.aplicar) {
      await base.query("rollback");
      console.log(
        `\nSimulación: no se guardó nada. Con --aplicar se guardan las ${aGuardar.length} filas válidas.`,
      );
      return;
    }
    if (contexto.cohorte.estado === "cerrada") {
      await base.query("rollback");
      salir(
        "\nLa cohorte está cerrada: reábrela en Estructura antes de cargar. No se guardó nada.",
      );
    }
    if (aGuardar.length === 0) {
      await base.query("rollback");
      salir("\nNo hay filas válidas para guardar.");
    }
    const resultado = (
      await base.query<{ r: Record<string, number | string> }>(
        `select public.importar_participantes($1, $2::jsonb) as r`,
        [cohorte.id, JSON.stringify(aFilasBase(aGuardar))],
      )
    ).rows[0]!.r;
    if (resultado.error) {
      await base.query("rollback");
      salir(`\nNo se guardó nada. Error ${resultado.error} en la fila ${resultado.fila}.`);
    }
    await base.query("commit");
    console.log(
      `\nGuardado: ${resultado.inscripcionesCreadas} inscripciones (${resultado.personasCreadas} personas nuevas y ${resultado.personasReutilizadas} que ya existían).`,
    );
  } catch (error) {
    await base.query("rollback").catch(() => undefined);
    // Solo el código: el detalle de Postgres puede traer valores de la fila.
    const e = error as { code?: string };
    salir(`No se guardó nada. Error ${e.code ?? "desconocido"}.`);
  } finally {
    await base.end();
  }
}

void principal();
