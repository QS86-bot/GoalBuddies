#!/usr/bin/env node
/**
 * Supabase' eigen beveiligingslinter, langs een allowlist met reden — QS8-235.
 *
 * ⚠️ **Waarom dit bestaat.** `npm run poort` draait 29 controles, en ze toetsen
 *    alle 29 iets wat wij zélf bedacht hebben te toetsen. Supabase heeft
 *    daarnaast een linter die het gedéployde schema nakijkt op patronen die wij
 *    niet verzonnen hebben. Die was op 31-08-2026 voor het eerst gedraaid — met
 *    de hand, in een chat. 53 bevindingen, en niets in de repo wist dat dit
 *    bestond.
 *
 * ⚠️ **Waarom een allowlist en niet een drempel.** Alle 53 zijn op 31-08 stuk
 *    voor stuk beoordeeld en verklaard. Een lijst die vandaag volledig verklaard
 *    is, is de goedkoopste die er ooit zal zijn: elke bevinding daarná is per
 *    definitie nieuw werk, en die zou tussen 52 bekende staan zonder dat iemand
 *    het ziet. Een drempel ("hoogstens 60 bevindingen") vangt dat niet — dan
 *    verdwijnt een nieuwe achter een opgeloste.
 *
 * ⚠️ **De lijst rot de andere kant op ook.** Een uitzondering die niets meer
 *    aanwijst, is een uitspraak die niemand meer nameet. Daarom is een
 *    ongebruikte regel óók rood, en telt `hoogstens` naar bénéden mee: zakt het
 *    aantal definer-functies van 47 naar 40, dan hoort dat getal mee te zakken.
 *    Anders is het geen ratel maar een plafond waar je onder kunt blijven zitten.
 *
 * ⚠️ **Zonder token slaat hij zichzelf over — zichtbaar.** Zelfde afspraak en
 *    dezelfde vorm als `functies:controle` en `register:controle`: de melding
 *    gaat naar stderr met `OVERGESLAGEN` erin, want op stdout leest
 *    "overgeslagen" als "gelukt". `poort.mjs` telt dat als *ongemeten* en niet
 *    als groen. Met `--streng` is een ontbrekende token een fout.
 *
 * ⚠️ **Wat hier niet getest ís.** `beoordeel()` en `normaliseer()` staan los
 *    onder test in `tests/scripts/adviseur-controle.test.ts`, met elke vorm die
 *    ze moeten vinden én elke vorm die ze met rust moeten laten. Het ophalen
 *    zelf niet: dat vraagt een echte token. Dat is een bewuste grens en geen
 *    omissie — maar het betekent wel dat een wijziging in het antwoordformaat
 *    van Supabase hier pas bij het eerstvolgende draaien opvalt.
 *
 * Draaien: `npm run adviseur:controle`. Hoort mee in `/audit` en in de poort.
 */

import process from 'node:process';
import { pathToFileURL } from 'node:url';

import { config } from 'dotenv';

config({ path: '.env', quiet: true });

const PROJECT_REF = 'wehgocadxehottiiyvsc';

/**
 * Wat er op 31-08-2026 stond, en waarom het mag staan.
 *
 * Twee vormen:
 *   - `sleutel` — precies deze ene bevinding (`cache_key` uit het antwoord).
 *   - `regel` + `hoogstens` — deze regel mag hoogstens zoveel keer voorkomen.
 *     Alleen voor bevindingen die als groep één open besluit zijn; de reden
 *     noemt dan het issue waar dat besluit ligt.
 *
 * ⚠️ De sleutel van een definer-functie draagt zijn handtekening
 *    (`..._annuleer_adempauze_p_id uuid`). Die verandert mee met elke
 *    parameterwijziging, dus 47 losse sleutels zouden bij elke refactor rood
 *    worden zonder dat er iets nieuws is. Vandaar `hoogstens` voor díé groep, en
 *    losse sleutels voor de rest.
 */
