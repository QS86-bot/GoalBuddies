import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';
import { uitdagingsstarten } from '../../src/modules/buddies/periods';
import { localDateIn, now, type TimeZone } from '../../src/shared/time';

/**
 * De uitdaging noemt een vertrokken starter "Een oud-lid" — QS8-1082, migratie 0449.
 *
 * ⚠️⚠️ **De belofte:** `groepsuitdaging()` geeft de naam van wie de afspraak schreef alleen zolang die nog lid is van
 *    de groep (besluit Quinten 24-12). Daarvóór gaf hij de **huidige** naam van een vertrokken lid, ook na een
 *    naamswijziging en ook als die persoon onvindbaar werd: het oud-groepsgenootscenario van QS8-1079 via een andere
 *    deur. En (besluit 30-12): de afspraak van een vertrokken lid blijft te melden.
 *
 * ⚠️ **Op de naad, met echte JWT's.** Starten, vertrekken, lezen en melden gaan via de RPC's als de gebruiker zelf.
 *    Alleen de beheerdersrol en de naamswijziging zet de toets als eigenaar.
 *
 * 📏 IJKING (30-12-2026), één mutatie per tak in de lokale functie:
 *    - de `exists (… group_members …)` uit `schrijver` weggehaald (de oude 0447): de toets "vertrokken" werd rood;
 *    - `m.status <> 'inactive'` weggehaald (elke rij telt): bleef eerst groen, want `verlaat_groep()` haalt de rij weg.
 *      De toets "uit de groep gezet" (`verwijder_lid()`, rij blijft `inactive`) maakt hem rood;
 *    - `schrijver_vertrokken` op `false` gezet: de toets "vertrokken" werd rood op de sleutel;
 *    - de `not exists` uit `schrijver_vertrokken` weggehaald: de toets "nog lid" werd rood.
 */

const TIMEOUT = 240_000;
const ZONE: TimeZone = 'Europe/Amsterdam';
const DAG = new Date(`${localDateIn(ZONE, now())}T12:00:00Z`).getUTCDay();
const TEKST = 'Wie meedoet, plant elke week een weekdoel.';

interface Actief {
  readonly id: string;
  readonly regels: string | null;
  readonly schrijver: string | null;
  readonly schrijver_bestaat: boolean;
  readonly schrijver_vertrokken: boolean;
}

async function roep<T>(wie: TestUser, functie: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await wie.db.rpc(functie as never, args as never);
  expect(error, `${functie}: ${error?.message ?? ''}`).toBeNull();
  return data as unknown as T;
}

describe.runIf(rlsTestsConfigured)('een vertrokken starter van een uitdaging (QS8-1082)', () => {
  let anna: TestUser; // beheerder, schrijft de afspraak en vertrekt
  let bram: TestUser; // lid dat blijft
  let dirk: TestUser; // tweede beheerder, zodat anna kan vertrekken
  let groep = '';

  beforeEach(async () => {
    [anna, bram, dirk] = await Promise.all([
      createTestUser('gu1082-anna'),
      createTestUser('gu1082-bram'),
      createTestUser('gu1082-dirk'),
    ]);
    const g = await roep<{ ok?: boolean; group?: { id: string; invite_code: string } }>(anna, 'create_group', {
      group_name: 'Uitdaging-1082',
      huddle_day: DAG,
      tz: ZONE,
      zichtbaarheid: 'beschermd',
    });
    if (g.ok !== true || !g.group) throw new Error(`groep: ${JSON.stringify(g)}`);
    groep = g.group.id;
    registreerGroep(groep);
    for (const wie of [bram, dirk]) {
      expect(await roep(wie, 'join_group_with_code', { code: g.group.invite_code })).toMatchObject({ ok: true });
    }
    const rol = await adminDb().from('group_members').update({ role: 'admin' }).eq('group_id', groep).eq('user_id', dirk.id);
    expect(rol.error).toBeNull();
    expect(
      await roep(anna, 'start_groepsuitdaging', {
        p_group_id: groep,
        p_start: uitdagingsstarten({ huddle_day: DAG, tz: ZONE }, now()).lopend,
        p_weken: 4,
        p_regels: TEKST,
        p_bevestigd: true,
      }),
    ).toMatchObject({ ok: true });
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  const actief = async (): Promise<Actief> =>
    (await roep<{ actief: Actief }>(bram, 'groepsuitdaging', { p_group_id: groep })).actief;

  it('nog lid: de naam staat erbij en de starter is niet vertrokken', async () => {
    const a = await actief();
    expect(a.schrijver).toContain('gu1082-anna');
    expect(a).toMatchObject({ regels: TEKST, schrijver_bestaat: true, schrijver_vertrokken: false });
  }, TIMEOUT);

  it('vertrokken: geen naam meer, ook niet de nieuwe, wel "vertrokken", en de afspraak blijft te melden', async () => {
    expect(await roep(anna, 'verlaat_groep', { p_group_id: groep, p_bevestigd: true })).toMatchObject({ ok: true });
    psql(`update profiles set display_name = 'Anna Nieuwe Naam', vindbaar = false where id = '${anna.id}'`);

    const a = await actief();
    expect(a.regels, 'de afspraak loopt nog en staat er nog').toBe(TEKST);
    expect(a.schrijver).toBeNull();
    expect(a).toMatchObject({ schrijver_bestaat: true, schrijver_vertrokken: true });
    expect(JSON.stringify(a)).not.toContain('Anna Nieuwe Naam');

    expect(
      await roep(bram, 'meld_uitdaging', { p_group_id: groep, p_uitdaging_id: a.id, p_reden: 'inappropriate' }),
    ).toEqual({ ok: true });
  }, TIMEOUT);

  // ⚠️ `verlaat_groep()` haalt de rij weg; alleen `verwijder_lid()` laat een rij met `status = 'inactive'` achter.
  //    Zonder deze toets bleef een functie groen die élke rij in `group_members` als lid telde (ijking 2).
  it('uit de groep gezet: de rij blijft als inactive staan, en dat telt niet als lid', async () => {
    expect(
      await roep(dirk, 'verwijder_lid', { p_group_id: groep, p_user_id: anna.id, p_bevestigd: true }),
    ).toMatchObject({ ok: true });
    expect(psql(`select status from group_members where group_id = '${groep}' and user_id = '${anna.id}'`).trim()).toBe(
      'inactive',
    );

    const a = await actief();
    expect(a.schrijver).toBeNull();
    expect(a).toMatchObject({ schrijver_bestaat: true, schrijver_vertrokken: true });
  }, TIMEOUT);
});
