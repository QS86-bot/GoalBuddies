-- 0384_een_to_do_gaat_niet_naar_een_teamgroep.sql — een to-do is in een teamgroep
-- niet te delen en niet te lezen (QS8-1013, besluit V7-B van Quinten).
--
-- ROLLBACK-PAD:
--   drop policy if exists todo_items_select on public.todo_items;
--   create policy todo_items_select on public.todo_items
--     for select to authenticated
--     using (user_id = (select auth.uid()) or (visibility = 'group'
--       and shared_group_id is not null and mag_groep_lezen(shared_group_id)));
--   -- `zet_taakzichtbaarheid()` terug naar de definitie uit 0248: dezelfde zonder de tak `teamgroep`.
--   ⚠️ Een deling die deel 3 terugzette, komt niet terug. Op 23-12-2026 waren
--      dat er op productie nul.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Sinds 0248 mocht een lid een to-do met een teamgroep delen, maar geen scherm
-- toonde hem. QS8-1013 zet gedeelde to-do's op de groepspagina, op naam en met
-- open taken bovenaan. In een team leest een leidinggevende dan wat er bij
-- iemand nog open staat (domeinregel 7: een teamgroep is strenger).
--
-- Besluit van Quinten op 23-12-2026: in een teamgroep niet te delen en niet te
-- zien. Een vindbare en een automatisch gevormde groep blijven toegestaan.
--
-- `groups.organization_id` ligt vast na het aanmaken (0317), dus een groep wordt
-- niet later alsnog een teamgroep.
-- ---------------------------------------------------------------------------

-- 1. Lezen. Ook een deling die er buiten de RPC om staat, blijft dicht.
drop policy if exists todo_items_select on public.todo_items;
create policy todo_items_select on public.todo_items
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      visibility = 'group'
      and shared_group_id is not null
      and mag_groep_lezen(shared_group_id)
      and exists (
        select 1 from public.groups g
         where g.id = todo_items.shared_group_id
           and g.organization_id is null
      )
    )
  );

-- 2. Delen. Dit is de enige weg naar `visibility` en `shared_group_id`.
create or replace function public.zet_taakzichtbaarheid(p_taak uuid, p_group_id uuid)
 returns jsonb
 language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_mij uuid; v_raakt integer;
begin
  v_mij := (select auth.uid());
  if v_mij is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  if not exists (select 1 from todo_items t where t.id = p_taak and t.user_id = v_mij) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- ⚠️ De lidmaatschapstoets staat vóór de sleutel: zet je die eerst, dan is er
  --    een pad waarlangs de pin openstaat terwijl het verzoek nog geweigerd kan
  --    worden. Kort, maar in dezelfde transactie kan er meer gebeuren.
  if p_group_id is not null and not is_group_member(p_group_id) then
    return jsonb_build_object('ok', false, 'reason', 'geen_groepsgenoot');
  end if;

  -- QS8-1013: na de lidmaatschapstoets, zodat een buitenstaander niet hoort dat
  -- een groep een teamgroep is.
  if p_group_id is not null
     and exists (select 1 from groups g where g.id = p_group_id and g.organization_id is not null) then
    return jsonb_build_object('ok', false, 'reason', 'teamgroep');
  end if;

  perform set_config('app.taak_gedeeld', p_taak::text, true);

  update todo_items
     set visibility      = case when p_group_id is null then 'private' else 'group' end,
         shared_group_id = p_group_id
   where id = p_taak
     and user_id = v_mij;

  get diagnostics v_raakt = row_count;
  perform set_config('app.taak_gedeeld', '', true);

  -- ⚠️ Nul rijen kán hier niet meer — het bestaan is hierboven getoetst — maar
  --    de toets staat er omdat "kan niet" en "wordt niet gemeten" twee dingen
  --    zijn. Verandert de policy of de where hierboven, dan meldt dit het.
  if v_raakt = 0 then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  return jsonb_build_object(
    'ok', true,
    'zichtbaarheid', case when p_group_id is null then 'private' else 'group' end,
    'group_id', p_group_id
  );
end $$;

revoke all on function public.zet_taakzichtbaarheid(uuid, uuid) from public, anon, authenticated;
grant execute on function public.zet_taakzichtbaarheid(uuid, uuid) to authenticated;

-- 3. Wat al met een teamgroep gedeeld was, wordt weer prive. Anders zegt De Lijst
--    "Gedeeld met <team>" terwijl niemand het leest.
update public.todo_items t
   set visibility = 'private', shared_group_id = null
  from public.groups g
 where g.id = t.shared_group_id
   and g.organization_id is not null;
