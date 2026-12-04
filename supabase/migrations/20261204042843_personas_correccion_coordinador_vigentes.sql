-- Pendiente de seguridad #2 de HU-06: el coordinador solo corrige el documento de personas con una
-- inscripción VIGENTE (seleccionada o activa) en su cohorte y Ciudad. Así, quien coordinó una cohorte
-- antigua no cambia el documento de alguien que hoy solo está en otros programas. El administrador de
-- programa y el superadministrador siguen como en la decisión 0008: corrigen también a egresados y a
-- personas de cohortes cerradas.
drop policy "personas: corregir el documento en su alcance" on public.personas;

create policy "personas: corregir el documento en su alcance" on public.personas
  for update to authenticated
  using (
    (select privado.es_superadministrador())
    or exists (
      select 1 from public.inscripciones i
      where i.persona_id = personas.id
        and (
          i.cohorte_id = any (coalesce((select privado.cohortes_que_administra()), '{}'::uuid[]))
          or (
            (i.cohorte_id::text || '/' || i.sede_id::text)
              = any (coalesce((select privado.cohorte_sedes_que_coordina()), '{}'::text[]))
            and i.estado in ('seleccionado', 'activo')
          )
        )
    )
  )
  with check (
    (select privado.es_superadministrador())
    or exists (
      select 1 from public.inscripciones i
      where i.persona_id = personas.id
        and (
          i.cohorte_id = any (coalesce((select privado.cohortes_que_administra()), '{}'::uuid[]))
          or (
            (i.cohorte_id::text || '/' || i.sede_id::text)
              = any (coalesce((select privado.cohorte_sedes_que_coordina()), '{}'::text[]))
            and i.estado in ('seleccionado', 'activo')
          )
        )
    )
  );