export const ALLOWLIST = [
  {
    sleutel: 'security_definer_view_public_mijn_profiel',
    reden:
      'Bewust. security_invoker = false ís de werking: de view omzeilt de ' +
      'kolomintrekking van 0089 en beperkt zichzelf met een where tot één rij — ' +
      'die van de aanroeper. De schrijfkant was een echte achterdeur en is in ' +
      '0095 dichtgezet.',
  },
  {
    sleutel: 'security_definer_view_public_group_visible_streaks',
    reden:
      'Bewust, zelfde vorm als mijn_profiel. Deze view is bovendien de plek waar ' +
      'besluit A41 leeft: 0003 liet last_cycle_start er bewust uit, 0078 zette ' +
      'hem er onder A41 weer in.',
  },
  {
    sleutel: 'security_definer_view_public_mijn_doelvelden',
    reden:
      'Bewust — 0236, geland 17-09-2026. De migratie schrijft de afweging zelf ' +
      'uit: definer kán hier veilig waar het bij goal_dashboard niet kon, want ' +
      'de `where` geeft uitsluitend rijen van de aanroeper terug. Er is dus geen ' +
      'kijker voor wie een telling anders zou uitvallen, en dát is waarom ' +
      '`max_points` hier wél mag staan. Draagt ook `security_barrier = true`. ' +
      '⚠️ Stond een week niet op deze lijst en niets werd daar rood van — ' +
      'QS8-597 heeft daar `adviseurdrift:controle` voor gebouwd.',
  },
  {
    sleutel: 'rls_enabled_no_policy_public_dagtellers',
    reden:
      'Bewust en getest — 0233, hernoemd in 0234, geland 17-09-2026. Geen policy ' +
      'is deny-all; alleen definer-functies schrijven hier. Zelfde vorm als ' +
      'invite_events en invite_preview_limits, en onder test in ' +
      'tests/rls/anonleesrecht.test.ts, tests/rls/plafonddekking.test.ts en ' +
      'tests/rls/bewijsfotobucket.test.ts.',
  },
  {
    sleutel: 'rls_enabled_no_policy_public_invite_events',
    reden:
      'Bewust en getest. Geen policy is deny-all; tests/rls/policies.test.ts ' +
      'bewaakt dat invite_events voor niemand leesbaar is.',
  },
  {
    sleutel: 'rls_enabled_no_policy_public_invite_preview_limits',
    reden:
      'Bewust en getest — 0131. Zelfde vorm als invite_events: alleen de ' +
      'definer-functie schrijft hier. tests/rls/uitnodigingslimiet.test.ts ' +
      'bewaakt dat geen enkele client hem leest.',
  },
  {
    sleutel: 'rls_enabled_no_policy_public_proefplannen',
    reden:
      'Bewust en getest — 0396, QS8-952. De inhoud kan een gezondheidsgegeven zijn, dus ook de eigenaar ' +
      'leest de tabel niet rechtstreeks; alleen de drie proefplanfuncties. Onder test in ' +
      'tests/rls/proefplan-mee.test.ts en tests/rls/anonleesrecht.test.ts.',
  },
  {
    regel: 'anon_security_definer_function_executable',
    hoogstens: 3,
    reden:
      '📏 Gemeten op 23-12-2026 om 16:39 UTC (execute_sql op productie, alleen lezen, na de uitrol van ' +
      '0367–0418; QS8-1046): **3**, en alle drie met een `grant execute … to anon` in hun migratie: ' +
      '0131 `invite_preview(code text)`; 0396 `bewaar_proefplan(p_doel text, p_dagen integer, p_drukte text, ' +
      'p_ervaring text)` en `wis_proefplan(p_sleutel text)`. De twee uit 0396 doen eerst `revoke all … from ' +
      'public, anon, authenticated` en hebben `authenticated` dus níét; zie ' +
      'docs/decisions/2026-12-23-het-plafond-van-de-definer-ratel-staat-op-143.md. ' +
      '`wis_proefplan` trekt een bewaard proefplan weer in, alleen met de sleutel. `bewaar_proefplan` is het besluit van Quinten van 22-12-2026 (QS8-952, optie b): een ' +
      'bezoeker zonder account laat zijn proefplan zeven dagen staan. Een rem van 120 per uur voor iedereen ' +
      'samen, geen leesrecht, getest in tests/rls/proefplan-mee.test.ts. ' +
      'invite_preview is met opzet zonder sessie bereikbaar — je moet een ' +
      'uitnodiging kunnen bekijken vóór je een account hebt. Sinds 0131 met een ' +
      'limiet (QS8-236). ⚠️ Elke ándere oningelogde functie is een besluit dat ' +
      'niemand genomen heeft; die hoort hier rood te worden.',
  },
  {
    regel: 'authenticated_security_definer_function_executable',
    hoogstens: 166,
    reden:
      'Bekend en open — QS8-181. 📏 Gemeten op 24-12-2026 om 21:50 UTC (execute_sql op productie, alleen lezen, ' +
      'na de uitrol van batch R4b, 0439–0447, register 0447|450): **166**, ten opzichte van de 156 hieronder precies ' +
      'tien nieuwe functies erbij en geen weg: ' +
      '0439 `bevestigingen_van_mijn_weken(p_weekly_goal_ids uuid[])` (in 0447 opnieuw aangemaakt met `beoordelaar_bestaat`); ' +
      '0440 `stuur_feedback(p_tekst text)`; ' +
      '0440 `feedback_voor_beheerder(p_limit integer, p_na_at timestamp with time zone, p_na_id uuid)`; ' +
      '0441 `groepskaart_signalen(p_group_ids uuid[])`; ' +
      '0442 `uitnodigbare_groepen_voor(p_ontvanger uuid)`; ' +
      '0442 `nodig_uit_voor_groep(p_ontvanger uuid, p_group_id uuid, p_bevestigd boolean)`; ' +
      '0442 `mijn_groepsuitnodigingen()`; ' +
      '0442 `beantwoord_groepsuitnodiging(p_id uuid, p_ja boolean)`; ' +
      '0445 `beantwoord_por(p_id uuid, p_antwoord text)`; ' +
      '0445 `mijn_porantwoorden()`. ' +
      'Elk met `revoke … from public, anon, authenticated` en een eigen `grant execute … to authenticated`. ' +
      'De herdefinities `zet_groepszichtbaarheid()` (0442) en `zet_groepsgoedkeuring()` (0444) bestonden al. ' +
      'De uitroltabel staat in docs/DEPLOY.md §2.5p. ' +
      'Daarvóór: 📏 gemeten op 24-12-2026 om 08:20 UTC (execute_sql op productie, alleen lezen, ' +
      'na de uitrol van ronde 3, 0432–0438, register 0438|441): **156**, per naam gelijk aan een lokale opbouw t/m ' +
      '0438, en ten opzichte van de 153 hieronder precies drie erbij en geen weg: ' +
      '0434 `groepsgenoot_zichtbare_weekdoelen()` (nieuw); ' +
      '0436 `koppeling_leesbaar(p_goal uuid, p_group uuid)` (nieuw; een policy roept hem aan als de aanroeper); ' +
      '0436 `profiel_doelen_van_lid(p_user uuid, p_limit integer, p_offset integer)` (van invoker naar definer). ' +
      'Elk met `revoke … from public, anon, authenticated` en een eigen `grant execute … to authenticated`. ' +
      'De uitroltabel staat in docs/DEPLOY.md §2.5n. ' +
      'Daarvóór: 📏 gemeten op 23-12-2026 om 20:27 UTC (execute_sql op productie, alleen lezen, ' +
      'na de uitrol van ronde 2, 0419–0431, door U om 20:18 UTC): **153**, per naam vergeleken met de 143 hieronder: ' +
      'precies tien erbij en geen weg. Negen nieuwe functies, elk met `revoke … from public, anon, authenticated` en ' +
      'een eigen `grant execute … to authenticated`: ' +
      '0419 `voltooiing_bewijs(p_completion_id uuid)`; ' +
      '0420 `mag_open_week_zien(p_weekly_goal_id uuid)`; ' +
      '0420 `mijn_voltooiingsmomenten(p_vanaf timestamptz)`; ' +
      '0423 `gedeeld_in_groep(p_group_id uuid, p_limit integer, p_voor timestamptz, p_voor_id uuid)`; ' +
      '0423 `mijn_weekdelingen(p_weekly_goal_id uuid)`; ' +
      '0423 `zet_weekdeling(p_weekly_goal_id uuid, p_group_id uuid, p_notitie boolean, p_foto boolean, ' +
      'p_completion_id uuid)`; ' +
      '0425 `aanvragers_van_groep(p_group_id uuid)`; ' +
      '0429 `trek_lidmaatschapsaanvraag_in(p_group_id uuid)`; ' +
      '0431 `mijn_weken_zonder_termijn(p_weekly_goal_ids uuid[])`. ' +
      'En één die van invoker naar definer ging: 0419 `mag_bewijsfoto_lezen(pad text)` (QS8-954; sinds 0227 ' +
      'invoker). De uitroltabel staat in docs/DEPLOY.md §2.5e tot en met §2.5m. ' +
      'Daarvóór: 📏 gemeten op 23-12-2026 om 16:39 UTC (execute_sql op productie, alleen ' +
      'lezen, na de uitrol van 0367–0418; QS8-1046): **143**, per naam vergeleken met de 109 van 10-12: ' +
      'precies 34 erbij en geen weg. Elke van de 34 doet in haar migratie `revoke … from public, anon, ' +
      'authenticated` en daarna `grant execute … to authenticated`; geen enkel recht is geërfd (de toets ' +
      'van tests/rls/functiegrants.test.ts op productie nagebootst: 0 rechten zonder grant-regel, voor alle ' +
      '146). Elke heeft `set search_path = public, pg_temp`, en een poort op `auth.uid()` of via ' +
      '`lid_van_levende_groep()`. De 34: ' +
      '0357 `open_adempauzeroutes()`; ' +
      '0359 `teamdoel_afrondstand(p_team_goal_id uuid)`; ' +
      '0360 `trek_teamdoel_afronding_in(p_team_goal_id uuid)`; ' +
      '0364 `archiveer_organisatie(p_organization_id uuid, p_bevestigd boolean)`; ' +
      '0364 `mijn_aandeel_is_los(p_goal_id uuid)`; ' +
      '0365 `teamdoelen_wachtend(p_team_goal_ids uuid[])`; ' +
      '0368 `bevestig_delen(p_goal_id uuid, p_group_id uuid, p_zichtbaarheid text, p_bevestigd boolean)`; ' +
      '0369 `houd_straf(p_commitment_id uuid, p_bevestigd boolean)`; ' +
      '0370 `mijn_groepstoestemmingen(p_group_id uuid)`; ' +
      '0370 `zet_groepstoestemming(p_group_id uuid, p_antwoord text, p_tekstversie integer, p_herkomst text)`; ' +
      '0372 `groep_dagzetten(p_group_id uuid, p_na uuid, p_limiet integer)`; ' +
      '0372 `trek_dagzet_terug(p_dagzet_id uuid)`; ' +
      '0372 `zet_dagzet_voorkeur(p_group_id uuid)`; ' +
      '0373 `profiel_weekdoelen_van_lid(p_user uuid)`; ' +
      '0374 `groep_deze_week(p_group_id uuid, p_period_start date)`; ' +
      '0375 `groep_pauzes(p_group_id uuid)`; ' +
      '0376 `groep_xp(p_group_id uuid, p_limit integer, p_offset integer)`; ' +
      '0378 `por(p_group_id uuid, p_ontvanger uuid)`; ' +
      '0378 `porbare_leden(p_group_id uuid)`; ' +
      '0378 `mijn_porren()`; ' +
      '0378 `porren_gezien(p_ids uuid[])`; ' +
      '0378 `porren_uit()`; ' +
      '0378 `zet_porren_uit(p_uit boolean)`; ' +
      '0382 `applaus_bij(p_completion_ids uuid[])`; ' +
      '0382 `geef_applaus(p_completion_id uuid, p_group_id uuid, p_soort text)`; ' +
      '0385 `vraag_todo_voorstel(p_tekst text, p_toestemming text)`; ' +
      '0385 `neem_todo_voorstel(p_job_id uuid)`; ' +
      '0387 `zet_groepsgoedkeuring(p_group_id uuid, p_aan boolean, p_bevestigd boolean)`; ' +
      '0396 `mijn_proefplan(p_sleutel text)`; ' +
      '0396 `wis_mijn_proefplan()`; ' +
      '0397 `groepsuitdaging(p_group_id uuid)`; ' +
      '0397 `start_groepsuitdaging(p_group_id uuid, p_start date, p_weken integer, p_regels text, p_bevestigd boolean)`; ' +
      '0397 `stop_groepsuitdaging(p_group_id uuid, p_bevestigd boolean)`; ' +
      '0398 `meld_uitdaging(p_group_id uuid, p_uitdaging_id uuid, p_reden text, p_toelichting text)`; ' +
      'De tabel per functie, met issue, staat in ' +
      'docs/decisions/2026-12-23-het-plafond-van-de-definer-ratel-staat-op-143.md. ' +
      'Daarvóór: 📏 gemeten op 10-12-2026 om 14:06 UTC (get_advisors ' +
      'op productie, alleen lezen, productie op 0348, besluit Quinten 06-12-2026 ' +
      '19:55 UTC): de adviseur meldt er **109**, per naam vergeleken met de 107 van ' +
      '06-12: precies twee erbij en geen weg, allebei uit 0346 (QS8-756): ' +
      '0346 `zet_weekpas_achteraf_in(p_goal_id uuid, p_cycle_start_date date)`; ' +
      '0346 `open_weekpasvensters()`. Beide met `pg_get_functiondef()` op productie ' +
      'nagelopen: definer, `set search_path`, alleen `authenticated` (niet `anon`), ' +
      'de eigenaarstoets op `auth.uid()` vóór elke andere toets, en de definitie is ' +
      'byte voor byte die van de migratie (md5 gelijk aan de lokale opbouw); zie ' +
      'docs/decisions/2026-12-06-het-plafond-van-de-definer-ratel-staat-op-109.md. ' +
      'Daarvóór: 📏 gemeten op 06-12-2026 (get_advisors op ' +
      'productie, alleen lezen, productie op 0343): de adviseur meldt er **107**, ' +
      'per naam vergeleken met de lijst van 22-11: precies twee erbij en geen weg. ' +
      '0338 `mijn_klassementen(p_limit integer, p_offset integer)`; ' +
      '0343 `straf_groepsband_klopt_voor_mij(p_goal_id uuid, p_group_id uuid)`. ' +
      'Beide op 06-12 met `pg_get_functiondef()` op productie nagelopen: definer, ' +
      '`set search_path`, niet uitvoerbaar door `anon`, een toets op `auth.uid()` ' +
      '(actief lid), en de tabel per functie staat in ' +
      'docs/decisions/2026-12-06-het-plafond-van-de-definer-ratel-staat-op-107.md. ' +
      'Daarvóór: 📏 gemeten op 22-11-2026 (get_advisors op ' +
      'productie, alleen lezen, productie op 0337): de adviseur meldt er **105**. ' +
      'Op 18-11-2026 waren het er 81 (productie op 0302), op 24-09-2026 76. ' +
      'De 24 erbij, per migratie die de `grant ... to authenticated` met zoveel ' +
      'woorden geeft: ' +
      '0309 `deel_prestatie(p_group_id uuid, p_badge text)`; ' +
      '0314 `weekbelofte_begunstigde_bekend(p_groep uuid, p_getuige uuid)`; ' +
      '0316 `is_organisatielid(p_organization_id uuid)`, `maak_organisatie(p_naam text)` ' +
      '(grant herhaald in 0337), `organisatie_uitnodigcode(p_organization_id uuid)`, ' +
      '`organisatieleden(p_organization_id uuid, p_limit integer, p_na_user_id uuid)`, ' +
      '`verlaat_organisatie(p_organization_id uuid)`, ' +
      '`vernieuw_organisatiecode(p_organization_id uuid, p_intrekken boolean)`, ' +
      '`word_organisatielid(p_code text)`, ' +
      '`zet_organisatielid_uit(p_organization_id uuid, p_user_id uuid)`; ' +
      '0317 `maak_teamgroep(p_organization_id uuid, p_naam text, p_huddledag smallint, p_tz text, p_zichtbaarheid text)`; ' +
      '0318 `benoem_organisatiebeheerder(p_organization_id uuid, p_user_id uuid)`, ' +
      '`treed_terug_als_organisatiebeheerder(p_organization_id uuid)`; ' +
      '0319 `maak_teamdoel(p_group_id uuid, p_titel text, p_streefdatum date, p_beschrijving text)`, ' +
      '`neem_aandeel(p_team_goal_id uuid, p_titel text)`; ' +
      '0320 `teambalk(p_team_goal_id uuid)`; ' +
      '0321 `aandeel_wacht_op_teamgenoot(g uuid)`, `is_aandeel_van_een_ander(g uuid)`; ' +
      '0324 `organisatieteams(p_organization_id uuid, p_limit integer, p_na_id uuid)`; ' +
      '0325 `straf_teamband_klopt_voor_mij(p_goal_id uuid)`; ' +
      '0326 `keur_teamdoel_goed(p_team_goal_id uuid)`, `vraag_teamdoel_afronding(p_team_goal_id uuid)`; ' +
      '0333 `lid_van_levende_groep(gid uuid)`; ' +
      '0336 `zet_groepsklassement(p_group_id uuid, p_aan boolean, p_bevestigd boolean)`. ' +
      'Elk is op 22-11 met `pg_get_functiondef()` op productie nagelopen: `set search_path`, ' +
      'niet uitvoerbaar door `anon`, een toets op `auth.uid()` of op lidmaatschap ' +
      '(groep of organisatie), en voor 23 van de 24 geen tegenslag van een ander lid in wat ' +
      'eruit komt. ⚠️ `teambalk()` is de uitzondering: in een team van twee leest een lid ' +
      'de stilstand van de ander af. Bewust geaccepteerd door Quinten (18-11) en open als ' +
      'Middel in de engineer-review; niet "niets over een ander". ' +
      'De tabel per functie staat in ' +
      'docs/decisions/2026-11-22-het-plafond-van-de-definer-ratel-staat-op-105.md, ' +
      'samen met de volledige lijst van 105 namen zodat de volgende meting per naam ' +
      'kan vergelijken. ⚠️ Twee zijn policyhelpers die één bit over een doel-uuid ' +
      'geven zonder eigen lidmaatschapstoets (`is_aandeel_van_een_ander`, ' +
      '`straf_teamband_klopt_voor_mij`); de grant is nodig omdat de invoker-functie ' +
      '`group_overview()` en de policies op `commitments` ze aanroepen, en het orakel ' +
      'is een open punt voor de engineer-review. ' +
      '⚠️ Dit getal is een ratel en geen constante: `beoordeel()` faalt ' +
      'óók als het aantal zákt zonder dat het plafond meezakt, zodat er geen ' +
      'ruimte vrijkomt waar de volgende definer-functie stil in glijdt.',
  },
];

