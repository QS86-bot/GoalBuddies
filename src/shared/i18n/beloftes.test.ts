import { describe, expect, it } from 'vitest';

import { en } from './en';
import { nl } from './nl';

/**
 * Geen onzichtbaarheidsbelofte die de app niet waar kan maken — besluit A41.
 *
 * ⚠️ **Dit is het gat dat de critical-user-ronde van 24-08 vond, en het is de
 *    zuiverste vorm van onwrikbare regel 18 die dit project tot nu toe heeft
 *    opgeleverd.** EPIC 13 liet `weekly_goals_select` per groep variëren, met
 *    tests in beide standen. Wat níemand toetste, was de *zin* die de gebruiker
 *    leest op het moment dat hij toestemming geeft:
 *
 *      `koppel.uitleg` — "Koppelen deelt de titel en je mijlpaalvoortgang —
 *      niet je notities, **niet je weken** en niet je punten."
 *
 *    Die zin stond boven de koppelknop en was vanaf migratie 0077 onwaar in een
 *    open groep: koppelen deelt daar élke weekdoelrij, inclusief `missed` en
 *    `carried`. De policy klopte, de zin klopte voor een beschermde groep, en de
 *    combinatie was van niemand.
 *
 * ⚠️ **Waarom een allowlist en geen verbod.** De geruststelling ís waardevol —
 *    hij is de reden dat iemand zijn doel durft te koppelen. Weghalen kost
 *    product. Wat niet mag, is hem *onvoorwaardelijk* doen. Elke sleutel
 *    hieronder draagt daarom de reden waarom hij waar blijft; komt er een zevende
 *    bij zonder reden, dan wordt deze test rood en moet iemand nadenken.
 *
 *    Zelfde vorm en zelfde doel als `VERBODEN_GEBEURTENISSEN` in
 *    `chat-schemas.ts`: een lijst die bestaat om een test rood te maken, zodat
 *    niemand de regel hoeft te ónthouden.
 */

/**
 * Zinnen die beloven dat iets onzichtbaar is voor anderen.
 *
 * ⚠️ Bewust breed. Een patroon dat te veel vangt kost één regel in de lijst
 *    hieronder; een patroon dat te weinig vangt kost het vertrouwen van een
 *    gebruiker die dacht dat zijn gemiste week privé was.
 */
const ONZICHTBAARHEID = [
  /niemand[^.]{0,40}ziet/i,
  /ziet niemand/i,
  /niet je weken/i,
  /blijft priv/i,
  /nobody[^.]{0,40}sees/i,
  /no one[^.]{0,40}sees/i,
  /not your weeks/i,
  // QS8-798: de herschreven vorm noemt de week niet meer als geheel maar de gemiste week.
  /niet een gemiste/i,
  /not a missed/i,
  // QS8-816: "de groep ziet de week niet" is dezelfde belofte in de ontkennende vorm, en
  // die herkende het register niet. Zonder deze twee viel de uitnodiging er stil buiten.
  /ziet[^.]{0,20}week niet/i,
  /(does not|doesn.t) see[^.]{0,20}week/i,
  /stays? private/i,
  // ⚠️⚠️ **De vier vormen hieronder ontbraken, en dat is gemeten en geen
  //    vermoeden.** De doorlichting van 09-09-2026 vond vier sleutels met een
  //    privacybelofte die dit register nooit gezien had, waaronder
  //    `coach.alleen_voor_jou` — en díe was aantoonbaar onwaar (QS8-392). De
  //    meest gebruikelijke Nederlandse formulering, *"alleen jij"*, stond er
  //    domweg niet bij. Een register dat de gangbaarste vorm niet herkent,
  //    bewaakt de zinnen die er toevallig anders staan.
  // ⚠️ `alleen jij ziet` en niet `alleen jij`: dat tweede matcht ook *"Alleen
  //    jij kunt je eigen goedkeuring intrekken"*, en dat is een bevoegdheid en
  //    geen zichtbaarheidsbelofte. Dit register gaat over wie iets zíet, niet
  //    over wie iets mág — een zeef die dat door elkaar haalt, meldt zinnen
  //    waar niemand iets aan hoeft te doen, en dat is precies hoe je leert hem
  //    te negeren.
  /alleen jij (ziet|leest)/i,
  /alleen voor jou/i,
  /ziet .{0,25}nooit/i,
  // ⚠️⚠️ **De passieve vorm, en die ontbrak — QS8-233.** `/ziet .{0,25}nooit/`
  //    vangt *"je groep ziet dit nooit"* en niet *"dit is er nooit te zien"*,
  //    terwijl die tweede in het Nederlands minstens zo gewoon is. 📏 Gemeten op
  //    05-10-2026 over beide catalogi: twee sleutels gebruiken hem, en
  //    `radar.alleen_jij` werd alleen gevangen doordat hij óók *"alleen jij
  //    ziet"* zegt. Eén sleutel hing er dus volledig buiten.
  //
  //    Dat is dezelfde klasse als de vier vormen hierboven: het register bewaakte
  //    de zinnen die er toevallig in de actieve vorm stonden.
  /nooit te zien/i,
  /never visible/i,
  // ⚠️ `only you\b` en niet `only you`: dat tweede matcht ook *"only your
  //    group members"*, en dat is een scope-belofte en geen
  //    onzichtbaarheidsbelofte. Die vangen we hieronder apart, zodat het
  //    patroon zegt wat het bedoelt in plaats van per ongeluk raak te schieten.
  /only you (see|read)/i,
  /never sees/i,
  /alleen je groepsgenoten/i,
  /only your group/i,
];

