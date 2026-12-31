#!/usr/bin/env node
/**
 * definercatalogus-controle — wat de database na het afspelen definer heeft, ziet de tekst ook (QS8-1096).
 *
 * ⚠️⚠️ **Waarom deze controle bestaat.** `definerkeuze:controle` (QS8-181) leest de
 *    tekst van de migraties met een eigen lexer en vraagt een `-- definer: <reden>`
 *    bij elk statement dat het woord `definer` noemt. De security-review B229 vond
 *    vier routes waarlangs een definer-pad ontstaat **zonder dat woord in één stuk**:
 *
 *    1. dynamische SQL (`execute 'create function … security d' || 'efiner …'`,
 *       een escape in een `E'…'`-tekst, `decode()`, `chr()`);
 *    2. `create aggregate` boven op een bestaande definer-functie;
 *    3. `create extension … schema public`, met de functies van de extensie erin;
 *    4. een view zonder `security_invoker`, die als zijn eigenaar leest.
 *
 *    Die zijn alleen te zien in de database zelf, na het afspelen. Deze controle
 *    speelt de migraties af op een eigen lege database en legt de catalogus naast
 *    het beeld dat `definerkeuze:controle` uit de tekst opbouwt.
 *
 * ⚠️⚠️ **De vergelijking is tweezijdig, en dat is de grendel.** Elke routine met
 *    `prosecdef` moet in het tekstbeeld als definer staan (de voorraad tot en met
 *    `LAATSTE_ZONDER_REDEN` plus alles met een `-- definer:`-sleutel), en elke
 *    definer in het tekstbeeld moet in de catalogus staan. Een verschil in de ene
 *    richting is een definer die de tekstcontrole niet zag; een verschil in de
 *    andere richting is een lexer die iets anders leest dan Postgres. In beide
 *    gevallen meet `definerkeuze:controle` iets anders dan hij beweert. 📏 Gemeten
 *    op 30-12-2026 (map tot en met 0452): 421 definer-routines in de catalogus,
 *    419 in het tekstbeeld, en het verschil is precies de twee functies van de
 *    steiger (`supabase/shim`), die op productie niet bestaan.
 *
 * ⚠️⚠️ **De security-review vond vier wegen eromheen, en elk is nu een grendel.**
 *    📏 Elk nagespeeld met een tijdelijke migratie op Postgres 16, en elk las daarna de
 *    privé `points_ledger` van een ander terwijl beide controles groen stonden:
 *    een tab in een functienaam en een eigen type `public.uuid` lieten een nieuwe
 *    definer samenvallen met de sleutel van een bestaande (K1, K2: JSON in plaats van
 *    tabs, een multiset en de soort `schaduwtype`); een view in `information_schema`
 *    of een view die aan een extensie hangt, viel buiten de viewtoets (K3: op oid en
 *    niet op schemanaam); en een rule op een tabel draait met de rechten van de
 *    eigenaar (K4: de soort `rule`). Een view die als eigenaar leest, staat in het
 *    register met de vingerafdruk van zijn definitie (M2).
 *
 * ⚠️ **De steiger leest hij uit de steiger, niet uit een lijst.** De definers van
 *    `supabase/shim/0000_supabase_shim.sql` haalt hij met dezelfde lexer uit dat
 *    bestand. Een lijst met de hand zou de vorm toetsen die je toevallig intypt.
 *
 * ⚠️ **Wat hij níét ziet.** Een dynamische `create or replace` die het lichaam van
 *    een functie vervangt die al definer was, verandert `prosecdef` niet en valt
 *    dus buiten deze toets. Dat is geen nieuwe definer-keuze maar een nieuw
 *    lichaam, en dat leest de security-reviewer. Een trigger die een bestaande
 *    definer-triggerfunctie aan een nieuwe tabel hangt, ziet hij ook niet (M1): die
 *    functie heeft al een reden of staat in de voorraad, en de grendel is de policy op
 *    de schrijfactie (zie `definers:controle`); dat staat als ER-rij. Verder kijkt hij naar het beeld
 *    na de laatste migratie: een definer die ontstaat en in dezelfde reeks weer
 *    verdwijnt, ziet hij niet; daar is ook niets meer van over om aan te roepen.
 *
 * Uitleg: `docs/decisions/2026-12-30-een-definer-functie-zegt-waarom.md` §8.
 *
 * Gebruik:
 *   npm run definercatalogus:controle
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { migratiesUitDeMap, speelAf } from './definerkeuze-controle.mjs';
import { psqlArgumenten, verbindingsmelding } from './psql.mjs';

const WORTEL = fileURLToPath(new URL('..', import.meta.url));
const OPBOUW = fileURLToPath(new URL('schema-opbouwen.sh', import.meta.url));
const STEIGER = fileURLToPath(new URL('../supabase/shim/0000_supabase_shim.sql', import.meta.url));

/** De database die deze controle zelf aanmaakt en weggooit. */
export const CATALOGUS_DB = 'goalbuddies_catalogus';

/** De slotregel van een geslaagde opbouw. Zonder die regel telt exitcode 0 niet. */
export const KLAAR = /✓ (\d+) migraties afgespeeld op een lege database/;

/**
 * De views die als hun eigenaar lezen (`security_invoker` niet aan), met de reden en de
 * vingerafdruk van hun definitie per rij.
 *
 * ⚠️ **Smal bedoeld, en elke rij is een besluit dat er al was.** Alle drie dragen
 *    `security_barrier` (`tests/rls/viewopties.test.ts`), en hun `where` ís de
 *    afgrendeling. Een vierde is een nieuwe keuze om RLS te omzeilen en hoort hier
 *    met reden te staan, niet stil in de catalogus.
 *
 * ⚠️⚠️ **De naam alleen is te weinig (security-review, M2).** `create or replace view
 *    public.mijn_profiel as select * from points_ledger` noemt het woord `definer`
 *    niet, en een register op naam liet hem door. `definitie` is de md5 van
 *    `pg_get_viewdef()` met `search_path = pg_catalog`. Verandert een view die als
 *    eigenaar leest, dan is dat rood tot iemand de nieuwe definitie hier zet, en dat
 *    is dan een regel in de diff die de reviewer leest.
 *
 * @type {Readonly<Record<string, {reden: string, definitie: string}>>}
 */
export const VIEWS_ALS_EIGENAAR = Object.freeze({
  'public.group_visible_streaks': {
    reden: 'domeinregel 7 op schemaniveau (0019): de groep leest alleen `current_streak`, achter `shares_group_with_goal()`, en nooit `best_streak`',
    definitie: '1350844c02953e15d76b5af66b96ee00',
  },
  'public.mijn_profiel': {
    reden: 'je eigen rij van `profiles` met alle kolommen, ook die 0089 voor groepsgenoten dichtzette; de `where` houdt hem op `auth.uid()`',
    definitie: '7e23c6df3c51b1c58a50c656eaf38d5f',
  },
  'public.mijn_doelvelden': {
    reden: 'de doelvelden die 0236 voor niet-eigenaars dichtzette, alleen van je eigen doelen (`owner_id = auth.uid()`)',
    definitie: '939e8bdc054ea3cdb50553ab1f93bb5a',
  },
});

