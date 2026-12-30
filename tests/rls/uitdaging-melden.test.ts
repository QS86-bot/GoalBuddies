import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, psqlParallel, stackBeschikbaarOfFaal } from './psql-stack';
import { uitdagingsstarten } from '../../src/modules/buddies/periods';
import { addDays, localDateIn, now, type TimeZone } from '../../src/shared/time';

/**
 * De afspraak van een uitdaging is apart te melden en de banner noemt wie hem schreef — QS8-948, migratie 0398.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel:** de melding gaat over de schrijver, draagt de tekst die de melder
 *    zag, overleeft het stoppen, bereikt een beoordelaar die niet de schrijver is, en niemand anders ziet er iets van.
 *
 * Met de hand gebroken: zie de PR.
 */

const SETUP_TIMEOUT = 240_000;
const ZONE: TimeZone = 'Europe/Amsterdam';
const DAG = new Date(`${localDateIn(ZONE, now())}T12:00:00Z`).getUTCDay();
const TEKST = 'Wie meedoet, plant elke week een weekdoel.';

interface Uit {
  readonly ok?: boolean;
  readonly reason?: string;
}
interface Actief {
  readonly id: string;
  readonly regels: string | null;
  readonly schrijver: string | null;
  readonly van_mij: boolean;
}
interface Groep {
  readonly id: string;
  readonly code: string;
}

async function roep<T = Uit>(wie: TestUser, functie: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await wie.db.rpc(functie as never, args as never);
  expect(error, `${functie}: ${error?.message ?? ''}`).toBeNull();
  return data as unknown as T;
}