/**
 * De sleutels die zo'n belofte mógen doen, met de reden erbij.
 *
 * ⚠️ De reden is niet decoratief: hij is wat een volgende lezer moet nalopen
 *    zodra er een oppervlak opengaat. Staat er "alleen in een beschermde groep",
 *    dan moet het scherm dat ook echt afdwingen.
 */
const TOEGESTAAN: Readonly<Record<string, string>> = {
  'privacy.samenvatting.beschermd_ja':
    'QS8-1066 (K09), zin besloten door Quinten 24-12-2026 (optie (a), na security-review H1). Hij belooft alleen dat ' +
    'het gemiste weekdoel zelf onzichtbaar blijft, en noemt de reeks: die is per doel zichtbaar (`group_overview()`). ' +
    'Getoetst als `privacy.nooit.gemist` in `tests/rls/privacyregels.test.ts`. Gesplitst op `groups.zichtbaarheid` via `samenvattingVoor()`.',
  'privacy.kop_nooit':
    'QS8-1066 (K09). Elke regel van de lijst "Deze groep ziet / ziet nooit" varieert op de stand van de groep en je ja ' +
    '(`privacyregels()`), en heeft een proef tegen de echte policies en RPC\'s in `tests/rls/privacyregels.test.ts`; een ' +
    'regel zonder proef is rood. Gesplitst op `groups.zichtbaarheid` via `samenvattingVoor()`.',
  'bevestiging.dagzet_terugtrekken.titel':
    'QS8-956 (0372). Sinds die migratie leest niemand anders een Dagzet zonder gekozen groep: `daily_moves_select` is ' +
    'eigenaar-only en `groep_dagzetten()` geeft alleen rijen met een `group_id`. Dat varieert niet op ' +
    '`groups.zichtbaarheid`. Getoetst in `tests/rls/dagzet-in-een-groep.test.ts`.',
  'dagzet.nog_geen_keuze':
    'Zelfde reden (QS8-956, 0372): zonder `group_id` leest niemand anders hem, in elke groep.',
  'dagzet.keuze_laden':
    'Zelfde reden (QS8-956, 0372): zonder `group_id` leest niemand anders hem, in elke groep.',
  'dagzet.geen_groep_kan_aan':
    'Zelfde reden (QS8-956, 0372): zonder `group_id` leest niemand anders hem, in elke groep.',
  'dagzet.geen_groep':
    'Zelfde reden (QS8-956, 0372): zonder `group_id` leest niemand anders hem, in elke groep.',
  'teamdoel.gevoelig':
    'QS8-977. De zin gaat over een eigen doel zonder koppeling, en de zichtbaarheid van een groep speelt daar niet: ' +
    '`goals_select` geeft een ander pas leesrecht via `goal_group_links`, en een gevoelig doel krijgt die alleen na een ' +
    'bevestiging per groep (0368, `tests/rls/doel-deelbevestiging.test.ts`). Geen `_open`-tegenhanger nodig.',
  'belofte.bevestig_wie':
    'QS8-761. De zin gaat over de eigen weekbelofte en is onvoorwaardelijk waar, ook in een open ' +
    'groep: `commitments_select` geeft de begunstigde pas leesrecht vanaf `due` en kijkt niet naar ' +
    '`groups.zichtbaarheid` (rij 61 in 002: beschermd en open geven hetzelfde), en ' +
    '`straffen_bij_uitstelverzoek()` slaat een belofte over (0312). Getoetst met een tweede JWT in ' +
    '`tests/rls/weekbelofte-aangaan.test.ts` (criterium 4). Geen `_open`-tegenhanger nodig.',
  'prestaties.privacy':
    'QS8-735, herzien in QS8-957. "Alleen jij" gaat nog over je prestaties: `badges_select` is eigenaar-only, en het delen ' +
    'dat de zin zelf noemt is `deel_prestatie()`. Niveau en XP vallen er sinds 0370 buiten en staan er met hun uitzondering ' +
    'bij: `groep_xp()` geeft ze aan een groep waar het lid ja zei. Dat hangt aan het ja en niet aan `groups.zichtbaarheid`, ' +
    'dus er is geen `_open`-tegenhanger (`tests/rls/groep-xp.test.ts`).',
  'demping.privacy':
    'QS8-752. De zin gaat over de eigen demping en is onvoorwaardelijk waar, ook in een open ' +
    'groep: `groep_demping` heeft vier policies op `user_id = (select auth.uid())` zonder ' +
    'groepstak, er komt geen systeembericht en geen kolom op `group_members` ' +
    '(`tests/beloftes/een-gedempte-groep-belt-niet.test.ts`, `tests/rls/groep-demping.test.ts`). ' +
    'Er is geen `_open`-tegenhanger nodig, want geen groepsoppervlak varieert.',
  'klassement.uitnodiging_weg_uitleg':
    'QS8-784. "Alleen voor jou" gaat over de eigen wegklik en is onvoorwaardelijk waar, ook in een open ' +
    'groep: `klassement_uitnodiging_weg` heeft vier policies op `user_id = (select auth.uid())` zonder ' +
    'groepstak, geen bericht en geen `group_events`-rij (`tests/rls/klassement-uitnodiging-weg.test.ts`). ' +
    'Er is geen `_open`-tegenhanger nodig, want geen groepsoppervlak varieert.',
  'buddyzoek.bevestig_bescherming':
    'QS8-233. De zin geldt onvoorwaardelijk omdat een automatisch gevormde groep ' +
    'niet open kán worden: `groups_automatisch_is_beschermd` is een CHECK, en de ' +
    'derde pin in `guard_group_update()` houdt `automatisch` zelf vast. Daarom is ' +
    'hier géén `_open`-tegenhanger nodig — en daarom heet hij ook niet ' +
    '`_beschermd`: die naam betekent in dit project "het scherm kiest per groep", ' +
    'en dat is precies wat hier niet gebeurt. De zin belooft sinds 19-11-2026 ' +
    'alleen een gemiste week en een achterstand: de huidige reeks is zichtbaar voor ' +
    'de groep (A15, 002), en de tekst zegt dat nu. 📏 Geijkt als `service_role`: ' +
    '`zichtbaarheid = open` en `ontdekbaar = true` geven beide een 23514, en een ' +
    'beheerder die `automatisch` patcht krijgt de raise uit de guard.',
  'buddyzoek.bevestig_stoppen':
    'QS8-233. "Niemand ziet het" gaat over uit de wáchtrij stappen, en die belofte ' +
    'staat los van `groups.zichtbaarheid` — je bent op dat moment nog in geen ' +
    'enkele groep. 📏 Gemeten: `goal_match_queue_select` is `user_id = auth.uid()` ' +
    'en een ander krijgt nul rijen; `zoek_buddies_uit()` zet alleen status en ' +
    '`decided_at`, en boekt geen punt, plaatst geen `group_events`-rij en geen ' +
    'chatbericht. Dat is acceptatiecriterium 11 van het issue, en het is de reden ' +
    'dat er geen bevestiging om die knop zit: wie eruit wil, wil eruit.',
  'koppel.uitleg_beschermd':
    'Wordt alleen getoond als groups.zichtbaarheid = beschermd; app/groep/[id].tsx kiest. QS8-798: ' +
    'de zin leunt op `weekly_goals_select` (status <> all(missed, carried, cancelled, excused), ' +
    '0321) en op het persoonlijke totaal (`points_ledger` eigenaar-only, A42); het klassement ' +
    '(A57) staat er als wél zichtbaar bij.',
  'koppel.uitleg_beschermd_ruim':
    'QS8-925. Alleen in een beschermde groep met de ruimere standaard, op het nieuw-groepscherm. "Niemand ziet" gaat ' +
    'over níét koppelen; wat koppelen deelt, staat er daarna bij, en "niet een gemiste week" staat er bewust niet in.',
  'koppel.uitleg_open':
    'De belofte gaat hier over níét koppelen, en die geldt in beide standen. De zin zegt ' +
    'daarna expliciet dat koppelen je weken wél deelt.',
  'uitnodiging.uitleg_missen_beschermd':
    'Wordt alleen getoond als de uitnodiging een beschermde groep betreft; ' +
    'app/uitnodiging/[code].tsx kiest op invite_preview().zichtbaarheid. QS8-816: de zin ' +
    'zei "niemand in de groep ziet het", twee regels onder "een reeks die op nul staat, ' +
    'ziet de groep wel" (QS8-798). Nu belooft hij alleen de week zelf ' +
    '(`weekly_goals_select`, 0321) en noemt hij de reeks (A15, `group_visible_streaks`).',
  'lijst.prive_uitleg':
    '⚠️ **Herschreven op 09-09-2026 toen QS8-381 delen bouwde, en deze test was ' +
    'wat dat afdwong.** De zin luidde *"niemand in je groep ziet je taken. Delen ' +
    'kan nog niet"* — onvoorwaardelijk waar toen `todo_items` eigenaar-only was ' +
    '(0227), en onwaar op de dag dat er een deelknop kwam. Precies de val die ' +
    '`koppel.uitleg` in EPIC 13 was: de policy bewoog en de zin niet. ' +
    'Nu draagt hij de voorwaarde zelf: *een taak is prive tot je hem zelf deelt*. ' +
    '📏 De grendel eronder is `todo_items_select`, die een groepsgenoot alleen ' +
    'de rijen geeft met `visibility = group` én een `shared_group_id` waar hij ' +
    'lid van is — gemeten met een kaal API-verzoek in `tests/rls/taak-delen.test.ts`.',
  'lijst.omschrijving_prive':
    'Staat bij een to-do die je met een teamgroep, een automatisch gevormde groep of een groep die vindbaar is of was deelt (QS8-908). ' +
    'De database weigert daar het delen van de omschrijving (besluiten 23-12-2026, migratie van QS8-906); ' +
    'de naad staat in `tests/rls/taakdetails.test.ts`. De taak zelf ziet die groep wel.',
  'todofoto.strook_uitleg':
    'QS8-901. De foto en de plek van de speld zijn van de eigenaar en van niemand anders, ook in een ' +
    'open groep: `todo_fotos_select` en `todo_details_select` toetsen op `user_id = auth.uid()`, en de ' +
    'emmer `todofotos` is prive (0386). Gemeten met kale verzoeken van een groepsgenoot en een vreemde ' +
    'in `tests/rls/todofoto.test.ts`.',
  'todofoto.prive':
    'Zelfde grendel als `todofoto.strook_uitleg`. De tweede zin gaat over een gedeelde taak: ' +
    '`todo_items_select` geeft een groepsgenoot de taak, en `todo_details` (met foto en plek) niet. ' +
    '**Wordt onwaar zodra foto en taak samen gedeeld kunnen worden.**',
  'lijst.deel_uitleg':
    'Staat boven de deelknop en geldt per taak. De belofte is *de rest van je ' +
    'lijst blijft prive*, en die is smaller dan hij lijkt: `todo_items_select` ' +
    'geeft per rij toegang op `shared_group_id`, dus een taak die je niet deelt ' +
    'valt buiten élke groepstak. ⚠️ **Hij noemt bewust "de groep die je kiest" ' +
    'en niet "je groep".** Wie in twee groepen zit, deelt met één ervan (variant ' +
    'B2, QS8-381); een zin die dat verzwijgt zou de andere groep impliciet ' +
    'meenemen. **Wordt onwaar zodra delen ooit meer dan één groep tegelijk kan.**',
  'coach.alleen_voor_jou':
    'Waar sinds migratie 0236. Was het niet: goals_select gaf een groepsgenoot de héle rij, ' +
    'inclusief identity_statement — gemeten, met de zin woordelijk terug op het scherm van ' +
    'een ander (QS8-392). authenticated heeft nu een kolomgrant zonder die kolom, en de ' +
    'eigenaar leest hem via de view mijn_doelvelden. Grendel: tests/rls/doelkolommen.test.ts.',
  'radar.alleen_jij':
    'goal_risk is eigenaar-only sinds migratie 0050 — dezelfde reparatie als hierboven, toen ' +
    'op risk_status. Geen enkele policy geeft een groepsgenoot een rij uit die tabel.',
  'overzicht.punten_prive':
    'points_ledger is eigenaar-only (domeinregel 10). De enige uitzondering is ' +
    'groep_klassement() (sinds A57 aan `klassement_aan` en niet meer aan open), en die geeft wat je in díe groep verdiend hebt — ' +
    'geen totaal, geen delta, geen datum, en cycle_missed boekt zonder group_id.',
  'uitdaging.meld_uitleg':
    'QS8-948: de schrijver is in alle drie de routes uitgesloten als beoordelaar, en kan niemand anders in de groep ' +
    'de melding beoordelen, dan gaat hij naar de platformbeheerder. Getoetst in tests/rls/uitdaging-melden.test.ts.',
  'uitdaging.gemeld':
    'QS8-948: een melding ziet alleen de beoordelaar (0297), en de gemelde schrijver is daar in beide routes van ' +
    'uitgesloten. Getoetst in tests/rls/uitdaging-melden.test.ts.',
  'zin_melden.uitleg':
    'QS8-1073: de schrijver is in alle drie de routes uitgesloten als beoordelaar (K1, 0297); kan niemand anders in de ' +
    'groep beoordelen, dan gaat hij naar de platformbeheerder (route c, 0452). Getoetst in tests/rls/zin-terug-melden.test.ts.',
  'zin_melden.gemeld':
    'QS8-1073: een melding ziet alleen de beoordelaar, en de gemelde schrijver is daar uitgesloten, ook als hij ' +
    'beheerder is. Getoetst in tests/rls/zin-terug-melden.test.ts.',
  'melden.niet_zichtbaar':
    'reports_select geeft de rij aan de melder en aan een beheerder die niet zelf het ' +
    'onderwerp is. De gemelde persoon staat in geen van beide takken. ⚠️ Niet nagemeten in ' +
    'de ronde van 09-09; staat als open vraag in docs/ENGINEER-REVIEW.md.',
  'avatar.grens':
    'Een scope-belofte en geen onzichtbaarheidsbelofte, en hij is waar. 📏 Gemeten: ' +
    'avatars_select is (eigen map) OR shares_group_with_user(<uid uit het pad>), dus precies ' +
    'je groepsgenoten en niemand anders. De bucket is privé; er gaan ondertekende URLs uit.',
  'commitmentspoor.leeg_tekst':
    'Waar. 📏 Gemeten: commitment_events_select eist dat het commitment aan een doel hangt ' +
    'waarvan jij de eigenaar bent — één tak, geen groepstak. De begunstigde groep leest het ' +
    'commitment zelf pas vanaf unlocked/due/resolved en het spoor nooit.',
  'interview.stuck_before.toelichting':
    'Zelfde onderwerp en zelfde reparatie als coach.alleen_voor_jou: het antwoord staat in ' +
    'goal_interviews (eigenaar-only, één policy met alleen een eigenaarstak) en de twee ' +
    'velden die naar goals gespiegeld worden zijn sinds migratie 0236 niet meer leesbaar ' +
    'voor een groepsgenoot.',
  'vindbaar.wat_niet':
    'Waar, en nagemeten in plaats van aangenomen. De zin belooft dat doelen, reeks, punten, ' +
    'groepen en weken dicht blijven voor wie geen groep met je deelt. zoek_mensen() geeft ' +
    'precies drie kolommen — id, display_name, avatar_url — en is een SECURITY DEFINER met ' +
    'een expliciete kolomlijst, geen tak op profiles_select. 📏 De naadtest in ' +
    'tests/rls/vindbaar-buiten-je-groep.test.ts voert een gevonden id door goals, ' +
    'daily_moves, completions, points_ledger, group_members, user_streaks, chain_links en ' +
    'profiles en eist overal nul. ⚠️ groups.zichtbaarheid raakt dit oppervlak niet: A41 gaat ' +
    'over wat leden van elkaar zien, en de kijker is hier per definitie geen lid — de zin is ' +
    'dus in beide standen waar en hoeft niet gesplitst.',
  'vragenlijst.gevoel.toelichting':
    'Zelfde reden en zelfde meting als vragenlijst.gevoel.eigen_hint: profiles.feeling en ' +
    'profiles.feeling_own zijn voor geen enkele groepsgenoot leesbaar, in een open én een ' +
    'beschermde groep (tests/rls/gevoel.test.ts, QS8-733).',
  'vragenlijst.voorbeeld.toelichting':
    'De nudge gaat alleen naar de apparaten van de eigenaar (push_tokens van user_id = ' +
    'profiel.id, supabase/functions/notificaties) en noemt geen groep, naam of aantal; ' +
    'nudgeBericht() is dezelfde functie als die het voorbeeld tekent. Het is geen ' +
    'zichtbaarheid-van-andermans-gegevens-belofte maar "voor jou alleen", en waar in elke groep.',
  'vragenlijst.gevoel.eigen_hint':
    'Waar, en nagemeten in plaats van aangenomen. profiles.feeling en profiles.feeling_own ' +
    'staan in geen enkele select-grant voor authenticated (alleen id, display_name en ' +
    'avatar_url zijn leesbaar) en komen alleen via mijn_profiel bij de eigenaar; ze zijn ' +
    'niet afhankelijk van groups.zichtbaarheid. De eigen tekst komt bovendien in geen enkele ' +
    'melding (nudgeBericht() krijgt alleen de sleutel). tests/rls/gevoel.test.ts (QS8-733).',
  'straf.team.wanneer':
    'Gelezen in de migraties, niet in productie gemeten. De zin belooft dat een straf op een ' +
    'teamaandeel pas zichtbaar wordt als hij verschuldigd is. commitments_select geeft de ' +
    'begunstigde groep leesrecht pas vanaf unlocked/due/resolved, en getuigenissen() (0169, ' +
    '0293) geeft een getuige hetzelfde. commitment_zichtbaar_voor_groep() verandert in 0325 ' +
    'niet; bewaak_teamstraf() raakt alleen de keuze van de begunstigde, niet de leesroute. ' +
    'Dat geldt in een open groep net zo, want de leesroute kijkt niet naar groups.zichtbaarheid. ' +
    'Bij een teamaandeel is dat de bedoelde reden voor de straf-rol van een teamgroep (besluit 29, ' +
    'QS8-698).',
  'straf.tot_dan':
    'Een commitment vóór de deadline. Oppervlak 20 is in EPIC 13 bewust niet opengezet: ' +
    'commitments_select geeft de begunstigde groep pas leesrecht vanaf unlocked/due/resolved. ' +
    'Zie beslisdocument 002 §6b.',
};

