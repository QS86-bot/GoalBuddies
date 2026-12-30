/**
 * Wie je blokkeerde, vind je en kun je terug blokkeren, en aan niets is te zien dát hij jou blokkeerde — QS8-1084.
 *
 * Besluit van Quinten (30-12-2026, optie 1): een blokkade verbergt alleen nog wie jíj blokkeerde. Migratie 0449 zet
 * dat in `vindbaar_voor_mij()`, de ene vraag "zie ik deze vreemde?", en in `mijn_blokkades()`.
 *
 * ⚠️⚠️ **De vorm van de toets is een vergelijking, en dat is de belofte.** "Aan niets is te zien dat A B blokkeerde"
 *    is geen eigenschap van één functie: het is dat B's blik op A gelijk is aan B's blik op C, een vindbare vreemde
 *    zonder blokkade. Daarom loopt elke toets hieronder over A én C, en eist hij hetzelfde antwoord. Een toets die
 *    alleen A bekijkt ("B vindt A") bleef groen als de uitnodigknop of de foto bij A anders deed.
 *    Regel 18 vraag 1 en 3.
 *
 * ⚠️ **De oppervlakken zijn die waar `vindbaar_voor_mij()` in zit, plus wat een vreemde verder kan proberen:**
 *    `zoek_mensen()`, de foto (`avatars_select`), `profiel_van_lid()`, `uitnodigbare_groepen_voor()`,
 *    `nodig_uit_voor_groep()` en `mijn_blokkades()` na het terug blokkeren. En de andere helft: A blijft beschermd,
 *    want hij ziet B's uitnodiging nooit en B staat niet in zijn zoeklijst.
 *
 * IJKING (met de hand, 30-12-2026): de omgekeerde tak in `vindbaar_voor_mij()` teruggezet → "vindt A" en de
 * vergelijking rood; de omgekeerde tak in `mijn_blokkades()` teruggezet → de lijsttoets rood; de `if` om de insert in
 * `nodig_uit_voor_groep()` weggehaald → de deblokkeertoets rood (security-review QS8-1084, Middel 1).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

const beschikbaar =
  rlsTestsConfigured &&
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'vindbaar_voor_mij'", import.meta.url);

const STAM = `Tb${Math.random().toString(36).slice(2, 8)}`;

async function rpc<T>(wie: TestUser, naam: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  expect(error).toBeNull();
  return data as T;
}

/** SQL alsof PostgREST het namens deze gebruiker doet: rol én claims (zelfde vorm als `avatarbucket.test.ts`). */
function als(userId: string, sql: string): string {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' }).replace(/'/g, "''");
  const uit = psql(`begin;
     select set_config('request.jwt.claims', '${claims}', true);
     set local role authenticated;
     ${sql};
     rollback;`);
  return uit.split('\n').slice(1).join('\n').trim();
}

async function vreemde(label: string, naam: string): Promise<TestUser> {
  const u = await createTestUser(label);
  psql(`update public.profiles set display_name = '${STAM}${naam}', vindbaar = true where id = '${u.id}'`);
  // Een foto, zodat de policy op de foto iets te weigeren heeft.
  psql(`insert into storage.objects (bucket_id, name) values ('avatars', '${u.id}/foto.png')`);
  return u;
}

const zoek = (wie: TestUser, naam: string) =>
  rpc<{ id: string; display_name: string; avatar_url: string | null }[]>(wie, 'zoek_mensen', { p_term: `${STAM}${naam}` });
const fotos = (wie: TestUser, van: TestUser): string =>
  als(wie.id, `select count(*) from storage.objects where bucket_id = 'avatars' and name like '${van.id}/%'`);

