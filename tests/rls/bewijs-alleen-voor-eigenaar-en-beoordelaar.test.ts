import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { userCycle } from '../../src/shared/time';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De notitie en de bewijsfoto van een voltooiing — 0367, QS8-954.
 *
 * De belofte: **een groepsgenoot leest ze niet, ook niet met één API-verzoek.**
 * De eigenaar leest ze, en een beoordelaar zolang de voltooiing op een oordeel
 * wacht. De koppeltekst zegt de gebruiker "niet je notities".
 *
 * ⚠️ Elke weigering heeft hieronder een tegenhanger die wél mag: een test die
 *    alleen "nul rijen" toetst, blijft groen op een functie die niemand iets
 *    geeft, en dan is goedkeuren stil kapot.
 */

const SETUP_TIMEOUT = 180_000;
const NOTITIE = 'geheim: drie keer bij de fysio geweest';

const metStorage = stackBeschikbaarOfFaal(
  "select count(*) from storage.buckets where id = 'bewijsfotos'",
  import.meta.url,
);

type LosseRpc = (
  naam: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;

const rpc = (wie: TestUser, naam: string, args: Record<string, unknown>) =>
  (wie.db.rpc as unknown as LosseRpc).call(wie.db, naam, args);

interface Fixture {
  alice: TestUser;
  bob: TestUser;
  carol: TestUser;
  groep: string;
  doel: string;
  voltooiing: string;
  pad: string;
}

describe.skipIf(!rlsTestsConfigured)('notitie en bewijsfoto van een voltooiing (0367)', () => {
  let f: Fixture;

  /** Wat `voltooiing_bewijs()` deze gebruiker geeft. */
  async function bewijs(wie: TestUser): Promise<readonly { note: string | null }[]> {
    const { data, error } = await rpc(wie, 'voltooiing_bewijs', { p_completion_id: f.voltooiing });
    if (error) throw new Error(`voltooiing_bewijs: ${error.message}`);
    return data as readonly { note: string | null }[];
  }

  /** Of de opslag deze gebruiker het fotobestand laat lezen. */
  function leestFoto(wie: TestUser): boolean {
    const claims = JSON.stringify({ sub: wie.id, role: 'authenticated' });
    const uit = psql(
      `begin;
       select set_config('request.jwt.claims', '${claims}', true);
       set local role authenticated;
       select 'aantal=' || count(*) from storage.objects
        where bucket_id = 'bewijsfotos' and name = '${f.pad}';
       rollback;`,
    );
    return uit.includes('aantal=1');
  }

  beforeAll(async () => {
    const [alice, bob, carol] = await Promise.all([
      createTestUser('bewijs-alice'),
      createTestUser('bewijs-bob'),
      createTestUser('bewijs-carol'),
    ]);

    const gemaakt = await alice.db.rpc('create_group', { group_name: 'Bewijs' });
    const uit = gemaakt.data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
    if (gemaakt.error || uit.group === undefined) throw new Error('groep mislukte');
    const mee = await bob.db.rpc('join_group_with_code', { code: uit.group.invite_code });
    if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);

    const cyclus = userCycle({ weekStartDay: 1, tz: 'Europe/Amsterdam' }, new Date());
    const doel = await alice.db
      .from('goals')
      .insert({ owner_id: alice.id, title: 'Bewijsdoel', target_date: cyclus.endDate })
      .select('id')
      .single();
    if (doel.error || doel.data === null) throw new Error(`doel: ${doel.error?.message}`);
    const koppel = await alice.db
      .from('goal_group_links')
      .insert({ goal_id: doel.data.id, group_id: uit.group.id });
    if (koppel.error) throw new Error(`koppelen: ${koppel.error.message}`);
    const week = await alice.db
      .from('weekly_goals')
      .insert({ goal_id: doel.data.id, title: 'Week', cycle_start_date: cyclus.startDate })
      .select('id')
      .single();
    if (week.error || week.data === null) throw new Error(`weekdoel: ${week.error?.message}`);

    const pad = `${week.data.id}/${alice.id}/bewijs.jpg`;
    const voltooiing = await alice.db
      .from('completions')
      .insert({
        weekly_goal_id: week.data.id,
        user_id: alice.id,
        achieved_level: 'ceiling',
        note: NOTITIE,
        attachment_url: pad,
        cycle_start_date: cyclus.startDate,
      })
      .select('id')
      .single();
    if (voltooiing.error || voltooiing.data === null) {
      throw new Error(`voltooiing: ${voltooiing.error?.message}`);
    }
    if (metStorage) {
      psql(`insert into storage.objects (bucket_id, name) values ('bewijsfotos', '${pad}')`);
    }

    f = {
      alice,
      bob,
      carol,
      groep: uit.group.id,
      doel: doel.data.id,
      voltooiing: voltooiing.data.id,
      pad,
    };
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    if (metStorage) psql(`delete from storage.objects where name = '${f.pad}'`);
    await adminDb().from('goals').delete().eq('id', f.doel);
    await adminDb().from('groups').delete().eq('id', f.groep);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  describe('de tabel zelf', () => {
    it.each(['note', 'attachment_url', '*'])(
      'geeft niemand `%s` uit de tabel, ook de eigenaar niet',
      async (kolom) => {
        for (const wie of [f.alice, f.bob]) {
          const { data, error } = await wie.db.from('completions').select(kolom).eq('id', f.voltooiing);
          expect(error?.code).toBe('42501');
          expect(data).toBeNull();
        }
      },
    );

    it('geeft de groepsgenoot de rest van de rij nog wel', async () => {
      const { data, error } = await f.bob.db
        .from('completions')
        .select('id, weekly_goal_id, achieved_level, cycle_start_date, submitted_at, superseded_by, user_id')
        .eq('id', f.voltooiing);
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    });
  });

  describe('zolang de voltooiing op een oordeel wacht', () => {
    it('geeft de wachtrij de beoordelaar de notitie en de foto', async () => {
      const { data, error } = await rpc(f.bob, 'openstaande_beoordelingen', { p_limit: 20 });
      expect(error).toBeNull();
      expect(data).toEqual([
        expect.objectContaining({ completion_id: f.voltooiing, note: NOTITIE, attachment_url: f.pad }),
      ]);
    });

    it('geeft de eigenaar en de beoordelaar het bewijs', async () => {
      expect(await bewijs(f.alice)).toEqual([{ note: NOTITIE, attachment_url: f.pad }]);
      expect(await bewijs(f.bob)).toEqual([{ note: NOTITIE, attachment_url: f.pad }]);
    });

    it('geeft een niet-lid niets', async () => {
      expect(await bewijs(f.carol)).toEqual([]);
    });

    it.runIf(metStorage)('geeft de beoordelaar een vervangen voltooiing niet, de eigenaar wel', () => {
      // ⚠️ De week staat nog op `pending`; alleen de vervanging sluit hier. De
      //    oude poging is een tweede rij die al naar de huidige verwijst.
      const aantalVoor = (wie: TestUser): string => {
        const claims = JSON.stringify({ sub: wie.id, role: 'authenticated' });
        const oud = randomUUID();
        return psql(
          `begin;
           insert into public.completions
             (id, weekly_goal_id, user_id, achieved_level, note, cycle_start_date, superseded_by)
           select '${oud}', weekly_goal_id, user_id, achieved_level, 'oude poging', cycle_start_date, id
             from public.completions where id = '${f.voltooiing}';
           select set_config('request.jwt.claims', '${claims}', true);
           set local role authenticated;
           select 'aantal=' || count(*) from voltooiing_bewijs('${oud}');
           rollback;`,
        ).replace(/[\s\S]*aantal=(\d+)[\s\S]*/, '$1');
      };
      expect([aantalVoor(f.alice), aantalVoor(f.bob)]).toEqual(['1', '0']);
    });

    it.runIf(metStorage)('laat de eigenaar en de beoordelaar de foto lezen, een niet-lid niet', () => {
      expect([leestFoto(f.alice), leestFoto(f.bob), leestFoto(f.carol)]).toEqual([true, true, false]);
    });
  });

  describe('na de goedkeuring', () => {
    beforeAll(async () => {
      const { error } = await f.bob.db.from('completion_approvals').insert({
        completion_id: f.voltooiing,
        approver_id: f.bob.id,
        subject_id: f.alice.id,
        group_id: f.groep,
        status: 'approved',
      });
      if (error) throw new Error(`goedkeuren: ${error.message}`);
    }, SETUP_TIMEOUT);

    it('geeft de beoordelaar niets meer', async () => {
      expect(await bewijs(f.bob)).toEqual([]);
    });

    it('houdt het bewijs voor de eigenaar leesbaar', async () => {
      expect(await bewijs(f.alice)).toEqual([{ note: NOTITIE, attachment_url: f.pad }]);
    });

    it.runIf(metStorage)('sluit de foto voor de beoordelaar en houdt hem open voor de eigenaar', () => {
      expect([leestFoto(f.alice), leestFoto(f.bob)]).toEqual([true, false]);
    });
  });
});
