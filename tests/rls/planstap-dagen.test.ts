/**
 * Een weekplanweek op een ritme-doel telt haar dagen — QS8-990, migratie 0390.
 *
 * ⚠️⚠️ **De belofte is de geboekte punt en niet de kolomwaarde.** Een planstap had geen dagen. `weekplanstap_naar_weekdoel()`
 *    maakte er dus een week zonder `ceiling_days` van, en dan doet `niveau_uit_dagen()` (0140) niets: plafond claimen
 *    zonder één afvinking boekte +2. Elk onderdeel was los correct en getest; de fout zat ertussen. Daarom loopt deze
 *    suite van de planstap tot in `points_ledger`, met echte JWT's en twee week-starts (domeinregel 1).
 *
 * ⚠️ Vloer 1 en alleen vandaag afvinken is met opzet: dat werkt op élke weekdag zonder een dag in de toekomst af te
 *    vinken, wat QS8-944 gaat weigeren.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-22-een-planstap-draagt-zijn-eigen-dagen.md`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { dagenOntbreken, type Dagvelden } from '../../src/modules/goals/ritme-invoer';
import { RITMES, type Ritme } from '../../src/modules/goals/schemas';
import { meldingZonderDagen } from '../../src/modules/goals/weekplan-schemas';
import type { WeekplanClient, Weekplanstap } from '../../src/modules/goals/weekplan.tijdelijk';
import { addDays, localDateIn, now, userCycle } from '../../src/shared/time';
import { adminDb, createTestUser, koppelDoel, removeTestUsers, rlsTestsConfigured, type TestDb, type TestUser } from './harness';

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const TZ = 'Europe/Amsterdam';
const ZONDER: Dagvelden = { floor_days: null, ceiling_days: null };
const VLOER_EEN: Dagvelden = { floor_days: 1, ceiling_days: 5 };

/** De typen kennen de dagkolommen pas na de uitrol van 0390; zie `weekplan.tijdelijk.ts`. */
const stappenVan = (db: TestDb) =>
  (db as unknown as WeekplanClient).from('weekly_plan_steps');

let anna: TestUser;
let bram: TestUser;
let buiten: TestUser;
let groepId: string;

