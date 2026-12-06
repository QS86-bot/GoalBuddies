-- 0347_een_onvormbare_bak_houdt_een_vormbare_niet_meer_tegen.sql — de grens van
-- `vorm_buddygroepen()` telt gevormde groepen en niet bekeken bakken, en de bakken
-- komen op volgorde van wie het langst wacht (QS8-832).
--
-- ROLLBACK-PAD:
--   -- `vorm_buddygroepen(date, integer)` woordelijk terug uit 0302 §B5. Dat is
--   -- één `create or replace` met dezelfde handtekening; er verandert geen
--   -- tabel, kolom, grant of index. Daarna zit de verhongering er weer in.
--
-- laat bewust vallen: order by count(distinct q.user_id) desc
-- laat bewust vallen: limit p_max_groepen
--   -- Allebei uit 0302 §B5, en allebei de reparatie zelf: de limiet telde
--   -- bekeken bakken (punt 1), de sortering op grootte gaf geen begrensde beurt
--   -- (punt 2).
--
-- ---------------------------------------------------------------------------
-- Waar dit vandaan komt
-- ---------------------------------------------------------------------------
--
-- Voorgesteld door de `security-reviewer` bij QS8-790 (PR #841). Gemeten op de
-- definitie uit 0302, de laatste vóór deze:
--
-- 📏 **De selectie.** De bakquery groepeert wachtende, niet-verlopen rijen op
--    (categorie, periodeband, week-startdag), houdt bakken met minstens drie
--    verschillende mensen, sorteert op dat aantal aflopend en neemt er
--    `limit p_max_groepen` — en de Edge Function geeft daar 20 aan.
--
-- 📏 **De grens.** Die limiet telt bakken die *bekeken* worden, niet groepen die
--    *gevormd* worden. Een bak telt mee zodra hij drie mensen heeft, maar de
--    binnenlus gooit daarna nog drie soorten weg: wie al in tien groepen zit,
--    paren met een blokkade, en rijen die een gelijktijdige run vergrendeld
--    houdt. Zo'n bak vormt niets en houdt toch een plek in de twintig bezet.
--
-- 📏 **De verhongering.** Eenentwintig bakken van vier mensen die allemaal in
--    tien groepen zitten, plus één bak van drie die wél te vormen is: die ene
--    staat op plek 22 en komt in geen enkele run aan de beurt, want niets aan de
--    eenentwintig verandert tussen twee runs. Hij verloopt na veertien dagen.
--    `tests/rls/buddywachtrij-verhongering.test.ts` bouwt precies dat en was op
--    0302 rood (`gevormd: 0`).
--
-- ---------------------------------------------------------------------------
-- Wat er verandert, en waarom zo
-- ---------------------------------------------------------------------------
--
-- 1. **De grens telt gevormde groepen.** De lus loopt over élke bak en stopt
--    pas als er `p_max_groepen` groepen gevormd zijn. Een onvormbare bak kost een
--    query en geen plek. Dat is wat de parameter al heette.
--
--    ⚠️ Regel 10 blijft gelden, want het aantal bakken is eindig en klein: 📏 12
--       categorieën (`goals_category_valid`, 0164) × 4 periodebanden
--       (`doelperiode()`, 0299) × 7 week-startdagen = **336** sleutels hoogstens,
--       en dat hangt niet af van het aantal gebruikers. Per bak is de
--       binnenquery al begrensd op 50 rijen.
--
-- 2. **De bakken komen op volgorde van de oudste wachtende rij**, en niet meer
--    van de grootste bak. Dat maakt de beurt begrensd, ook als er meer dan
--    `p_max_groepen` bakken wél vormbaar zijn: `vorm_een_buddygroep()` neemt de
--    oudste rij van de lijst altijd (de eerste kandidaat heeft niemand om mee te
--    botsen), dus elke bak die vormt schuift zijn eigen oudste rij door. Een bak
--    wacht dan alleen op rijen die ouder zijn dan zijn eigen oudste, en dat
--    aantal groeit niet — nieuwe aanmeldingen zijn per definitie jonger. Op
--    grootte sorteren gaf die bovengrens niet: een grote bak die bleef aanvullen
--    kon een kleine onbeperkt voor blijven.
--
--    ⚠️ Dit verandert wie er eerst gekoppeld wordt als er meer dan twintig
--       vormbare bakken tegelijk zijn, en verder niets. Er wordt niemand iets
--       over een volgorde beloofd; de wachtrij belooft "binnen veertien dagen of
--       verlopen", en "wie het langst wacht eerst" past daar beter bij.
--
-- 3. **De bakquery telt alleen mensen die de binnenlus ook zou houden** voor zo
--    ver dat per rij te zien is: de tien-groepengrens staat er nu ook in. Een bak
--    met drie mensen van wie er twee vol zitten, telt dan niet meer als bak. De
--    blokkade kan hier niet in, want dat is een eigenschap van een paar en niet
--    van een rij — daarom blijft punt 1 de grendel en is dit alleen zuinigheid.
--
-- 4. **`p_max_groepen` null of kleiner dan één vormt niets.** Op 0302 betekende
--    `limit null` onbegrensd. Een job zonder grens is precies wat regel 10
--    uitsluit, en de Edge Function geeft altijd een getal mee.
--
-- ⚠️ Het lichaam is gekopieerd van `main` zoals het daar stond na 0343
--    (registerdrift, QS8-358); alleen de bakquery, de `exit` en de grenstoets
--    zijn nieuw. Het slot, de binnenquery en de aanroep van
--    `vorm_een_buddygroep()` zijn woordelijk.

create or replace function public.vorm_buddygroepen(p_vandaag date, p_max_groepen integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_bak      record;
  v_rijen    uuid[];
  v_groep    uuid;
  v_bakken   integer := 0;
  v_gevormd  integer := 0;
  v_leden    integer := 0;
begin
  -- ⚠️ `hashtextextended(…, 0)` en niet `hashtext(…)`: de rest van dit project
  --    gebruikt de 64-bits variant, en twee sleutelruimtes door elkaar is een
  --    botsing die je nooit terugvindt.
  perform pg_advisory_xact_lock(hashtextextended('vorm_buddygroepen', 0));

  -- ⚠️ Null of kleiner dan één vormt niets (0347 punt 4): een run zonder grens
  --    is wat regel 10 uitsluit.
  if coalesce(p_max_groepen, 0) < 1 then
    return jsonb_build_object('bakken', 0, 'gevormd', 0, 'leden', 0);
  end if;

  for v_bak in
    select g.category, public.doelperiode(g.target_date, p_vandaag) as band, p.week_start_day
    from goal_match_queue q
    join goals    g on g.id = q.goal_id
    join profiles p on p.id = q.user_id
    where q.status = 'wachtend'
      -- ⚠️⚠️ **Een verlopen wachtopdracht hoort in geen enkele bak.** Dit stond
      --    er niet, en de veertiendagenbelofte leunde volledig op de
      --    aanroepvolgorde in de Edge Function — twee aparte HTTP-rondes, dus een
      --    echt venster, en een losse aanroep van deze functie sloeg de
      --    verloopstap over. 📏 Gemeten: drie rijen met `expires_at` zestien
      --    dagen in het verleden gaven `{"gevormd": 1}`. Regel 18 vraag 1: beide
      --    onderdelen klopten, de belofte zat op de naad.
      and q.expires_at > now()
      and g.status = 'active'
      and g.target_date >= p_vandaag
      -- ⚠️ Dezelfde tien-groepengrens als de binnenquery (0347 punt 3): wie vol
      --    zit, telt niet mee om een bak op drie te krijgen.
      and (
        select count(*) from group_members m
        where m.user_id = q.user_id and m.status <> 'inactive'
      ) < 10
    group by g.category, public.doelperiode(g.target_date, p_vandaag), p.week_start_day
    having count(distinct q.user_id) >= 3
    -- ⚠️⚠️ **Wie het langst wacht eerst, en géén `limit`** (0347 punt 1 en 2).
    --    De grens zit in de `exit` hieronder en telt gevormde groepen; een
    --    `limit` hier telde bekeken bakken, en daar verhongerde een vormbare bak
    --    achter twintig onvormbare. De sleutels erachter maken de volgorde
    --    deterministisch bij gelijke tijdstempels.
    order by min(q.created_at), g.category,
             public.doelperiode(g.target_date, p_vandaag), p.week_start_day
  loop
    exit when v_gevormd >= p_max_groepen;
    v_bakken := v_bakken + 1;

    -- ⚠️ Hoogstens één rij per gebruiker: iemand met drie wachtende doelen in
    --    dezelfde bak mag die bak niet in zijn eentje vullen.
    -- ⚠️ Vergrendelen en ontdubbelen zijn twee stappen, en dat moet ook:
    --    Postgres staat `for update` niet toe naast `distinct on`. De CTE neemt
    --    het slot op de wachtrijrijen, de laag erboven houdt er één per persoon
    --    over. Andersom — eerst ontdubbelen, dan vergrendelen — zou het slot
    --    leggen op rijen die je daarna alsnog weggooit.
    with vergrendeld as (
      select q.id, q.user_id, q.created_at
      from goal_match_queue q
      join goals    g on g.id = q.goal_id
      join profiles p on p.id = q.user_id
      where q.status = 'wachtend'
        and q.expires_at > now()
        and g.status = 'active'
        and g.category = v_bak.category
        and public.doelperiode(g.target_date, p_vandaag) = v_bak.band
        and p.week_start_day = v_bak.week_start_day
        and (
          select count(*) from group_members m
          where m.user_id = q.user_id and m.status <> 'inactive'
        ) < 10
      order by q.created_at
      limit 50
      for update of q skip locked
    )
    select array_agg(k.id order by k.created_at) into v_rijen
    from (
      select distinct on (v.user_id) v.id, v.created_at
      from vergrendeld v
      order by v.user_id, v.created_at
    ) k;

    continue when coalesce(array_length(v_rijen, 1), 0) < 3;

    v_groep := public.vorm_een_buddygroep(v_rijen);
    continue when v_groep is null;

    v_gevormd := v_gevormd + 1;
    select v_leden + count(*) into v_leden from group_members where group_id = v_groep;
  end loop;

  return jsonb_build_object(
    'bakken', v_bakken, 'gevormd', v_gevormd, 'leden', coalesce(v_leden, 0)
  );
end;
$function$

;

revoke all on function public.vorm_buddygroepen(date, integer) from public, anon, authenticated;