/**
 * Haalt de `lints` uit wat de API teruggaf.
 *
 * ⚠️ Twee vormen omdat er twee bronnen zijn: de Management API geeft
 *    `{ lints: [...] }`, de MCP-tool `{ result: { lints: [...] } }`. Een kale
 *    array accepteren we ook. Alles daarbuiten is een fout en geen lege lijst —
 *    "nul bevindingen" en "ik snapte het antwoord niet" mogen hier nooit
 *    hetzelfde betekenen, want het eerste is groen.
 */
export function normaliseer(antwoord) {
  if (Array.isArray(antwoord)) return antwoord;
  if (Array.isArray(antwoord?.lints)) return antwoord.lints;
  if (Array.isArray(antwoord?.result?.lints)) return antwoord.result.lints;
  throw new Error('onbegrepen antwoord van de adviseur-API');
}

/**
 * Legt de bevindingen naast de allowlist.
 *
 * Geeft terug wat er níét op staat (`onverwacht`) en welke regels niets meer
 * aanwijzen of te ruim staan (`verouderd`).
 */
export function beoordeel(bevindingen, allowlist = ALLOWLIST) {
  const opSleutel = new Map();
  const opRegel = new Map();
  for (const regel of allowlist) {
    if (regel.sleutel) opSleutel.set(regel.sleutel, regel);
    else if (regel.regel) opRegel.set(regel.regel, regel);
  }

  const gezienSleutel = new Set();
  const geteldPerRegel = new Map();
  const onverwacht = [];

  for (const bevinding of bevindingen) {
    const sleutel = bevinding.cache_key ?? '';
    const naam = bevinding.name ?? '';

    if (opSleutel.has(sleutel)) {
      gezienSleutel.add(sleutel);
      continue;
    }

    if (opRegel.has(naam)) {
      geteldPerRegel.set(naam, (geteldPerRegel.get(naam) ?? 0) + 1);
      continue;
    }

    onverwacht.push({
      niveau: bevinding.level ?? 'ONBEKEND',
      naam,
      sleutel,
      detail: bevinding.detail ?? '',
    });
  }

  const verouderd = [];
  for (const [sleutel, regel] of opSleutel) {
    if (!gezienSleutel.has(sleutel)) {
      verouderd.push({ soort: 'ongebruikt', sleutel, reden: regel.reden });
    }
  }
  for (const [naam, regel] of opRegel) {
    const geteld = geteldPerRegel.get(naam) ?? 0;
    if (geteld > regel.hoogstens) {
      onverwacht.push({
        niveau: 'RATEL',
        naam,
        sleutel: `${naam} × ${geteld}`,
        detail: `deze regel mag hoogstens ${regel.hoogstens} keer voorkomen en komt ${geteld} keer voor`,
      });
    } else if (geteld < regel.hoogstens) {
      verouderd.push({
        soort: 'te-ruim',
        sleutel: naam,
        reden: `staat op hoogstens ${regel.hoogstens} en komt nog ${geteld} keer voor — zet het getal omlaag`,
      });
    }
  }

  return { onverwacht, verouderd };
}

