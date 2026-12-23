import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { klassementenCursor, leesKlassementenCursor, naarKlassementenRij, type KlassementenRij } from '../../src/modules/buddies/klassementen-vorm';

import { adminDb, createTestUser, oudeKlassementregel, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * "Alle klassementen" bladert op een waarde: wie tussen twee bladzijden een groep kwijtraakt, mist er geen — QS8-869 (0358).
 *
 * ⚠️ **De belofte is een eigenschap van de naad tussen twee bladzijden**, niet van één aanroep: elke bladzijde apart was onder de
 *    offset van 0338 ook correct. 📏 Gemeten op 0338 (09-12-2026, kop van 0358): vijf groepen, twee per bladzijde, de kijker verlaat
 *    een groep van bladzijde één, en bladzijde twee begon bij de vierde groep; de derde werd stil overgeslagen.
 *
 * ⚠️ **De cursor gaat hier door dezelfde twee functies als in de app** (`naarKlassementenRij`, `klassementenCursor`,
 *    `leesKlassementenCursor`), zodat de toets ook de tekstvorm van de cursor raakt: PostgREST geeft `cursor_at` met microseconden,
 *    en die moeten ongeschonden terug. Alleen `fetchMijnKlassementen()` zelf zit er niet tussen: die bouwt zijn client uit `supabase()`;
 *    de regel voor de volgende bladzijde toetst `src/modules/buddies/klassementen-fetch.test.ts`.
 *
 * Wat er tussen twee bladzijden gebeurt, in vier varianten: de kijker verlaat een groep, een beheerder zet het klassement uit, de kijker
 * wordt ergens lid, en er gebeurt niets.
 *
 * IJKING (met de hand, 09-12-2026, op de lokale stack met `create or replace` van de gemuteerde 0358): de cursorvergelijking weghalen
 * -> vijf van de zes vallen om (bladzijde twee herhaalt bladzijde één); de vergelijking vervangen door een vaste `offset 2` (de vorm van
 * 0338 voor bladzijde twee) -> dezelfde vijf, waaronder 'verlaten' en 'klassement uit'; `total_groups` ná de cursor tellen
 * (`count(*) over ()` in `mijn`) -> 'het totaal' valt om; in `klassementenCursor` de tijd door `new Date(...).toISOString()` halen
 * -> vier vallen om, waaronder 'dezelfde milliseconde'. Daarnaast het oorspronkelijke gebrek op 0338 zelf: zie de kop van 0358.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const PER_BLADZIJDE = 2;

interface Groep {
  readonly id: string;
  readonly code: string;
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<Groep> {
  const g = await eigenaar.db.rpc('create_group', { group_name: naam, zichtbaarheid: 'beschermd' });
  const d = g.data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(g.data)}`);
  registreerGroep(d.group.id);
  await oudeKlassementregel(d.group.id);
  return { id: d.group.id, code: d.group.invite_code };
}

async function laatMeedoen(wie: TestUser, groep: Groep): Promise<void> {
  const mee = await wie.db.rpc('join_group_with_code', { code: groep.code });
  if ((mee.data as { ok?: boolean } | null)?.ok !== true) throw new Error(`lid worden: ${JSON.stringify(mee.data)}`);
}

/** Eén bladzijde zoals de app hem leest: de cursor als tekst erin, de rijen door de parser, de cursor van de laatste rij eruit. */
async function bladzijde(wie: TestUser, na: string | null): Promise<{ readonly groepen: string[]; readonly rijen: KlassementenRij[]; readonly volgende: string | null }> {
  const cursor = leesKlassementenCursor(na);
  const args: Record<string, unknown> = { p_limit: PER_BLADZIJDE };
  if (cursor !== null) {
    args.p_na_at = cursor.naAt;
    args.p_na_id = cursor.naId;
  }
  const { data, error } = await wie.db.rpc('mijn_klassementen' as never, args as never);
  expect(error, JSON.stringify(error)).toBeNull();
  const ruw = (data ?? []) as unknown[];
  const rijen = ruw.map((r) => naarKlassementenRij(r as never)).filter((r): r is KlassementenRij => r !== null);
  expect(rijen.length, 'de parser liet rijen vallen').toBe(ruw.length);
  const groepen = [...new Set(rijen.map((r) => r.groupId))];
  const laatste = rijen.at(-1);
  return { groepen, rijen, volgende: laatste === undefined ? null : klassementenCursor(laatste) };
}

/** De kijker is lid van vijf groepen met een klassement, in een vaste volgorde van lid worden. */
async function vijfGroepen(label: string): Promise<{ readonly kijker: TestUser; readonly beheerder: TestUser; readonly groepen: readonly Groep[] }> {
  const [beheerder, kijker] = await Promise.all([createTestUser(`${label}-beh`), createTestUser(`${label}-kijk`)]);
  const groepen: Groep[] = [];
  for (let i = 0; i < 5; i++) {
    const g = await maakGroep(beheerder, `${label.toUpperCase()}-${i}`);
    await laatMeedoen(kijker, g);
    groepen.push(g);
  }
  return { kijker, beheerder, groepen };
}

describe.runIf(rlsTestsConfigured)('mijn_klassementen(): bladeren op een cursor (QS8-869)', () => {
  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  let rustig: Awaited<ReturnType<typeof vijfGroepen>>;
  let verlaat: Awaited<ReturnType<typeof vijfGroepen>>;
  let uitgezet: Awaited<ReturnType<typeof vijfGroepen>>;
  let nieuw: Awaited<ReturnType<typeof vijfGroepen>>;

  beforeAll(async () => {
    [rustig, verlaat, uitgezet, nieuw] = await Promise.all([
      vijfGroepen('mkc-rust'),
      vijfGroepen('mkc-verl'),
      vijfGroepen('mkc-uit'),
      vijfGroepen('mkc-nieuw'),
    ]);
  }, SETUP_TIMEOUT);

  it('zonder tussenkomst: drie bladzijden geven alle vijf groepen precies één keer, in de volgorde van lid worden', async () => {
    const { kijker, groepen } = rustig;
    const een = await bladzijde(kijker, null);
    const twee = await bladzijde(kijker, een.volgende);
    const drie = await bladzijde(kijker, twee.volgende);
    expect([...een.groepen, ...twee.groepen, ...drie.groepen]).toEqual(groepen.map((g) => g.id));
  }, TEST_TIMEOUT);

  it('verlaten: wie tussen twee bladzijden een groep van bladzijde één verlaat, mist op bladzijde twee niets', async () => {
    const { kijker, groepen } = verlaat;
    const een = await bladzijde(kijker, null);
    expect(een.groepen).toEqual([groepen[0]?.id, groepen[1]?.id]);

    const weg = await kijker.db.rpc('verlaat_groep', { p_group_id: groepen[0]?.id ?? '', p_bevestigd: true });
    expect((weg.data as { ok?: boolean } | null)?.ok, JSON.stringify(weg.data)).toBe(true);

    const twee = await bladzijde(kijker, een.volgende);
    expect(twee.groepen, 'een groep werd stil overgeslagen').toEqual([groepen[2]?.id, groepen[3]?.id]);
    const drie = await bladzijde(kijker, twee.volgende);
    expect(drie.groepen).toEqual([groepen[4]?.id]);
  }, TEST_TIMEOUT);

  it('klassement uit: een beheerder die tussen twee bladzijden het klassement van een getoonde groep uitzet, laat niets overslaan', async () => {
    const { kijker, beheerder, groepen } = uitgezet;
    const een = await bladzijde(kijker, null);

    const zet = await beheerder.db.rpc('zet_groepsklassement', { p_group_id: groepen[1]?.id ?? '', p_aan: false, p_bevestigd: true });
    expect((zet.data as { ok?: boolean } | null)?.ok, JSON.stringify(zet.data)).toBe(true);

    const twee = await bladzijde(kijker, een.volgende);
    expect(twee.groepen, 'een groep werd stil overgeslagen').toEqual([groepen[2]?.id, groepen[3]?.id]);
  }, TEST_TIMEOUT);

  it('lid worden: een groep waar je tussen twee bladzijden lid van wordt, komt achteraan en niets komt dubbel', async () => {
    const { kijker, beheerder, groepen } = nieuw;
    const een = await bladzijde(kijker, null);
    const erbij = await maakGroep(beheerder, 'MKC-NIEUW-erbij');
    await laatMeedoen(kijker, erbij);

    const twee = await bladzijde(kijker, een.volgende);
    const drie = await bladzijde(kijker, twee.volgende);
    const alles = [...een.groepen, ...twee.groepen, ...drie.groepen];
    expect(alles).toEqual([...groepen.map((g) => g.id), erbij.id]);
  }, TEST_TIMEOUT);

  it('het totaal is dat van al je groepen met een klassement, ook op een latere bladzijde', async () => {
    const { kijker } = rustig;
    const een = await bladzijde(kijker, null);
    const twee = await bladzijde(kijker, een.volgende);
    expect(new Set([...een.rijen, ...twee.rijen].map((r) => r.totaalGroepen))).toEqual(new Set([5]));
  }, TEST_TIMEOUT);

  it('dezelfde milliseconde: twee groepen die maar microseconden na elkaar beginnen, worden geen van beide overgeslagen of herhaald', async () => {
    const { kijker, groepen } = rustig;
    // De eerste twee lidmaatschappen van de kijker één microseconde uit elkaar, in dezelfde milliseconde.
    const basis = '2026-01-01T00:00:00.000123+00:00';
    const vlak = '2026-01-01T00:00:00.000124+00:00';
    for (const [groep, moment] of [[groepen[0], basis], [groepen[1], vlak]] as const) {
      const r = await adminDb().from('group_members').update({ joined_at: moment } as never).eq('group_id', groep?.id ?? '').eq('user_id', kijker.id);
      expect(r.error, JSON.stringify(r.error)).toBeNull();
    }
    const een = await bladzijde(kijker, null);
    // Eén groep per keer, zodat de cursor precies tussen de twee microseconden valt.
    const args = (na: string | null) => {
      const c = leesKlassementenCursor(na);
      return c === null ? { p_limit: 1 } : { p_limit: 1, p_na_at: c.naAt, p_na_id: c.naId };
    };
    const eerste = await kijker.db.rpc('mijn_klassementen' as never, args(null) as never);
    const rij = naarKlassementenRij(((eerste.data ?? []) as unknown[])[0] as never);
    expect(rij?.groupId).toBe(groepen[0]?.id);
    expect(rij?.cursorAt, 'PostgREST gaf geen microseconden terug').toMatch(/\.000123\+/);
    const tweede = await kijker.db.rpc('mijn_klassementen' as never, args(rij === null ? null : klassementenCursor(rij)) as never);
    const groepTwee = ((tweede.data ?? []) as { group_id: string }[])[0]?.group_id;
    expect(groepTwee, 'de groep in dezelfde milliseconde werd overgeslagen of herhaald').toBe(groepen[1]?.id);
    expect(een.groepen).toEqual([groepen[0]?.id, groepen[1]?.id]);
  }, TEST_TIMEOUT);
});
