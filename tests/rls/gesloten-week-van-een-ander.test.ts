import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CENSUS } from '../../scripts/groepskolommen-controle.mjs';
import { addDays, now, userCycle } from '../../src/shared/time';
import { datumOver } from './datums';
import {
  adminDb,
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een gesloten week van een ander verdwijnt altijd, gehaald of niet — QS8-1041, migratie 0419.
 *
 * ⚠️⚠️ **De belofte is een eigenschap van het verschil tussen twee momenten**, en daarom toetst deze test geen
 *    status en geen policy-tak maar wat Bram leest vóór en na de rollover. Tot 0419 verdween een week alleen als ze
 *    gemist of gepauzeerd was; wie twee keer keek, wist het. Besluit Quinten 23-12-2026 (optie B): een groepsgenoot
 *    ziet alleen de lopende week van de eigenaar en wat op goedkeuring wacht. Ook een goedgekeurde oudere week is dus
 *    weg: dat is de MUST-ALLOW van het issue, bewust aangepast.
 *
 * ⚠️ **De klok wordt nagebootst door de week een cyclus terug te zetten**, en dat is voor deze grens hetzelfde: het
 *    venster vergelijkt `cycle_start_date` met `eigenaarsdatum()` en niets anders. De rollover zelf is de echte
 *    (`sluit_verstreken_weken_af()`), met dezelfde grens als de uurjob. Wat zo níet gemeten wordt: het moment van de
 *    omslag rond middernacht in de tijdzone van de eigenaar. Dat is een aanname en staat in het beslisdocument.
 *
 * ⚠️ De vergelijking loopt over de kolommen die `groepskolommen:controle` in `CENSUS` als groepszichtbaar voert, voor
 *    `weekly_goals`, `completions` en `goal_dashboard`. Komt daar een kolom bij, dan toetst deze test hem vanzelf mee.
 */

const TIJD = 120_000;
const beschikbaar =
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'groepsgenoot_ziet_weekdoel' and pronargs = 1", import.meta.url) &&
  rlsTestsConfigured;

type Rij = Record<string, unknown>;
interface Uitslag {
  data: Rij[] | null;
  error: { code: string; message: string } | null;
}
/** De helper staat (nog) niet in `database.types.ts`, dat productie volgt. */
interface RpcDb {
  rpc(functie: string, argumenten: object): PromiseLike<{ data: unknown; error: { code: string } | null }>;
}
const rpc = (wie: TestUser, argumenten: object) =>
  (wie.db as unknown as RpcDb).rpc('groepsgenoot_ziet_weekdoel', argumenten);
interface LosDb {
  from(tabel: string): {
    select(kolommen: string): { in(kolom: string, waarden: string[]): PromiseLike<Uitslag> };
  };
}

const SOORTEN = ['gehaald', 'gemist', 'gepauzeerd', 'wachtend'] as const;
type Soort = (typeof SOORTEN)[number];

let anna: TestUser;
let bram: TestUser;
let groep: string;
const doel = new Map<Soort, string>();
const week = new Map<Soort, string>();
const deze = userCycle({ weekStartDay: 1, tz: 'Europe/Amsterdam' }, now()).startDate;

function id<T>(m: Map<Soort, T>, s: Soort): T {
  const w = m.get(s);
  if (w === undefined) throw new Error(`geen ${s}`);
  return w;
}

async function lees(wie: TestUser, tabel: 'weekly_goals' | 'completions' | 'goal_dashboard', kolom: string, ids: string[]) {
  const db = wie.db as unknown as LosDb;
  const census = CENSUS[tabel];
  if (!census) throw new Error(`geen CENSUS voor ${tabel}`);
  const { data, error } = await db.from(tabel).select(census.kolommen).in(kolom, ids);
  if (error) throw new Error(`${tabel}: ${error.code} ${error.message}`);
  return data ?? [];
}

/** Wat Bram van één doel leest, zonder de id's die per doel toch verschillen. */
async function beeldVanBram(s: Soort) {
  const weken = await lees(bram, 'weekly_goals', 'goal_id', [id(doel, s)]);
  const voltooiingen = await lees(bram, 'completions', 'weekly_goal_id', [id(week, s)]);
  const [dashboard] = await lees(bram, 'goal_dashboard', 'id', [id(doel, s)]);
  return {
    weken: weken.map((w) => w.status),
    voltooiingen: voltooiingen.length,
    tellers: { totaal: dashboard?.weekly_total, gehaald: dashboard?.weekly_approved },
  };
}

async function dienIn(s: Soort): Promise<string> {
  const c = await anna.db
    .from('completions')
    .insert({
      weekly_goal_id: id(week, s),
      user_id: anna.id,
      achieved_level: 'ceiling',
      note: 'Gedaan',
      cycle_start_date: '1970-01-01',
    })
    .select('id')
    .single();
  if (c.error) throw new Error(`indienen ${s}: ${c.error.message}`);
  return c.data.id as string;
}

async function keurGoed(completionId: string): Promise<void> {
  const a = await bram.db.from('completion_approvals').insert({
    completion_id: completionId,
    approver_id: bram.id,
    subject_id: anna.id,
    group_id: groep,
    status: 'approved',
  });
  if (a.error) throw new Error(`goedkeuren: ${a.error.message}`);
}

let wachtendeVoltooiing: string;

describe.skipIf(!beschikbaar)('een gesloten week van een ander verdwijnt altijd, gehaald of niet', () => {
  beforeAll(async () => {
    [anna, bram] = await Promise.all([createTestUser('gesloten-anna'), createTestUser('gesloten-bram')]);

    const gemaakt = await anna.db.rpc('create_group', { group_name: 'Gesloten weken' });
    const g = (gemaakt.data as { group?: { id: string; invite_code: string } } | null)?.group;
    if (!g) throw new Error(`groep: ${JSON.stringify(gemaakt)}`);
    groep = g.id;
    registreerGroep(groep);
    const mee = await bram.db.rpc('join_group_with_code', { code: g.invite_code });
    if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);

    for (const s of SOORTEN) {
      const d = await anna.db
        .from('goals')
        .insert({ owner_id: anna.id, title: `Gesloten ${s}`, category: 'fitness', target_date: datumOver(60) })
        .select('id')
        .single();
      if (d.error) throw new Error(`doel ${s}: ${d.error.message}`);
      const koppel = await koppelDoel(anna.db, { goal_id: d.data.id, group_id: groep });
      if (koppel.error) throw new Error(`koppelen ${s}: ${koppel.error.message}`);
      doel.set(s, d.data.id);

      const w = await adminDb()
        .from('weekly_goals')
        .insert({ goal_id: d.data.id, title: `Week ${s}`, cycle_start_date: deze, status: 'todo' })
        .select('id')
        .single();
      if (w.error) throw new Error(`week ${s}: ${w.error.message}`);
      week.set(s, w.data.id);
    }

    await keurGoed(await dienIn('gehaald'));
    wachtendeVoltooiing = await dienIn('wachtend');
  }, 240_000);

  afterAll(removeTestUsers, 180_000);

  it('Bram leest na de rollover van een gehaalde, een gemiste en een gepauzeerde week hetzelfde', async () => {
    expect(psql(`select zichtbaarheid from groups where id = '${groep}'`), 'de groep is beschermd').toBe('beschermd');

    // Vóór: de lopende week is zichtbaar, met haar status (MUST-ALLOW).
    const voor = Object.fromEntries(await Promise.all(SOORTEN.map(async (s) => [s, await beeldVanBram(s)])));
    expect(voor.gehaald.weken, 'MUST-ALLOW: een goedgekeurde lopende week').toEqual(['approved']);
    expect(voor.gemist.weken, 'MUST-ALLOW: een lopende week').toEqual(['todo']);
    expect(voor.gepauzeerd.weken).toEqual(['todo']);
    expect(voor.wachtend.weken, 'MUST-ALLOW: een week die op goedkeuring wacht').toEqual(['pending']);

    // De klok: de vier weken een cyclus terug, de pauze over die week, en dan de echte rollover.
    const vorige = addDays(deze, -7);
    psql(`
      set session_replication_role = replica;
      update weekly_goals set cycle_start_date = '${vorige}'
       where id in (${SOORTEN.map((s) => `'${id(week, s)}'`).join(', ')});
      set session_replication_role = origin;
      insert into breathers (user_id, goal_id, starts_cycle, ends_cycle)
        values ('${anna.id}', '${id(doel, 'gepauzeerd')}', '${vorige}', '${vorige}');
    `);
    psql(`select sluit_verstreken_weken_af('${anna.id}', date '${deze}')`);

    const stand = (s: Soort) => psql(`select status from weekly_goals where id = '${id(week, s)}'`);
    expect([stand('gehaald'), stand('gemist'), stand('gepauzeerd'), stand('wachtend')]).toEqual([
      'approved',
      'missed',
      'excused',
      'pending',
    ]);

    // Na: de drie gesloten weken zijn voor Bram niet van elkaar te onderscheiden.
    const na = Object.fromEntries(await Promise.all(SOORTEN.map(async (s) => [s, await beeldVanBram(s)])));
    const leeg = { weken: [], voltooiingen: 0, tellers: { totaal: 0, gehaald: 0 } };
    expect(na.gehaald, 'een goedgekeurde gesloten week is weg (besluit B)').toEqual(leeg);
    expect(na.gemist, 'een gemiste week is weg').toEqual(leeg);
    expect(na.gepauzeerd, 'een gepauzeerde week is weg').toEqual(leeg);

    // MUST-ALLOW: wat op goedkeuring wacht, blijft voor de beoordelaar zichtbaar, ook buiten het venster.
    expect(na.wachtend.weken).toEqual(['pending']);
    expect(na.wachtend.voltooiingen).toBe(1);

    // Tegenproef: de eigenaar ziet alles nog, met de echte stand.
    const eigen = await lees(anna, 'weekly_goals', 'goal_id', [...doel.values()]);
    expect(eigen.map((w) => w.status).sort()).toEqual(['approved', 'excused', 'missed', 'pending']);
  }, TIJD);

  it('een wachtende gesloten week verdwijnt zodra ze goedgekeurd is', async () => {
    await keurGoed(wachtendeVoltooiing);
    expect(psql(`select status from weekly_goals where id = '${id(week, 'wachtend')}'`)).toBe('approved');
    expect(await beeldVanBram('wachtend')).toEqual({ weken: [], voltooiingen: 0, tellers: { totaal: 0, gehaald: 0 } });
  }, TIJD);

  it('een week die nog moet beginnen ziet Bram niet', async () => {
    const w = await adminDb()
      .from('weekly_goals')
      .insert({ goal_id: id(doel, 'gemist'), title: 'Volgende week', cycle_start_date: addDays(deze, 7), status: 'todo' })
      .select('id')
      .single();
    if (w.error) throw new Error(`volgende week: ${w.error.message}`);
    const gezien = await lees(bram, 'weekly_goals', 'id', [w.data.id as string]);
    expect(gezien).toEqual([]);
    expect(await lees(anna, 'weekly_goals', 'id', [w.data.id as string])).toHaveLength(1);
  }, TIJD);

  it('de helper is geen orakel: wie het doel niet deelt, krijgt altijd false', async () => {
    const w = await adminDb()
      .from('weekly_goals')
      .insert({ goal_id: id(doel, 'gemist'), title: 'Deze week', cycle_start_date: deze, status: 'todo' })
      .select('id')
      .single();
    if (w.error) throw new Error(`deze week: ${w.error.message}`);
    const vreemde = await createTestUser('gesloten-vreemde');
    const antwoord = await rpc(vreemde, { p_weekly_goal_id: w.data.id });
    expect(antwoord.error).toBeNull();
    expect(antwoord.data).toBe(false);
    const vanBram = await rpc(bram, { p_weekly_goal_id: w.data.id });
    expect(vanBram.data, 'tegenproef: voor Bram is hetzelfde antwoord true').toBe(true);
  }, TIJD);

  /**
   * ⚠️⚠️ **Geen orakel op de tijdzone (security-review QS8-1041).** De eerste versie nam een datum aan, en Bram las
   *    met verzonnen datums de lokale datum van Anna uit, en door elk uur te vragen haar UTC-offset (`profiles.tz` en
   *    `eigenaarsdatum()` zijn juist niet aan `authenticated` gegeven, 0134). Nu neemt de helper alleen een bestaand
   *    weekdoel-id aan. Een verzonnen id zegt niets, en een datum doorgeven kan niet meer.
   */
  it('de helper neemt geen datum aan, en een verzonnen id zegt niets', async () => {
    const metDatum = await rpc(bram, { p_goal_id: id(doel, 'gemist'), p_cycle_start: deze, p_status: 'todo' });
    expect(metDatum.error, 'de vorm met een datum bestaat niet meer').not.toBeNull();
    const verzonnen = await rpc(bram, { p_weekly_goal_id: crypto.randomUUID() });
    expect(verzonnen.error).toBeNull();
    expect(verzonnen.data).toBe(false);
  }, TIJD);
});
