import { Client } from "pg";

import type { Rol } from "@/modules/acceso";

// Alcance ficticio para las pruebas contra Supabase local (HU-02: cada rol exige su alcance): un
// programa propio con una cohorte en curso y la sede BOG de los datos iniciales. Se crea con la conexión
// directa a Postgres local, porque service_role no escribe la estructura (solo la sesión de quien la
// administra).

export type AlcancePrueba = { programaId: string; cohorteId: string; sedeId: string };

export async function prepararAlcance(urlBase: string, sufijo: string): Promise<AlcancePrueba> {
  const base = new Client({ connectionString: urlBase });
  await base.connect();
  try {
    const { rows } = await base.query<AlcancePrueba>(
      `with programa as (
         insert into public.programas (codigo, nombre) values ($1, $2) returning id
       ), cohorte as (
         insert into public.cohortes (programa_id, anio, fecha_inicio, fecha_fin)
         select id, 2030, '2030-03-01', '2030-11-29' from programa returning id, programa_id
       ), sede as (
         select id from public.sedes where codigo = 'BOG'
       ), enlace as (
         insert into public.cohorte_sedes (cohorte_id, sede_id)
         select cohorte.id, sede.id from cohorte, sede returning cohorte_id
       )
       select cohorte.programa_id as "programaId", cohorte.id as "cohorteId", sede.id as "sedeId"
       from cohorte, sede, enlace`,
      [`PR-${sufijo.toUpperCase()}`, `Programa de prueba ${sufijo}`],
    );
    const alcance = rows[0];
    if (!alcance) throw new Error("No se pudo preparar el alcance de prueba.");
    return alcance;
  } finally {
    await base.end();
  }
}

/** Columnas de alcance que exige cada rol (decisión 0006). */
export function alcanceDe(rol: Rol, alcance: AlcancePrueba) {
  switch (rol) {
    case "superadministrador":
      return {};
    case "administrador_programa":
    case "consulta":
      return { programa_id: alcance.programaId };
    case "coordinador":
    case "monitor_sede":
      return { cohorte_id: alcance.cohorteId, sede_id: alcance.sedeId };
    case "monitor_sesion":
      return { cohorte_id: alcance.cohorteId };
  }
}