beforeAll(async () => {
  if (!rlsTestsConfigured) return;
  anna = await createTestUser('planstapdagen-anna');
  bram = await createTestUser('planstapdagen-bram');
  buiten = await createTestUser('planstapdagen-buiten');

  const g = await anna.db.rpc('create_group', { group_name: 'Planstapdagen' });
  const uit = (g.data ?? {}) as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(g)}`);
  groepId = uit.group.id;

  const mee = await bram.db.rpc('join_group_with_code', { code: uit.group.invite_code });
  if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);
}, SETUP_TIMEOUT);

afterAll(async () => {
  if (rlsTestsConfigured) await removeTestUsers();
}, SETUP_TIMEOUT);

/** Een doel van Anna dat haar groep ziet. */
async function maakDoel(ritme: Ritme): Promise<string> {
  const doel = await anna.db
    .from('goals')
    .insert({ owner_id: anna.id, title: `Planstap ${ritme}`, target_date: addDays(localDateIn(TZ, now()), 60), ritme })
    .select('id')
    .single();
  if (doel.error) throw new Error(`doel: ${doel.error.message}`);

  const link = await koppelDoel(anna.db, { goal_id: doel.data.id, group_id: groepId });
  if (link.error) throw new Error(`koppeling: ${link.error.message}`);
  return doel.data.id;
}

const zetStap = (db: TestDb, goalId: string, dagen: Partial<Dagvelden>, volgorde = 1) =>
  stappenVan(db)
    .insert({ goal_id: goalId, order_index: volgorde, title: 'Hardlopen', ...dagen })
    .select('*')
    .single();

async function maakStap(goalId: string, dagen: Dagvelden, volgorde = 1): Promise<Weekplanstap> {
  const uit = await zetStap(anna.db, goalId, dagen, volgorde);
  if (uit.error) throw new Error(`stap: ${uit.error.message}`);
  return uit.data;
}

/** De twee wegen waarlangs een geplande week begint. */
const WEGEN = [
  {
    weg: 'de rollover',
    begin: (stap: Weekplanstap, cyclus: string) =>
      adminDb().rpc('activeer_weekplanstap', { p_goal_id: stap.goal_id, p_cycle_start_date: cyclus }),
  },
  {
    weg: '"start deze nu"',
    begin: (stap: Weekplanstap, cyclus: string) =>
      anna.db.rpc('start_weekplanstap', { p_step_id: stap.id, p_cycle_start_date: cyclus }),
  },
];

async function weekUit(antwoord: { data: unknown; error: unknown }) {
  const uit = (antwoord.data ?? {}) as { ok?: boolean; weekdoel?: { id: string } };
  if (uit.ok !== true || !uit.weekdoel) throw new Error(`inschuiven: ${JSON.stringify(antwoord)}`);
  // ⚠️ De rij uit de tabel en niet de envelop van de RPC.
  const week = await anna.db.from('weekly_goals').select('*').eq('id', uit.weekdoel.id).single();
  if (week.error) throw new Error(`week lezen: ${week.error.message}`);
  return week.data;
}

async function vink(weekId: string, dagen: readonly string[]) {
  // ⚠️ Als service_role: in de vloertest is dat één dag, in de plafondtest de hele week, los van welke dag het is.
  const uit = await adminDb().from('day_checkins').insert(dagen.map((d) => ({ weekly_goal_id: weekId, local_date: d })));
  if (uit.error) throw new Error(`afvinken: ${uit.error.message}`);
}

const dienPlafondIn = (weekId: string, cyclus: string) =>
  anna.db
    .from('completions')
    .insert({ weekly_goal_id: weekId, user_id: anna.id, achieved_level: 'ceiling', note: 'af', cycle_start_date: cyclus })
    .select('id, achieved_level')
    .single();

async function bramKeurtGoed(completionId: string): Promise<void> {
  const keur = await bram.db.from('completion_approvals').insert({
    completion_id: completionId,
    group_id: groepId,
    approver_id: bram.id,
    subject_id: anna.id,
    status: 'approved',
  });
  if (keur.error) throw new Error(`goedkeuring: ${keur.error.message}`);
}

async function boekingen(weekId: string) {
  const uit = await adminDb()
    .from('points_ledger')
    .select('delta, reason')
    .eq('ref_type', 'weekly_goal')
    .eq('ref_id', weekId);
  if (uit.error) throw new Error(`boekingen: ${uit.error.message}`);
  return uit.data;
}

describe.skipIf(!rlsTestsConfigured).each([
  { naam: 'maandag', startdag: 1 as const },
  { naam: 'zondag', startdag: 0 as const },
])('van planstap tot punt, week begint op $naam', ({ startdag }) => {
  const cyclus = userCycle({ weekStartDay: startdag, tz: TZ }, now()).startDate;

  beforeAll(async () => {
    const uit = await adminDb().from('profiles').update({ week_start_day: startdag, tz: TZ }).eq('id', anna.id);
    if (uit.error) throw new Error(`profiel: ${uit.error.message}`);
  }, SETUP_TIMEOUT);

  describe.each(WEGEN)('via $weg', ({ begin }) => {
    it('zonder één afvinking is er niets in te dienen en komt er geen punt', async () => {
      const week = await weekUit(await begin(await maakStap(await maakDoel('times_per_week'), VLOER_EEN), cyclus));

      const poging = await dienPlafondIn(week.id, cyclus);
      // ⚠️ Lukt het indienen toch, dan loopt de keten door tot het punt: rood zegt dan wat het kost.
      if (poging.data !== null) await bramKeurtGoed(poging.data.id);

      expect(await boekingen(week.id), 'een week zonder afvinking leverde punten op').toEqual([]);
      expect(poging.error?.code).toBe('23514');
      expect(poging.error?.message).toContain('0 van de 1 dagen');
    }, TEST_TIMEOUT);

    it('één afgevinkte dag is de vloer: +1, ook als de client het plafond claimt', async () => {
      const week = await weekUit(await begin(await maakStap(await maakDoel('times_per_week'), VLOER_EEN), cyclus));
      await vink(week.id, [localDateIn(TZ, now())]);

      const vol = await dienPlafondIn(week.id, cyclus);
      if (vol.error) throw new Error(`voltooiing: ${vol.error.message}`);
      expect(vol.data.achieved_level).toBe('floor');

      await bramKeurtGoed(vol.data.id);
      expect(await boekingen(week.id)).toEqual([{ delta: 1, reason: 'completion_approved_floor' }]);
    }, TEST_TIMEOUT);

    it('alle dagen van het plafond is +2', async () => {
      const eenDag = { floor_days: 1, ceiling_days: 1 };
      const week = await weekUit(await begin(await maakStap(await maakDoel('times_per_week'), eenDag), cyclus));
      await vink(week.id, [localDateIn(TZ, now())]);

      const vol = await dienPlafondIn(week.id, cyclus);
      if (vol.error) throw new Error(`voltooiing: ${vol.error.message}`);
      await bramKeurtGoed(vol.data.id);
      expect(await boekingen(week.id)).toEqual([{ delta: 2, reason: 'completion_approved_ceiling' }]);
    }, TEST_TIMEOUT);

    it('neemt vloer en plafond ongewijzigd mee, ook zonder vloer', async () => {
      const dagen = { floor_days: null, ceiling_days: 7 };
      expect(await weekUit(await begin(await maakStap(await maakDoel('daily'), dagen), cyclus))).toMatchObject(dagen);
    }, TEST_TIMEOUT);

    it('een stap op een doel zonder ritme blijft een gewone week, die je op eigen woord haalt', async () => {
      const week = await weekUit(await begin(await maakStap(await maakDoel('weekly'), ZONDER), cyclus));
      expect(week).toMatchObject(ZONDER);
      expect((await dienPlafondIn(week.id, cyclus)).data?.achieved_level).toBe('ceiling');
    }, TEST_TIMEOUT);
  });
});

describe.skipIf(!rlsTestsConfigured)('een planstap op een ritme-doel heeft altijd dagen (besluit V3)', () => {
  it.each(RITMES)('scherm en database zijn het eens over %s', async (ritme) => {
    const doel = await maakDoel(ritme);
    const uit = await zetStap(anna.db, doel, ZONDER);

    expect(uit.error !== null).toBe(dagenOntbreken(ritme, ZONDER));
    // ⚠️ De échte databasefout door de herkenning van de client. Een andere zin in de trigger is hier rood.
    expect(meldingZonderDagen(uit.error)).toBe(
      ritme === 'weekly' ? null : 'Kies op hoeveel dagen je hieraan werkt.',
    );
  }, TEST_TIMEOUT);

  it('neemt genoegen met alleen een vloer (QS8-991), en scherm en database zijn het daarover eens', async () => {
    const alleenVloer = { floor_days: 3, ceiling_days: null };
    const uit = await zetStap(anna.db, await maakDoel('times_per_week'), alleenVloer);
    expect(uit.error).toBeNull();
    expect(dagenOntbreken('times_per_week', alleenVloer)).toBe(false);
  }, TEST_TIMEOUT);

  it('weigert ook service_role: een job kan de regel niet omzeilen', async () => {
    const uit = await zetStap(adminDb(), await maakDoel('times_per_week'), {});
    expect(uit.error?.code).toBe('23514');
  }, TEST_TIMEOUT);

  it('laat een stap zonder dagen niet naar een ritme-doel verhuizen', async () => {
    const stap = await maakStap(await maakDoel('weekly'), ZONDER);
    const naar = (goal_id: string) => stappenVan(adminDb()).update({ goal_id }).eq('id', stap.id);

    expect((await naar(await maakDoel('daily'))).error?.code).toBe('23514');
    expect((await naar(await maakDoel('weekly'))).error).toBeNull();
  }, TEST_TIMEOUT);

  it('laat de dagen niet weghalen, en een titelcorrectie laat ze staan', async () => {
    const stap = await maakStap(await maakDoel('times_per_week'), { floor_days: 3, ceiling_days: 5 });

    const leeg = await stappenVan(anna.db).update(ZONDER).eq('id', stap.id);
    expect(meldingZonderDagen(leeg.error)).not.toBeNull();

    const titel = await stappenVan(anna.db).update({ title: 'Wandelen' }).eq('id', stap.id).select('*').single();
    expect(titel.data).toMatchObject({ title: 'Wandelen', floor_days: 3, ceiling_days: 5 });

    const anders = await stappenVan(anna.db)
      .update({ floor_days: 2, ceiling_days: 4 })
      .eq('id', stap.id)
      .select('*')
      .single();
    expect(anders.data).toMatchObject({ floor_days: 2, ceiling_days: 4 });
  }, TEST_TIMEOUT);

  it('laat de dagen van een begonnen stap met rust: die week telt al', async () => {
    // Batch M: sinds 0406 (QS8-1010) weigert het inschuiven een cyclus die niet op de startdag van het profiel valt. Het
    //    blok "zondag" hierboven laat het profiel op 0 staan, dus dit geval zet zijn eigen startdag.
    const profiel = await adminDb().from('profiles').update({ week_start_day: 1, tz: TZ }).eq('id', anna.id);
    if (profiel.error) throw new Error(`profiel: ${profiel.error.message}`);
    const stap = await maakStap(await maakDoel('times_per_week'), VLOER_EEN);
    const cyclus = userCycle({ weekStartDay: 1, tz: TZ }, now()).startDate;
    await weekUit(await adminDb().rpc('activeer_weekplanstap', { p_goal_id: stap.goal_id, p_cycle_start_date: cyclus }));

    const uit = await stappenVan(anna.db).update({ floor_days: 1, ceiling_days: 1 }).eq('id', stap.id).select('id');
    expect(uit.data).toEqual([]);
  }, TEST_TIMEOUT);

  it.each<[number | null, number | null, boolean]>([
    [null, 7, true],
    [4, 4, true],
    [5, 4, false],
    [3, null, true],
    [99, null, false],
    [0, null, false],
    [0, 3, false],
    [null, 0, false],
    [null, 8, false],
  ])('vloer %s en plafond %s: toegestaan is %s', async (floor_days, ceiling_days, mag) => {
    // ⚠️ Op een doel zonder ritme, zodat de CHECK antwoordt en niet de trigger.
    const uit = await zetStap(anna.db, await maakDoel('weekly'), { floor_days, ceiling_days });
    expect(uit.error?.code ?? null).toBe(mag ? null : '23514');
    if (!mag) expect(uit.error?.message).toContain('weekly_plan_steps');
  }, TEST_TIMEOUT);
});

describe.skipIf(!rlsTestsConfigured)('een ander ziet en schrijft niets (domeinregel 7)', () => {
  it.each([
    ['een groepsgenoot', () => bram],
    ['een buitenstaander', () => buiten],
  ] as const)('%s leest geen dagen en leert het ritme niet uit de foutmelding', async (_naam, wie) => {
    const ritmeDoel = await maakDoel('times_per_week');
    const weekDoel = await maakDoel('weekly');
    const stap = await maakStap(ritmeDoel, VLOER_EEN);

    const lezen = await stappenVan(wie().db).select('floor_days, ceiling_days').eq('goal_id', ritmeDoel);
    expect(lezen.data).toEqual([]);

    const schrijven = await stappenVan(wie().db).update({ floor_days: 1, ceiling_days: 1 }).eq('id', stap.id).select('id');
    expect(schrijven.data).toEqual([]);

    // Zelfde antwoord op een doel mét en zonder ritme: anders vertelt de fout wat RLS verbergt.
    // ⚠️ Alleen de groepsgenoot bewaakt de eigenaarstoets in de trigger: voor een buitenstaander verbergt RLS het doel al.
    const opRitme = await zetStap(wie().db, ritmeDoel, ZONDER, 2);
    const opWeek = await zetStap(wie().db, weekDoel, ZONDER, 2);
    expect(opRitme.error?.code).toBe('42501');
    expect(opRitme.error?.message).toBe(opWeek.error?.message);
  }, TEST_TIMEOUT);
});
