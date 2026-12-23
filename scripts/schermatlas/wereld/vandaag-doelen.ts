import { ID } from '../ids';
import type { Dataset, Rij } from '../nepserver';

import { VORIGE_WEKEN, WEEK, WEEK_ID } from './kern';
import { afspraken, doelvelden, interviews, planstappen, risico, uitstelverzoeken } from './vandaag-doelen-doel';

/**
 * Het deel van Vandaag, de doelen, beoordelen, de lijst, statistiek en prestaties — QS8-1043.
 *
 * Zie `./kern.ts` voor de mensen, groepen, doelen en weken. Wat hier bijkomt: de ingediende voltooiingen achter de
 * weken van de kern (plafond, vloer, wachtend), de Dagzet, een held, een getuigenis, het lijstje, adempauzes en
 * weekpassen voor de statistiek, en XP.
 *
 * ⚠️ Domeinregel 7: niets hier toont tegenslag van een ander. De getuigenis is een straf die Daan zelf vooraf
 *    heeft ingesteld en bevestigd (de benoemde uitzondering), en een gemiste week is alleen die van Sanne.
 */

const id = (prefix: string, n: number): string => `${prefix}-bbbb-4bbb-8bbb-${String(n).padStart(12, '0')}`;
const wid = (n: number): string => `99999999-9999-4999-8999-${String(n).padStart(12, '0')}`;

/** Extra weken naast die van de kern: een adempauze en een vloerweek bij het tweede doel. */
const extraWeken = (): Rij[] => [
  {
    id: wid(11), goal_id: ID.doel2, cycle_start_date: VORIGE_WEKEN[3], status: 'excused', title: 'Twee lessen', ai_generated: false, beoordeelbaar: true,
    ceiling_days: 3, floor_days: 2, ceiling_text: 'Drie lessen', floor_text: 'Eén les', created_at: `${VORIGE_WEKEN[3]}T06:00:00Z`, milestone_id: null,
    points_ceiling: 2, points_floor: 1, points_miss: -1, goals: { owner_id: ID.ik }, completions: [],
  },
];

function voltooiing(n: number, week: string, cyclus: string, niveau: 'floor' | 'ceiling', ingediend: string, notitie: string | null): Rij {
  return { id: id('c0c0c0c0', n), weekly_goal_id: week, cycle_start_date: cyclus, achieved_level: niveau, user_id: ID.ik, submitted_at: ingediend, note: notitie, attachment_url: null, superseded_by: null };
}

/** `completions`: achter elke gehaalde of wachtende week van de kern één ingediende voltooiing. */
const voltooiingen = (): Rij[] => [
  voltooiing(1, WEEK_ID.wacht, WEEK, 'ceiling', '2026-12-23T07:20:00Z', 'Vanochtend de lange duurloop gedaan, 16 km.'),
  voltooiing(2, WEEK_ID.gehaald, WEEK, 'ceiling', '2026-12-22T21:00:00Z', null),
  voltooiing(3, WEEK_ID.vorigeGehaald, VORIGE_WEKEN[0]!, 'ceiling', '2026-12-19T10:30:00Z', 'Intervallen op de baan, daarna 14 km.'),
  voltooiing(4, wid(7), VORIGE_WEKEN[3]!, 'floor', '2026-11-28T09:00:00Z', 'Alleen de duurloop, de rest liep ik niet.'),
  voltooiing(5, wid(9), VORIGE_WEKEN[0]!, 'floor', '2026-12-18T20:00:00Z', null),
];

/** `daily_moves`: de Dagzet van gisteren (gedeeld) en vandaag (privé). */
const dagzetten = (): Rij[] => [
  { id: id('d0d0d0d0', 1), user_id: ID.ik, local_date: '2026-12-23', body: 'Tien minuten ademhaling voor het ontbijt.', visibility: 'private', weekly_goal_id: WEEK_ID.gehaald, created_at: '2026-12-23T06:40:00Z' },
  { id: id('d0d0d0d0', 2), user_id: ID.ik, local_date: '2026-12-22', body: 'Rondje Vondelpark in het donker, toch gedaan.', visibility: 'group', weekly_goal_id: WEEK_ID.wacht, created_at: '2026-12-22T06:50:00Z' },
];