/** Elke sleutel met een onzichtbaarheidsbelofte, in beide catalogi. */
function beloftes(): readonly string[] {
  const gevonden = new Set<string>();

  for (const catalogus of [nl, en] as const) {
    for (const [sleutel, zin] of Object.entries(catalogus)) {
      if (ONZICHTBAARHEID.some((p) => p.test(zin))) gevonden.add(sleutel);
    }
  }

  return [...gevonden].sort();
}

describe('onzichtbaarheidsbeloftes', () => {
  it('doet er geen enkele zonder dat iemand er een reden bij heeft gezet', () => {
    // ⚠️ Wordt deze rood, voeg dan niet blind een regel aan `TOEGESTAAN` toe.
    //    De vraag is eerst: is deze zin waar in een ópen groep? Zo niet, dan
    //    hoort hij gesplitst te worden in een `_beschermd` en een `_open`, en
    //    moet het scherm kiezen op `groups.zichtbaarheid`.
    for (const sleutel of beloftes()) {
      expect(TOEGESTAAN[sleutel], `${sleutel} belooft onzichtbaarheid zonder reden`).toBeTypeOf(
        'string',
      );
    }
  });

  it('houdt de lijst schoon: geen reden voor een sleutel die niets belooft', () => {
    // Anders groeit `TOEGESTAAN` uit tot een lijst waar niemand meer doorheen
    // kijkt, en dan bewaakt de test niets meer.
    const gevonden = new Set(beloftes());

    for (const sleutel of Object.keys(TOEGESTAAN)) {
      expect(gevonden.has(sleutel), `${sleutel} staat in TOEGESTAAN maar belooft niets`).toBe(true);
    }
  });

  it('geeft elke beschermde variant een open tegenhanger, in beide talen', () => {
    // ⚠️ Een `_beschermd` zonder `_open` betekent dat het scherm in een open
    //    groep terugvalt op... niets. Dat is precies de toestand van vóór deze
    //    reparatie, alleen met een langere sleutelnaam.
    for (const sleutel of Object.keys(nl)) {
      if (!sleutel.endsWith('_beschermd')) continue;

      const open = sleutel.replace(/_beschermd$/, '_open');
      expect(nl, `${open} ontbreekt in nl`).toHaveProperty(open);
      expect(en, `${open} ontbreekt in en`).toHaveProperty(open);
    }
  });

  it('laat de open variant niet dezelfde belofte doen als de beschermde', () => {
    // De hele reparatie is dat ze verschillen. Een copy-paste die de zin
    // ongemoeid laat, is geen reparatie.
    for (const sleutel of Object.keys(nl)) {
      if (!sleutel.endsWith('_beschermd')) continue;

      const open = sleutel.replace(/_beschermd$/, '_open');
      expect(nl[open as keyof typeof nl], sleutel).not.toBe(nl[sleutel as keyof typeof nl]);
    }
  });
});