/**
 * Elke foreign key met een schrijvende actie, per ouder, met de reden waarom de schrijfactie
 * buiten RLS mag (F1) en waarom de foreign key geen id verraadt dat geheim is (F2) (QS8-1101).
 *
 * ⚠️⚠️ **Een nulmeting en geen goedkeuring achteraf.** 📏 De 151 sleutels hieronder zijn op
 *    31-12-2026 uit de catalogus gelezen (map tot en met 0455) en gelijk aan productie
 *    (tot en met 0452, alleen gelezen: dezelfde 151, dezelfde md5 over de gesorteerde lijst).
 *    Een nieuwe foreign key met een actie, of een bestaande met een andere actie, andere
 *    kolommen of een ander doel, heeft hier geen rij en is rood; een rij zonder foreign key
 *    ook. Een nieuwe rij is dan een regel in de diff, met de reden van zijn groep erboven,
 *    en die leest de security-reviewer.
 *
 * ⚠️ **De groep is de ouder, en dat is de grendel van de reden.** F1 gaat over wie de ouder
 *    kan verwijderen of de doelkolom kan wijzigen, want dat is wie de cascade aftrapt.
 *    `clientVerwijdert` en `clientWijzigt` leggen vast wat de catalogus daarover zegt
 *    (`fk_ouder` in `VRAAG`): krijgt een client het recht en een policy, dan klopt de reden
 *    niet meer en is het rood tot iemand hem herschrijft. Een sleutel in de verkeerde groep
 *    is ook rood.
 *
 * ⚠️ **F2 leunt op de volgorde in Postgres.** De `with check` van RLS gaat af vóór de
 *    foreign key (die is een `after`-trigger aan het einde van het statement). 📏 Nagespeeld
 *    op Postgres 16 en vastgelegd in `tests/rls/definercatalogus-vraag.test.ts`. Een kolom
 *    die de `with check` aan `auth.uid()` of aan een eigen groep bindt, kan dus geen id van
 *    een ander peilen. Waar dat niet zo is, staat het als bevinding.
 *
 * @type {Readonly<Record<string, {clientVerwijdert: boolean, clientWijzigt: boolean, f1: string, f2: string, sleutels: readonly string[]}>>}
 */
