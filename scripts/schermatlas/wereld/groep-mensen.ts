import { ID } from '../ids';
import type { Dataset, Rij } from '../nepserver';
import { groepschat } from './groep-mensen-chat';
import { NAMEN, VORIGE_WEKEN } from './kern';

/**
 * Het deel van de wereld van een actieve gebruiker voor de groeps- en mensenschermen — QS8-1043: het groepsoverzicht,
 * De Ketting, het klassement, de chat, de weekafsluiting, de teamdoelen, ontdekken en het profiel van een buddy.
 *
 * ⚠️ **Eén antwoord per RPC, voor elke groep.** De nagebootste server kijkt niet naar `p_group_id`; de antwoorden
 *    hieronder zijn die van Ochtendlopers (`ID.groep`, beschermd), de groep waarop de atlas de groepsschermen opent.
 *    Daarom staat er niets in wat alleen een open groep zou laten zien (domeinregel 7): geen `best_streak` en geen
 *    `last_cycle_start` van een ander, en geen enkel teken van een gemiste week.
 */

function lid(user: string, rol: string, joined: string, doel: Rij, streak: number, gesloten: boolean): Rij {
  const ik = user === ID.ik;
  return {
    user_id: user, display_name: NAMEN[user], avatar_url: null, role: rol, member_status: 'active', joined_at: joined,
    ...doel, current_streak: streak,
    // ⚠️ `zichtbare_reeksen_van_groep()`: in een beschermde groep alleen je eigen beste reeks en laatste week.
    best_streak: ik ? 6 : null, last_cycle_start: ik ? VORIGE_WEKEN[0] : null,
    closed_this_period: gesloten, total_members: 3,
  };
}

const doelVan = (id: string, titel: string, datum: string, totaal: number, klaar: number): Rij =>
  ({ goal_id: id, goal_title: titel, goal_target_date: datum, milestones_total: totaal, milestones_done: klaar });

const DOEL_DAAN = 'dddddddd-dddd-4ddd-8ddd-000000000001';
const DOEL_NOOR = 'dddddddd-dddd-4ddd-8ddd-000000000002';

/** `group_overview()` (0327): Noor heeft deze periode nog niet afgesloten, en binnen de lopende periode is dat "nog niet". */
const overzicht = (): Rij[] => [
  lid(ID.ik, 'admin', '2026-10-04T18:00:00Z', doelVan(ID.doel, 'Halve marathon lopen in april', '2027-04-18', 4, 2), 3, true),
  lid(ID.buddy, 'member', '2026-10-05T07:12:00Z', doelVan(DOEL_DAAN, 'Elke week 20 km fietsen', '2027-03-31', 3, 1), 5, true),
  lid(ID.buddy2, 'member', '2026-10-06T20:40:00Z', doelVan(DOEL_NOOR, 'Minder schermtijd', '2027-01-31', 2, 1), 2, false),
];

const klassement = (): Rij[] => [
  { user_id: ID.buddy, display_name: 'Daan', punten: 17, positie: 1, total_members: 3 },
  { user_id: ID.ik, display_name: 'Sanne', punten: 14, positie: 2, total_members: 3 },
  { user_id: ID.buddy2, display_name: 'Noor', punten: 9, positie: 3, total_members: 3 },
];

const helden = (): Rij[] => [
  { user_id: ID.ik, display_name: 'Sanne', hero_key: 'strix', trigger: 'mijlpaal', totaal: 3 },
  { user_id: ID.buddy, display_name: 'Daan', hero_key: 'forge', trigger: 'vastlopen', totaal: 3 },
  { user_id: ID.buddy2, display_name: 'Noor', hero_key: 'lucerna', trigger: 'stilte', totaal: 3 },
];

/** `mijn_klassementen()` (0358): alleen groepen met het klassement aan, nooit de teamgroep. */
function mijnKlassementen(): Rij[] {
  const leesclub = [
    { user_id: ID.buddy2, display_name: 'Noor', punten: 12, positie: 1 },
    { user_id: ID.ik, display_name: 'Sanne', punten: 7, positie: 2 },
    { user_id: ID.buddy3, display_name: 'Joris', punten: 5, positie: 3 },
  ];
  const ochtend = klassement().map((r) => ({ ...r, group_id: ID.groep, group_name: 'Ochtendlopers', cursor_at: '2026-10-04T18:00:00Z' }));
  const zuid = leesclub.map((r) => ({ ...r, group_id: ID.groep2, group_name: 'Leesclub Zuid', cursor_at: '2026-10-04T18:00:00Z', total_members: 3 }));
  return [...ochtend, ...zuid].map((r) => ({ ...r, total_groups: 2 }));
}

const rid = (n: number): string => `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, '0')}`;

/** `weekafsluiting()`: de drie vragen; vraag 2 is een van de drie routes waarlangs iemand zelf tegenslag deelt. */
const weekafsluiting = (): Rij[] => [
  { review_id: rid(1), user_id: ID.buddy, display_name: 'Daan', avatar_url: null, created_at: '2026-12-20T19:05:00Z', did_text: 'Vier ritten naar het werk, één in de stromende regen.', blocked_text: null, next_text: 'Zaterdag de lange rit naar Haarlem.' },
  { review_id: rid(2), user_id: ID.ik, display_name: 'Sanne', avatar_url: null, created_at: '2026-12-20T20:30:00Z', did_text: 'Intervaltraining en een duurloop van 14 km.', blocked_text: 'Mijn kuit speelde op na de intervallen.', next_text: 'Rustig opbouwen naar 16 km, met een extra rustdag.' },
];

