-- 0439_de_eigenaar_leest_wie_bevestigde_en_een_zin_terug.sql — de eigenaar ziet op zijn weekkaart wie zijn week
-- bevestigde, met een zin terug die alleen hij en de schrijver lezen (QS8-1065, K07; besluit Quinten 24-12, optie A).
--
-- ROLLBACK-PAD (geen gegevens aangemaakt):
--   drop function if exists public.bevestigingen_van_mijn_weken(uuid[]);
--   drop trigger if exists completion_approvals_zin_weg on public.completion_approvals;
--   drop function if exists public.wis_zin_bij_vertrek_beoordelaar();
--   alter table public.completion_approvals drop constraint if exists completion_approvals_zin_terug_kort;
--   ⚠️ Een zin die de trigger al wiste, komt niet terug. Dat is bedoeld (wisrecht).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- `completion_approvals.comment` bestaat sinds 0001 (grens 1000, 0023) en is alleen voor de schrijver en het
-- onderwerp leesbaar (0100). De app stuurde bij goedkeuren altijd `null`, en niemand las wie er bevestigde.
--
-- * **Grens.** Bij `approved` is het een zin van hoogstens 200 codepunten; `more_info` blijft 1000. 📏 De client
--   stuurde nooit een zin bij `approved`; of productie er via de API toch een heeft die langer is, is niet te meten.
--   Zo ja, dan mislukt deze migratie zichtbaar en raakt ze niets aan.
-- * **Wisrecht (B3, advies: meewissen).** 0031 zet `approver_id` op `null` als de beoordelaar zijn account
--   verwijdert. De trigger hieronder wist dan de zin van een goedkeuring. De goedkeuring zelf blijft staan, en
--   `more_info` blijft zoals het was. Bestaande rijen worden niet aangeraakt: zo'n rij kan er niet zijn zonder
--   dat iemand de app omzeilde.
-- * **Lezen.** De naam van de beoordelaar komt uit `profiles`, die de eigenaar niet voor iedereen mag lezen
--   (iemand die de groep verliet, bijvoorbeeld). Daarom een RPC met een expliciete kolomlijst.

alter table public.completion_approvals drop constraint if exists completion_approvals_zin_terug_kort;
alter table public.completion_approvals add constraint completion_approvals_zin_terug_kort
  check (status <> 'approved' or comment is null
         or (char_length(comment) <= 200
             -- Geen richtingstekens: ze laten een zin anders lezen dan hij er staat (security-review 24-12).
             and comment = public.zonder_bidi(comment)));

create or replace function public.wis_zin_bij_vertrek_beoordelaar()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.approver_id is null and old.approver_id is not null and new.status = 'approved' then
    new.comment := null;
  end if;
  return new;
end;
$$;

revoke all on function public.wis_zin_bij_vertrek_beoordelaar() from public, anon, authenticated;

drop trigger if exists completion_approvals_zin_weg on public.completion_approvals;
create trigger completion_approvals_zin_weg
  before update of approver_id on public.completion_approvals
  for each row execute function public.wis_zin_bij_vertrek_beoordelaar();

-- Wie mijn weken bevestigde. Alleen over mijn eigen voltooiingen, alleen als de week ook echt `approved` is
-- (een half quorum zegt niets), zonder ingetrokken goedkeuringen en zonder wie ik geblokkeerd heb (één richting,
-- zoals `applaus_bij()`). Hoogstens twintig weken per verzoek en vijf namen per week.
--
-- ⚠️ Een week die vanzelf of door de eigenaar zelf is bevestigd (0257, 0387, 0438) heeft geen rij hier en geeft
--    dus geen naam.
create or replace function public.bevestigingen_van_mijn_weken(p_weekly_goal_ids uuid[])
returns table (weekly_goal_id uuid, naam text, avatar_url text, zin text, bevestigd_op timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.weekly_goal_id, r.naam, r.avatar_url, r.zin, r.bevestigd_op
  from (
    select c.weekly_goal_id,
           p.display_name as naam,
           p.avatar_url,
           -- In een groep die vindbaar is of was, gaat de zin niet mee: een onbekende zou je
           -- elke week een briefje kunnen sturen dat niemand anders ziet en dat je niet kunt
           -- melden (security-review 24-12, open bij Quinten). De naam blijft.
           case when g.ooit_vindbaar then null else a.comment end as zin,
           a.created_at   as bevestigd_op,
           a.id,
           row_number() over (partition by c.weekly_goal_id order by a.created_at, a.id) as nr
    from completions c
    join weekly_goals w         on w.id = c.weekly_goal_id
    join completion_approvals a on a.completion_id = c.id
    join groups g               on g.id = a.group_id
    left join profiles p        on p.id = a.approver_id
    where (select auth.uid()) is not null
      -- Een tweedimensionale array zou de slice hieronder omzeilen.
      and coalesce(array_ndims(p_weekly_goal_ids), 1) = 1
      and c.weekly_goal_id = any (p_weekly_goal_ids[1:20])
      and c.superseded_by is null
      and w.status = 'approved'
      and a.subject_id = (select auth.uid())
      and a.status = 'approved'
      and not exists (select 1 from approval_withdrawals x where x.approval_id = a.id)
      and not exists (select 1 from user_blocks b
                      where b.blocker_id = a.subject_id
                        and b.blocked_id = a.approver_id)
  ) r
  where r.nr <= 5
  order by r.weekly_goal_id, r.bevestigd_op, r.id;
$$;

revoke all on function public.bevestigingen_van_mijn_weken(uuid[]) from public, anon, authenticated;
grant execute on function public.bevestigingen_van_mijn_weken(uuid[]) to authenticated;