export const FK_ACTIES = Object.freeze({
  "auth.users": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Accountverwijdering: een account gaat weg via `verwijder_mijn_account()` of het Supabase-dashboard, en het profiel en de badges gaan mee (wisrecht). Geen client kan `auth.users` schrijven.",
    f2: "Geen clientpad: `profiles` en `badges` krijgen hun rij van een trigger of een definer-functie, nooit met een id dat de client kiest.",
    sleutels: [
      "badges(user_id) → auth.users(id) on delete cascade on update no action",
      "profiles(id) → auth.users(id) on delete cascade on update no action",
    ],
  },
  "chat_messages": {
    clientVerwijdert: true,
    clientWijzigt: false,
    f1: "Wie zijn eigen bericht wist (`chat_messages_delete`: afzender en lid), maakt `reports.message_id` leeg. De melding blijft staan met `bericht_kopie`, dus de moderatie verliest de tekst niet; ze verliest alleen de verwijzing naar een bericht dat er niet meer is.",
    f2: "Geen clientpad: `reports` schrijft een client niet zelf (`reports_insert` is `false`).",
    sleutels: [
      "reports(message_id) → chat_messages(id) on delete set null on update no action",
    ],
  },
  "commitments": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Het auditspoor en de strafvraag horen bij één afspraak. Een client verwijdert geen afspraak; dat doet alleen de accountverwijdering (cascade vanaf het doel, uitzondering 0247 van domeinregel 7).",
    f2: "Geen clientpad: `commitment_events` en `doel_strafvraag` schrijft alleen een definer-functie.",
    sleutels: [
      "commitment_events(commitment_id) → commitments(id) on delete cascade on update no action",
      "doel_strafvraag(commitment_id) → commitments(id) on delete cascade on update no action",
    ],
  },
  "completion_approvals": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Een intrekking hoort bij de goedkeuring die ze intrekt, en een melding over een goedkeuring houdt haar kopie. Een client verwijdert geen goedkeuring (append-only, domeinregel 6).",
    f2: "Geen clientpad: `approval_withdrawals_insert` en `reports_insert` zijn `false`.",
    sleutels: [
      "approval_withdrawals(approval_id) → completion_approvals(id) on delete cascade on update no action",
      "reports(approval_id) → completion_approvals(id) on delete set null on update no action",
    ],
  },
  "completions": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Goedkeuringen, intrekkingen, applaus, keuringsregels en weekdelingen horen bij één voltooiing. Een client verwijdert of wijzigt geen voltooiing (append-only, domeinregel 6); de enige `on update cascade` (`completion_approvals_subject_is_eigenaar`) gaat alleen af als `completions.id` of `user_id` verandert, en daar heeft geen client een `UPDATE`-recht op.",
    f2: "Geen orakel: `completion_approvals_insert` eist in zijn `with check` dat de voltooiing in een groep van de goedkeurder ligt, en RLS weigert vóór de foreign key afgaat. De andere tabellen schrijft een client niet.",
    sleutels: [
      "approval_withdrawals(completion_id) → completions(id) on delete cascade on update no action",
      "completion_applause(completion_id) → completions(id) on delete cascade on update no action",
      "completion_approval_rules(completion_id) → completions(id) on delete cascade on update no action",
      "completion_approvals(completion_id) → completions(id) on delete cascade on update no action",
      "completion_approvals(completion_id, subject_id) → completions(id, user_id) on delete cascade on update cascade",
      "week_delingen(completion_id, user_id) → completions(id, user_id) on delete cascade on update no action",
    ],
  },
  "goal_group_links": {
    clientVerwijdert: true,
    clientWijzigt: false,
    f1: "Ontkoppelen trekt de toestemming in (domeinregel 11): de deelbevestiging en de weekdelingen van die koppeling gaan mee. Alleen de eigenaar van het doel ontkoppelt (`goal_group_links_delete`), en wat meegaat is van hem.",
    f2: "Geen clientpad: `doel_deelbevestiging` en `week_delingen` schrijft alleen een definer-functie.",
    sleutels: [
      "doel_deelbevestiging(goal_id, group_id) → goal_group_links(goal_id, group_id) on delete cascade on update no action",
      "week_delingen(goal_id, group_id) → goal_group_links(goal_id, group_id) on delete cascade on update no action",
    ],
  },
  "goals": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Alles wat aan een doel hangt, gaat met het doel mee. Een client heeft geen `DELETE`-recht op `goals`. Een doel gaat weg via de accountverwijdering, via `verwijder_doel()` (alleen binnen de bedenktijd en zonder weekdoelen, koppelingen, punten of afspraken, dus zonder een straf die meegaat) of via de terugdraai in `neem_aandeel()`; dat zijn definer-functies en hun weigeringen staan daar. `ai_jobs.goal_id` en `points_ledger.goal_id` worden leeg in plaats van weg: de kostenregel en het grootboek blijven staan.",
    f2: "Geen orakel: elke tabel die een client hier schrijft, eist in zijn `with check` dat het doel van `auth.uid()` is, en RLS weigert vóór de foreign key afgaat (📏 nagespeeld op `goal_interviews` met een onbekend id: de fout is RLS, niet de foreign key).",
    sleutels: [
      "ai_jobs(goal_id) → goals(id) on delete set null on update no action",
      "breathers(goal_id) → goals(id) on delete cascade on update no action",
      "commitments(goal_id) → goals(id) on delete cascade on update no action",
      "deadline_requests(goal_id) → goals(id) on delete cascade on update no action",
      "doel_gevoeligheid(goal_id) → goals(id) on delete cascade on update no action",
      "goal_events(goal_id) → goals(id) on delete cascade on update no action",
      "goal_group_links(goal_id) → goals(id) on delete cascade on update no action",
      "goal_interviews(goal_id) → goals(id) on delete cascade on update no action",
      "goal_match_queue(goal_id) → goals(id) on delete cascade on update no action",
      "goal_risk(goal_id) → goals(id) on delete cascade on update no action",
      "goedkeuring_ontkoppelingen(goal_id) → goals(id) on delete cascade on update no action",
      "milestones(goal_id) → goals(id) on delete cascade on update no action",
      "points_ledger(goal_id) → goals(id) on delete set null on update no action",
      "team_goal_shares(goal_id) → goals(id) on delete cascade on update no action",
      "user_streaks(goal_id) → goals(id) on delete cascade on update no action",
      "week_pass_events(goal_id) → goals(id) on delete cascade on update no action",
      "weekly_goals(goal_id) → goals(id) on delete cascade on update no action",
      "weekly_plan_steps(goal_id) → goals(id) on delete cascade on update no action",
      "weekpas_vensters(goal_id) → goals(id) on delete cascade on update no action",
    ],
  },
  "group_members": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "De demping, de toestemming, de weggeklikte klassementsuitnodiging en de weekdelingen van een lid horen bij dat lidmaatschap. Een client verwijdert geen lidmaatschap (`group_members_delete` is `false`); verlaten gaat via een definer-functie.",
    f2: "Geen orakel: `groep_demping` en `klassement_uitnodiging_weg` eisen `user_id = auth.uid()` en lidmaatschap of beheer van de groep in hun `with check`. Wat de client zo kan peilen, is zijn eigen lidmaatschap.",
    sleutels: [
      "groep_demping(group_id, user_id) → group_members(group_id, user_id) on delete cascade on update no action",
      "groep_toestemming(group_id, user_id) → group_members(group_id, user_id) on delete cascade on update no action",
      "klassement_uitnodiging_weg(group_id, user_id) → group_members(group_id, user_id) on delete cascade on update no action",
      "week_delingen(group_id, user_id) → group_members(group_id, user_id) on delete cascade on update no action",
    ],
  },
  "groups": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Alles wat aan een groep hangt, gaat met de groep mee; wat van een persoon is en de groep alleen noemt (een dagzet, een afspraak met de groep als begunstigde, een todo-deling, het grootboek, een uitnodigingsgebeurtenis) wordt leeg in plaats van weg. Een client verwijdert geen groep (`groups_delete` is `false`); archiveren is een stand en geen delete.",
    f2: "Geen orakel: elke tabel die een client hier schrijft, eist in zijn `with check` lidmaatschap van de groep (`is_group_member()`), of dat hij de stichter is (`group_members_insert_founder`); RLS weigert vóór de foreign key afgaat.",
    sleutels: [
      "chain_links(group_id) → groups(id) on delete cascade on update no action",
      "chat_messages(group_id) → groups(id) on delete cascade on update no action",
      "commitments(beneficiary_group_id) → groups(id) on delete set null on update no action",
      "completion_applause(group_id) → groups(id) on delete cascade on update no action",
      "completion_approval_rules(group_id) → groups(id) on delete cascade on update no action",
      "completion_approvals(group_id) → groups(id) on delete cascade on update no action",
      "dagzet_voorkeur(group_id) → groups(id) on delete set null on update no action",
      "daily_moves(group_id) → groups(id) on delete set null on update no action",
      "deadline_requests(group_id) → groups(id) on delete cascade on update no action",
      "goal_group_links(group_id) → groups(id) on delete cascade on update no action",
      "goal_match_queue(group_id) → groups(id) on delete cascade on update no action",
      "groep_toestemming_events(group_id) → groups(id) on delete cascade on update no action",
      "groepsuitnodigingen(group_id) → groups(id) on delete cascade on update no action",
      "group_challenges(group_id) → groups(id) on delete cascade on update no action",
      "group_events(group_id) → groups(id) on delete cascade on update no action",
      "group_join_requests(group_id) → groups(id) on delete cascade on update no action",
      "group_members(group_id) → groups(id) on delete cascade on update no action",
      "invite_events(group_id) → groups(id) on delete set null on update no action",
      "invite_preview_limits(group_id) → groups(id) on delete cascade on update no action",
      "milestone_announcements(group_id) → groups(id) on delete cascade on update no action",
      "points_ledger(group_id) → groups(id) on delete set null on update no action",
      "porren(group_id) → groups(id) on delete cascade on update no action",
      "reports(group_id) → groups(id) on delete cascade on update no action",
      "season_recaps(group_id) → groups(id) on delete cascade on update no action",
      "team_goals(group_id) → groups(id) on delete cascade on update no action",
      "todo_items(shared_group_id) → groups(id) on delete set null on update no action",
      "todo_omschrijvingen(gedeeld_met) → groups(id) on delete set null on update no action",
      "week_reviews(group_id) → groups(id) on delete cascade on update no action",
    ],
  },
  "milestones": {
    clientVerwijdert: true,
    clientWijzigt: false,
    f1: "De eigenaar van een doel verwijdert zijn eigen mijlpaal (`milestones_write`); de aankondiging en de tips gaan mee, en een weekdoel, weekplanstap of teamgebeurtenis houdt zijn rij met een lege `milestone_id`. Sinds 0453 (QS8-1103) wijst een weekdoel of weekplanstap alleen naar een mijlpaal van zijn eigen doel, dus de wisser raakt alleen zijn eigen rijen; `set null (milestone_id)` laat `goal_id` staan. (Daarvóór kon het de rij van een ander zijn, security-review QS8-1101, L2.) Een getelde mijlpaal blijft staan (`getelde_mijlpaal_blijft`), dus de teambalk daalt niet.",
    f2: "Sinds 0453 (QS8-1103) dicht: `weekly_goals` en `weekly_plan_steps` wijzen met `(goal_id, milestone_id)` naar `milestones (goal_id, id)`. Een mijlpaal van een ander doel en een verzonnen id falen op dezelfde sleutel met dezelfde code en tekst (📏 `tests/rls/mijlpaal-zelfde-doel.test.ts`), en de policy bindt `goal_id` aan `auth.uid()`. Voor `milestone_announcements`, `milestone_tips` en `team_progress_events` schrijft geen client `milestone_id`.",
    sleutels: [
      "milestone_announcements(milestone_id) → milestones(id) on delete cascade on update no action",
      "milestone_tips(milestone_id) → milestones(id) on delete cascade on update no action",
      "team_progress_events(milestone_id) → milestones(id) on delete set null on update no action",
      "weekly_goals(goal_id, milestone_id) → milestones(goal_id, id) on delete set null on update no action (milestone_id)",
      "weekly_plan_steps(goal_id, milestone_id) → milestones(goal_id, id) on delete set null on update no action (milestone_id)",
    ],
  },
  "profiles": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Accountverwijdering: wat van een persoon is, gaat mee (wisrecht); waar hij alleen in genoemd wordt als handelende of beslissende partij (goedkeurder, beslisser, afzender, actor, begunstigde, stichter), of als bron van een kostenregel (`ai_jobs`) of een schakel van De Ketting, wordt de kolom leeg en blijft de rij van de ander staan. Een client verwijdert geen profiel; dat doet alleen de cascade vanaf `auth.users`.",
    f2: "Geen orakel: elke kolom die een client hier zelf invult, staat in de `with check` op `auth.uid()`, of op een groepsgenoot (`shares_group_with_user()` voor de begunstigde van een afspraak); RLS weigert vóór de foreign key afgaat. `user_blocks` schrijft een client niet rechtstreeks.",
    sleutels: [
      "ai_jobs(user_id) → profiles(id) on delete set null on update no action",
      "approval_withdrawals(approver_id) → profiles(id) on delete set null on update no action",
      "breathers(user_id) → profiles(id) on delete cascade on update no action",
      "chain_links(user_id) → profiles(id) on delete set null on update no action",
      "chat_messages(actor_id) → profiles(id) on delete set null on update no action",
      "chat_messages(sender_id) → profiles(id) on delete set null on update no action",
      "chat_messages(subject_id) → profiles(id) on delete set null on update no action",
      "commitment_events(actor_id) → profiles(id) on delete set null on update no action",
      "commitments(beneficiary_user_id) → profiles(id) on delete set null on update no action",
      "completion_applause(giver_id) → profiles(id) on delete cascade on update no action",
      "completion_applause(receiver_id) → profiles(id) on delete cascade on update no action",
      "completion_approvals(approver_id) → profiles(id) on delete set null on update no action",
      "completion_approvals(subject_id) → profiles(id) on delete cascade on update no action",
      "completions(user_id) → profiles(id) on delete cascade on update no action",
      "dagzet_voorkeur(user_id) → profiles(id) on delete cascade on update no action",
      "daily_moves(user_id) → profiles(id) on delete cascade on update no action",
      "deadline_requests(decided_by) → profiles(id) on delete set null on update no action",
      "deadline_requests(requester_id) → profiles(id) on delete cascade on update no action",
      "doel_deelbevestiging(user_id) → profiles(id) on delete cascade on update no action",
      "doel_gevoeligheid(user_id) → profiles(id) on delete cascade on update no action",
      "doel_strafvraag(user_id) → profiles(id) on delete cascade on update no action",
      "feedback(indiener_id) → profiles(id) on delete cascade on update no action",
      "gebruikersvoorkeuren(user_id) → profiles(id) on delete cascade on update no action",
      "goal_events(actor_id) → profiles(id) on delete cascade on update no action",
      "goal_events(approved_by_id) → profiles(id) on delete set null on update no action",
      "goal_match_queue(user_id) → profiles(id) on delete cascade on update no action",
      "goals(owner_id) → profiles(id) on delete cascade on update no action",
      "groep_toestemming_events(user_id) → profiles(id) on delete cascade on update no action",
      "groepsuitnodigingen(ontvanger_id) → profiles(id) on delete cascade on update no action",
      "groepsuitnodigingen(uitnodiger_id) → profiles(id) on delete cascade on update no action",
      "group_challenges(started_by) → profiles(id) on delete set null on update no action",
      "group_events(actor_id) → profiles(id) on delete set null on update no action",
      "group_events(subject_id) → profiles(id) on delete set null on update no action",
      "group_join_requests(decided_by) → profiles(id) on delete set null on update no action",
      "group_join_requests(user_id) → profiles(id) on delete cascade on update no action",
      "group_members(user_id) → profiles(id) on delete cascade on update no action",
      "groups(created_by) → profiles(id) on delete set null on update no action",
      "hero_appearances(user_id) → profiles(id) on delete cascade on update no action",
      "hero_profiles(user_id) → profiles(id) on delete cascade on update no action",
      "invite_events(user_id) → profiles(id) on delete cascade on update no action",
      "milestone_tips(user_id) → profiles(id) on delete cascade on update no action",
      "notifications_sent(user_id) → profiles(id) on delete cascade on update no action",
      "organisatie_aanmakers(user_id) → profiles(id) on delete cascade on update no action",
      "organization_members(user_id) → profiles(id) on delete cascade on update no action",
      "organization_role_events(actor_id) → profiles(id) on delete set null on update no action",
      "organization_role_events(subject_id) → profiles(id) on delete set null on update no action",
      "organizations(created_by) → profiles(id) on delete set null on update no action",
      "points_ledger(user_id) → profiles(id) on delete cascade on update no action",
      "por_uit(user_id) → profiles(id) on delete cascade on update no action",
      "porren(gever_id) → profiles(id) on delete cascade on update no action",
      "porren(ontvanger_id) → profiles(id) on delete cascade on update no action",
      "proefplannen(user_id) → profiles(id) on delete cascade on update no action",
      "push_tokens(user_id) → profiles(id) on delete cascade on update no action",
      "reports(afgehandeld_door) → profiles(id) on delete set null on update no action",
      "reports(reporter_id) → profiles(id) on delete cascade on update no action",
      "reports(subject_id) → profiles(id) on delete cascade on update no action",
      "team_goal_shares(user_id) → profiles(id) on delete cascade on update no action",
      "team_goals(afronding_gevraagd_door) → profiles(id) on delete set null on update no action",
      "team_goals(afronding_goedgekeurd_door) → profiles(id) on delete set null on update no action",
      "team_goals(created_by) → profiles(id) on delete set null on update no action",
      "todo_fotos(user_id) → profiles(id) on delete cascade on update no action",
      "todo_items(user_id) → profiles(id) on delete cascade on update no action",
      "user_blocks(blocked_id) → profiles(id) on delete cascade on update no action",
      "user_blocks(blocker_id) → profiles(id) on delete cascade on update no action",
      "user_streaks(user_id) → profiles(id) on delete cascade on update no action",
      "week_pass_events(user_id) → profiles(id) on delete cascade on update no action",
      "week_review_replies(author_id) → profiles(id) on delete cascade on update no action",
      "week_reviews(user_id) → profiles(id) on delete cascade on update no action",
      "weekpas_vensters(user_id) → profiles(id) on delete cascade on update no action",
      "xp_grootboek(user_id) → profiles(id) on delete cascade on update no action",
    ],
  },
  "team_goals": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "De aandelen en de teamgebeurtenissen horen bij één teamdoel. Een client verwijdert geen teamdoel (`team_goals_delete` is `false`).",
    f2: "Geen clientpad: `team_goal_shares` en `team_progress_events` schrijft alleen een definer-functie.",
    sleutels: [
      "team_goal_shares(team_goal_id) → team_goals(id) on delete cascade on update no action",
      "team_progress_events(team_goal_id) → team_goals(id) on delete cascade on update no action",
    ],
  },
  "todo_fotos": {
    clientVerwijdert: true,
    clientWijzigt: false,
    f1: "Wie zijn eigen foto wist (`todo_fotos_delete`), maakt alleen de kolom `foto_id` van zijn eigen detailrij leeg (`set null (foto_id)`); de samengestelde sleutel met `user_id` laat geen foto van een ander toe.",
    f2: "Geen orakel: de sleutel is `(user_id, foto_id)` en `todo_details` eist `user_id = auth.uid()`; de client kan alleen naar zijn eigen foto's vragen.",
    sleutels: [
      "todo_details(foto_id, user_id) → todo_fotos(id, user_id) on delete set null on update no action (foto_id)",
    ],
  },
  "todo_items": {
    clientVerwijdert: true,
    clientWijzigt: false,
    f1: "Wie zijn eigen todo wist (`todo_items_delete`), wist de details en de omschrijving van diezelfde todo; de samengestelde sleutel met `user_id` laat niets van een ander toe.",
    f2: "Geen orakel: de sleutel is `(todo_id, user_id)` en beide tabellen eisen `user_id = auth.uid()` en een eigen todo in hun `with check`.",
    sleutels: [
      "todo_details(todo_id, user_id) → todo_items(id, user_id) on delete cascade on update no action",
      "todo_omschrijvingen(todo_id, user_id) → todo_items(id, user_id) on delete cascade on update no action",
    ],
  },
  "week_reviews": {
    clientVerwijdert: true,
    clientWijzigt: false,
    f1: "Wie zijn eigen weekafsluiting wist, neemt de reacties van anderen eronder mee. Dat is een besluit (QS8-987, uitzondering drie van domeinregel 7): \"wat zat tegen\" kan over gezondheid gaan.",
    f2: "Geen orakel: `week_review_replies_insert` eist dat de weekafsluiting in een groep van de schrijver ligt; RLS weigert vóór de foreign key afgaat.",
    sleutels: [
      "week_review_replies(week_review_id) → week_reviews(id) on delete cascade on update no action",
    ],
  },
  "weekly_goals": {
    clientVerwijdert: false,
    clientWijzigt: false,
    f1: "Voltooiingen en dagafvinkingen gaan met het weekdoel mee; een dagzet en een weekplanstap houden hun rij met een lege `weekly_goal_id`. Een client heeft geen `DELETE`-recht op `weekly_goals`; `verwijder_weekdoel()` wist alleen een open weekdoel zonder voltooiing, dus er gaat geen voltooiing mee.",
    f2: "Geen orakel: `completions`, `daily_moves` en `day_checkins` eisen in hun `with check` dat het weekdoel bij een eigen doel hoort; `weekly_plan_steps.weekly_goal_id` schrijft een client niet.",
    sleutels: [
      "completions(weekly_goal_id) → weekly_goals(id) on delete cascade on update no action",
      "daily_moves(weekly_goal_id) → weekly_goals(id) on delete set null on update no action",
      "day_checkins(weekly_goal_id) → weekly_goals(id) on delete cascade on update no action",
      "weekly_plan_steps(weekly_goal_id) → weekly_goals(id) on delete set null on update no action",
    ],
  },
});

