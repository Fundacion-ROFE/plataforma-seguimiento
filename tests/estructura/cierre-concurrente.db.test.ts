import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

// Pendiente de seguridad HU-03 #1: cerrar una cohorte mientras otra sesión le agrega una sede o un
// grupo. Hacen falta dos transacciones abiertas a la vez, así que se usa Postgres local directo (no
// PostgREST, donde cada petición es su propia transacción). Lo que se prueba son los disparadores, que
// aplican a cualquier rol. Programas ficticios, únicos por corrida.

const { urlBase } = inject("supabaseLocal");
const sufijo = crypto.randomUUID().slice(0, 6).toUpperCase();

let a: Client;
let b: Client;
let observador: Client;
let pidA: number;
let pidB: number;
let programaId: string;
let anio = 2040;

async function conectar() {
  const cliente = new Client({ connectionString: urlBase });
  await cliente.connect();
  return cliente;
}

async function pid(cliente: Client): Promise<number> {
  const { rows } = await cliente.query<{ pid: number }>("select pg_backend_pid() as pid");
  return rows[0]!.pid;
}

/** Espera a que la sesión quede detenida esperando un bloqueo; falla si nunca pasa. */
async function esperarBloqueo(sesion: number) {
  for (let intento = 0; intento < 100; intento++) {
    const { rows } = await observador.query(
      "select 1 from pg_locks where pid = $1 and not granted",
      [sesion],
    );
    if (rows.length > 0) return;
    await new Promise((listo) => setTimeout(listo, 50));
  }
  throw new Error(`La sesión ${sesion} nunca esperó el bloqueo.`);
}

/** Cohorte en curso con BOG, creada y confirmada aparte. */
async function cohorteEnCurso(): Promise<string> {
  anio += 1;
  const { rows } = await observador.query<{ id: string }>(
    `insert into public.cohortes (programa_id, anio, fecha_inicio, fecha_fin)
     values ($1, $2::int, make_date($2::int, 3, 1), make_date($2::int, 11, 30)) returning id`,
    [programaId, anio],
  );
  const id = rows[0]!.id;
  await observador.query(
    "insert into public.cohorte_sedes (cohorte_id, sede_id) select $1, id from public.sedes where codigo = 'BOG'",
    [id],
  );
  await observador.query("update public.cohortes set estado = 'en_curso' where id = $1", [id]);
  return id;
}

const AGREGADOS = {
  "un grupo": `insert into public.grupos (cohorte_id, sede_id, codigo)
          select $1, id, 'BOG-01' from public.sedes where codigo = 'BOG'`,
  "una sede": `insert into public.cohorte_sedes (cohorte_id, sede_id)
         select $1, id from public.sedes where codigo = 'MED'`,
};

beforeAll(async () => {
  [a, b, observador] = await Promise.all([conectar(), conectar(), conectar()]);
  // Antes de bloquear: un cliente de pg encola sus consultas, así que no se le puede preguntar mientras espera.
  [pidA, pidB] = await Promise.all([pid(a), pid(b)]);
  const { rows } = await observador.query<{ id: string }>(
    "insert into public.programas (codigo, nombre) values ($1, 'Prueba de cierre concurrente') returning id",
    [`PC-${sufijo}`],
  );
  programaId = rows[0]!.id;
});

afterAll(async () => {
  await Promise.all([a, b, observador].map((c) => c?.end()));
});

describe("cierre de una cohorte en paralelo con cambios de su estructura", () => {
  it.each(Object.entries(AGREGADOS))(
    "si el cierre va primero, agregar %s en paralelo espera y se rechaza",
    async (_que, sql) => {
      const cohorte = await cohorteEnCurso();

      await a.query("begin");
      await a.query("update public.cohortes set estado = 'cerrada' where id = $1", [cohorte]);
      await b.query("begin");
      const agregado = b.query(sql, [cohorte]).then(
        () => null,
        (error: { code?: string }) => error,
      );
      await esperarBloqueo(pidB);
      await a.query("commit");
      const error = await agregado;
      await b.query("rollback");

      expect(error?.code).toBe("55000");
    },
  );

  it("si el grupo va primero, el cierre espera a que termine", async () => {
    const cohorte = await cohorteEnCurso();

    await b.query("begin");
    await b.query(AGREGADOS["un grupo"], [cohorte]);
    await a.query("begin");
    const cierre = a.query("update public.cohortes set estado = 'cerrada' where id = $1", [
      cohorte,
    ]);
    await esperarBloqueo(pidA);
    await b.query("commit");
    await cierre;
    await a.query("commit");

    const { rows } = await observador.query(
      `select c.estado, count(g.id)::int as grupos
       from public.cohortes c left join public.grupos g on g.cohorte_id = c.id
       where c.id = $1 group by c.estado`,
      [cohorte],
    );
    expect(rows).toEqual([{ estado: "cerrada", grupos: 1 }]);
  });
});
