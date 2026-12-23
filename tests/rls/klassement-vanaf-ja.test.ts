import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, now, userCycle, type TimeZone } from '../../src/shared/time';

import { createTestUser, koppelDoel, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Het klassement telt per lid vanaf zijn ja — QS8-959 (929-E), migratie 0368.
 *
 * ⚠️ **De punten worden verdiend en ingetrokken langs de echte weg** (goedkeuren door een buddy, `trek_goedkeuring_in()`).
 *    Alleen het tijdstip van de boeking wordt daarna verzet: het intrekvenster is vijftien minuten, en de belofte gaat
 *    juist over een boeking van vóór het startmoment en een correctie van erna.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const ZONE = 'Europe/Amsterdam' as TimeZone;
const CYCLUS = userCycle({ weekStartDay: 1, tz: ZONE }, now()).startDate;

type Uitkomst = { ok?: boolean; reason?: string };

async function maakGroep(eigenaar: TestUser, naam: string, leden: readonly TestUser[]): Promise<string> {
  const { data, error } = await eigenaar.db.rpc('create_group', { group_name: naam, zichtbaarheid: 'beschermd' });
  if (error) throw new Error(`groep ${naam}: ${error.message}`);
  const d = data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(data)}`);
  registreerGroep(d.group.id);
  for (const lid of leden) {
    const mee = await lid.db.rpc('join_group_with_code', { code: d.group.invite_code });
    if ((mee.data as Uitkomst | null)?.ok !== true) throw new Error(`meedoen: ${JSON.stringify(mee.data)}`);
  }
  return d.group.id;
}

/** Een week van `eigenaar`, op het plafond gehaald en goedgekeurd door `buddy` in `groep`. Geeft de goedkeuring terug. */
async function verdien(eigenaar: TestUser, buddy: TestUser, groep: string, cyclus: string): Promise<{ week: string; goedkeuring: string; voltooiing: string }> {
  const doel = await eigenaar.db
    .from('goals')
    .insert({ owner_id: eigenaar.id, title: 'VANAF-JA doel', target_date: '2027-06-30' })
    .select('id')
    .single();
  if (doel.error) throw new Error(`doel: ${doel.error.message}`);
  const koppel = await koppelDoel(eigenaar.db, { goal_id: doel.data.id, group_id: groep });
  if (koppel.error) throw new Error(`koppelen: ${koppel.error.message}`);

  const week = await eigenaar.db
    .from('weekly_goals')
    .insert({ goal_id: doel.data.id, title: 'VANAF-JA week', floor_text: 'Een keer', ceiling_text: 'Drie keer', cycle_start_date: cyclus })
    .select('id')
    .single();
  if (week.error) throw new Error(`week: ${week.error.message}`);
  const voltooiing = await eigenaar.db
    .from('completions')
    .insert({ weekly_goal_id: week.data.id, user_id: eigenaar.id, achieved_level: 'ceiling', note: 'VANAF-JA notitie', cycle_start_date: cyclus })
    .select('id')
    .single();
  if (voltooiing.error) throw new Error(`voltooiing: ${voltooiing.error.message}`);
  const oordeel = await buddy.db.from('completion_approvals').insert({
    completion_id: voltooiing.data.id,
    approver_id: buddy.id,
    subject_id: buddy.id, // de trigger zet de echte eigenaar
    group_id: groep,
    status: 'approved',
    comment: 'VANAF-JA akkoord',
  });
  if (oordeel.error) throw new Error(`goedkeuren: ${oordeel.error.message}`);
  const goedkeuring = psql(`select id from completion_approvals where completion_id = '${voltooiing.data.id}'`);
  return { week: week.data.id, goedkeuring, voltooiing: voltooiing.data.id };
}

async function trekIn(buddy: TestUser, goedkeuring: string): Promise<void> {
  const { data, error } = await buddy.db.rpc('trek_goedkeuring_in', { p_approval_id: goedkeuring });
  if (error) throw new Error(`intrekken: ${error.message}`);
  expect((data as Uitkomst).ok, JSON.stringify(data)).toBe(true);
}

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'klassement vanaf ja'))(
  'het klassement telt vanaf je ja (QS8-959)',
  () => {
    let anna: TestUser;
    let bram: TestUser;

    beforeAll(async () => {
      [anna, bram] = await Promise.all([createTestUser('vanafja-anna'), createTestUser('vanafja-bram')]);
      for (const u of [anna, bram]) psql(`update profiles set tz = '${ZONE}', week_start_day = 1 where id = '${u.id}'`);
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('een correctie telt op het moment van de boeking die ze terugdraait, voor het weekpunt en het beoordelingspunt', async () => {
      const g = await maakGroep(anna, 'Vanaf-ja-correctie', [bram]);
      const w = await verdien(anna, bram, g, CYCLUS);
      // De twee boekingen (+2 voor Anna, +1 voor Bram) twee dagen terug; de intrekking is van nu.
      psql(`update points_ledger set created_at = created_at - interval '2 days' where group_id = '${g}'`);
      await trekIn(bram, w.goedkeuring);

      const rijen = psql(
        `select user_id || ' ' || delta || ' ' || (telt_op < now() - interval '1 day') from public.klassement_boekingen('${g}')`,
      ).split('\n');
      expect(rijen.sort()).toEqual([`${anna.id} -2 true`, `${anna.id} 2 true`, `${bram.id} -1 true`, `${bram.id} 1 true`].sort());
    }, TEST_TIMEOUT);

    it('een correctie zonder oorspronkelijke boeking in deze groep telt nergens mee', async () => {
      const g = await maakGroep(anna, 'Vanaf-ja-wees', [bram]);
      const w = await verdien(anna, bram, g, addDays(CYCLUS, -7));
      psql(`delete from points_ledger where group_id = '${g}'`);
      await trekIn(bram, w.goedkeuring);
      expect(psql(`select count(*) || ' ' || count(telt_op) from public.klassement_boekingen('${g}')`)).toBe('2 0');
    }, TEST_TIMEOUT);

    it('geen client leest de boekingen: dat zijn delta’s met een datum (A54/A57)', async () => {
      const { error } = await anna.db.rpc('klassement_boekingen' as never, { p_group_id: anna.id } as never);
      expect(error?.code).toBe('42501');
    }, TEST_TIMEOUT);
  },
);