/** De eerste oid van een object dat niet uit `initdb` komt (`FirstNormalObjectId`). */
const EIGEN_OID = 16384;

/**
 * De enige eigenaar van een eigen object.
 *
 * ⚠️⚠️ **Ronde 3 van de review (F3).** Een tabel waarvan `authenticated` eigenaar is,
 *    leest elke ingelogde gebruiker helemaal, want de eigenaar omzeilt RLS; hetzelfde
 *    geldt voor een view of functie. Daar is geen superuser voor nodig: 📏 op productie
 *    (30-12-2026, alleen lezen) is `postgres` lid van `authenticated`, en elke relatie
 *    en routine in `public` is van `postgres`. Lokaal is alles van `postgres` (508
 *    relaties, 601 routines, 172 types, 4 schema's).
 */
const EIGENAAR = 'postgres';

/** De letters van `pg_constraint.confdeltype` en `confupdtype` die schrijven: cascade, set null, set default. */
const SCHRIJVENDE_ACTIE = "('c', 'n', 'd')";

/**
 * Elke foreign key die bij een delete of update van de ouder **schrijft**, als één sleutel.
 *
 * ⚠️⚠️ **Waarom alleen `c`, `n` en `d` (QS8-1101, F1).** Een `cascade`, `set null` of
 *    `set default` voert de schrijfactie uit als eigenaar van de tabel, en dus buiten RLS.
 *    `restrict` (`r`) en `no action` (`a`) schrijven niets: ze laten de schrijfactie op de
 *    ouder falen. 📏 Op 31-12-2026 (map tot en met 0455): 157 foreign keys, waarvan 151 met
 *    een schrijvende actie (110 `on delete cascade`, 40 `on delete set null`, één
 *    `on delete cascade on update cascade`) en vier `on delete restrict` naar
 *    `organizations`, die hier dus niet staan. Productie gaf hetzelfde getal (151).
 *
 * ⚠️ **De sleutel is de vorm en niet de naam.** Een hernoemde constraint verandert niets
 *    aan wat hij doet; een andere kolom, een ander doel of een andere actie wel. Daarom
 *    staan tabel, kolommen, doel, doelkolommen, beide acties en de kolomlijst van
 *    `set null (…)` (`confdelsetcols`, Postgres 15) erin, en de naam niet. Kolomnamen gaan
 *    door `quote_ident()`, zodat een naam met een komma of spatie geen sleutel vervalst.
 */
