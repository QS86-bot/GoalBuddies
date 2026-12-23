import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, now, userCycle, type TimeZone } from '../../src/shared/time';

import { adminDb, createTestUser, koppelDoel, oudeKlassementregel, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Het klassement telt per lid vanaf zijn ja — QS8-959 (929-E), migratie 0377.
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
type Stand = { user_id: string; punten: number; positie: number; total_members: number };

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

async function antwoord(wie: TestUser, groep: string, wat: 'ja' | 'nee'): Promise<void> {
  const { data, error } = await wie.db.rpc('zet_groepstoestemming' as never, { p_group_id: groep, p_antwoord: wat, p_tekstversie: 1 } as never);
  if (error) throw new Error(`toestemming: ${(error as { message: string }).message}`);
  expect((data as Uitkomst).ok, JSON.stringify(data)).toBe(true);
}

/** Verzet het ja van een lid naar het verleden: de toetsen gaan over wat ervoor en erna geboekt is. */
function jaVan(wie: TestUser, groep: string, geleden: string): void {
  psql(`update groep_toestemming set beantwoord_op = now() - interval '${geleden}' where user_id = '${wie.id}' and group_id = '${groep}'`);
}

function boek(wie: TestUser, groep: string, delta: number, geleden: string): void {
  psql(
    `insert into points_ledger (user_id, group_id, delta, reason, ref_type, ref_id, cycle_start_date, created_at)
     values ('${wie.id}', '${groep}', ${String(delta)}, 'completion_approved_ceiling', 'weekly_goal', gen_random_uuid(), '${CYCLUS}', now() - interval '${geleden}')`,
  );
}

/** De lijst van `groep_klassement()`, getoetst tegen de kaart van `mijn_klassementen()`: allebei dezelfde bron. */
async function standen(kijker: TestUser, groep: string): Promise<Record<string, number>> {
  const een = await kijker.db.rpc('groep_klassement', { p_group_id: groep });
  if (een.error) throw new Error(`groep_klassement: ${een.error.message}`);
  const alle = await kijker.db.rpc('mijn_klassementen', { p_limit: 20 });
  if (alle.error) throw new Error(`mijn_klassementen: ${alle.error.message}`);
  const kort = (r: Stand): string => `${r.user_id} ${String(r.punten)} ${String(r.positie)} ${String(r.total_members)}`;
  const kaart = (alle.data as (Stand & { group_id: string })[]).filter((r) => r.group_id === groep);
  expect(kaart.map(kort), 'de twee klassementen zeggen niet hetzelfde').toEqual((een.data as Stand[]).map(kort));
  return Object.fromEntries((een.data as Stand[]).map((r) => [r.user_id, r.punten]));
}

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'klassement vanaf ja'))(
  'het klassement telt vanaf je ja (QS8-959)',
  () => {
    let anna: TestUser;
    let bram: TestUser;
    let cas: TestUser;

    beforeAll(async () => {
      [anna, bram, cas] = await Promise.all([createTestUser('vanafja-anna'), createTestUser('vanafja-bram'), createTestUser('vanafja-cas')]);
      for (const u of [anna, bram, cas]) psql(`update profiles set tz = '${ZONE}', week_start_day = 1 where id = '${u.id}'`);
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

    it('alleen wie ja zei staat erin, met de punten vanaf zijn eigen ja; wie geen ja gaf ziet die lijst wel (MC2, MC4)', async () => {
      const g = await maakGroep(anna, 'Vanaf-ja-lijst', [bram, cas]);
      for (const wie of [anna, bram, cas]) {
        boek(wie, g, 7, '10 days');
        boek(wie, g, 2, '3 days');
        boek(wie, g, 1, '1 hour');
      }
      expect(await standen(anna, g), 'niemand zei ja').toEqual({});
      await antwoord(anna, g, 'ja');
      jaVan(anna, g, '5 days');
      await antwoord(bram, g, 'ja');
      jaVan(bram, g, '1 day');
      await antwoord(cas, g, 'nee');
      for (const kijker of [anna, bram, cas]) {
        expect(await standen(kijker, g), kijker.id).toEqual({ [anna.id]: 3, [bram.id]: 1 });
      }
    }, TEST_TIMEOUT);

    it('intrekken haalt je er meteen uit, en een nieuw ja begint opnieuw; uit en weer aan kost niemand punten (MC1)', async () => {
      const g = await maakGroep(anna, 'Vanaf-ja-opnieuw', [bram]);
      await antwoord(anna, g, 'ja');
      await antwoord(bram, g, 'ja');
      jaVan(anna, g, '5 days');
      jaVan(bram, g, '5 days');
      boek(anna, g, 2, '1 day');
      boek(bram, g, 2, '1 day');
      expect(await standen(bram, g)).toEqual({ [anna.id]: 2, [bram.id]: 2 });

      for (const stand of [false, true]) {
        const { data } = await anna.db.rpc('zet_groepsklassement', { p_group_id: g, p_aan: stand, p_bevestigd: true });
        expect((data as Uitkomst).ok, JSON.stringify(data)).toBe(true);
        expect(await standen(bram, g)).toEqual(stand ? { [anna.id]: 2, [bram.id]: 2 } : {});
      }

      await antwoord(anna, g, 'nee');
      expect(await standen(bram, g)).toEqual({ [bram.id]: 2 });
      await antwoord(anna, g, 'ja');
      expect(await standen(bram, g)).toEqual({ [anna.id]: 0, [bram.id]: 2 });
    }, TEST_TIMEOUT);

    it('een correctie ná je ja op een punt van ervóór verlaagt je stand niet; op een punt van erna wel', async () => {
      const g = await maakGroep(anna, 'Vanaf-ja-stand', [bram]);
      const oud = await verdien(anna, bram, g, addDays(CYCLUS, -14));
      psql(`update points_ledger set created_at = created_at - interval '4 days' where group_id = '${g}'`);
      await antwoord(anna, g, 'ja');
      await antwoord(bram, g, 'ja');
      jaVan(anna, g, '2 days');
      jaVan(bram, g, '2 days');
      const nieuw = await verdien(anna, bram, g, addDays(CYCLUS, -7));
      boek(anna, g, 2, '1 hour');
      expect(await standen(bram, g)).toEqual({ [anna.id]: 4, [bram.id]: 1 });
      await trekIn(bram, oud.goedkeuring);
      expect(await standen(bram, g), 'de oude week telde niet mee en haalt dus niets weg').toEqual({ [anna.id]: 4, [bram.id]: 1 });
      await trekIn(bram, nieuw.goedkeuring);
      expect(await standen(bram, g)).toEqual({ [anna.id]: 2, [bram.id]: 0 });
    }, TEST_TIMEOUT);

    it('een groep waar niemand ja zei telt niet mee in het aantal kaarten en neemt geen plek op de bladzijde', async () => {
      const kijker = await createTestUser('vanafja-blader');
      const leeg = await maakGroep(kijker, 'Vanaf-ja-leeg', []);
      const vol = await maakGroep(kijker, 'Vanaf-ja-vol', []);
      await antwoord(kijker, vol, 'ja');
      const { data, error } = await kijker.db.rpc('mijn_klassementen', { p_limit: 1 });
      if (error) throw new Error(error.message);
      expect((data as unknown as { group_id: string; total_groups: number }[]).map((r) => [r.group_id, r.total_groups])).toEqual([[vol, 1]]);
      expect(leeg).not.toBe(vol);
    }, TEST_TIMEOUT);

    it('een groep met de oude regel houdt elk lid en alle punten, ook na uit en aan (h10)', async () => {
      const g = await maakGroep(anna, 'Vanaf-ja-oud', [bram]);
      await oudeKlassementregel(g);
      boek(anna, g, 5, '30 days');
      expect(await standen(bram, g)).toEqual({ [anna.id]: 5, [bram.id]: 0 });
      for (const stand of [false, true]) await anna.db.rpc('zet_groepsklassement', { p_group_id: g, p_aan: stand, p_bevestigd: true });
      expect(await standen(bram, g)).toEqual({ [anna.id]: 5, [bram.id]: 0 });
    }, TEST_TIMEOUT);

    it('archiveren en terughalen: ieder antwoord vervalt en de stand begint opnieuw; de oude regel houdt haar punten (h14, MC6)', async () => {
      const nieuw = await maakGroep(anna, 'Vanaf-ja-archief', [bram]);
      const oud = await maakGroep(anna, 'Vanaf-ja-archief-oud', [bram]);
      await oudeKlassementregel(oud);
      for (const g of [nieuw, oud]) {
        await antwoord(anna, g, 'ja');
        await antwoord(bram, g, 'nee');
        jaVan(anna, g, '5 days');
        boek(anna, g, 2, '1 day');
        for (const naam of ['archiveer_groep', 'heropen_groep'] as const) {
          const { data, error } = await anna.db.rpc(naam, { p_group_id: g, p_bevestigd: true });
          expect(error).toBeNull();
          expect((data as Uitkomst).ok, JSON.stringify(data)).toBe(true);
        }
        expect(psql(`select count(*) from groep_toestemming where group_id = '${g}'`)).toBe('0');
      }
      expect(await standen(bram, nieuw)).toEqual({});
      await antwoord(anna, nieuw, 'ja');
      expect(await standen(bram, nieuw)).toEqual({ [anna.id]: 0 });
      expect(await standen(bram, oud)).toEqual({ [anna.id]: 2, [bram.id]: 0 });
    }, TEST_TIMEOUT);

    it('een groep die vindbaar begint of wordt heeft geen klassement, en een beheerder zet de regel niet zelf (MC3)', async () => {
      const g = await maakGroep(anna, 'Vanaf-ja-regel', []);
      const zelf = await anna.db.from('groups').update({ klassement_vanaf_ja: false } as never).eq('id', g);
      expect(zelf.error?.code).toBe('42501');
      const eerst = await adminDb().from('groups').update({ ontdekbaar: true, categorie: 'fitness' }).eq('id', g).select('klassement_aan' as never).single();
      expect(eerst.data).toEqual({ klassement_aan: false });
      const begin = psql(
        `insert into groups (name, created_by, invite_code, ontdekbaar, categorie) values ('Vanaf-ja-vindbaar', '${anna.id}', 'VJ' || upper(substr(md5(random()::text), 1, 10)), true, 'fitness') returning id || ' ' || klassement_aan`,
      ).split('\n')[0] ?? '';
      registreerGroep(begin.split(' ')[0] ?? '');
      expect(begin.split(' ')[1]).toBe('false');
    }, TEST_TIMEOUT);

    it('geen client leest de boekingen: dat zijn delta’s met een datum (A54/A57)', async () => {
      const { error } = await anna.db.rpc('klassement_boekingen' as never, { p_group_id: anna.id } as never);
      expect(error?.code).toBe('42501');
      const standen0 = await anna.db.rpc('klassement_standen' as never, { p_group_id: anna.id } as never);
      expect(standen0.error?.code, 'de helper zonder poort').toBe('42501');
    }, TEST_TIMEOUT);
  },
);