describe('wat Beschermd belooft en wat het niet belooft (QS8-798, A57)', () => {
  // De belofte is een eigenschap van het geheel: sleutel én catalogus, in beide talen.
  // Niet het schermbestand: dat kiest alleen welke sleutel getoond wordt.
  // Afgeleid en niet vast: een nieuwe `_beschermd`-sleutel valt zo vanzelf onder de eisen.
  // Alleen de uitlegzinnen, niet knoppen als `beheer.naar_beschermd`. `uitnodiging.uitleg_missen_beschermd` gaat over een gemiste week en valt onder het blok van QS8-816 hieronder.
  const GEEN_ZICHTBAARHEIDSTEKST = new Set(['uitnodiging.uitleg_missen_beschermd']);
  const BESCHERMD = [
    'zichtbaarheid.beschermd_uitleg',
    // QS8-925: de varianten voor een groep met de ruimere standaard vallen onder dezelfde eisen.
    'zichtbaarheid.beschermd_uitleg_ruim',
    'koppel.uitleg_beschermd_ruim',
    ...Object.keys(nl).filter((k) => k.endsWith('uitleg_beschermd') && !GEEN_ZICHTBAARHEIDSTEKST.has(k)),
  ] as (keyof typeof nl & keyof typeof en)[];

  it('belooft nergens meer "niet je weken" of "niet je punten", in geen enkele sleutel', () => {
    // Sinds 0077 zijn ingediende en goedgekeurde weken leesbaar voor een lid, en sinds A57
    // (0333) heeft ook een beschermde groep een klassement.
    for (const [taal, catalogus] of [['nl', nl], ['en', en]] as const) {
      for (const [sleutel, zin] of Object.entries(catalogus)) {
        // "Een pas beschermt je reeks, niet je punten" gaat over iets anders en is waar.
        if (/^(weekpas\.uitleg|tellers\.label_vangnet)/.test(sleutel)) continue;
        expect(zin, `${taal}:${sleutel}`).not.toMatch(
          /niet je weken|niet je punten|not your weeks|not your points|je punten blijven van jou|your points stay yours/i,
        );
      }
    }
  });

  it('zegt in elke beschermde tekst dat de groep kan zien of je deze week al iets deed (QS8-927)', () => {
    // Sinds 0374 (QS8-927) is op de laatste dag van de groepsweek "nog niet" af te lezen van wie ja zei. Een tekst die zwijgt of
    // "niemand ziet een gemiste week" belooft, is voor dat lid onwaar.
    for (const sleutel of BESCHERMD) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/deze week al iets (gedaan|hebt afgevinkt|is afgevinkt)/i);
      expect(nl[sleutel], `nl:${sleutel}`).not.toMatch(/week ziet niemand|niet een gemiste/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/(done|ticked off or submitted) something this week/i);
      expect(en[sleutel], `en:${sleutel}`).not.toMatch(/nobody sees a missed|not a missed/i);
    }
  });

  it('zegt in elke beschermde tekst dat de groep een adempauze en een weekpas kan zien, en wat die laatste verraadt (QS8-958)', () => {
    // Verruiming van domeinregel 7: wie een weekpas ziet, weet dat er een week gemist is. Dat staat erbij, of het klopt niet.
    for (const sleutel of BESCHERMD) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/adempauze/i);
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/na een gemiste week een weekpas is ingezet/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/breather/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/week pass (was used )?after a missed week/i);
    }
  });

  it('noemt in elke beschermde tekst het klassement, in beide talen', () => {
    for (const sleutel of BESCHERMD) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/klassement/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/leaderboard/i);
    }
  });

  it('noemt in elke beschermde tekst dat ingediende en bevestigde weken zichtbaar zijn (QS8-1067: bevestigd)', () => {
    for (const sleutel of BESCHERMD) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/ingediende en bevestigde weken/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/submitted and confirmed weeks/i);
    }
  });

  it('zegt in elke beschermde tekst dat de groep je huidige reeks ziet, ook als die op nul staat', () => {
    // A15, rij 2 in 002: `group_visible_streaks` geeft `current_streak` ook in een beschermde groep.
    for (const sleutel of BESCHERMD) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/huidige reeks/i);
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/op nul staat, ziet de groep wel/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/current streak/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/streak that stands at zero/i);
    }
  });

  it('zegt op het nieuw-groep- en uitnodigingsscherm dat het klassement standaard aan staat en uit kan', () => {
    // Besluit Quinten 23-11-2026; 0336 zet het aan voor elke nieuwe groep zonder organisatie.
    for (const sleutel of ['groepnieuw.klassement_standaard', 'uitnodiging.klassement_standaard'] as const) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/klassement/i);
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/beheerder/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/leaderboard/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/admin/i);
    }
  });

  it('zegt op de uitnodiging de echte stand, aan of uit, en dat een gemiste week er nooit in staat (QS8-801)', () => {
    // 0341: `invite_preview()` geeft `klassement_aan`. Wie uit leest, hoort ook te weten dat aanzetten
    // de punten van daarvóór meeneemt: `points_ledger` bewaart de group_id altijd (A57).
    expect(nl['uitnodiging.klassement_aan']).toMatch(/staat het klassement aan/i);
    expect(en['uitnodiging.klassement_aan']).toMatch(/leaderboard on/i);
    expect(nl['uitnodiging.klassement_uit']).toMatch(/staat het klassement uit/i);
    expect(en['uitnodiging.klassement_uit']).toMatch(/leaderboard off/i);
    expect(nl['uitnodiging.klassement_uit']).toMatch(/ook die van daarvóór/i);
    expect(en['uitnodiging.klassement_uit']).toMatch(/including points from before/i);
    for (const sleutel of ['uitnodiging.klassement_aan', 'uitnodiging.klassement_uit'] as const) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/gemiste week komt er nooit in voor/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/missed week never appears/i);
    }
  });

  it('zegt bij een teamgroep dat er geen klassement is, en belooft niet dat het later aan kan (QS8-801)', () => {
    // CHECK `groups_team_geen_klassement`: aanzetten kan in een teamgroep nooit (grens 1).
    expect(nl['uitnodiging.klassement_team']).toBe('Deze groep heeft geen klassement.');
    expect(en['uitnodiging.klassement_team']).toBe('This group has no leaderboard.');
    expect(nl['uitnodiging.klassement_team']).not.toMatch(/later|aanzetten|beheerder/i);
    expect(en['uitnodiging.klassement_team']).not.toMatch(/later|turn|admin/i);
  });

  it('zegt bij elke koppeluitleg wanneer de groep je notities en foto\u2019s ziet (QS8-992)', () => {
    // 0419: `note` en de bewijsfoto zijn voor een groepsgenoot alleen leesbaar zolang de week `pending` is.
    const sleutels = [
      'koppel.uitleg_beschermd',
      'koppel.uitleg_open',
      'deling.uitleg_beschermd',
      'deling.uitleg_open',
    ] as const;
    for (const sleutel of sleutels) {
      expect(nl[sleutel], `nl:${sleutel}`).toContain(
        'Je notities en foto\u2019s alleen zolang een week op een oordeel wacht, of als je er zelf een deelt.',
      );
      expect(en[sleutel], `en:${sleutel}`).toContain(
        'Your notes and photos only while a week is waiting for a verdict, or when you share one yourself.',
      );
    }
  });

  it('belooft in geen enkele sleutel dat de groep je notities nooit ziet (QS8-992)', () => {
    for (const [taal, catalogus] of [['nl', nl], ['en', en]] as const) {
      for (const [sleutel, zin] of Object.entries(catalogus)) {
        expect(zin, `${taal}:${sleutel}`).not.toMatch(
          /niet je notities|je notities[^.]{0,60}(blijven|blijft) van jou|not your notes|your notes[^.]{0,60}stays? (yours|private)/i,
        );
      }
    }
  });

  it('houdt de persoonlijke totaaltelling privé en zegt dat ook', () => {
    for (const sleutel of BESCHERMD) {
      expect(nl[sleutel], `nl:${sleutel}`).toMatch(/persoonlijke (puntentotaal|totaal)/i);
      expect(en[sleutel], `en:${sleutel}`).toMatch(/personal (point )?total/i);
    }
  });

  it('noemt het klassement nergens een puntentotaal van elkaar', () => {
    // Het klassement toont punten die in díe groep verdiend zijn (A54/A57), geen totaal.
    for (const sleutel of Object.keys(nl)) {
      expect(nl[sleutel as keyof typeof nl], `nl:${sleutel}`).not.toMatch(/elkaars puntentotaal/i);
      expect(en[sleutel as keyof typeof en], `en:${sleutel}`).not.toMatch(
        /each other.s point totals?/i,
      );
    }
  });
});

