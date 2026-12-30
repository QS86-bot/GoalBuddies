import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';

/**
 * De lijst Geblokkeerd toont alleen een naam die je elders ook zou zien — QS8-1079, migratie 0448.
 *
 * ⚠️⚠️ **De belofte:** blokkeren is geen manier om de naam van een id te leren. Wie andermans id heeft (een
 *    oud-groepsgenoot, uit de chat), kon blokkeren, `mijn_blokkades()` lezen en weer deblokkeren, en zag zo de
 *    huidige naam. Ook als de ander onvindbaar was geworden of de groep had verlaten. Besluit van Quinten
 *    (optie a): een naam alleen als die persoon vindbaar is of een groep met je deelt.
 *
 * ⚠️ **Beide takken, met echte JWT's.** Blokkeren en de lijst lezen gaan via de RPC's als de gebruiker zelf.
 *    Alleen de opstelling (vindbaar aan of uit, een gedeelde groep) staat er met `psql`.
 *
 * ⚠️ **En de rij blijft staan.** Zonder rij kun je een blokkade niet opheffen. De toets eist daarom in elke
 *    tak de id en de datum, en dat opheffen werkt.
 *
 * 📏 IJKING (24-12-2026), één mutatie per tak in de lokale functie:
 *    - `case when p.vindbaar or …` vervangen door `case when true` (de oude 0145): de toetsen "onvindbaar",
 *      "vertrokken" en "naamswijziging" werden rood;
 *    - `p.vindbaar or` weggehaald: de toets "vindbaar" werd rood;
 *    - `or public.shares_group_with_user(…)` weggehaald: de toets "groepsgenoot" werd rood;
 *    - de `not exists` op de omgekeerde blokkade weggehaald: de toets "hij blokkeerde jou" werd rood;
 *    - `shares_group_with_user(…)` vervangen door "actief in een willekeurige groep": de toets "groep zonder
 *      jou" werd rood. Beide toetsen kwamen uit de security-review van dit issue.
 */

const TIMEOUT = 120_000;

let anna: TestUser;
let bram: TestUser;
let groep = '';

interface Rij {
  readonly user_id: string;
  readonly display_name: string | null;
  readonly created_at: string;
}

async function rijVanBram(): Promise<Rij | undefined> {
  const { data, error } = await anna.db.rpc('mijn_blokkades');
  expect(error).toBeNull();
  return ((data ?? []) as unknown as readonly Rij[]).find((r) => r.user_id === bram.id);
}

async function blokkeerBram(): Promise<void> {
  const { data, error } = await anna.db.rpc('blokkeer', { p_user: bram.id });
  expect(error).toBeNull();
  expect(data).toEqual({ ok: true });
}

function zetVindbaar(aan: boolean): void {
  psql(`update profiles set vindbaar = ${aan} where id = '${bram.id}'`);
}

function deelEenGroep(status: 'active' | 'inactive'): void {
  groep = psql(`
    insert into groups (name, created_by, invite_code, tz) values ('Geblokkeerd-1079', '${anna.id}', 'gb1079' || substr(md5(random()::text), 1, 8), 'Europe/Amsterdam')
    returning id`).trim().split('\n')[0]?.trim() ?? '';
  psql(`insert into group_members (group_id, user_id, role, status)
        values ('${groep}', '${anna.id}', 'admin', 'active'), ('${groep}', '${bram.id}', 'member', '${status}')`);
}

describe.skipIf(!rlsTestsConfigured)('de lijst Geblokkeerd en de naam — QS8-1079', () => {
  beforeAll(async () => {
    anna = await createTestUser('gb1079-anna');
    bram = await createTestUser('gb1079-bram');
    psql(`update profiles set display_name = 'Bram Geheim' where id = '${bram.id}'`);
  }, TIMEOUT);

  afterEach(async () => {
    await anna.db.rpc('deblokkeer', { p_user: bram.id });
    if (groep !== '') psql(`delete from groups where id = '${groep}'`);
    groep = '';
    zetVindbaar(false);
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  it('onvindbaar en geen gedeelde groep: geen naam, wel de rij met id en datum, en opheffen werkt', async () => {
    zetVindbaar(false);
    await blokkeerBram();

    const rij = await rijVanBram();
    expect(rij?.user_id).toBe(bram.id);
    expect(rij?.display_name).toBeNull();
    expect(Number.isNaN(Date.parse(rij?.created_at ?? ''))).toBe(false);

    const op = await anna.db.rpc('deblokkeer', { p_user: bram.id });
    expect(op.error).toBeNull();
    expect(await rijVanBram()).toBeUndefined();
  }, TIMEOUT);

  it('vindbaar: de naam staat erbij, want die vind je ook via zoeken', async () => {
    zetVindbaar(true);
    await blokkeerBram();
    expect((await rijVanBram())?.display_name).toBe('Bram Geheim');
  }, TIMEOUT);

  it('onvindbaar maar groepsgenoot: de naam staat erbij, want die zie je ook in de ledenlijst', async () => {
    deelEenGroep('active');
    await blokkeerBram();
    expect((await rijVanBram())?.display_name).toBe('Bram Geheim');
  }, TIMEOUT);

  it('onvindbaar en uit de gedeelde groep vertrokken: geen naam meer', async () => {
    deelEenGroep('inactive');
    await blokkeerBram();
    expect((await rijVanBram())?.display_name).toBeNull();
  }, TIMEOUT);

  // ⚠️ QS8-1084 (0449) draaide dit om. Wie jou blokkeerde vind je sinds dan via zoeken, dus de naam staat erbij zoals
  //    bij elke vindbare vreemde; zonder naam verried de lijst wat de zoeklijst niet meer verraadt.
  it('vindbaar en hij blokkeerde jou: de naam staat erbij, zoals bij elke vindbare vreemde', async () => {
    zetVindbaar(true);
    const hij = await bram.db.rpc('blokkeer', { p_user: anna.id });
    expect(hij.data).toEqual({ ok: true });
    try {
      await blokkeerBram();
      expect((await rijVanBram())?.display_name).toBe('Bram Geheim');
    } finally {
      await bram.db.rpc('deblokkeer', { p_user: anna.id });
    }
  }, TIMEOUT);

  it('onvindbaar en actief in een groep zonder jou: geen naam, de groep moet gedeeld zijn', async () => {
    const carla = await createTestUser('gb1079-carla');
    groep = psql(`
      insert into groups (name, created_by, invite_code, tz) values ('Geblokkeerd-1079b', '${carla.id}', 'gb1079' || substr(md5(random()::text), 1, 8), 'Europe/Amsterdam')
      returning id`).trim().split('\n')[0]?.trim() ?? '';
    psql(`insert into group_members (group_id, user_id, role, status)
          values ('${groep}', '${carla.id}', 'admin', 'active'), ('${groep}', '${bram.id}', 'member', 'active')`);
    await blokkeerBram();
    expect((await rijVanBram())?.display_name).toBeNull();
  }, TIMEOUT);

  it('een naamswijziging na het blokkeren lekt niet: onvindbaar blijft zonder naam', async () => {
    await blokkeerBram();
    psql(`update profiles set display_name = 'Bram Nieuw' where id = '${bram.id}'`);
    const rij = await rijVanBram();
    psql(`update profiles set display_name = 'Bram Geheim' where id = '${bram.id}'`);
    expect(rij?.display_name).toBeNull();
  }, TIMEOUT);
});