export const FK_MET_ACTIE = `
select format('%s(%s) → %s(%s) on delete %s on update %s%s',
         c.conrelid::regclass, (select string_agg(quote_ident(a.attname), ', ' order by k.o) from unnest(c.conkey) with ordinality as k(n, o)
                                 join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n),
         c.confrelid::regclass, (select string_agg(quote_ident(a.attname), ', ' order by k.o) from unnest(c.confkey) with ordinality as k(n, o)
                                 join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n),
         ${ACTIEWOORD('c.confdeltype')}, ${ACTIEWOORD('c.confupdtype')},
         coalesce(' (' || (select string_agg(quote_ident(a.attname), ', ' order by k.o) from unnest(c.confdelsetcols) with ordinality as k(n, o)
                            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n) || ')', '')) as sleutel,
       c.confrelid::regclass::text as doel
  from pg_constraint c
 where c.contype = 'f' and (c.confdeltype in ${SCHRIJVENDE_ACTIE} or c.confupdtype in ${SCHRIJVENDE_ACTIE})`;

/** Een actieletter als woord. Een onbekende letter blijft zichtbaar en valt dus nooit samen met een bekende. */
function ACTIEWOORD(kolom) {
  return `case ${kolom} when 'a' then 'no action' when 'r' then 'restrict' when 'c' then 'cascade' when 'n' then 'set null' when 'd' then 'set default' else 'onbekend:' || ${kolom}::text end`;
}

/**
 * Of een client (`authenticated` of `anon`) een rij van de ouder kan verwijderen, of de
 * doelkolom kan wijzigen: het recht, en óf RLS uit, óf een permissieve policy voor een
 * clientrol die niet letterlijk `false` is.
 *
 * ⚠️ **Dit is de aanname waar de reden van een groep op leunt (F1).** "Alleen een
 *    definer-functie wist een doel" is waar zolang geen client het kan; verandert dat, dan
 *    is de reden van de hele groep een andere, en dat moet rood zijn en niet stil. De
 *    toets faalt dicht: een policy met `1 = 0` telt als "kan wel", en dan is het register
 *    het niet eens en wordt het rood.
 */
function CLIENTRECHT(recht, policies) {
  // ⚠️⚠️ Security-review QS8-1101 (M2): een policy voor een rol waarvan `authenticated` lid is
  //    (`grant x to authenticated with inherit true`), geldt ook voor een client. Daarom op
  //    lidmaatschap en niet op de rol zelf, en met `MEMBER` in plaats van `USAGE`: een lid zonder
  //    `inherit` telt ook, en dat faalt dicht.
  const rol =
    "p.polpermissive and exists (select 1 from unnest(p.polroles) as r(oid) where r.oid = 0 " +
    "or pg_has_role('authenticated', r.oid, 'MEMBER') or pg_has_role('anon', r.oid, 'MEMBER'))";
  const geenFalse = "coalesce(pg_get_expr(coalesce(p.polqual, p.polwithcheck), p.polrelid), 'true') <> 'false'";
  const recht_ = recht === 'DELETE'
    ? `(has_table_privilege('authenticated', d.oid, 'DELETE') or has_table_privilege('anon', d.oid, 'DELETE'))`
    : 'true';
  return `(${recht_} and (not (select relrowsecurity from pg_class where oid = d.oid) or exists (${policies} and ${rol} and ${geenFalse})))`;
}

