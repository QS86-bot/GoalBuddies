-- 0367_de_groep_leest_geen_systeemkolommen.sql — twintig tabellen die een groepsgenoot leest,
-- geven hun SELECT per kolom in plaats van tabelbreed, zodat `xmin` en `xmax` dicht zijn (QS8-1014).
--
-- ROLLBACK-PAD (geen gegevens, alleen rechten):
--   ⚠️ Sla een tabel over waar een andere migratie een smallere kolomgrant op zette, zoals QS8-954 op
--      `completions`. Deze migratie sloeg die ook over, en een tabelbrede grant opent dan de dichte kolommen.
--   grant select on table public.approval_withdrawals to authenticated;
--   grant select on table public.chain_links to authenticated;
--   grant select on table public.chat_messages to authenticated;
--   grant select on table public.completion_approval_rules to authenticated;
--   grant select on table public.completion_approvals to authenticated;
--   grant select on table public.completions to authenticated;
--   grant select on table public.daily_moves to authenticated;
--   grant select on table public.deadline_requests to authenticated;
--   grant select on table public.goal_events to authenticated;
--   grant select on table public.goal_group_links to authenticated;
--   grant select on table public.group_events to authenticated;
--   grant select on table public.group_join_requests to authenticated;
--   grant select on table public.group_members to authenticated;
--   grant select on table public.groups to authenticated;
--   grant select on table public.milestones to authenticated;
--   grant select on table public.season_recaps to authenticated;
--   grant select on table public.todo_items to authenticated;
--   grant select on table public.week_review_replies to authenticated;
--   grant select on table public.week_reviews to authenticated;
--   grant select on table public.weekly_goals to authenticated;
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Een tabelbrede SELECT geeft ook de systeemkolommen vrij, en PostgREST levert ze uit met
-- `select=xmin,xmax`. `xmin` is de transactie die de rij het laatst schreef. `xmax` is ook de laatste
-- transactie die de rij vergrendelde, en dat doet elke insert in een tabel met een foreign key ernaartoe.
-- Zo verraadt een leesbare rij wat er in een onleesbare tabel gebeurt.
--
-- 📏 Gemeten op 23-12-2026, lokaal, met echte JWT's. Een groepsgenoot zag:
--    * dat zijn eigen chatbericht gemeld was (`reports` naar `chat_messages`), en wanneer;
--    * dat een lid de groep dempte (`groep_demping` naar `group_members`);
--    * dat iemand een dag afvinkte of een prive-Dagzet schreef (naar `weekly_goals`);
--    * dat er iets aan de groep hing, zoals een straf die nog niet verschuldigd is (naar `groups`);
--    * dat een goedkeuring werd ingetrokken (`approval_withdrawals` naar `completions`).
--    Het tijdstip volgt uit de transactienummers van zijn eigen berichten.
--
-- ⚠️ **Er gaat geen gewone kolom dicht of open.** Alle kolommen van een tabel die nu tabelbreed leest, komen
--    terug, dus `select('*')` blijft werken. Een kolom van een latere migratie is dicht tot die hem erbij zet.
-- ⚠️⚠️ **Geen vaste kolomlijst, en een tabel die al per kolom leest wordt overgeslagen.** Andere takken wachten met
--    migraties op dezelfde tabellen, en de volgorde van landen staat niet vast. Een vaste lijst zou een kolom die
--    een eerdere migratie dichtzette weer openen (QS8-954 op `completions`), en een nieuwe kolom juist sluiten
--    (QS8-925 en QS8-926). Welke kolommen leesbaar horen te zijn, staat in `CENSUS` en is daar een controle.
-- ⚠️ `goals`, `profiles`, `commitments`, `reports` en de organisatie- en teamdoeltabellen lazen al per kolom.
--
-- `groepskolommen:controle` wordt rood zodra een groepszichtbare tabel weer tabelbreed leest.
-- Uitleg in `docs/decisions/2026-12-23-de-groep-leest-geen-systeemkolommen.md`.
-- ---------------------------------------------------------------------------

do $$
declare
  v_tabel    text;
  v_kolommen text;
begin
  foreach v_tabel in array array[
    'approval_withdrawals', 'chain_links', 'chat_messages', 'completion_approval_rules',
    'completion_approvals', 'completions', 'daily_moves', 'deadline_requests', 'goal_events',
    'goal_group_links', 'group_events', 'group_join_requests', 'group_members', 'groups',
    'milestones', 'season_recaps', 'todo_items', 'week_review_replies', 'week_reviews',
    'weekly_goals'
  ] loop
    continue when not exists (
      select 1 from pg_class c, aclexplode(c.relacl) a
       where c.oid = format('public.%I', v_tabel)::regclass
         and a.grantee = 'authenticated'::regrole and a.privilege_type = 'SELECT'
    );

    select string_agg(quote_ident(k.attname), ', ' order by k.attnum) into v_kolommen
      from pg_attribute k
     where k.attrelid = format('public.%I', v_tabel)::regclass
       and k.attnum > 0 and not k.attisdropped;

    execute format('revoke select on table public.%I from authenticated', v_tabel);
    execute format('grant select (%s) on table public.%I to authenticated', v_kolommen, v_tabel);
  end loop;
end $$;
