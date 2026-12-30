-- 0449_de_uitdaging_noemt_een_vertrokken_starter_een_oud_lid.sql — `groepsuitdaging()` noemt de starter alleen bij naam zolang hij lid is (QS8-1082)
--
-- ⚠️ Voorlopig nummer; de batch die hem meeneemt, hernummert als dat nodig is (QS8-318).
--
-- DUMP VOORAF: niet nodig voor data, want deze migratie schrijft geen rij. Wel de functie bewaren:
--   psql "$PROD_URL" -Atc "select pg_get_functiondef('public.groepsuitdaging'::regproc)" > groepsuitdaging-voor-0449.sql
--
-- ROLLBACK-PAD:
--   Het lichaam uit 0447 (stap 8) terugzetten met `create or replace`. De handtekening en het returntype (jsonb)
--   veranderen niet, dus de grants uit 0398 blijven staan. Een client die `schrijver_vertrokken` mist, leest `false`.
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- 📏 Gemeten in de security-review van QS8-1079 (24-12-2026), lokaal: B start een uitdaging met een afspraak in
--    groep G, vertrekt (`inactive`), wordt onvindbaar en verandert zijn naam. Voor A, nog actief in G, gaven
--    `shares_group_with_user(B)`, `profiel_van_lid(B)` en `mijn_blokkades()` geen naam, maar `groepsuitdaging(G)`
--    gaf in `schrijver` de nieuwe naam, zolang de uitdaging liep (28 tot 91 dagen).
--
-- **Besluit van Quinten (24-12-2026, op QS8-1082):** de naam staat er alleen zolang de starter nog lid van de groep
-- is; daarna "Een oud-lid". **En (30-12-2026):** een afspraak van een vertrokken lid mag gemeld blijven worden.
--
-- ⚠️ **Twee sleutels, drie toestanden.** `schrijver_bestaat` (0447) zegt of het account er nog is; `schrijver_vertrokken`
--    (nieuw) of het account er is maar geen lid meer. De client leest:
--      - naam gevuld: de naam;
--      - geen naam, vertrokken: "Een oud-lid", mét meldknop (`meld_uitdaging()` weigert alleen zonder account);
--      - geen naam, bestaat, niet vertrokken: "Nog geen naam" (0447), mét meldknop;
--      - geen naam, bestaat niet: "Een oud-lid", zonder meldknop (0398).
--    Eén sleutel zou "vertrokken" en "nog geen naam" door elkaar halen, en dan krijgt een vertrokken lid het label
--    van een lid zonder naam.
--
-- ⚠️ **"Lid" is hier lid van déze groep, niet `shares_group_with_user()`.** De vraag is of de starter nog in de groep
--    zit waar de afspraak staat; een gedeelde andere groep maakt hem hier geen lid. Zelfde toets als
--    `lid_van_levende_groep()` aan de lezerskant: een niet-inactieve rij in `group_members`.
--
-- Het lichaam is een kopie van 0447 stap 8 (het nieuwste op main), met alleen de `schrijver`-toets en de nieuwe sleutel
-- erbij (registerdrift, QS8-766).
--
-- ---------------------------------------------------------------------------

create or replace function public.groepsuitdaging(p_group_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $function$
declare
  v_vandaag date;
  v_actief  jsonb;
  v_laatste jsonb;
begin
  -- Niet-lid, uitgezet lid, archief, teamgroep en automatische groep: hetzelfde lege antwoord, dus niets te leren.
  if not lid_van_levende_groep(p_group_id)
     or exists (select 1 from groups g
                where g.id = p_group_id and (g.organization_id is not null or g.automatisch)) then
    return jsonb_build_object('actief', null, 'laatste', null);
  end if;

  v_vandaag := groepsdatum(p_group_id);

  update group_challenges c
     set result_weken = (
           -- ⚠️ Niet `seizoensrecap_cijfers()`: die telt elke week van een doel dat nú gekoppeld is, ook van wie na
           --    afloop lid werd. Hier telt een week alleen als het doel uiterlijk op haar laatste dag gekoppeld was.
           select count(*)::integer
             from weekly_goals w
             join goal_group_links l on l.goal_id = w.goal_id
             join groups g on g.id = l.group_id
            where l.group_id = c.group_id
              and w.status = 'approved'
              and w.cycle_start_date between c.starts_on and c.ends_on
              and (l.linked_at at time zone g.tz)::date <= w.cycle_start_date + 6
              -- QS8-1052 (review ronde 3, L1): niet voor een doel dat deze groep niet ziet.
              and not public.doel_wacht_op_bevestiging(l.goal_id, l.group_id)),
         result_at    = now()
   where c.group_id = p_group_id
     and c.result_at is null
     and c.ends_on + 14 < v_vandaag;

  -- Een tweede net naast `ruim_uitdagingen_op()`: valt die taak uit, dan wist de eerste lezer de afspraak.
  update group_challenges c set regels = null
   where c.group_id = p_group_id and c.regels is not null and c.ends_on < v_vandaag;

  -- ⚠️ De naam alleen als er een afspraak is (besluit Quinten 23-12, QS8-948): zonder tekst is er niets om over te
  --    weten wie hem schreef. `van_mij` houdt de meldknop weg bij de schrijver zelf.
  select jsonb_build_object(
           'id',        c.id,
           'starts_on', c.starts_on,
           'ends_on',   c.ends_on,
           'regels',    c.regels,
           -- QS8-1082 (0449): de naam alleen zolang de starter nog lid is van deze groep (besluit Quinten 24-12).
           'schrijver', case when c.regels is not null
                              and exists (select 1 from group_members m
                                          where m.group_id = c.group_id
                                            and m.user_id = c.started_by
                                            and m.status <> 'inactive')
                             then (select p.display_name from profiles p where p.id = c.started_by) end,
           -- QS8-1074 (0447): bestaat de schrijver nog? Los van zijn naam, die sinds 0447 leeg kan zijn.
           'schrijver_bestaat', c.regels is not null
                                and exists (select 1 from profiles p where p.id = c.started_by),
           -- QS8-1082 (0449): het account bestaat nog, maar de starter is geen lid meer. De client toont "Een oud-lid"
           -- en houdt de meldknop (besluit Quinten 30-12): de tekst blijft voor de groep zichtbaar.
           'schrijver_vertrokken', c.regels is not null
                                   and exists (select 1 from profiles p where p.id = c.started_by)
                                   and not exists (select 1 from group_members m
                                                   where m.group_id = c.group_id
                                                     and m.user_id = c.started_by
                                                     and m.status <> 'inactive'),
           'van_mij',   coalesce(c.started_by = (select auth.uid()), false))
    into v_actief
  from group_challenges c
  where c.group_id = p_group_id and c.ends_on >= v_vandaag
  order by c.starts_on desc
  limit 1;

  -- ⚠️ Een uitslag van nul wordt bewaard maar niet genoemd: "0 weekdoelen" is een publieke mislukking.
  select jsonb_build_object(
           'starts_on', c.starts_on,
           'ends_on',   c.ends_on,
           'stand',     case when c.result_at is null then 'wordt_geteld' else 'afgerond' end,
           'weken',     nullif(c.result_weken, 0))
    into v_laatste
  from group_challenges c
  where c.group_id = p_group_id and c.ends_on < v_vandaag and c.ends_on + 42 >= v_vandaag
  order by c.starts_on desc
  limit 1;

  return jsonb_build_object('actief', v_actief, 'laatste', v_laatste);
end;
$function$;

