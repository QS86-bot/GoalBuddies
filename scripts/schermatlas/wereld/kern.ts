import { ID } from '../ids';
import type { Dataset, Rij } from '../nepserver';
import { profielVan } from '../profiel';

/**
 * De kern van de wereld van een actieve gebruiker — QS8-1043: mensen, groepen, doelen en weken.
 *
 * Sanne (de aangemelde gebruiker) zit in drie groepen: Ochtendlopers (beschermd, met Daan en Noor), Leesclub
 * Zuid (open) en een teamgroep van haar organisatie. Ze heeft drie doelen; het eerste (`ID.doel`) heeft weken in
 * elke stand. De klok staat op woensdag 23-12-2026 (`NU` in `../afdrukken.ts`); de week begint op maandag 21-12.
 *
 * ⚠️ De andere delen van de wereld (`./vandaag-doelen.ts`, `./groep-mensen.ts`, `./profiel-overig.ts`) vullen aan; een tabel die in twee delen staat, krijgt de
 *    rijen van beide (`voegSamen()` in `../wereld-actief.ts`).
 */

export const WEEK = '2026-12-21';
export const VORIGE_WEKEN = ['2026-12-14', '2026-12-07', '2026-11-30', '2026-11-23', '2026-11-16', '2026-11-09'];
const T = '2026-12-23T07:45:00Z';

export const NAMEN: Readonly<Record<string, string>> = { [ID.ik]: 'Sanne', [ID.buddy]: 'Daan', [ID.buddy2]: 'Noor', [ID.buddy3]: 'Joris' };

const profielen = (): Rij[] => Object.entries(NAMEN).map(([id, naam]) => ({ ...profielVan(id, naam), focus_areas: ['fitness'], what_breaks_it: [] }));

function groep(id: string, naam: string, extra: Rij): Rij {
  return {
    id, name: naam, icon: null, huddle_day: 0, tz: 'Europe/Amsterdam', status: 'active', created_at: '2026-10-04T18:00:00Z', created_by: ID.ik,
    zichtbaarheid: 'beschermd', organization_id: null, approval_quorum: null, approval_rule: 'any', automatisch: false, categorie: 'fitness',
    evidence_policy: 'optional', invite_code: 'ABCD2345', invite_revoked: false, klassement_aan: true, last_activity_at: T, omschrijving: null,
    ontdekbaar: false, season_cadence: 'quarterly', voertaal: 'nl', ...extra,
  };
}

const groepen = (): Rij[] => [
  groep(ID.groep, 'Ochtendlopers', { icon: 'run', omschrijving: 'Drie keer per week voor het werk de deur uit.' }),
  groep(ID.groep2, 'Leesclub Zuid', { icon: 'book-open-variant', zichtbaarheid: 'open', categorie: 'creativity', huddle_day: 6, created_by: ID.buddy2 }),
  groep(ID.teamgroep, 'Team Klantenservice', { icon: 'briefcase', organization_id: ID.organisatie, klassement_aan: false, categorie: 'productivity' }),
];

function lid(group: string, user: string, role = 'member'): Rij {
  return { group_id: group, user_id: user, role, status: 'active', joined_at: '2026-10-04T18:00:00Z' };
}

const leden = (): Rij[] => [
  lid(ID.groep, ID.ik, 'admin'), lid(ID.groep, ID.buddy), lid(ID.groep, ID.buddy2),
  lid(ID.groep2, ID.ik), lid(ID.groep2, ID.buddy2, 'admin'), lid(ID.groep2, ID.buddy3),
  lid(ID.teamgroep, ID.ik), lid(ID.teamgroep, ID.buddy3, 'admin'),
];

function doel(id: string, titel: string, extra: Rij): Rij {
  return {
    id, title: titel, owner_id: ID.ik, status: 'active', category: 'fitness', ritme: 'weekly', target_date: '2027-04-18', description: null,
    identity_statement: null, available_hours_per_week: 3, max_points: 40, created_at: '2026-10-05T19:00:00Z', updated_at: T,
    beoordelaar_weggehaald_op: null, losgekoppeld_op: null, ...extra,
  };
}

export const doelen = (): Rij[] => [
  doel(ID.doel, 'Halve marathon lopen in april', { description: 'De halve marathon van Amsterdam, onder de 2 uur.', identity_statement: 'Ik ben iemand die loopt, ook als het regent.' }),
  doel(ID.doel2, 'Spaans praten op B1-niveau', { category: 'productivity', ritme: 'times_per_week', target_date: '2027-06-30', max_points: 30 }),
  doel(ID.doel3, 'Elke dag tien minuten mediteren', { category: 'mindfulness', ritme: 'daily', target_date: '2027-02-28', max_points: 20 }),
];