/** `todo_items`: het losse lijstje, drie open en twee afgevinkt; één taak is met de Ochtendlopers gedeeld. */
const lijst = (): Rij[] =>
  [
    ['Nieuwe hardloopsokken kopen', null],
    ['Inschrijving halve marathon betalen', null],
    ['Spaanse podcast voor in de trein zoeken', null],
    ['Loopschema in de agenda zetten', '2026-12-21T19:00:00Z'],
    ['Meditatie-app opzeggen', '2026-12-20T09:00:00Z'],
  ].map(([body, klaar], i) => ({
    id: id('e0e0e0e0', i + 1), user_id: ID.ik, body, done_at: klaar, order_index: i, visibility: i === 1 ? 'group' : 'private', shared_group_id: i === 1 ? ID.groep : null,
    created_at: '2026-12-19T18:00:00Z', updated_at: klaar ?? '2026-12-19T18:00:00Z',
  }));

/** `day_checkins`: afgevinkte dagen in eerdere weken, naast die van deze week in de kern. */
const dagafvinkingen = (): Rij[] =>
  (
    [
      [WEEK_ID.open, '2026-12-21'], [WEEK_ID.vorigeGehaald, '2026-12-14'], [WEEK_ID.vorigeGehaald, '2026-12-16'], [WEEK_ID.vorigeGehaald, '2026-12-19'],
      [wid(9), '2026-12-15'], [wid(9), '2026-12-17'], [wid(7), '2026-11-24'], [wid(7), '2026-11-28'], [wid(4), '2026-12-18'],
    ] as const
  ).map(([week, dag], i) => ({ id: id('d1d1d1d1', i + 1), weekly_goal_id: week, local_date: dag, created_at: `${dag}T06:30:00Z` }));

/** `breathers` en `week_pass_events`: één adempauze en de weekpassen van de afgelopen weken. */
const adempauzes = (): Rij[] => [
  { id: id('f0f0f0f0', 1), user_id: ID.ik, goal_id: ID.doel2, starts_cycle: VORIGE_WEKEN[3], ends_cycle: VORIGE_WEKEN[3], announced_at: '2026-11-22T20:00:00Z' },
];

const weekpassen = (): Rij[] => [
  { id: id('f1f1f1f1', 1), user_id: ID.ik, goal_id: ID.doel, cycle_start_date: VORIGE_WEKEN[2], event: 'spent', created_at: '2026-12-06T22:00:00Z' },
  { id: id('f1f1f1f1', 2), user_id: ID.ik, goal_id: ID.doel, cycle_start_date: VORIGE_WEKEN[3], event: 'earned', created_at: '2026-11-29T22:00:00Z' },
];

function rpcs(): Record<string, unknown> {
  return {
    getuigenissen: [
      { id: id('a0a0a0a0', 1), type: 'penalty', body: 'Daan trakteert de groep op oliebollen.', status: 'due', eigenaar_naam: 'Daan', confirmed_at: '2026-11-01T10:00:00Z', created_at: '2026-11-01T10:00:00Z' },
    ],
    open_weekpasvensters: [],
    open_adempauzeroutes: [],
    mijn_bevestigingsstanden: [{ weekly_goal_id: WEEK_ID.wacht, gedaan: 0, nodig: 1 }, { weekly_goal_id: WEEK_ID.gehaald, gedaan: 1, nodig: 1 }],
    mijn_xp: [{ totaal: 340, niveau: 4, drempel_huidig: 300, drempel_volgende: 450 }],
  };
}

export function deel(): Dataset {
  return {
    tabellen: {
      weekly_goals: extraWeken(),
      completions: voltooiingen(),
      daily_moves: dagzetten(),
      day_checkins: dagafvinkingen(),
      hero_appearances: [{ id: id('a1a1a1a1', 1), user_id: ID.ik, hero_key: 'meridian', trigger: 'tussendoor', shown_at: '2026-12-23T07:00:00Z' }],
      weekly_plan_steps: planstappen(),
      mijn_doelvelden: doelvelden(),
      goal_risk: risico(),
      goal_interviews: interviews(),
      commitments: afspraken(),
      deadline_requests: uitstelverzoeken(),
      todo_items: lijst(),
      breathers: adempauzes(),
      week_pass_events: weekpassen(),
    },
    rpc: rpcs(),
  };
}