async function maakGroep(wie: TestUser, naam: string): Promise<Groep> {
  const g = await wie.db.rpc('create_group', { group_name: naam, huddle_day: DAG, tz: ZONE, zichtbaarheid: 'beschermd' });
  const d = g.data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(g)}`);
  registreerGroep(d.group.id);
  return { id: d.group.id, code: d.group.invite_code };
}

async function laatMeedoen(wie: TestUser, code: string): Promise<void> {
  const mee = await wie.db.rpc('join_group_with_code', { code });
  if ((mee.data as { ok?: boolean } | null)?.ok !== true) throw new Error(`lid worden: ${JSON.stringify(mee)}`);
}

async function maakBeheerder(groep: Groep, wie: TestUser): Promise<void> {
  const r = await adminDb().from('group_members').update({ role: 'admin' }).eq('group_id', groep.id).eq('user_id', wie.id);
  expect(r.error).toBeNull();
}

async function start(wie: TestUser, groep: Groep, regels: string | null = TEKST): Promise<void> {
  const uit = await roep(wie, 'start_groepsuitdaging', {
    p_group_id: groep.id,
    p_start: uitdagingsstarten({ huddle_day: DAG, tz: ZONE }, now()).lopend,
    p_weken: 4,
    p_regels: regels,
    p_bevestigd: true,
  });
  expect(uit).toMatchObject({ ok: true });
}

const actief = async (wie: TestUser, groep: Groep): Promise<Actief> =>
  (await roep<{ actief: Actief }>(wie, 'groepsuitdaging', { p_group_id: groep.id })).actief;

const meld = (wie: TestUser, groep: Groep, id: string, over: Record<string, unknown> = {}) =>
  roep(wie, 'meld_uitdaging', { p_group_id: groep.id, p_uitdaging_id: id, p_reden: 'inappropriate', ...over });

async function meldingen(groep: Groep) {
  const r = await adminDb()
    .from('reports')
    .select('reporter_id, subject_id, bericht_kopie, message_id, soort' as never)
    .eq('group_id', groep.id);
  expect(r.error).toBeNull();
  return r.data as unknown as Record<string, unknown>[];
}

async function regelsInDeTabel(groep: Groep): Promise<(string | null)[]> {
  const r = await adminDb().from('group_challenges' as never).select('regels').eq('group_id' as never, groep.id as never);
  expect(r.error).toBeNull();
  return (r.data as unknown as { regels: string | null }[]).map((x) => x.regels);
}

describe.runIf(rlsTestsConfigured)('de afspraak van een uitdaging melden (0398)', () => {
  let anna: TestUser; // beheerder en schrijver
  let bram: TestUser; // lid
  let dirk: TestUser; // tweede beheerder
  let cor: TestUser; // geen lid

  beforeEach(async () => {
    [anna, bram, dirk, cor] = await Promise.all([
      createTestUser('meld-anna'),
      createTestUser('meld-bram'),
      createTestUser('meld-dirk'),
      createTestUser('meld-cor'),
    ]);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  async function groep(naam: string): Promise<Groep> {
    const g = await maakGroep(anna, naam);
    await laatMeedoen(bram, g.code);
    await laatMeedoen(dirk, g.code);
    await maakBeheerder(g, dirk);
    return g;
  }

  it('noemt de schrijver aan elk lid en zegt alleen tegen de schrijver dat het van hem is', async () => {
    const g = await groep('Meld-naam');
    await start(anna, g);
    const vanBram = await actief(bram, g);
    expect(vanBram).toMatchObject({ regels: TEKST, van_mij: false });
    expect(vanBram.schrijver).toContain('meld-anna');
    expect((await actief(anna, g)).van_mij).toBe(true);
  });

  it('noemt niemand als er geen afspraak is', async () => {
    const g = await groep('Meld-zonder');
    await start(anna, g, null);
    expect(await actief(bram, g)).toMatchObject({ regels: null, schrijver: null });
    expect(await meld(bram, g, (await actief(bram, g)).id)).toEqual({ ok: false, reason: 'unknown_challenge' });
    expect(await meldingen(g)).toEqual([]);
  });

  it('maakt een melding over de schrijver met een kopie, die het stoppen overleeft', async () => {
    const g = await groep('Meld-kopie');
    await start(anna, g);
    expect(await meld(bram, g, (await actief(bram, g)).id, { p_toelichting: 'er staat iets raars' })).toEqual({ ok: true });
    await roep(anna, 'stop_groepsuitdaging', { p_group_id: g.id, p_bevestigd: true });
    expect(await regelsInDeTabel(g)).toEqual([]);
    expect(await meldingen(g)).toEqual([
      { reporter_id: bram.id, subject_id: anna.id, bericht_kopie: TEKST, message_id: null, soort: 'uitdaging' },
    ]);
  });

  it('komt aan bij de andere beheerder met de soort, en bij de schrijver en het lid niet', async () => {
    const g = await groep('Meld-aankomst');
    await start(anna, g);
    await meld(bram, g, (await actief(bram, g)).id);
    const lees = async (wie: TestUser) =>
      (await roep<{ group_id: string; soort: string; bericht_kopie: string }[]>(wie, 'openstaande_meldingen', {})).filter(
        (r) => r.group_id === g.id,
      );
    expect(await lees(dirk)).toMatchObject([{ soort: 'uitdaging', bericht_kopie: TEKST }]);
    expect(await lees(anna)).toEqual([]);
    expect(await lees(bram)).toEqual([]);
  });

  // Besluit Quinten 23-12-2026: is de melder de enige andere beheerder, dan leest ook de platformbeheerder mee.
  async function platform(): Promise<TestUser> {
    const p = await createTestUser('meld-platform');
    const r = await adminDb().from('profiles').update({ platform_beheerder: true } as never).eq('id', p.id);
    expect(r.error).toBeNull();
    return p;
  }

  const open = async (wie: TestUser, groep: Groep) =>
    (await roep<{ id: string; group_id: string; soort: string; meldingen_over_onderwerp: number }[]>(wie, 'openstaande_meldingen', { p_limit: 100 })).filter(
      (r) => r.group_id === groep.id,
    );

  it('brengt een melding van de enige andere beheerder bij de platformbeheerder, die hem kan afhandelen', async () => {
    const g = await groep('Meld-platform');
    const p = await platform();
    await start(anna, g);
    await meld(dirk, g, (await actief(dirk, g)).id);
    const rijen = await open(p, g);
    expect(rijen).toMatchObject([{ soort: 'uitdaging' }]);
    expect(await open(anna, g)).toEqual([]);
    // Een gewone buitenstaander is geen platformbeheerder en komt er niet bij.
    const id = rijen[0]!.id;
    expect(await roep(cor, 'handel_melding_af', { p_report_id: id, p_status: 'dismissed' })).toMatchObject({ ok: false });
    expect(await roep(p, 'handel_melding_af', { p_report_id: rijen[0]!.id, p_status: 'reviewed' })).toEqual({ ok: true });
  });

  it('houdt de platformbeheerder erbuiten als de groep het zelf kan', async () => {
    const g = await groep('Meld-kan-zelf');
    const p = await platform();
    await start(anna, g);
    await meld(bram, g, (await actief(bram, g)).id); // dirk kan dit
    expect(await open(p, g)).toEqual([]);
    const id = (await open(dirk, g))[0]!.id;
    expect(await roep(p, 'handel_melding_af', { p_report_id: id, p_status: 'dismissed' })).toMatchObject({ ok: false });
    await maakBeheerder(g, bram); // derde beheerder
    await meld(dirk, g, (await actief(dirk, g)).id);
    expect(await open(p, g)).toEqual([]);
  });

  it('opent de derde route niet voor een melding over een lid', async () => {
    const g = await groep('Meld-lid');
    const p = await platform();
    await roep(dirk, 'meld', { p_group_id: g.id, p_subject_id: anna.id, p_reden: 'other' });
    await roep(dirk, 'meld', { p_group_id: g.id, p_subject_id: bram.id, p_reden: 'other' });
    expect(await open(p, g)).toEqual([]);
    // Ook de afhandeling niet: de lezer en de schrijver hebben elk hun eigen tak.
    for (const rij of await open(dirk, g)) {
      expect(await roep(p, 'handel_melding_af', { p_report_id: rij.id, p_status: 'dismissed' })).toMatchObject({ ok: false });
    }
  });

  it('telt voor de platformbeheerder alleen de meldingen die hij zelf mag zien', async () => {
    const g = await groep('Meld-teller');
    const p = await platform();
    await start(anna, g);
    await roep(bram, 'meld', { p_group_id: g.id, p_subject_id: anna.id, p_reden: 'other' });
    await meld(dirk, g, (await actief(dirk, g)).id);
    expect(await open(p, g)).toMatchObject([{ soort: 'uitdaging', meldingen_over_onderwerp: 1 }]);
    expect((await open(dirk, g))[0]).toMatchObject({ meldingen_over_onderwerp: 2 });
  });

  it('brengt hem ook bij de platformbeheerder als de schrijver de groep verliet', async () => {
    const g = await groep('Meld-weg');
    const p = await platform();
    await start(anna, g);
    expect(await roep(anna, 'verlaat_groep', { p_group_id: g.id, p_bevestigd: true })).toMatchObject({ ok: true });
    await meld(dirk, g, (await actief(dirk, g)).id);
    expect(await open(p, g)).toMatchObject([{ soort: 'uitdaging' }]);
  });

  it('weigert de schrijver, een buitenstaander en een uitdaging van een andere groep', async () => {
    const g = await groep('Meld-weiger');
    const ander = await maakGroep(anna, 'Meld-ander');
    await start(anna, g);
    await start(anna, ander);
    const id = (await actief(bram, g)).id;
    const idAnder = (await actief(anna, ander)).id;
    expect(await meld(anna, g, id)).toEqual({ ok: false, reason: 'self' });
    expect(await meld(cor, g, id)).toEqual({ ok: false, reason: 'not_member' });
    expect(await meld(bram, g, idAnder)).toEqual({ ok: false, reason: 'unknown_challenge' });
    expect(await meld(cor, ander, idAnder)).toEqual({ ok: false, reason: 'not_member' });
    expect(await meldingen(g)).toEqual([]);
    expect(await meldingen(ander)).toEqual([]);
  });

  it('weigert een afgelopen uitdaging, ook als de tekst nog niet gewist is', async () => {
    const g = await groep('Meld-oud');
    const vandaag = localDateIn(ZONE, now());
    const r = await adminDb()
      .from('group_challenges' as never)
      .insert({ group_id: g.id, starts_on: addDays(vandaag, -28), ends_on: addDays(vandaag, -1), regels: TEKST, started_by: anna.id } as never)
      .select('id')
      .single();
    expect(r.error).toBeNull();
    expect(await meld(bram, g, (r.data as unknown as { id: string }).id)).toEqual({ ok: false, reason: 'unknown_challenge' });
    expect(await meldingen(g)).toEqual([]);
  });

  it('houdt de dagrem van meld()', async () => {
    const g = await groep('Meld-rem');
    await start(anna, g);
    const vol = Array.from({ length: 20 }, () => ({ reporter_id: bram.id, subject_id: anna.id, group_id: g.id, reden: 'other' }));
    expect((await adminDb().from('reports').insert(vol)).error).toBeNull();
    expect(await meld(bram, g, (await actief(bram, g)).id)).toEqual({ ok: false, reason: 'rate_limited' });
  });

  // ⚠️ Sinds 0449 (QS8-1082, besluit Quinten 24-12) zonder naam: een vertrokken schrijver heet "Een oud-lid". De tekst
  //    blijft staan en blijft te melden (besluit 30-12). De hele belofte staat in uitdaging-vertrokken-starter-qs8-1082.
  it('houdt de tekst, maar niet de naam, als de schrijver alleen de groep verlaat, en de afspraak blijft te melden', async () => {
    const g = await groep('Meld-vertrek');
    await start(anna, g);
    expect(await roep(anna, 'verlaat_groep', { p_group_id: g.id, p_bevestigd: true })).toMatchObject({ ok: true });
    const na = await actief(bram, g);
    expect(na.regels).toBe(TEKST);
    expect(na.schrijver).toBeNull();
    expect(await meld(bram, g, na.id)).toEqual({ ok: true });
  });

  it('wist de tekst als de schrijver zijn account verwijdert, en houdt de uitdaging', async () => {
    const g = await groep('Meld-account');
    await start(anna, g);
    const id = (await actief(bram, g)).id;
    await roep(anna, 'verwijder_mijn_account', {});
    expect(await regelsInDeTabel(g)).toEqual([null]);
    expect(await actief(bram, g)).toMatchObject({ id, regels: null, schrijver: null });
    expect(await meld(bram, g, id)).toEqual({ ok: false, reason: 'unknown_challenge' });
  });
});

// ---------------------------------------------------------------------------
// De naad: stoppen en de schrijver verwijderen, tegelijk (security-review, M1)
// ---------------------------------------------------------------------------

const METEN = stackBeschikbaarOfFaal(
  "select 1 from pg_proc where proname = 'wis_afspraak_bij_vertrek';",
  import.meta.url,
);

describe.skipIf(!METEN || !rlsTestsConfigured)('stoppen terwijl de schrijver zijn account verwijdert (0398)', () => {
  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  // ⚠️ Sessie A houdt de groepsrij vast zoals `stop_groepsuitdaging()` dat doet en stopt pas als B binnen is.
  //    Neemt de trigger eerst de uitdaging en dan de groep, dan is dit een deadlock.
  it(
    'allebei slagen, zonder deadlock',
    async () => {
      const [schrijver, stopper] = await Promise.all([createTestUser('meld-naad-a'), createTestUser('meld-naad-b')]);
      const g = await maakGroep(schrijver, 'Meld-naad');
      await laatMeedoen(stopper, g.code);
      await maakBeheerder(g, stopper);
      await start(schrijver, g);

      const uit = await psqlParallel(
        [
          `begin;
             select id from public.groups where id = '${g.id}' for no key update;
             select pg_sleep(2);
             set local role authenticated;
             select set_config('request.jwt.claims', '{"sub":"${stopper.id}","role":"authenticated"}', true);
             select public.stop_groepsuitdaging('${g.id}', true)::text;
           commit;`,
          `select pg_sleep(0.7); delete from auth.users where id = '${schrijver.id}';`,
        ],
        { gelijktijdig: 2 },
      );

      expect(uit.join('\n')).toContain('"ok": true');
      expect(psql(`select count(*) from auth.users where id = '${schrijver.id}';`).trim()).toBe('0');
    },
    SETUP_TIMEOUT,
  );
});