// ---------------------------------------------------------------------------
// Vanaf hier alleen nog het ophalen en het afdrukken.
// ---------------------------------------------------------------------------

const ONTBREEKT =
  'geen SUPABASE_ACCESS_TOKEN in de omgeving.\n' +
  '  Deze controle vraagt de Management API om Supabase’ eigen linter; zie QS8-235.';

/** Een niet-ok antwoord van de API: de statuscode is de melding. */
export class ApiStatusFout extends Error {
  /** @param {number} status */
  constructor(status) {
    super(`de API gaf ${status}.`);
    this.status = status;
  }
}

/**
 * Haalt de ruwe linterbevindingen op. Gooit `ApiStatusFout` bij een niet-ok antwoord.
 *
 * @param {{ token: string }} invoer
 * @returns {Promise<unknown>}
 */
async function uitManagementApi({ token }) {
  const antwoord = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/advisors/security`,
    {
      headers: { Authorization: `Bearer ${token}` },
      // ⚠️ Elke externe call heeft een timeout — CLAUDE.md, coderegel 14.
      signal: AbortSignal.timeout(30_000),
    },
  );
  if (!antwoord.ok) throw new ApiStatusFout(antwoord.status);
  return antwoord.json();
}

function drukRoodAf({ onverwacht, verouderd }) {
  console.error('adviseur-controle: de linter zegt iets wat niet op de lijst staat.\n');
  for (const b of onverwacht) {
    console.error(`  [${b.niveau}] ${b.naam}`);
    console.error(`    ${b.detail}`);
    console.error(`    sleutel: ${b.sleutel}\n`);
  }
  for (const v of verouderd) {
    console.error(`  [verouderd — ${v.soort}] ${v.sleutel}`);
    console.error(`    ${v.reden}\n`);
  }
  console.error(
    'Beoordeel elke nieuwe bevinding zélf en zet hem daarna met een reden op de\n' +
      'ALLOWLIST in scripts/adviseur-controle.mjs, of repareer hem. Een lege reden\n' +
      'is geen reden. Zie QS8-235.',
  );
}

/**
 * Draait de controle en geeft de **exitcode terug** — hij sluit het proces niet af.
 *
 * ⚠️ **Geen `process.exit()` na een `await fetch()`** (QS8-684). Op Windows
 *    stort libuv dan in met een assertion in `src\win\async.c`, nadat de uitslag
 *    al geprint was; gemeten op 18-11-2026 (exit -1073740791). De aanroeper zet
 *    `process.exitCode` en laat de event loop leeglopen. `haalOp` is
 *    injecteerbaar, dus de exitcode is zonder netwerk te toetsen.
 *
 * @param {{ token?: string | undefined, streng?: boolean }} invoer
 * @param {(invoer: { token: string }) => Promise<unknown>} [haalOp]
 * @returns {Promise<number>}
 */
export async function draai({ token, streng }, haalOp = uitManagementApi) {
  if (!token) {
    console.error(
      streng
        ? `✗ adviseur-controle kon niet draaien — ${ONTBREEKT}`
        : `⚠ adviseur-controle: OVERGESLAGEN — ${ONTBREEKT}`,
    );
    return streng ? 1 : 0;
  }

  let bevindingen;
  try {
    bevindingen = normaliseer(await haalOp({ token }));
  } catch (fout) {
    const melding = fout instanceof Error ? fout.message : String(fout);
    console.error(
      fout instanceof ApiStatusFout
        ? `✗ adviseur-controle: ${melding}`
        : `✗ adviseur-controle: ophalen mislukt — ${melding}`,
    );
    return 1;
  }

  const oordeel = beoordeel(bevindingen);
  if (oordeel.onverwacht.length === 0 && oordeel.verouderd.length === 0) {
    console.log(`adviseur-controle: ${bevindingen.length} bevindingen, allemaal verklaard.`);
    return 0;
  }

  drukRoodAf(oordeel);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await draai({
    token: process.env.SUPABASE_ACCESS_TOKEN,
    streng: process.argv.includes('--streng'),
  });
}