/**
 * De vraag aan de catalogus: één JSON-lijst, elk element `[soort, …]`.
 *
 * ⚠️⚠️ **JSON en geen tabs (security-review, K1).** Een naam mag een tab of een
 *    regeleinde bevatten. Met `soort<TAB>wat` en `-At` viel
 *    `"shares_group_with_user<TAB>uuid"()` samen met de sleutel van een bestaande
 *    definer, en met een regeleinde kon een naam een hele rij vervalsen. In JSON is
 *    een naam een tekst en niets anders.
 *
 * ⚠️ `search_path` staat op `pg_catalog` zodat `format_type()` een type uit een ander
 *    schema altijd met schema schrijft; `sleutelUitCatalogus()` haalt alleen `public.`
 *    en `pg_catalog.` eraf. Dat die twee niet samenvallen, bewaakt de soort
 *    `schaduwtype` (K2).
 *
 * ⚠️ **Op oid en niet op schemanaam (K3).** Postgres laat een superuser ook in
 *    `information_schema` een view maken, en een view die aan een extensie hangt, is
 *    nog steeds een view. Alles vanaf `FirstNormalObjectId` telt.
 *
 * ⚠️⚠️ **Ronde 2 van de review (R1, R2, R4).** Een rule telt op de oid van de **rule**
 *    en niet van de tabel, want een rule op een tabel uit `initdb` draait net zo goed
 *    als eigenaar. En `_RETURN` is alleen vrij als hij de vorm van een view heeft
 *    (`ev_type = '1'` op een view): een superuser kan een rule op een tabel in de
 *    catalogus tot `_RETURN` hernoemen, en dan gaat hij nog steeds af. Overerving en
 *    partities (`pg_inherits`) zijn rood: wie de ouder leest, krijgt de rijen van het
 *    kind onder de policies van de ouder. 📏 Vandaag nul, lokaal en op productie.
 *    Een `schaduwtype` vergelijkt ook met de getoonde naam (`integer` voor `int4`).
 *
 * ⚠️ Postgres bewaart `security_invoker` zoals hij geschreven is (`on`, `1`, `yes`,
 *    `t`; alleen `TRUE` wordt `true`). 📏 Nagemeten op Postgres 16. Een spelling buiten
 *    de lijst hieronder telt dus als "leest als eigenaar": dat faalt dicht.
 */
export const VRAAG = `
select coalesce(json_agg(r), '[]'::json) from (
select json_build_array('definer', n.nspname, p.proname,
         coalesce((select json_agg(format_type(t, null) order by o)
                     from unnest(p.proargtypes) with ordinality as u(t, o)), '[]'::json)) as r
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where p.prosecdef
union all
select json_build_array('aggregaat', a.aggfnoid::regprocedure::text || ' gebruikt ' || s.oid::regprocedure::text)
  from pg_aggregate a
 cross join lateral unnest(array[a.aggtransfn, a.aggfinalfn, a.aggcombinefn, a.aggserialfn,
                                 a.aggdeserialfn, a.aggmtransfn, a.aggminvtransfn, a.aggmfinalfn]) as x(f)
  join pg_proc s on s.oid = x.f
 where s.prosecdef
union all
select json_build_array('extensie', e.extname || ' staat zelf in public')
  from pg_extension e where e.extnamespace = 'public'::regnamespace
union all
select json_build_array('extensie', e.extname || ': ' || i.type || ' ' || i.identity)
  from pg_depend d
  join pg_extension e on e.oid = d.refobjid
 cross join lateral pg_identify_object(d.classid, d.objid, d.objsubid) as i
 where d.deptype = 'e' and d.refclassid = 'pg_extension'::regclass and i.schema = 'public'
union all
select json_build_array('view', n.nspname || '.' || c.relname, md5(pg_get_viewdef(c.oid)))
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('v', 'm') and c.oid >= ${EIGEN_OID}
   and not (c.relkind = 'v' and coalesce(c.reloptions, '{}') && array['security_invoker=true', 'security_invoker=on', 'security_invoker=1', 'security_invoker=yes'])
union all
select json_build_array('rule', r.rulename || ' op ' || c.oid::regclass::text)
  from pg_rewrite r join pg_class c on c.oid = r.ev_class
 where r.oid >= ${EIGEN_OID}
   and not (r.rulename = '_RETURN' and r.ev_type = '1' and c.relkind in ('v', 'm'))
union all
select json_build_array('schaduwtype', t.oid::regtype::text)
  from pg_type t
 where t.oid >= ${EIGEN_OID}
   and exists (select 1 from pg_type s
                where s.typnamespace = 'pg_catalog'::regnamespace
                  and (s.typname = t.typname or format_type(s.oid, null) = t.typname))
union all
select json_build_array('eigenaar', o.soort || ' ' || o.naam || ' is van ' || o.eigenaar)
  from (select 'relatie' as soort, c.oid::regclass::text as naam, pg_get_userbyid(c.relowner) as eigenaar
          from pg_class c where c.oid >= ${EIGEN_OID}
        union all
        select 'routine', p.oid::regprocedure::text, pg_get_userbyid(p.proowner)
          from pg_proc p where p.oid >= ${EIGEN_OID}
        union all
        select 'type', t.oid::regtype::text, pg_get_userbyid(t.typowner)
          from pg_type t where t.oid >= ${EIGEN_OID}
        union all
        select 'schema', n.nspname::text, pg_get_userbyid(n.nspowner)
          from pg_namespace n where n.oid >= ${EIGEN_OID}) as o
 where o.eigenaar <> '${EIGENAAR}'
union all
select json_build_array('overerving', i.inhrelid::regclass::text || ' erft van ' || i.inhparent::regclass::text)
  from pg_inherits i
 where i.inhrelid >= ${EIGEN_OID} or i.inhparent >= ${EIGEN_OID}
union all
select json_build_array('fk_actie', f.sleutel, f.doel) from (${FK_MET_ACTIE}) as f
union all
select json_build_array('fk_ouder', d.doel,
         ${CLIENTRECHT('DELETE', `select 1 from pg_policy p where p.polrelid = d.oid and p.polcmd in ('d', '*')`)},
         exists (select 1 from pg_constraint c
                   cross join unnest(c.confkey) as k(n)
                   join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n
                  where c.contype = 'f' and c.confrelid = d.oid and c.confupdtype in ('c', 'n', 'd')
                    and (has_column_privilege('authenticated', d.oid, a.attname, 'UPDATE') or has_column_privilege('anon', d.oid, a.attname, 'UPDATE'))
                    and ${CLIENTRECHT('UPDATE', `select 1 from pg_policy p where p.polrelid = d.oid and p.polcmd in ('w', '*')`)}))
  from (select distinct f.confrelid as oid, f.confrelid::regclass::text as doel
          from pg_constraint f
         where f.contype = 'f' and (f.confdeltype in ('c', 'n', 'd') or f.confupdtype in ('c', 'n', 'd'))) as d
) as bevinding
`;

/**
 * Een type zoals `format_type()` het met `search_path = pg_catalog` schrijft, in de
 * spelling van `definerkeuze`: zonder `public.`, en zonder `pg_catalog.`.
 */
