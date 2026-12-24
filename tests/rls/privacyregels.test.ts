import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { REGELS } from '../../src/modules/buddies/privacyregels';
import { addDays, groupPeriod, localDateIn, now, userCycle, type IsoDate, type TimeZone, type Weekday } from '../../src/shared/time';

import {
  adminDb,
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Elke regel onder "Je groep ziet" en "Je groep ziet nooit" klopt met wat de database laat zien — QS8-1066, K09.
 *
 * ⚠️ **De belofte is de zin op het scherm** (`privacy.ziet.*` en `privacy.nooit.*` in `src/shared/i18n/nl.ts`), niet een
 *    eigenschap van één policy. Daarom leest elke proef als de kijker, met een echt token, langs de RPC's die de app
 *    gebruikt en langs de tabellen zelf. Een "ziet" zonder rij is rood, een "ziet nooit" met een rij ook.
 *
 * ⚠️ **Geen nul zonder tegenproef.** Bij elke "0 rijen" staat ernaast wie dezelfde rij wél leest (de eigenaar, of een
 *    groep waar het mag). Anders is een mislukte opstelling net zo groen als een dichte deur.
 *
 * De opstelling: Anna is degene over wie het gaat, Bram kijkt. `g` is beschermd zonder ja van Anna, `j` is beschermd met
 * haar ja, `o` is open. Alle drie met Bram. Het open doel hangt alleen aan `o`: de open tak van `weekly_goals_select`
 * werkt per doel, en zou anders de proeven over `g` en `j` overstemmen. De teamgroep is apart.
 *
 * IJKING — per proef de mutatie die hem rood hoort te maken. **Niet uitgevoerd: geen stack in de sessie waarin dit
 * bestand geschreven is.** Wat hieronder staat is dus een verwachting en geen meting.
 *
 *   ziet.naam          `group_overview()` geeft `null` voor `display_name` of `avatar_url`
 *   ziet.doelen        `goals` uit de join van `group_overview()`, of de mijlpaaltellers op 0
 *   ziet.reeks         `zichtbare_reeksen_van_groep()` geeft geen rij aan een beschermde groep
 *   ziet.straf         `due` uit `commitment_zichtbaar_voor_groep()`
 *   ziet.gemist        de tak `deelt_open_groep_met_doel(goal_id)` uit `weekly_goals_select`
 *   ziet.deze_week     `groep_deze_week()` geeft niets; `groep_pauzes()` geeft niets
 *   ziet.xp            `groep_xp()` geeft niets
 *   ziet.klassement    `klassement_standen()` geeft niets bij `klassement_vanaf_ja`
 *   ziet.berichten     `chat_messages_select` of `week_reviews_select` op eigenaar-only
 *   nooit.gemist       `status in ('pending','approved')` uit `weekly_goals_select`; of `groep_deelleden()` zonder ja-toets
 *                      of een kolom `goal_id`/`cycle_start_date` erbij in `groep_pauzes()` (het geval met ja)
 *   nooit.punten       `points_ledger_select` open voor `shares_group_with_user`
 *   nooit.xp           `groep_deelleden()` zonder ja-toets; of `xp_grootboek` leesbaar voor een groepsgenoot
 *   nooit.aandeel      `is_aandeel_van_een_ander()` uit `shares_group_with_goal()`; of `team_goal_shares_select` open
 *   nooit.losse_doelen `goals_select` op "deelt een groep met de eigenaar" in plaats van met het doel
 *   nooit.dagzet       `daily_moves_select` open voor een groepsgenoot; of `groep_dagzetten()` zonder `group_id`-filter
 *   nooit.straf        `status = any (commitment_zichtbaar_voor_groep())` uit `commitments_select`
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 90_000;
const ZONE = 'Europe/Amsterdam' as TimeZone;

interface Proef {
  readonly belofte: string;
  readonly toets: () => Promise<void>;
}

let anna: TestUser; // over wie het gaat
let bram: TestUser; // de kijker
let baas: TestUser; // organisatiebeheerder
let g: string; // beschermd, Anna zei niets
let j: string; // beschermd, Anna zei ja
let o: string; // open
let team: string;
let organisatie: string;
let teamdoel: string;
let aandeel: string;
let doel: string; // gekoppeld aan g en j
let openDoel: string; // gekoppeld aan o
let losDoel: string; // nergens gekoppeld, met de vroegste streefdatum
let cyclus: IsoDate;
let vandaag: IsoDate;
let gemist: string;
let openGemist: string;

const LOSSE_TITEL = 'PRIVACY los doel';
const DOELTITEL = 'PRIVACY gedeeld doel';
const GEMISTE_TITEL = 'PRIVACY gemiste week';

async function rpc<T>(wie: TestUser, naam: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (wie.db as SupabaseClient).rpc(naam, args);
  if (error) throw new Error(`${naam}: ${error.message}`);
  return data as T;
}

/** Een directe leesactie onder RLS, zoals iemand met een token die buiten de app om doet. */
async function lees(wie: TestUser, tabel: string, kolom: string, waarde: string, velden = kolom): Promise<readonly Record<string, unknown>[]> {
  const { data, error } = await (wie.db as SupabaseClient).from(tabel).select(velden).eq(kolom, waarde);
  if (error) throw new Error(`${tabel}: ${error.message}`);
  return data as unknown as Record<string, unknown>[];
}

/** De lopende groepsperiode, uit de klok van de groep zelf en `shared/time`. */
function periodeVan(groep: string): IsoDate {
  const [dag, tz] = psql(`select huddle_day || ' ' || tz from groups where id = '${groep}'`).trim().split(' ');
  return groupPeriod({ huddleDay: Number(dag) as Weekday, tz: tz as TimeZone }, now()).startDate;
}

interface Overzichtsrij {
  readonly user_id: string;
  readonly display_name: string | null;
  readonly avatar_url: string | null;
  readonly goal_id: string | null;
  readonly goal_title: string | null;
  readonly milestones_total: number;
  readonly milestones_done: number;
  readonly current_streak: number | null;
  readonly best_streak: number | null;
}

const overzicht = (kijker: TestUser, groep: string) =>
  rpc<Overzichtsrij[]>(kijker, 'group_overview', { p_group_id: groep, p_period_start: periodeVan(groep) });

async function rijVanAnna(groep: string): Promise<Overzichtsrij> {
  const rij = (await overzicht(bram, groep)).find((r) => r.user_id === anna.id);
  if (!rij) throw new Error('group_overview noemt Anna niet');
  return rij;
}

const dezeWeek = async (groep: string) =>
  (await rpc<{ user_id: string }[]>(bram, 'groep_deze_week', { p_group_id: groep, p_period_start: periodeVan(groep) })).filter(
    (r) => r.user_id === anna.id,
  );
const pauzes = async (groep: string) =>
  (await rpc<{ user_id: string }[]>(bram, 'groep_pauzes', { p_group_id: groep })).filter((r) => r.user_id === anna.id);
const xpVanAnna = async (groep: string) =>
  (await rpc<{ user_id: string; totaal: number }[]>(bram, 'groep_xp', { p_group_id: groep })).filter((r) => r.user_id === anna.id);
const klassementVanAnna = async (groep: string) =>
  (await rpc<{ user_id: string; punten: number }[]>(bram, 'groep_klassement', { p_group_id: groep })).filter(
    (r) => r.user_id === anna.id,
  );

function weekpas(week: IsoDate): void {
  psql(
    `insert into week_pass_events (user_id, goal_id, event, cycle_start_date) values ('${anna.id}', '${doel}', 'spent', '${week}')`,
  );
}
const wisPauzes = () => {
  psql(`delete from breathers where user_id = '${anna.id}'`);
  psql(`delete from week_pass_events where user_id = '${anna.id}'`);
};

async function maakGroep(naam: string, zichtbaarheid: 'beschermd' | 'open'): Promise<string> {
  const data = await rpc<{ group?: { id: string; invite_code: string } }>(bram, 'create_group', { group_name: naam, zichtbaarheid });
  if (!data.group) throw new Error(`groep ${naam}: ${JSON.stringify(data)}`);
  registreerGroep(data.group.id);
  const mee = await rpc<{ ok?: boolean }>(anna, 'join_group_with_code', { code: data.group.invite_code });
  expect(mee.ok, JSON.stringify(mee)).toBe(true);
  return data.group.id;
}

async function maakDoel(titel: string, over: number): Promise<string> {
  const { data, error } = await anna.db
    .from('goals')
    .insert({ owner_id: anna.id, title: titel, target_date: addDays(cyclus, over) })
    .select('id')
    .single();
  if (error) throw new Error(`doel ${titel}: ${error.message}`);
  return data.id;
}

async function mijlpalen(goalId: string): Promise<void> {
  const { error } = await adminDb()
    .from('milestones')
    .insert([
      { goal_id: goalId, title: 'Stap een', order_index: 1, status: 'done' },
      { goal_id: goalId, title: 'Stap twee', order_index: 2, status: 'todo' },
    ] as never);
  if (error) throw new Error(`mijlpalen: ${error.message}`);
}

async function weekdoel(goalId: string, titel: string, start: IsoDate, status?: 'pending' | 'missed'): Promise<string> {
  const { data, error } = await adminDb()
    .from('weekly_goals')
    .insert({ goal_id: goalId, title: titel, cycle_start_date: start })
    .select('id')
    .single();
  if (error) throw new Error(`weekdoel ${titel}: ${error.message}`);
  if (status) {
    const zet = await adminDb().from('weekly_goals').update({ status }).eq('id', data.id);
    if (zet.error) throw new Error(`weekdoel ${titel} op ${status}: ${zet.error.message}`);
  }
  return data.id;
}

async function zegtJa(groep: string): Promise<void> {
  const uit = await rpc(anna, 'zet_groepstoestemming', { p_group_id: groep, p_antwoord: 'ja', p_tekstversie: 1 });
  expect(uit).toEqual({ ok: true, antwoord: 'ja' });
  // Een vers ja werkt niet terug op de lopende week; de proeven gaan over wat een staand ja laat zien.
  psql(`update groep_toestemming set beantwoord_op = '2020-01-01' where user_id = '${anna.id}' and group_id = '${groep}'`);
}

/** XP en klassementpunten langs de echte bron: de trigger op `points_ledger`. Plus een minpunt, dat van geen groep is. */
function boekPunten(): void {
  psql(
    `insert into points_ledger (user_id, group_id, delta, reason, ref_type, ref_id, cycle_start_date)
     values ('${anna.id}', '${j}', 2, 'completion_approved_ceiling', 'weekly_goal', gen_random_uuid(), '${cyclus}')`,
  );
  psql(`insert into points_ledger (user_id, delta, reason, ref_type, ref_id)
        values ('${anna.id}', -1, 'cycle_missed', 'weekly_goal', gen_random_uuid())`);
}

async function maakDoelen(): Promise<void> {
  losDoel = await maakDoel(LOSSE_TITEL, 30);
  doel = await maakDoel(DOELTITEL, 200);
  openDoel = await maakDoel('PRIVACY open doel', 200);
  for (const id of [losDoel, doel, openDoel]) await mijlpalen(id);
  for (const [goal, groep] of [[doel, g], [doel, j], [openDoel, o]] as const) {
    const { error } = await koppelDoel(anna.db, { goal_id: goal, group_id: groep });
    expect(error).toBeNull();
  }
  psql(`update goal_group_links set linked_at = '2020-01-01' where goal_id in ('${doel}', '${openDoel}')`);

  const vorige = addDays(cyclus, -7);
  await weekdoel(doel, 'PRIVACY wacht', cyclus, 'pending');
  gemist = await weekdoel(doel, GEMISTE_TITEL, vorige, 'missed');
  openGemist = await weekdoel(openDoel, 'PRIVACY open gemist', vorige, 'missed');
  await weekdoel(losDoel, 'PRIVACY los weekdoel', cyclus, 'pending');
}

async function maakTeam(): Promise<void> {
  await laatOrganisatieAanmaken(baas);
  organisatie = (await rpc<{ organization_id: string }>(baas, 'maak_organisatie', { p_naam: 'Privacy BV' })).organization_id;
  const { code } = await rpc<{ code: string }>(baas, 'organisatie_uitnodigcode', { p_organization_id: organisatie });
  for (const wie of [anna, bram]) {
    expect((await rpc<{ ok?: boolean }>(wie, 'word_organisatielid', { p_code: code })).ok).toBe(true);
  }
  team = (await rpc<{ group_id: string }>(baas, 'maak_teamgroep', { p_organization_id: organisatie, p_naam: 'Privacyteam' })).group_id;
  registreerGroep(team);
  const { data } = await adminDb().from('groups').select('invite_code').eq('id', team).single();
  for (const wie of [anna, bram]) {
    expect((await rpc<{ ok?: boolean }>(wie, 'join_group_with_code', { code: data!.invite_code })).ok).toBe(true);
  }
  teamdoel = (await rpc<{ team_goal_id: string }>(anna, 'maak_teamdoel', {
    p_group_id: team,
    p_titel: 'Privacy kwartaal',
    p_streefdatum: addDays(cyclus, 90),
  })).team_goal_id;
  aandeel = (await rpc<{ goal_id: string }>(anna, 'neem_aandeel', { p_team_goal_id: teamdoel, p_antwoord: 'nee' })).goal_id;
  const stap = await anna.db.from('milestones').insert({ goal_id: aandeel, title: 'Aandeelstap', order_index: 1 } as never).select('id').single();
  expect(stap.error).toBeNull();
  const klaar = await anna.db.from('milestones').update({ status: 'done' }).eq('id', (stap.data as unknown as { id: string }).id);
  expect(klaar.error).toBeNull();
}

const PROEVEN: Readonly<Record<string, Proef>> = {
  'privacy.ziet.naam': {
    belofte: 'een groepsgenoot ziet je naam en je profielfoto',
    toets: async () => {
      const rij = await rijVanAnna(g);
      expect(rij.display_name).toBe('Test privacy-anna');
      expect(rij.avatar_url).toBe(`${anna.id}/foto.jpg`);
    },
  },
  'privacy.ziet.doelen': {
    belofte: 'een groepsgenoot ziet het gekoppelde doel en hoe ver de mijlpalen zijn',
    toets: async () => {
      expect(await rijVanAnna(g)).toMatchObject({ goal_id: doel, goal_title: DOELTITEL, milestones_total: 2, milestones_done: 1 });
    },
  },
  'privacy.ziet.reeks': {
    belofte: 'een groepsgenoot ziet je lopende reeks, ook in een beschermde groep',
    toets: async () => {
      const { error } = await adminDb()
        .from('user_streaks')
        .upsert({ user_id: anna.id, goal_id: doel, current_streak: 3, best_streak: 7, last_cycle_start: cyclus } as never, {
          onConflict: 'user_id,goal_id',
        });
      expect(error).toBeNull();
      // De beste reeks blijft dicht: die zou een terugval met een getal bewijzen.
      expect(await rijVanAnna(g)).toMatchObject({ current_streak: 3, best_streak: null });
      // ⚠️ En de herstart is per doel te zien (security-review QS8-1066, H1): wie elke week kijkt, ziet 3 en daarna 0 bij
      //    dít doel. Daarom zegt de regel "bij welk doel een week niet lukte", en belooft "ziet nooit" dat niet.
      const nul = await adminDb().from('user_streaks').update({ current_streak: 0 } as never).eq('user_id', anna.id).eq('goal_id', doel);
      expect(nul.error).toBeNull();
      expect(await rijVanAnna(g)).toMatchObject({ goal_id: doel, current_streak: 0 });
    },
  },
  'privacy.ziet.straf': {
    belofte: 'een straf aan deze groep wordt bij verschuldigd leesbaar, met het doel erbij',
    toets: async () => {
      const straf = await anna.db
        .from('commitments')
        .insert({ goal_id: doel, type: 'penalty', body: 'PRIVACY zichtbare straf', beneficiary_group_id: g, confirmed_at: new Date().toISOString() } as never)
        .select('id')
        .single();
      expect(straf.error).toBeNull();
      const { id } = straf.data as unknown as { id: string };
      try {
        expect(await lees(bram, 'commitments', 'id', id), 'set: dicht').toEqual([]);
        const due = await adminDb().from('commitments').update({ status: 'due' } as never).eq('id', id);
        expect(due.error).toBeNull();
        expect(await lees(bram, 'commitments', 'id', id, 'goal_id')).toEqual([{ goal_id: doel }]);
      } finally {
        // Niet weggooien maar sluiten: `nooit.straf` hieronder zet een nieuwe straf op hetzelfde doel.
        await adminDb().from('commitments').update({ status: 'cancelled' } as never).eq('id', id);
      }
    },
  },
  'privacy.ziet.gemist': {
    belofte: 'in een open groep leest een groepsgenoot welke week niet lukte',
    toets: async () => {
      expect(await lees(bram, 'weekly_goals', 'id', openGemist, 'status')).toEqual([{ status: 'missed' }]);
    },
  },
  'privacy.ziet.deze_week': {
    belofte: 'na een ja ziet de groep of je deze week iets deed, en "Adempauze" of "Weekpas"',
    toets: async () => {
      expect(await dezeWeek(j)).toEqual([{ user_id: anna.id, bezig: false }]);
      expect(await dezeWeek(g), 'zonder ja').toEqual([]);

      const week = await weekdoel(doel, 'PRIVACY ingediend', cyclus);
      const ingediend = await anna.db
        .from('completions')
        .insert({ weekly_goal_id: week, user_id: anna.id, achieved_level: 'ceiling', note: 'PRIVACY', cycle_start_date: cyclus });
      expect(ingediend.error).toBeNull();
      expect(await dezeWeek(j)).toEqual([{ user_id: anna.id, bezig: true }]);
      expect(await dezeWeek(g), 'zonder ja, ook na indienen').toEqual([]);

      try {
        psql(`insert into breathers (user_id, goal_id, starts_cycle, ends_cycle)
              values ('${anna.id}', '${doel}', '${vandaag}', '${vandaag}')`);
        expect(await pauzes(j)).toEqual([{ user_id: anna.id, soort: 'adempauze' }]);
        expect(await pauzes(g), 'adempauze zonder ja').toEqual([]);
        wisPauzes();
        weekpas(addDays(vandaag, -7));
        expect(await pauzes(j)).toEqual([{ user_id: anna.id, soort: 'weekpas' }]);
        expect(await pauzes(g), 'weekpas zonder ja').toEqual([]);
      } finally {
        wisPauzes();
      }
    },
  },
  'privacy.ziet.xp': {
    belofte: 'na een ja ziet de groep je XP en je niveau',
    toets: async () => {
      // Niet op een vast getal: een badge onderweg boekt ook XP. De belofte is "jouw totaal", boven de eerste drempel.
      const eigen = (await rpc<{ totaal: number; niveau: number }[]>(anna, 'mijn_xp', {}))[0]!;
      expect(eigen.niveau).toBeGreaterThan(0);
      expect(await xpVanAnna(j)).toEqual([{ user_id: anna.id, totaal: eigen.totaal, niveau: eigen.niveau }]);
    },
  },
  'privacy.ziet.klassement': {
    belofte: 'sta je in het klassement, dan ziet de groep je punten in die groep, zonder minpunten',
    toets: async () => {
      expect((await klassementVanAnna(j)).map((r) => r.punten)).toEqual([2]);
      expect(await klassementVanAnna(g), 'zonder ja sta je er niet in').toEqual([]);
    },
  },
  'privacy.ziet.berichten': {
    belofte: 'een groepsgenoot leest je chatbericht en je weekafsluiting',
    toets: async () => {
      const bericht = await anna.db.from('chat_messages').insert({ group_id: g, sender_id: anna.id, body: 'PRIVACY chat' });
      expect(bericht.error).toBeNull();
      const afsluiting = await anna.db
        .from('week_reviews')
        .insert({ group_id: g, user_id: anna.id, group_period_start: periodeVan(g), did_text: 'PRIVACY afsluiting' });
      expect(afsluiting.error).toBeNull();

      expect(await lees(bram, 'chat_messages', 'body', 'PRIVACY chat', 'sender_id')).toEqual([{ sender_id: anna.id }]);
      expect(await lees(bram, 'week_reviews', 'group_id', g, 'user_id, did_text')).toEqual([
        { user_id: anna.id, did_text: 'PRIVACY afsluiting' },
      ]);
    },
  },

  'privacy.nooit.gemist': {
    belofte:
      'een beschermde groep leest nergens in welke week je iets miste of bij welk doel, zonder ja en ook na een ja',
    toets: async () => {
      try {
        weekpas(addDays(vandaag, -7));
        expect(await lees(anna, 'weekly_goals', 'id', gemist, 'status'), 'tegenproef').toEqual([{ status: 'missed' }]);
        // De wachtende week van hetzelfde doel is wél leesbaar: het doel zelf is dus niet gewoon onzichtbaar.
        const zichtbaar = await lees(bram, 'weekly_goals', 'goal_id', doel, 'id, status');
        expect(zichtbaar.map((r) => r.status)).toContain('pending');
        expect(zichtbaar.map((r) => r.status)).not.toContain('missed');
        expect(await lees(bram, 'weekly_goals', 'id', gemist)).toEqual([]);
        expect(await lees(bram, 'completions', 'weekly_goal_id', gemist, 'id')).toEqual([]);

        const alles = JSON.stringify([
          await overzicht(bram, g),
          await rpc(bram, 'profiel_weekdoelen_van_lid', { p_user: anna.id }),
        ]);
        expect(alles).not.toContain('missed');
        expect(alles).not.toContain(GEMISTE_TITEL);
        expect(await dezeWeek(g)).toEqual([]);
        expect(await pauzes(g)).toEqual([]);

        // Ook na een ja: de groep ziet dát er een weekpas of adempauze is, nooit het doel of de week.
        const rijen = await pauzes(j);
        expect(rijen.map((r) => Object.keys(r).sort()), 'alleen wie en wat').toEqual([['soort', 'user_id']]);
        for (const rij of await dezeWeek(j)) expect(Object.keys(rij).sort()).toEqual(['bezig', 'user_id']);

        expect(await lees(anna, 'weekly_goals', 'id', gemist, 'id'), 'tegenproef').toHaveLength(1);
        expect(await lees(bram, 'weekly_goals', 'id', gemist)).toEqual([]);
        expect((await lees(bram, 'weekly_goals', 'goal_id', doel, 'status')).map((r) => r.status)).not.toContain('missed');
        expect(await lees(bram, 'week_pass_events', 'user_id', anna.id)).toEqual([]);
        expect(JSON.stringify(await overzicht(bram, j))).not.toContain(GEMISTE_TITEL);
      } finally {
        wisPauzes();
      }
    },
  },
  'privacy.nooit.punten': {
    belofte: 'een groepsgenoot leest je puntentotaal en je minpunten niet, ook niet in een open groep',
    toets: async () => {
      expect((await lees(anna, 'points_ledger', 'user_id', anna.id, 'delta')).map((r) => r.delta)).toContain(-1);
      // Bram zit ook in de open groep `o`; de tabel kent geen groep die haar opent.
      expect(await lees(bram, 'points_ledger', 'user_id', anna.id)).toEqual([]);
      expect(await lees(bram, 'user_streaks', 'user_id', anna.id)).toEqual([]);
      expect(await klassementVanAnna(o), 'open groep zonder ja: niet in het klassement').toEqual([]);
    },
  },
  'privacy.nooit.xp': {
    belofte: 'zonder ja ziet een groep je XP en je niveau niet',
    toets: async () => {
      const eigen = await rpc<{ totaal: number }[]>(anna, 'mijn_xp', {});
      expect(eigen[0]?.totaal, 'tegenproef: er valt iets te zien').toBeGreaterThan(0);
      expect(await xpVanAnna(g)).toEqual([]);
      expect(await xpVanAnna(o)).toEqual([]);
      expect(await lees(bram, 'xp_grootboek', 'user_id', anna.id)).toEqual([]);
    },
  },
  'privacy.nooit.aandeel': {
    belofte: 'in een teamgroep ziet een teamgenoot niet hoe ver je met je aandeel bent',
    toets: async () => {
      expect(await lees(anna, 'team_goal_shares', 'user_id', anna.id, 'goal_id'), 'tegenproef').toEqual([{ goal_id: aandeel }]);
      expect(await lees(bram, 'team_goal_shares', 'user_id', anna.id, 'goal_id')).toEqual([]);
      expect(await lees(bram, 'goals', 'id', aandeel, 'id')).toEqual([]);
      expect(await lees(bram, 'milestones', 'goal_id', aandeel, 'id')).toEqual([]);
      expect(JSON.stringify(await overzicht(bram, team))).not.toContain(aandeel);
      // De teambalk is er wel: een getal, zonder persoon.
      expect(typeof (await rpc(bram, 'teambalk', { p_team_goal_id: teamdoel }))).toBe('number');
    },
  },
  'privacy.nooit.losse_doelen': {
    belofte: 'een doel dat je niet koppelt is voor je groep onzichtbaar',
    toets: async () => {
      expect(await lees(anna, 'goals', 'id', losDoel, 'id'), 'tegenproef').toHaveLength(1);
      expect(await lees(bram, 'goals', 'id', losDoel)).toEqual([]);
      expect(await lees(bram, 'milestones', 'goal_id', losDoel)).toEqual([]);
      expect(await lees(bram, 'weekly_goals', 'goal_id', losDoel)).toEqual([]);
      for (const groep of [g, j, o]) expect(JSON.stringify(await overzicht(bram, groep))).not.toContain(LOSSE_TITEL);
      const profiel = await rpc<{ goal_id: string }[]>(bram, 'profiel_doelen_van_lid', { p_user: anna.id });
      expect(profiel.map((r) => r.goal_id)).toContain(doel);
      expect(profiel.map((r) => r.goal_id)).not.toContain(losDoel);
    },
  },
  'privacy.nooit.dagzet': {
    belofte: 'een Dagzet zonder gekozen groep leest niemand anders, en een andere groep leest een gekozen Dagzet niet',
    toets: async () => {
      const dag = localDateIn(ZONE, now());
      const zet = (body: string, groep: string | null) =>
        anna.db.from('daily_moves').insert({ user_id: anna.id, body, local_date: dag, group_id: groep } as never);
      expect((await zet('PRIVACY prive', null)).error).toBeNull();
      expect((await zet('PRIVACY gekozen', j)).error).toBeNull();
      const teksten = async (groep: string) =>
        (await rpc<{ body: string }[]>(bram, 'groep_dagzetten', { p_group_id: groep })).map((r) => r.body);

      expect(await teksten(j), 'tegenproef: met gekozen groep wel').toEqual(['PRIVACY gekozen']);
      expect(await teksten(g)).toEqual([]);
      expect(await teksten(o)).toEqual([]);
      expect(await lees(anna, 'daily_moves', 'user_id', anna.id, 'id')).toHaveLength(2);
      expect(await lees(bram, 'daily_moves', 'user_id', anna.id)).toEqual([]);
    },
  },
  'privacy.nooit.straf': {
    belofte: 'de tekst van je straf leest je groep niet zolang hij niet verschuldigd is',
    toets: async () => {
      const tekst = 'PRIVACY straftekst';
      const straf = await anna.db
        .from('commitments')
        .insert({ goal_id: doel, type: 'penalty', body: tekst, beneficiary_group_id: g, confirmed_at: new Date().toISOString() } as never)
        .select('id, status')
        .single();
      expect(straf.error).toBeNull();
      const { id, status } = straf.data as unknown as { id: string; status: string };
      expect(status).toBe('set');

      expect(await lees(anna, 'commitments', 'id', id, 'body'), 'tegenproef eigenaar').toEqual([{ body: tekst }]);
      expect(await lees(bram, 'commitments', 'id', id)).toEqual([]);
      expect(await lees(bram, 'commitments', 'goal_id', doel)).toEqual([]);

      // Tegenproef op de kijker: verschuldigd is hij wél leesbaar, dus de nul hierboven komt van de stand.
      const due = await adminDb().from('commitments').update({ status: 'due' } as never).eq('id', id);
      expect(due.error).toBeNull();
      expect(await lees(bram, 'commitments', 'id', id, 'body')).toEqual([{ body: tekst }]);
    },
  },
};

describe('elke privacyregel heeft een proef (zonder database)', () => {
  const sleutels = REGELS.map((r): string => r.sleutel);

  it('toetst elke regel die het scherm toont', () => {
    expect(sleutels.filter((s) => !(s in PROEVEN))).toEqual([]);
  });

  it('heeft geen proef voor een regel die het scherm niet toont', () => {
    expect(Object.keys(PROEVEN).filter((s) => !sleutels.includes(s))).toEqual([]);
  });

  it('noemt elke regel één keer, en zet hem in de lijst die bij zijn sleutel hoort', () => {
    expect(new Set(sleutels).size).toBe(sleutels.length);
    expect(REGELS.filter((r) => !r.sleutel.startsWith(`privacy.${r.soort}.`))).toEqual([]);
  });
});

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'privacyregels'))(
  'wat je groep van je ziet, en wat nooit (QS8-1066)',
  () => {
    beforeAll(async () => {
      [anna, bram, baas] = await Promise.all([
        createTestUser('privacy-anna'),
        createTestUser('privacy-bram'),
        createTestUser('privacy-baas'),
      ]);
      psql(`update profiles set tz = '${ZONE}', week_start_day = 1 where id in ('${anna.id}', '${bram.id}')`);
      cyclus = userCycle({ weekStartDay: 1, tz: ZONE }, now()).startDate;
      vandaag = localDateIn(ZONE, now());
      const foto = await anna.db.from('profiles').update({ avatar_url: `${anna.id}/foto.jpg` }).eq('id', anna.id);
      expect(foto.error).toBeNull();

      g = await maakGroep('Privacy beschermd', 'beschermd');
      j = await maakGroep('Privacy met ja', 'beschermd');
      o = await maakGroep('Privacy open', 'open');
      await zegtJa(j);
      await maakDoelen();
      boekPunten();
      await maakTeam();
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      const admin = adminDb();
      if (team) {
        await admin.from('team_goals' as never).delete().eq('group_id' as never, team as never);
        await admin.from('group_members').delete().eq('group_id', team);
        await admin.from('groups').delete().eq('id', team);
      }
      if (organisatie) {
        await admin.from('organization_members' as never).delete().eq('organization_id' as never, organisatie as never);
        await admin.from('organizations' as never).delete().eq('id' as never, organisatie as never);
      }
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    for (const [sleutel, proef] of Object.entries(PROEVEN)) {
      it(`${sleutel}: ${proef.belofte}`, proef.toets, TEST_TIMEOUT);
    }
  },
);