const weekreacties = (): Rij[] => [
  { id: rid(11), week_review_id: rid(1), author_id: ID.ik, author_name: 'Sanne', author_avatar: null, body: 'Respect voor die regenrit!', created_at: '2026-12-20T20:32:00Z', total_replies: 3 },
  { id: rid(12), week_review_id: rid(2), author_id: ID.buddy2, author_name: 'Noor', author_avatar: null, body: 'Goed dat je naar je kuit luistert. Rek je wel genoeg?', created_at: '2026-12-21T07:20:00Z', total_replies: 3 },
  { id: rid(13), week_review_id: rid(2), author_id: ID.buddy, author_name: 'Daan', author_avatar: null, body: 'Foamroller doet wonderen.', created_at: '2026-12-21T08:02:00Z', total_replies: 3 },
];

const gid = (n: number): string => `ffffffff-ffff-4fff-8fff-${String(n).padStart(12, '0')}`;

const ontdek = (): Rij[] => [
  { group_id: gid(1), naam: 'Vroege vogels Utrecht', categorie: 'fitness', omschrijving: 'Voor half acht al gesport. Elke zondag kort terugblikken.', voertaal: 'nl', huddle_day: 0, leden: 5, totaal: 3 },
  { group_id: gid(2), naam: 'Schrijven op zondag', categorie: 'creativity', omschrijving: 'Elke week een verhaal of een hoofdstuk verder.', voertaal: 'nl', huddle_day: 0, leden: 3, totaal: 3 },
  { group_id: gid(3), naam: 'Calm mornings', categorie: 'mindfulness', omschrijving: 'Ten minutes of meditation before the day starts.', voertaal: 'en', huddle_day: 1, leden: 4, totaal: 3 },
];

const teamdoel = (id: string, titel: string, extra: Rij): Rij => ({
  id, group_id: ID.teamgroep, organization_id: ID.organisatie, title: titel, description: null, target_date: '2027-03-31', status: 'active',
  // Alleen de kolommen van de grant in 0319: `created_by` en de `afronding_*`-kolommen leest een client niet.
  created_at: '2026-11-10T09:00:00Z', ...extra,
});

const TEAMDOEL_WACHT = '88888888-8888-4888-8888-888888888889';

const teamdoelen = (): Rij[] => [
  teamdoel(ID.teamdoel, 'Klanttevredenheid naar een 8', { description: 'Elke week de open tickets onder de twintig houden.' }),
  teamdoel(TEAMDOEL_WACHT, 'Kennisbank op orde', { target_date: '2027-01-15' }),
];

/** Het profiel van Daan zoals een groepsgenoot het ziet (`profiel_van_lid()` en zijn twee lijsten). */
const profielDaan = (): Record<string, unknown> => ({
  profiel_van_lid: [{ id: ID.buddy, display_name: 'Daan', avatar_url: null, ben_ik: false }],
  profiel_doelen_van_lid: [
    { goal_id: DOEL_DAAN, titel: 'Elke week 20 km fietsen', categorie: 'fitness', mijlpalen_klaar: 1, mijlpalen_totaal: 3, voltooid: false },
    { goal_id: 'dddddddd-dddd-4ddd-8ddd-000000000003', titel: 'Een triathlon uitlopen', categorie: 'fitness', mijlpalen_klaar: 4, mijlpalen_totaal: 4, voltooid: true },
  ],
  profiel_groepen_van_lid: [{ group_id: ID.groep, naam: 'Ochtendlopers', icoon: 'run' }],
});

/** Noor vraagt haar groep om haar streefdatum te verschuiven (A7): een route die via haarzelf loopt. */
const uitstelverzoeken = (): Rij[] => [
  { id: rid(21), goal_id: DOEL_NOOR, group_id: ID.groep, requester_id: ID.buddy2, old_date: '2027-01-31', new_date: '2027-02-28', reason: 'De feestdagen gooien mijn avonden om. Ik wil in januari opnieuw beginnen.', status: 'open', created_at: '2026-12-22T21:15:00Z', decided_at: null, decided_by: null, decision_note: null },
];

/** `koppelbare_doelen()`: de eigen doelen die nog niet aan deze groep hangen, in de vorm van `goal_dashboard`. */
const koppelbaar = (): Rij[] => [
  { id: ID.doel3, owner_id: ID.ik, title: 'Elke dag tien minuten mediteren', description: null, category: 'mindfulness', ritme: 'daily', status: 'active', target_date: '2027-02-28', created_at: '2026-10-05T19:00:00Z', updated_at: '2026-12-23T07:45:00Z', milestones_done: 0, milestones_total: 0, weekly_approved: 1, weekly_total: 1 },
];

export function deel(): Dataset {
  return {
    tabellen: { team_goals: teamdoelen(), deadline_requests: uitstelverzoeken() },
    rpc: {
      group_overview: overzicht(),
      ketting_stand: { schakels: 2, in_aanmerking: 3, voltallig: false },
      groep_teller: { weken: 41, mijlpalen: 9 },
      groep_klassement: klassement(),
      groep_helden: helden(),
      groepschat: groepschat(),
      weekafsluiting: weekafsluiting(),
      weekafsluiting_reacties: weekreacties(),
      mijn_klassementen: mijnKlassementen(),
      ontdek_groepen: ontdek(),
      lidmaatschapsverzoeken_over: 10,
      meldingen_over: 20,
      verzoekers_eerder_lid: [],
      koppelbare_doelen: koppelbaar(),
      teamdoelen_wachtend: [TEAMDOEL_WACHT],
      ...profielDaan(),
    },
  };
}