function typeUitCatalogus(type) {
  return type.trim().replace(/^(public|pg_catalog)\./, '').replace(/"/g, '');
}

/** De sleutel van één `definer`-rij, in de vorm van `sleutel()` in `definerkeuze`. */
export function sleutelUitCatalogus(schema, naam, typen) {
  const voor = schema === 'public' ? '' : `${schema}.`;
  return `${voor}${naam}(${typen.map(typeUitCatalogus).join(', ')})`;
}

const SOORTEN = ['definer', 'aggregaat', 'extensie', 'view', 'rule', 'schaduwtype', 'overerving', 'eigenaar', 'fk_actie', 'fk_ouder'];

/**
 * @typedef {{definer: string[], aggregaat: string[], extensie: string[],
 *   view: {naam: string, definitie: string}[], rule: string[], schaduwtype: string[], overerving: string[], eigenaar: string[],
 *   fk_actie: {sleutel: string, doel: string}[], fk_ouder: {doel: string, verwijdert: boolean, wijzigt: boolean}[]}} Catalogus
 */

/**
 * De JSON-uitvoer van `VRAAG` als lijsten per soort.
 *
 * ⚠️ Een onbekende soort is een fout en wordt niet overgeslagen: dan is de vraag
 *    veranderd zonder dat deze lezer meekwam.
 *
 * @returns {Catalogus}
 */
export function ontleed(uitvoer) {
  /** @type {Catalogus} */
  const uit = { definer: [], aggregaat: [], extensie: [], view: [], rule: [], schaduwtype: [], overerving: [], eigenaar: [], fk_actie: [], fk_ouder: [] };
  for (const rij of JSON.parse(String(uitvoer).trim() || '[]')) {
    const [soort, ...rest] = rij;
    if (!SOORTEN.includes(soort)) throw new Error(`onbekende soort in de catalogusuitvoer: ${JSON.stringify(rij)}`);
    if (soort === 'definer') uit.definer.push(sleutelUitCatalogus(rest[0], rest[1], rest[2]));
    else if (soort === 'view') uit.view.push({ naam: rest[0], definitie: rest[1] });
    else if (soort === 'fk_actie') uit.fk_actie.push({ sleutel: kort(rest[0]), doel: kort(rest[1]) });
    else if (soort === 'fk_ouder') uit.fk_ouder.push({ doel: kort(rest[0]), verwijdert: rest[1] === true, wijzigt: rest[2] === true });
    else uit[soort].push(rest[0]);
  }
  return uit;
}

/**
 * Een sleutel of doel zonder het schema `public`, zoals het register hem schrijft.
 *
 * ⚠️ Alleen aan het begin en direct na de pijl: daar staat met `search_path = pg_catalog`
 *    het schema van een tabel. Een tabel in een ander schema houdt het zijne, en een naam
 *    die zelf `public.` bevat, staat tussen aanhalingstekens en valt dus nergens mee samen.
 */
export function kort(tekst) {
  return String(tekst).replace(/^public\./, '').replace(/ → public\./, ' → ');
}

/** De definer-sleutels van een afgespeeld tekstbeeld. */
export function definersVan(beeld) {
  return [...beeld].filter(([, f]) => f.definer).map(([k]) => k);
}

/** De sleutels die vaker dan één keer in de lijst staan. */
function dubbel(lijst) {
  const tel = new Map();
  for (const k of lijst) tel.set(k, (tel.get(k) ?? 0) + 1);
  return [...tel].filter(([, n]) => n > 1).map(([k]) => k).sort();
}

/**
 * Wat de catalogus heeft en de tekst niet, andersom, en wat dubbel staat.
 *
 * ⚠️ **Een multiset en geen verzameling (security-review, K1 en K2).** Valt een nieuwe
 *    definer met zijn sleutel samen met een bestaande, dan maakt een `Set` er één van
 *    en is het verschil leeg. Een sleutel die twee keer voorkomt, is daarom rood.
 */
function verschil(catalogus, verwacht) {
  const zijn = new Set(catalogus);
  const horen = new Set(verwacht);
  return {
    teveel: [...zijn].filter((k) => !horen.has(k)).sort(),
    weg: [...horen].filter((k) => !zijn.has(k)).sort(),
    dubbel: [...dubbel(catalogus), ...dubbel(verwacht)],
  };
}

/** De meldingen over de views: niet in het register, veranderd, of in het register en weg. */
function viewMeldingen(views, register) {
  const zijn = new Set(views.map((v) => v.naam));
  const uit = [];
  for (const { naam, definitie } of [...views].sort((a, b) => a.naam.localeCompare(b.naam))) {
    const rij = register[naam];
    if (rij === undefined) uit.push(`view \`${naam}\` leest als zijn eigenaar (geen security_invoker) en staat niet in VIEWS_ALS_EIGENAAR`);
    else if (rij.definitie !== definitie) uit.push(`view \`${naam}\` leest als eigenaar en zijn definitie is veranderd (nu ${definitie}) — laat hem nakijken en zet de nieuwe in VIEWS_ALS_EIGENAAR`);
  }
  for (const naam of Object.keys(register).filter((v) => !zijn.has(v)).sort()) {
    uit.push(`VIEWS_ALS_EIGENAAR noemt \`${naam}\`, maar die leest niet (meer) als eigenaar — haal de rij weg`);
  }
  return uit;
}

/**
 * De meldingen over de foreign keys met een actie (QS8-1101): niet in het register, in de
 * verkeerde groep, dubbel, in het register en weg, of een groep waarvan de aanname over de
 * ouder niet meer klopt.
 *
 * ⚠️ **Elke grendel een eigen melding, zodat een ijking kan zien wélke er omvalt.**
 *
 * @param {Catalogus['fk_actie']} fks
 * @param {Catalogus['fk_ouder']} ouders
 * @param {typeof FK_ACTIES} register
 */
export function fkMeldingen(fks, ouders, register) {
  const uit = [];
  /** @type {Map<string, string>} */
  const groepVan = new Map();
  for (const [groep, rij] of Object.entries(register)) {
    if (rij.sleutels.length === 0) uit.push(`FK_ACTIES: de groep \`${groep}\` heeft geen sleutels — haal hem weg`);
    if (String(rij.f1 ?? '').trim() === '' || String(rij.f2 ?? '').trim() === '') uit.push(`FK_ACTIES: de groep \`${groep}\` heeft geen reden voor F1 of F2`);
    for (const k of rij.sleutels) {
      if (groepVan.has(k)) uit.push(`FK_ACTIES noemt \`${k}\` meer dan eens`);
      groepVan.set(k, groep);
    }
  }
  for (const k of dubbel(fks.map((f) => f.sleutel))) uit.push(`foreign key \`${k}\` staat meer dan eens in de catalogus: dan telt het register er één`);
  const zijn = new Set();
  for (const { sleutel, doel } of [...fks].sort((a, b) => a.sleutel.localeCompare(b.sleutel))) {
    zijn.add(sleutel);
    const groep = groepVan.get(sleutel);
    if (groep === undefined) uit.push(`foreign key \`${sleutel}\` schrijft buiten RLS en staat niet in FK_ACTIES — zet hem in de groep \`${doel}\`, met een reden voor F1 en F2`);
    else if (groep !== doel) uit.push(`foreign key \`${sleutel}\` staat in FK_ACTIES onder \`${groep}\`, maar zijn ouder is \`${doel}\``);
  }
  for (const k of [...groepVan.keys()].filter((k) => !zijn.has(k)).sort()) {
    uit.push(`FK_ACTIES noemt \`${k}\`, maar die foreign key bestaat niet (meer) met deze actie — haal de rij weg of zet de nieuwe vorm erin`);
  }
  for (const { doel, verwijdert, wijzigt } of [...ouders].sort((a, b) => a.doel.localeCompare(b.doel))) {
    const rij = register[doel];
    if (rij === undefined) continue;
    if (rij.clientVerwijdert !== verwijdert) uit.push(`FK_ACTIES \`${doel}\`: het register zegt dat een client ${rij.clientVerwijdert ? 'wel' : 'geen'} rij kan verwijderen, de catalogus zegt ${verwijdert ? 'wel' : 'niet'} — de reden voor F1 leunt daarop, herschrijf hem`);
    if (rij.clientWijzigt !== wijzigt) uit.push(`FK_ACTIES \`${doel}\`: het register zegt dat een client ${rij.clientWijzigt ? 'wel' : 'geen'} doelkolom van een \`on update\`-actie kan wijzigen, de catalogus zegt ${wijzigt ? 'wel' : 'niet'} — herschrijf de reden voor F1`);
  }
  return uit;
}

/**
 * Het oordeel: elke afwijking als één melding. Leeg is groen.
 *
 * @param {Catalogus} catalogus
 * @param {{tekst: string[], steiger: string[], views?: typeof VIEWS_ALS_EIGENAAR, fkRegister?: typeof FK_ACTIES}} verwacht
 */
export function vergelijk(catalogus, { tekst, steiger, views = VIEWS_ALS_EIGENAAR, fkRegister = FK_ACTIES }) {
  const { teveel, weg, dubbel: twee } = verschil(catalogus.definer, [...tekst, ...steiger]);
  return [
    ...teveel.map((k) => `\`${k}\` is SECURITY DEFINER in de database, maar de tekst van de migraties ziet dat niet`),
    ...weg.map((k) => `\`${k}\` is definer in het tekstbeeld, maar niet in de database — de lexer leest iets anders dan Postgres`),
    ...twee.map((k) => `\`${k}\` staat meer dan eens: twee routines met dezelfde sleutel, en dan telt de vergelijking er één`),
    ...catalogus.aggregaat.map((a) => `aggregaat ${a}, een SECURITY DEFINER-functie`),
    ...catalogus.extensie.map((e) => `extensie in public — ${e}`),
    ...catalogus.rule.map((r) => `rule ${r}: een rule voert zijn acties uit met de rechten van de eigenaar van de tabel`),
    ...catalogus.eigenaar.map((e) => `eigenaar: ${e} — de eigenaar omzeilt RLS; alles hoort van ${EIGENAAR} te zijn`),
    ...catalogus.overerving.map((o) => `overerving ${o}: de ouder leest de rijen van het kind onder zijn eigen policies`),
    ...catalogus.schaduwtype.map((t) => `type ${t} heeft de naam van een ingebouwd type — dan vallen twee handtekeningen samen`),
    ...viewMeldingen(catalogus.view, views),
    ...fkMeldingen(catalogus.fk_actie, catalogus.fk_ouder, fkRegister),
  ];
}

/** Wat de uitvoer van de opbouw betekent: groen met een aantal, of rood met een reden. */
export function beoordeelOpbouw({ code, uitvoer }) {
  const treffer = KLAAR.exec(uitvoer);
  if (code === 0 && treffer !== null) return { stand: 'groen', aantal: Number(treffer[1]) };
  if (code === 0) return { stand: 'rood', reden: 'de opbouw gaf exitcode 0 maar geen slotregel' };
  return { stand: 'rood', reden: 'de opbouw viel om' };
}

/** Het tekstbeeld: de migratiemap en de steiger, met de lexer van `definerkeuze`. */
export function tekstbeeld() {
  const tekst = definersVan(speelAf(migratiesUitDeMap()).beeld);
  const steiger = definersVan(speelAf([{ bestand: '0000_supabase_shim.sql', bron: readFileSync(STEIGER, 'utf8') }], '\uffff').beeld);
  return { tekst, steiger };
}

/** Een commando met opgevangen uitvoer: `{ code, uitvoer }`. */
function draai(commando, args, env) {
  try {
    return { code: 0, uitvoer: execFileSync(commando, args, { cwd: WORTEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env, maxBuffer: 64 * 1024 * 1024 }) };
  } catch (fout) {
    return { code: typeof fout?.status === 'number' ? fout.status : 1, uitvoer: `${fout?.stdout ?? ''}${fout?.stderr ?? ''}` };
  }
}

const LEEST = 'Deze controle speelt de migraties af op een lege database en leest daarna `pg_proc`,\n`pg_aggregate`, `pg_depend`, `pg_class`, `pg_rewrite`, `pg_type`, `pg_inherits`, `pg_constraint`, `pg_policy` en `pg_namespace`. Zonder server kan dat niet.';

/** Bouwt de database op en leest de catalogus; `null` met een melding als dat niet lukt. */
function meet() {
  const probe = draai('psql', psqlArgumenten('select 1', { ...process.env, DB: 'postgres' }), process.env);
  if (probe.code !== 0) return { melding: verbindingsmelding({ naam: 'definercatalogus-controle', leest: LEEST, melding: probe.uitvoer }) };
  const opbouw = draai('bash', [OPBOUW], { ...process.env, DB: CATALOGUS_DB });
  const oordeel = beoordeelOpbouw(opbouw);
  if (oordeel.stand !== 'groen') {
    const staart = opbouw.uitvoer.split('\n').filter((r) => r.trim() !== '').slice(-20).join('\n');
    return { melding: `✗ definercatalogus-controle: ${oordeel.reden}.\n\nDe opbouw zei, laatste regels:\n${staart}` };
  }
  const env = { ...process.env, DB: CATALOGUS_DB, PGOPTIONS: '-c search_path=pg_catalog' };
  const vraag = draai('psql', psqlArgumenten(VRAAG, env), env);
  if (vraag.code !== 0) return { melding: `✗ definercatalogus-controle: de vraag aan de catalogus viel om.\n\n${vraag.uitvoer}` };
  return { catalogus: ontleed(vraag.uitvoer), aantal: oordeel.aantal };
}

function hoofd() {
  const meting = meet();
  if (meting.catalogus === undefined) {
    console.error(meting.melding);
    return 1;
  }
  const verwacht = tekstbeeld();
  const meldingen = vergelijk(meting.catalogus, verwacht);
  for (const m of meldingen) console.error(`✗ ${m}`);
  if (meldingen.length > 0) {
    console.error('\nWat de database na het afspelen definer heeft of als eigenaar laat lezen, hoort de tekst van de');
    console.error('migraties te zeggen, met een `-- definer: <reden>` erboven. Zie definerkeuze:controle.');
    return 1;
  }
  console.log(
    `definercatalogus-controle: ${meting.aantal} migraties afgespeeld; ${meting.catalogus.definer.length} definer-routines in de ` +
      `catalogus, elk één keer en precies het tekstbeeld (${verwacht.tekst.length}) plus de steiger (${verwacht.steiger.length}); ` +
      `geen aggregaat op een definer, geen extensie in public, geen rule, geen schaduwtype, geen overerving, alles van postgres; ${meting.catalogus.view.length} views als eigenaar, alle in het register met hun definitie; ` +
      `${meting.catalogus.fk_actie.length} foreign keys met een schrijvende actie, elk in FK_ACTIES onder hun ouder (${meting.catalogus.fk_ouder.length}).`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = hoofd();
}
