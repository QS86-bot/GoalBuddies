import { ID } from '../ids';
import type { Rij } from '../nepserver';

import { doelen, VORIGE_WEKEN, WEEK, WEEK_ID } from './kern';

/**
 * Wat bij één doel hoort, voor `/doel/<id>` en de schermen eronder — QS8-1043. Zie `./vandaag-doelen.ts`.
 *
 * ⚠️ Alles hier is van Sanne zelf: risico, interview, afspraken en uitstelverzoeken zijn eigenaar-only (of, bij een
 *    afspraak, pas leesbaar voor de begunstigde als hij verschuldigd is). Niets hiervan gaat over een ander.
 */

const T = '2026-12-23T07:45:00Z';
const nr = (prefix: string, n: number): string => `${prefix}-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`;

/** `mijn_doelvelden`: de eigen kolommen van elk doel, die een groepsgenoot niet leest. */
export const doelvelden = (): Rij[] =>
  doelen().map((d) => ({ id: d.id, identity_statement: d.identity_statement, available_hours_per_week: d.available_hours_per_week, max_points: d.max_points }));

/** `goal_risk`: drie standen, elk met de onderbouwing die `herbereken_risico()` meeschrijft. */
export const risico = (): Rij[] => [
  { goal_id: ID.doel, status: 'on_track', computed_at: '2026-12-21T03:00:00Z', reason: { weken_over: 16, open_mijlpalen: 2, mijlpalen_af: 2, cycli_bekeken: 6, cycli_gehaald: 4, cycli_deels: 1, tempo: 0.33, benodigd_tempo: 0.13, vloeraandeel: 0.25 } },
  { goal_id: ID.doel2, status: 'at_risk', computed_at: '2026-12-21T03:00:00Z', reason: { weken_over: 27, open_mijlpalen: 1, mijlpalen_af: 1, cycli_bekeken: 3, cycli_gehaald: 1, cycli_deels: 0, tempo: 0.02, benodigd_tempo: 0.04, vloeraandeel: 0 } },
  { goal_id: ID.doel3, status: 'on_track', computed_at: '2026-12-21T03:00:00Z', reason: null },
];

/** `goal_interviews`: de antwoorden van het intakegesprek bij het eerste doel. */
export const interviews = (): Rij[] => [
  {
    id: nr('cccccccc', 1), goal_id: ID.doel, created_at: '2026-10-05T19:05:00Z',
    answers: {
      measurable: 'Ik loop op 18 april de halve marathon van Amsterdam uit, binnen twee uur.',
      identity: 'Ik ben iemand die loopt, ook als het regent.',
      deadline_reason: 'Mijn zus loopt hem ook, en dan kunnen we samen trainen.',
      hours_per_week: 3,
      already_done: 'Ik loop sinds de zomer twee keer per week 5 km.',
      stuck_before: 'In de winter stopte ik altijd zodra het donker werd voor het werk.',
    },
  },
];

const afspraak = (n: number, extra: Rij): Rij => ({
  id: nr('dddddddd', n), goal_id: ID.doel, image_url: null, beneficiary_group_id: null, beneficiary_user_id: null,
  confirmed_at: '2026-10-05T19:10:00Z', created_at: '2026-10-05T19:10:00Z', periode_start: null, periode_einde: null, tz: 'Europe/Amsterdam', ...extra,
});

/**
 * `commitments`: een beloning en een straf op het doel, en twee weekbeloftes. De straf staat op `set`: de
 * deadline is niet verstreken (domeinregel 11). De weekbelofte van vorige week is gehouden en dus `cancelled`.
 */
export const afspraken = (): Rij[] => [
  afspraak(1, { type: 'reward', body: 'Nieuwe hardloopschoenen als ik over de finish kom.', status: 'set' }),
  afspraak(2, { type: 'penalty', body: 'Ik trakteer de Ochtendlopers op appeltaart als ik hem niet loop.', status: 'set', beneficiary_group_id: ID.groep }),
  afspraak(3, { type: 'penalty', body: 'Zondag de afwas voor het hele huis.', status: 'cancelled', periode_start: VORIGE_WEKEN[0], periode_einde: '2026-12-20', created_at: '2026-12-14T07:00:00Z', confirmed_at: '2026-12-14T07:00:00Z' }),
  afspraak(4, { type: 'penalty', body: 'Een week geen koffie op het werk.', status: 'set', periode_start: WEEK, periode_einde: '2026-12-27', created_at: '2026-12-21T07:00:00Z', confirmed_at: '2026-12-21T07:00:00Z' }),
];

/** `deadline_requests`: één eerder verzoek, goedgekeurd door Daan. Er staat er geen open. */
export const uitstelverzoeken = (): Rij[] => [
  {
    id: nr('eeeeeeee', 1), goal_id: ID.doel, group_id: ID.groep, requester_id: ID.ik, old_date: '2027-03-28', new_date: '2027-04-18',
    reason: 'De halve marathon van april past beter dan die van maart.', status: 'approved', created_at: '2026-11-02T20:00:00Z',
    decided_at: '2026-11-03T07:15:00Z', decided_by: ID.buddy, decision_note: 'Goed plan, dan trainen we samen door.',
  },
];

const stap = (n: number, titel: string, cyclus: string | null, week: string | null): Rij => ({
  id: nr('ffffffff', n), goal_id: ID.doel, title: titel, order_index: n, activated_cycle: cyclus, weekly_goal_id: week, ai_generated: n > 1,
  ceiling_text: 'Drie keer lopen', floor_text: 'Twee keer lopen', milestone_id: null, created_at: '2026-10-05T19:20:00Z',
});

/** `weekly_plan_steps`: het weekplan van het eerste doel, met de stap van deze week al geactiveerd. */
export const planstappen = (): Rij[] => [
  stap(1, 'Drie keer lopen, één lange duurloop', WEEK, WEEK_ID.wacht),
  stap(2, 'Duurloop van 18 km', null, null),
  stap(3, 'Tempoloop van 10 km op wedstrijdtempo', null, null),
  stap(4, 'Afbouwweek: twee korte rondjes', null, null),
];

export { T };
