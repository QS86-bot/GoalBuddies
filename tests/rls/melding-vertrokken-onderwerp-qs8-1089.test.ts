import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';
import { uitdagingsstarten } from '../../src/modules/buddies/periods';
import { localDateIn, now, type TimeZone } from '../../src/shared/time';

/**
 * De meldingenlijst noemt een vertrokken onderwerp "Een oud-lid" — QS8-1089, migratie 0449.
 *
 * ⚠️⚠️ **De belofte:** `openstaande_meldingen()` geeft de naam van het onderwerp alleen zolang dat nog lid is van de
 *    groep van de melding (besluit Quinten 30-12, dezelfde toets als QS8-1082). Daarvóór kon een beheerder de afspraak
 *    van een vertrokken starter zelf melden en in deze lijst diens naam van NU lezen, ook na een naamswijziging en
 *    onvindbaar worden, zolang hij de melding openliet (security-review QS8-1082, M1).
 *
 * ⚠️ **Op de naad, met echte JWT's.** Starten, vertrekken, melden en lezen gaan als de gebruiker zelf. Alleen de
 *    beheerdersrol en de naamswijziging zet de toets als eigenaar.
 *
 * ⚠️ **Twee routes naar vertrokken**: `verlaat_groep()` wist de rij in `group_members`, `verwijder_lid()` laat haar op
 *    `inactive` staan. Een toets die alleen de eerste dekt, laat een functie door die elke rij als lid telt.
 *
 * 📏 IJKING (30-12-2026), één mutatie per tak in de lokale functie:
 *    - de `exists (…)` uit `onderwerp_naam` weggehaald (de oude 0398): "vertrokken" en "uit de groep gezet" rood;
 *    - `m.status <> 'inactive'` weggehaald (op beide plekken): alleen "uit de groep gezet" rood;
 *    - `onderwerp_vertrokken` vast op `false`: "vertrokken" en "uit de groep gezet" rood;
 *    - `onderwerp_vertrokken` vast op `true`: "nog lid" rood.
 *    Route c (platformbeheerder): de lidtoets weg uit `onderwerp_naam` maakt ook dat geval rood.
 */

const TIMEOUT = 240_000;
const ZONE: TimeZone = 'Europe/Amsterdam';
const DAG = new Date(`${localDateIn(ZONE, now())}T12:00:00Z`).getUTCDay();
const TEKST = 'Wie meedoet, plant elke week een weekdoel.';

interface Melding {
  readonly id: string;
  readonly group_id: string;
  readonly subject_id: string;
  readonly onderwerp_naam: string | null;
  readonly onderwerp_vertrokken: boolean;
}

async function roep<T>(wie: TestUser, functie: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await wie.db.rpc(functie as never, args as never);
  expect(error, `${functie}: ${error?.message ?? ''}`).toBeNull();
  return data as unknown as T;
}

describe.runIf(rlsTestsConfigured)('een vertrokken onderwerp in de meldingenlijst (QS8-1089)', () => {
  let anna: TestUser; // beheerder, schrijft de afspraak en vertrekt: het onderwerp
  let bram: TestUser; // lid, meldt
  let dirk: TestUser; // tweede beheerder: leest de lijst
  let groep = '';
  let uitdaging = '';

  beforeEach(async () => {
    [anna, bram, dirk] = await Promise.all([
      createTestUser('mv1089-anna'),
      createTestUser('mv1089-bram'),
      createTestUser('mv1089-dirk'),
    ]);
    const g = await roep<{ ok?: boolean; group?: { id: string; invite_code: string } }>(anna, 'create_group', {
      group_name: 'Melding-1089',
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
    uitdaging = (await roep<{ actief: { id: string } }>(bram, 'groepsuitdaging', { p_group_id: groep })).actief.id;
    expect(
      await roep(bram, 'meld_uitdaging', { p_group_id: groep, p_uitdaging_id: uitdaging, p_reden: 'inappropriate' }),
    ).toEqual({ ok: true });
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  async function melding(): Promise<Melding> {
    const lijst = await roep<Melding[]>(dirk, 'openstaande_meldingen', { p_limit: 100 });
    const mijn = lijst.filter((m) => m.group_id === groep);
    expect(mijn).toHaveLength(1);
    return mijn[0]!;
  }

  it('nog lid: de naam staat erbij en het onderwerp is niet vertrokken', async () => {
    const m = await melding();
    expect(m.subject_id).toBe(anna.id);
    expect(m.onderwerp_naam).toContain('mv1089-anna');
    expect(m.onderwerp_vertrokken).toBe(false);
  }, TIMEOUT);

  it('vertrokken: geen naam meer, ook niet de nieuwe, wel vertrokken, en de uuid blijft voor het afhandelen', async () => {
    expect(await roep(anna, 'verlaat_groep', { p_group_id: groep, p_bevestigd: true })).toMatchObject({ ok: true });
    psql(`update profiles set display_name = 'Anna Nieuwe Naam', vindbaar = false where id = '${anna.id}'`);

    const m = await melding();
    expect(m).toMatchObject({ subject_id: anna.id, onderwerp_naam: null, onderwerp_vertrokken: true });
    expect(JSON.stringify(m)).not.toContain('Anna Nieuwe Naam');
    expect(await roep(dirk, 'handel_melding_af', { p_report_id: m.id, p_status: 'reviewed' })).toMatchObject({ ok: true });
  }, TIMEOUT);

  it('uit de groep gezet: de rij blijft als inactive staan, en dat telt niet als lid', async () => {
    expect(
      await roep(dirk, 'verwijder_lid', { p_group_id: groep, p_user_id: anna.id, p_bevestigd: true }),
    ).toMatchObject({ ok: true });
    expect(psql(`select status from group_members where group_id = '${groep}' and user_id = '${anna.id}'`).trim()).toBe(
      'inactive',
    );

    expect(await melding()).toMatchObject({ onderwerp_naam: null, onderwerp_vertrokken: true });
  }, TIMEOUT);

  // ⚠️ Route c (0398): meldt de enige andere beheerder, dan leest de platformbeheerder mee. De toets op de naam hangt
  //    aan het onderwerp en niet aan de lezer; zonder dit geval bewaakte niets dat, mocht de functie ooit per route
  //    uitgesplitst worden (security-review QS8-1089, Laag 3).
  it('ook de platformbeheerder (route c) ziet een vertrokken onderwerp zonder naam', async () => {
    const platform = await createTestUser('mv1089-platform');
    const zet = await adminDb().from('profiles').update({ platform_beheerder: true } as never).eq('id', platform.id);
    expect(zet.error).toBeNull();
    expect(
      await roep(dirk, 'meld_uitdaging', { p_group_id: groep, p_uitdaging_id: uitdaging, p_reden: 'other' }),
    ).toEqual({ ok: true });
    const route = async () =>
      (await roep<Melding[]>(platform, 'openstaande_meldingen', { p_limit: 100 })).filter((m) => m.group_id === groep);

    const voor = await route();
    expect(voor).toHaveLength(1);
    expect(voor[0]!.onderwerp_naam).toContain('mv1089-anna');

    expect(await roep(anna, 'verlaat_groep', { p_group_id: groep, p_bevestigd: true })).toMatchObject({ ok: true });
    expect(await route()).toMatchObject([{ subject_id: anna.id, onderwerp_naam: null, onderwerp_vertrokken: true }]);
  }, TIMEOUT);
});
