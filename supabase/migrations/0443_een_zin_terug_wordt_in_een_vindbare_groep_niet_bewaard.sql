-- 0443_een_zin_terug_wordt_in_een_vindbare_groep_niet_bewaard.sql — QS8-1065, K07: in een groep die vindbaar is of was bewaart de database geen zin terug
--
-- ROLLBACK-PAD (geen gegevens; een zin die de trigger liet vallen, komt niet terug, en dat is bedoeld):
--   drop trigger if exists completion_approvals_zin_niet_aan_onbekenden on public.completion_approvals;
--   drop function if exists public.zin_niet_aan_onbekenden();
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- De security-review van 24-12 vond dat de zin terug van 0439 in een groep met onbekenden een privékanaal zonder
-- meldknop is. Quinten koos de strengste variant (24-12-2026; melden wordt QS8-1073). Na de review dwong alleen de
-- leeskant dat af: `bevestigingen_van_mijn_weken()` geeft in zo'n groep `zin = null`. De zin zelf stond wél in de
-- tabel, leesbaar voor niemand behalve de schrijver. Een tekst bewaren die nooit bij de ontvanger komt, is geen
-- bescherming maar een voorraad. Daarom laat deze trigger hem bij het schrijven al vallen. Het scherm toont het veld
-- daar ook niet (`src/modules/buddies/zin-terug-mag.ts`).
--
-- ⚠️ Een groep die pas later vindbaar wordt, houdt de zinnen van daarvoor in de tabel. Die blijven onleesbaar via de
--    leeskant van 0439 (`g.ooit_vindbaar` wordt bij elke lezing getoetst). Ze hier wissen zou een `update` op een
--    gevulde tabel zijn, en dat is meer dan dit issue vraagt.
--
-- ⚠️ Invoker en niet definer: wie beoordeelt is lid en mag de groep lezen. Komt de groep tóch niet terug, dan telt
--    dat als vindbaar (`coalesce(…, true)`). Dicht bij twijfel.
--
-- ⚠️ Alleen `approved`. Een vraag (`more_info`) is geen zin terug en valt onder 0023 en 0100.

begin;

create or replace function public.zin_niet_aan_onbekenden()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.status = 'approved' and new.comment is not null
     and coalesce((select g.ooit_vindbaar from groups g where g.id = new.group_id), true) then
    new.comment := null;
  end if;
  return new;
end;
$$;

revoke all on function public.zin_niet_aan_onbekenden() from public, anon, authenticated;

drop trigger if exists completion_approvals_zin_niet_aan_onbekenden on public.completion_approvals;
create trigger completion_approvals_zin_niet_aan_onbekenden
  before insert or update of comment, status on public.completion_approvals
  for each row execute function public.zin_niet_aan_onbekenden();

commit;