describe('een gemiste week in een beschermde groep: de week niet, de reeks wel (QS8-816, A15)', () => {
  // De belofte is "missen kost een punt en de groep ziet de week niet". Hij mag niet verder
  // gaan dan dat: `group_visible_streaks` geeft de huidige reeks ook in een beschermde groep,
  // dus een reeks die opnieuw begint is zichtbaar. Afgeleid uit de catalogus, zodat een
  // nieuwe zin met dezelfde belofte vanzelf onder de toets valt; de open variant zegt dat
  // de anderen het wél zien en blijft erbuiten.
  const missenZinnen = (catalogus: Record<string, string>, begin: RegExp) =>
    Object.entries(catalogus).filter(
      // `_ruim` blijft er net als `_open` buiten: daar ziet de groep het wél (QS8-925), en dat staat hieronder apart.
      ([sleutel, zin]) =>
        begin.test(zin) && !sleutel.endsWith('_open') && !sleutel.endsWith('_ruim') && /punt|point/i.test(zin),
    );
  const NL = missenZinnen(nl, /^Een week missen/);
  const EN = missenZinnen(en, /^Missing a week/);

  it('vindt de uitnodiging, in beide talen', () => {
    // Een filter dat niets meer vindt, is een toets die niets meer toetst. De groepskaart begint sinds Quintens zin
    // van 24-12-2026 niet meer met "Een week missen" en heeft hieronder een eigen toets.
    for (const lijst of [NL, EN]) {
      expect(lijst.map(([s]) => s).sort()).toEqual(['uitnodiging.uitleg_missen_beschermd']);
    }
  });

  it('staat op de groepskaart met de door Quinten gekozen zin (24-12-2026, QS8-1063)', () => {
    // De kaart gaat over elke groep. Ze noemt wat de groep ziet en belooft niet dat niemand iets merkt.
    expect(nl['groepen.uitleg_ziet']).toBe(
      'Je groep ziet je voortgang en je reeks, nooit je gemiste weekdoel. Een afspraak die je zelf aan de groep hangt, ziet ze pas als die aan de beurt is.',
    );
    expect(en['groepen.uitleg_ziet']).toMatch(/progress and your streak, never a weekly goal you missed/);
    expect(en['groepen.uitleg_ziet']).toMatch(/agreement/);
    expect(`${nl['groepen.uitleg_ziet']} ${en['groepen.uitleg_ziet']}`).not.toMatch(/niemand|nobody|no one/i);
  });

  it('zegt in een groep met de ruimere standaard juist dat de groep het ziet (QS8-925)', () => {
    expect(nl['toestemming.standaard_missen_ruim']).toMatch(/gaan wel zien/i);
    expect(nl['toestemming.standaard_missen_ruim']).not.toMatch(/ziet de week niet|niemand/i);
    expect(en['toestemming.standaard_missen_ruim']).toMatch(/will see whether/i);
    expect(en['toestemming.standaard_missen_ruim']).not.toMatch(/does not see|doesn't see|nobody|no one/i);
  });

  it('zegt in de toestemmingsvraag welke XP niet meetelt (QS8-957, V9)', () => {
    // `groep_xp()` laat XP uit teamdoelen weg (0376); zonder deze zin is "al je doelen" onwaar.
    expect(nl['toestemming.punt_reeks']).toMatch(/al je doelen mee.*Teamdoelen van je werk tellen daar niet mee/);
    expect(en['toestemming.punt_reeks']).toMatch(/all your goals.*Team goals from your work don't count there/);
  });

  it('belooft nergens dat niemand een gemiste week opmerkt', () => {
    for (const [sleutel, zin] of NL) expect(zin, `nl:${sleutel}`).not.toMatch(/niemand/i);
    for (const [sleutel, zin] of EN) expect(zin, `en:${sleutel}`).not.toMatch(/nobody|no one/i);
  });

  it('zegt dat de groep de week niet ziet, maar wel dat je reeks opnieuw begint', () => {
    for (const [sleutel, zin] of NL) {
      expect(zin, `nl:${sleutel}`).toMatch(/(de groep ziet|ziet de groep) de week niet/i);
      expect(zin, `nl:${sleutel}`).toMatch(/je reeks opnieuw begint/i);
    }
    for (const [sleutel, zin] of EN) {
      expect(zin, `en:${sleutel}`).toMatch(/(does not|doesn't) see the (missed )?week/i);
      expect(zin, `en:${sleutel}`).toMatch(/your streak starts (over|again)/i);
    }
  });

  it('staat met de door Quinten gekozen zin in de uitnodiging (23-11-2026)', () => {
    expect(nl['uitnodiging.uitleg_missen_beschermd']).toBe(
      'Een week missen kost een punt en verder niets. De groep ziet de week niet, alleen dat je reeks opnieuw begint, tenzij je later zelf kiest om meer met je groep te delen.',
    );
    expect(en['uitnodiging.uitleg_missen_beschermd']).toBe(
      "Missing a week costs one point and nothing else. The group doesn't see the missed week, only that your streak starts again, unless you later choose to share more with your group.",
    );
  });
});

describe('de bevestiging bij het zoeken van buddy’s (QS8-233, security-review PR #700)', () => {
  // De groep leest je streefdatum en je huidige reeks (A15, 002). Wat de tekst
  // vóór de bevestigknop belooft, mag daar niet onder zitten.
  it('noemt wat onbekenden wél lezen: de streefdatum en de reeks', () => {
    expect(nl['buddyzoek.bevestig_onbekenden']).toMatch(/streefdatum/i);
    expect(en['buddyzoek.bevestig_onbekenden']).toMatch(/target date/i);
    expect(nl['buddyzoek.bevestig_bescherming']).toMatch(/huidige reeks ziet de groep wel/i);
    expect(en['buddyzoek.bevestig_bescherming']).toMatch(/does see your current streak/i);
  });

  it('belooft niet dat een verbroken reeks onzichtbaar is', () => {
    expect(nl['buddyzoek.bevestig_bescherming']).not.toMatch(/verbroken reeks/i);
    expect(en['buddyzoek.bevestig_bescherming']).not.toMatch(/broken streak/i);
  });
});

describe('de melding "te druk" op een uitnodiging (QS8-975, 0417)', () => {
  // ⚠️ De teller is van de gebruiker en niet van de link: alleen wie zelf boven de 60 per uur zit leest dit.
  //    Dat `fetchUitnodiging()` precies deze sleutel gebruikt, toetst `uitnodiging-limiet.test.ts`.
  it('legt het bij de lezer en niet bij de uitnodiging, en zegt dat de link geldig blijft', () => {
    expect(nl['groep.uitnodiging_te_druk']).toMatch(/^Je hebt het afgelopen uur te veel uitnodigingen geopend\./);
    expect(en['groep.uitnodiging_te_druk']).toMatch(/^You have opened too many invitations in the past hour\./);
    expect(nl['groep.uitnodiging_te_druk']).toMatch(/link blijft gewoon geldig/);
    expect(en['groep.uitnodiging_te_druk']).toMatch(/link is still valid/);
  });
});