/** Vloer en plafond per doel: een week Spaans heeft geen hardlooprondjes. */
const NIVEAUS: Readonly<Record<string, readonly [vloer: string, plafond: string]>> = {
  [ID.doel]: ['Twee rondjes van 5 km', 'Drie rondjes van 8 km'],
  [ID.doel2]: ['Twee lessen', 'Drie lessen en een gesprek'],
  [ID.doel3]: ['Vijf ochtenden', 'Zeven ochtenden'],
};

function week(id: string, goal: string, cyclus: string, status: string, titel: string): Rij {
  const [vloer, plafond] = NIVEAUS[goal]!;
  return {
    id, goal_id: goal, cycle_start_date: cyclus, status, title: titel, ai_generated: false, beoordeelbaar: true, ceiling_days: 3, floor_days: 2,
    ceiling_text: plafond, floor_text: vloer, created_at: `${cyclus}T06:00:00Z`, milestone_id: null,
    points_ceiling: 2, points_floor: 1, points_miss: -1, goals: { owner_id: ID.ik }, completions: [],
  };
}

/** Een week met de voltooiing ingebed, zoals `completions(achieved_level, superseded_by)` hem teruggeeft. */
const met = (rij: Rij, niveau: 'ceiling' | 'floor'): Rij => ({ ...rij, completions: [{ achieved_level: niveau, superseded_by: null }] });

const wid = (n: number): string => `99999999-9999-4999-8999-${String(n).padStart(12, '0')}`;

/** De weken: deze week in elke open stand, en vorige weken in elke afgesloten stand. */
export const weken = (): Rij[] => [
  met(week(wid(1), ID.doel, WEEK, 'pending', 'Drie keer lopen, één lange duurloop'), 'ceiling'),
  week(wid(2), ID.doel2, WEEK, 'todo', 'Twee lessen Duolingo en één gesprek'),
  met(week(wid(3), ID.doel3, WEEK, 'approved', 'Zeven ochtenden mediteren'), 'ceiling'),
  met(week(wid(4), ID.doel, VORIGE_WEKEN[0]!, 'approved', 'Intervaltraining en een duurloop van 14 km'), 'ceiling'),
  week(wid(5), ID.doel, VORIGE_WEKEN[1]!, 'missed', 'Drie keer lopen'),
  week(wid(6), ID.doel, VORIGE_WEKEN[2]!, 'excused', 'Drie keer lopen'),
  met(week(wid(7), ID.doel, VORIGE_WEKEN[3]!, 'approved', 'Duurloop van 12 km'), 'floor'),
  week(wid(8), ID.doel, VORIGE_WEKEN[4]!, 'carried', 'Heuveltraining'),
  met(week(wid(9), ID.doel2, VORIGE_WEKEN[0]!, 'approved', 'Drie lessen'), 'floor'),
  week(wid(10), ID.doel2, VORIGE_WEKEN[1]!, 'cancelled', 'Taalcafé'),
];

export const WEEK_ID = { wacht: wid(1), open: wid(2), gehaald: wid(3), vorigeGehaald: wid(4), gemist: wid(5) } as const;