describe.skipIf(!beschikbaar)('terug blokkeren zonder dat de blokkade te zien is (QS8-1084)', () => {
  let a: TestUser; // blokkeerde b
  let b: TestUser; // de geblokkeerde
  let c: TestUser; // een vindbare vreemde zonder blokkade: de maat
  let groep = '';

  beforeAll(async () => {
    [a, b, c] = await Promise.all([
      vreemde('terugblok-a', 'Anouk'),
      vreemde('terugblok-b', 'Bas'),
      vreemde('terugblok-c', 'Cor'),
    ]);
    expect(await rpc<{ ok: boolean }>(a, 'blokkeer', { p_user: b.id })).toEqual({ ok: true });

    const uit = await rpc<{ ok?: boolean; group?: { id: string } }>(b, 'create_group', { group_name: `${STAM} groep` });
    if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(uit)}`);
    groep = uit.group.id;
    registreerGroep(groep);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    psql(`delete from storage.objects where bucket_id = 'avatars' and name like any (array[
            '${a.id}/%', '${b.id}/%', '${c.id}/%'])`);
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'B vindt A in de zoeklijst, met dezelfde kolommen als elke vreemde',
    async () => {
      const [opA, opC] = await Promise.all([zoek(b, 'Anouk'), zoek(b, 'Cor')]);
      expect(opA.map((r) => r.id)).toEqual([a.id]);
      expect(opC.map((r) => r.id)).toEqual([c.id]);
      expect(Object.keys(opA[0] ?? {}).sort()).toEqual(Object.keys(opC[0] ?? {}).sort());
    },
    TEST_TIMEOUT,
  );

  it(
    'aan niets is te zien dat A B blokkeerde: elk oppervlak geeft voor A wat het voor C geeft',
    async () => {
      // De foto.
      expect(fotos(b, a)).toBe(fotos(b, c));
      expect(fotos(b, a)).toBe('1');

      // Het profiel: zonder gedeelde groep voor allebei niets.
      expect(await rpc<unknown[]>(b, 'profiel_van_lid', { p_user: a.id })).toEqual(
        await rpc<unknown[]>(b, 'profiel_van_lid', { p_user: c.id }),
      );

      // Uitnodigen vanaf het profiel: dezelfde groepen, en hetzelfde antwoord.
      const groepenA = await rpc<unknown[]>(b, 'uitnodigbare_groepen_voor', { p_ontvanger: a.id });
      const groepenC = await rpc<unknown[]>(b, 'uitnodigbare_groepen_voor', { p_ontvanger: c.id });
      expect(groepenA).toEqual(groepenC);
      expect(groepenA).toHaveLength(1);

      const uitA = await rpc<unknown>(b, 'nodig_uit_voor_groep', { p_ontvanger: a.id, p_group_id: groep, p_bevestigd: true });
      const uitC = await rpc<unknown>(b, 'nodig_uit_voor_groep', { p_ontvanger: c.id, p_group_id: groep, p_bevestigd: true });
      expect(uitA).toEqual(uitC);
      expect(uitA).toEqual({ ok: true });
    },
    TEST_TIMEOUT,
  );

  it(
    'A blijft beschermd: hij ziet de uitnodiging van B niet en vindt B niet',
    async () => {
      // C ziet de zijne wel; dat is de maat dat de vraag er echt ligt.
      expect(await rpc<unknown[]>(c, 'mijn_groepsuitnodigingen')).toHaveLength(1);
      expect(await rpc<unknown[]>(a, 'mijn_groepsuitnodigingen')).toEqual([]);
      expect(await zoek(a, 'Bas')).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'een uitnodiging uit de blokkadetijd wordt niet bewaard, en verschijnt dus ook niet na het deblokkeren',
    async () => {
      // De uitnodiging van B aan A (vorige toets) is voor B gelukt, maar er staat geen rij: de blokkade van A gold.
      expect(
        psql(`select count(*) from public.groepsuitnodigingen where uitnodiger_id = '${b.id}' and ontvanger_id = '${a.id}'`),
      ).toBe('0');
      expect(
        psql(`select count(*) from public.groepsuitnodigingen where uitnodiger_id = '${b.id}' and ontvanger_id = '${c.id}'`),
      ).toBe('1');

      expect(await rpc<unknown>(a, 'deblokkeer', { p_user: b.id })).toEqual({ ok: true });
      expect(await rpc<unknown[]>(a, 'mijn_groepsuitnodigingen')).toEqual([]);
      expect(await rpc<unknown[]>(c, 'mijn_groepsuitnodigingen')).toHaveLength(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'B kan A blokkeren, en daarna staat A in zijn lijst met naam, zoals C',
    async () => {
      expect(await rpc<unknown>(b, 'blokkeer', { p_user: a.id })).toEqual({ ok: true });
      expect(await rpc<unknown>(b, 'blokkeer', { p_user: c.id })).toEqual({ ok: true });
      expect(
        psql(`select count(*) from public.user_blocks where blocker_id = '${b.id}' and blocked_id = '${a.id}'`),
      ).toBe('1');

      const lijst = await rpc<{ user_id: string; display_name: string | null }[]>(b, 'mijn_blokkades');
      const naam = (id: string) => lijst.find((r) => r.user_id === id)?.display_name;
      expect(naam(a.id)).toBe(`${STAM}Anouk`);
      expect(naam(c.id)).toBe(`${STAM}Cor`);

      // En nu verbergt zijn eigen blokkade ze allebei, op dezelfde manier.
      expect(await zoek(b, 'Anouk')).toEqual([]);
      expect(await zoek(b, 'Cor')).toEqual([]);
      expect(fotos(b, a)).toBe(fotos(b, c));
      expect(fotos(b, a)).toBe('0');
    },
    TEST_TIMEOUT,
  );
});