function mijlpaal(n: number, goal: string, titel: string, status: string, klaar: string | null): Rij {
  return { id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`, goal_id: goal, title: titel, status, completed_at: klaar, order_index: n, description: null, target_date: null, ai_generated: false, created_at: '2026-10-05T19:00:00Z' };
}

const mijlpalen = (): Rij[] => [
  mijlpaal(1, ID.doel, '10 km zonder stoppen', 'done', '2026-11-08T09:00:00Z'),
  mijlpaal(2, ID.doel, '15 km duurloop', 'done', '2026-12-13T09:00:00Z'),
  mijlpaal(3, ID.doel, '18 km duurloop', 'todo', null),
  mijlpaal(4, ID.doel, 'Halve marathon onder 2 uur', 'todo', null),
  mijlpaal(5, ID.doel2, 'A2-examen gehaald', 'done', '2026-11-20T09:00:00Z'),
  mijlpaal(6, ID.doel2, 'Een kwartier gesprek zonder Engels', 'todo', null),
];

const dashboard = (): Rij[] =>
  doelen().map((d, i) => ({ ...d, milestones_done: [2, 1, 0][i], milestones_total: [4, 2, 0][i], weekly_approved: [3, 1, 1][i], weekly_total: [7, 3, 1][i] }));

const reeksen = (): Rij[] => [
  { user_id: ID.ik, goal_id: ID.doel, current_streak: 3, best_streak: 6, total_points: 14, last_cycle_start: VORIGE_WEKEN[0], updated_at: T },
  { user_id: ID.ik, goal_id: ID.doel2, current_streak: 2, best_streak: 4, total_points: 7, last_cycle_start: VORIGE_WEKEN[0], updated_at: T },
  { user_id: ID.ik, goal_id: ID.doel3, current_streak: 1, best_streak: 1, total_points: 2, last_cycle_start: WEEK, updated_at: T },
];

const beoordelingen = (): Rij[] => [
  { completion_id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001', weekly_goal_id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000011', group_id: ID.groep, owner_id: ID.buddy, owner_name: 'Daan', owner_avatar: null, goal_title: 'Elke week 20 km fietsen', weekly_title: 'Twee ritten naar het werk', achieved_level: 'ceiling', ceiling_text: 'Vier ritten', floor_text: 'Twee ritten', note: 'Ook de rit van donderdag, in de regen.', attachment_url: null, submitted_at: '2026-12-22T18:10:00Z', approvals_done: 0, approvals_required: 1, total_open: 2 },
  { completion_id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002', weekly_goal_id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000012', group_id: ID.groep, owner_id: ID.buddy2, owner_name: 'Noor', owner_avatar: null, goal_title: 'Minder schermtijd', weekly_title: 'Na tienen geen telefoon', achieved_level: 'floor', ceiling_text: 'Zeven avonden', floor_text: 'Vijf avonden', note: null, attachment_url: null, submitted_at: '2026-12-23T06:55:00Z', approvals_done: 0, approvals_required: 1, total_open: 2 },
];

const meldingen = (): Rij[] => [
  { id: 'cccccccc-cccc-4ccc-8ccc-000000000001', group_id: ID.groep, groepsnaam: 'Ochtendlopers', subject_id: ID.buddy3, onderwerp_naam: 'Joris', reden: 'spam', status: 'open', toelichting: 'Stuurt elke dag dezelfde link naar een webwinkel.', bericht_kopie: 'Kijk eens naar deze hardloopschoenen, nu met korting!', meldingen_over_onderwerp: 2, via_escalatie: false, created_at: '2026-12-22T20:14:00Z' },
];

export function kern(): Dataset {
  return {
    tabellen: {
      mijn_profiel: [profielVan(ID.ik, 'Sanne', { focus_areas: ['fitness', 'mindfulness'], reminder_time: '07:30:00', minutes_per_day: 30 })],
      profiles: profielen(),
      groups: groepen(),
      group_members: leden(),
      goals: doelen(),
      goal_dashboard: dashboard(),
      weekly_goals: weken(),
      milestones: mijlpalen(),
      user_streaks: reeksen(),
      goal_group_links: [
        { goal_id: ID.doel, group_id: ID.groep, linked_at: T, groups: { name: 'Ochtendlopers', zichtbaarheid: 'beschermd', organization_id: null } },
        { goal_id: ID.doel2, group_id: ID.groep2, linked_at: T, groups: { name: 'Leesclub Zuid', zichtbaarheid: 'open', organization_id: null } },
      ],
      badges: [{ user_id: ID.ik, badge: 'first_review', earned_at: '2026-10-11T19:00:00Z' }, { user_id: ID.ik, badge: 'first_milestone', earned_at: '2026-11-08T09:00:00Z' }, { user_id: ID.ik, badge: 'streak_4', earned_at: '2026-12-14T20:00:00Z' }],
      points_ledger: [{ delta: 2 }, { delta: 1 }],
      day_checkins: ['2026-12-21', '2026-12-22', '2026-12-23'].map((d, i) => ({ id: wid(100 + i), weekly_goal_id: WEEK_ID.gehaald, local_date: d, created_at: `${d}T06:30:00Z` })),
    },
    rpc: {
      openstaande_beoordelingen: beoordelingen(),
      // Sanne beheert Ochtendlopers en heeft één open melding. Alleen het scherm Meldingen krijgt hem; de teller
      // op elk ander scherm (`p_limit: 1`) blijft leeg, zodat die schermen een gewone gebruiker tonen en geen
      // beheerder met werk.
      openstaande_meldingen: (a: Rij) => (a['p_limit'] === 1 ? [] : meldingen()),
      weekpas_standen: [{ goal_id: ID.doel, voorraad: 1, maximum: 2, tot_volgende: 2, voltooide_cycli: 7, laatst_verbruikt: VORIGE_WEKEN[2] }],
    },
  };
}
