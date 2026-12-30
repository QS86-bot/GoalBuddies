import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { ANTWOORD_NEE, psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een zin terug bij een bevestiging is te melden — QS8-1073, migratie 0452 (besluiten Quinten 30-12-2026, V1 tot V4).
 *
 * ⚠️ **De belofte is een eigenschap van het geheel, en dus de naad tussen drie functies:** `meld_zin_terug()` schrijft
 *    de melding, `openstaande_meldingen()` brengt hem bij een beoordelaar die niet de schrijver is, en
 *    `bevestigingen_van_mijn_weken()` laat de zin daarna weg voor de melder en houdt de naam. Elke aanroep onder toets
 *    loopt met een echt JWT via PostgREST; alleen de opbouw en wat er fysiek staat gaan via psql.
 *
 * ⚠️ **De bevestigende toets staat in elk blok eerst** (regel 18, vraag 3): een lege uitslag is gratis groen.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 30_000;

const beschikbaar =
  rlsTestsConfigured &&
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'meld_zin_terug'", import.meta.url);

interface Uit {
  readonly ok?: boolean;
  readonly reason?: string;
  readonly onderwerp?: string;
}
interface Groep {
  readonly id: string;
  readonly code: string;
}
interface Week {
  readonly weekdoel: string;
  readonly voltooiing: string;
}
interface Bevestiging {
  readonly naam: string | null;
  readonly zin: string | null;
  readonly approval_id: string;
}
interface Open {
  readonly soort: string;
  readonly group_id: string;
  readonly subject_id: string;
  readonly bericht_kopie: string | null;
  readonly via_escalatie: boolean;
}

async function roep<T = Uit>(wie: TestUser, functie: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await wie.db.rpc(functie as never, args as never);
  expect(error, `${functie}: ${error?.message ?? ''}`).toBeNull();
  return data as unknown as T;
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<Groep> {
  const uit = await roep<{ ok?: boolean; group?: { id: string; invite_code: string } }>(eigenaar, 'create_group', {
    group_name: naam,
  });
  if (uit.ok !== true || !uit.group) throw new Error(`groep ${naam}: ${JSON.stringify(uit)}`);
  registreerGroep(uit.group.id);
  return { id: uit.group.id, code: uit.group.invite_code };
}

async function doeMee(wie: TestUser, groep: Groep): Promise<void> {
  expect(await roep(wie, 'join_group_with_code', { code: groep.code })).toMatchObject({ ok: true });
}

function maakBeheerder(groep: Groep, wie: TestUser): void {
  psql(`update public.group_members set role = 'admin' where group_id = '${groep.id}' and user_id = '${wie.id}'`);
}

/** Een doel in deze groep met één ingediende week, zoals in `sociale-lus.test.ts`. */
function maakWeek(eigenaar: TestUser, groep: Groep, titel: string): Week {
  const doel = psql(
    `insert into public.goals (owner_id, title, target_date)
     values ('${eigenaar.id}', '${titel}', current_date + 60) returning id`,
  );
  psql(`${ANTWOORD_NEE} insert into public.goal_group_links (goal_id, group_id) values ('${doel}', '${groep.id}')`);
  const weekdoel = psql(
    `insert into public.weekly_goals (goal_id, title, cycle_start_date)
     values ('${doel}', 'Week van ${titel}', current_date) returning id`,
  );
  const voltooiing = psql(
    `insert into public.completions (weekly_goal_id, user_id, achieved_level, note, cycle_start_date)
     values ('${weekdoel}', '${eigenaar.id}', 'ceiling', 'gedaan', current_date) returning id`,
  );
  return { weekdoel, voltooiing };
}

/** Goedkeuren langs dezelfde insert als de app, met de eigen JWT; geeft de id van de goedkeuring. */
async function keurGoed(buddy: TestUser, week: Week, groep: Groep, zin: string | null): Promise<string> {
  const { data, error } = await buddy.db
    .from('completion_approvals')
    .insert({
      completion_id: week.voltooiing,
      approver_id: buddy.id,
      subject_id: buddy.id,
      group_id: groep.id,
      status: 'approved',
      comment: zin,
    })
    .select('id')
    .single();
  expect(error).toBeNull();
  return data!.id;
}

const bevestigingen = (wie: TestUser, week: Week): Promise<Bevestiging[]> =>
  roep<Bevestiging[]>(wie, 'bevestigingen_van_mijn_weken', { p_weekly_goal_ids: [week.weekdoel] });

const meld = (wie: TestUser, approvalId: string, over: Record<string, unknown> = {}): Promise<Uit> =>
  roep(wie, 'meld_zin_terug', { p_approval_id: approvalId, p_reden: 'harassment', ...over });

const openVoor = async (wie: TestUser, groep: Groep): Promise<Open[]> =>
  (await roep<Open[]>(wie, 'openstaande_meldingen', { p_limit: 100 })).filter((m) => m.group_id === groep.id);

const meldingenIn = (groep: Groep): string =>
  psql(
    `select coalesce(string_agg(soort || ':' || coalesce(bericht_kopie, '-') || ':' || (approval_id is not null), ','), '')
       from public.reports where group_id = '${groep.id}'`,
  );

describe.skipIf(!beschikbaar)('QS8-1073 — een zin terug melden', () => {
  let eigenaar: TestUser; // maakt de groep en is dus beheerder
  let schrijver: TestUser; // keurt goed met een zin
  let derde: TestUser; // gewoon lid, wordt per toets soms beheerder
  let platform: TestUser; // platformbeheerder, geen lid

  beforeAll(async () => {
    [eigenaar, schrijver, derde, platform] = await Promise.all([
      createTestUser('zinmeld-eig'),
      createTestUser('zinmeld-schr'),
      createTestUser('zinmeld-der'),
      createTestUser('zinmeld-plat'),
    ]);
    const r = await adminDb().from('profiles').update({ platform_beheerder: true } as never).eq('id', platform.id);
    expect(r.error).toBeNull();
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  async function opzet(naam: string): Promise<{ groep: Groep; week: Week; zin: string }> {
    const groep = await maakGroep(eigenaar, naam);
    await doeMee(schrijver, groep);
    await doeMee(derde, groep);
    const week = maakWeek(eigenaar, groep, naam);
    const zin = await keurGoed(schrijver, week, groep, 'Een ongewenste zin');
    return { groep, week, zin };
  }

  it(
    'meldt de zin over de schrijver, met een kopie, en de zin verdwijnt voor de melder terwijl de naam blijft (V3)',
    async () => {
      const { groep, week, zin } = await opzet('Zinmeld-basis');
      expect(await bevestigingen(eigenaar, week)).toMatchObject([{ zin: 'Een ongewenste zin', approval_id: zin }]);

      expect(await meld(eigenaar, zin, { p_toelichting: 'dit wil ik niet' })).toEqual({ ok: true, onderwerp: schrijver.id });

      expect(meldingenIn(groep)).toBe('zin_terug:Een ongewenste zin:true');
      expect(
        psql(`select subject_id || ' ' || reporter_id from public.reports where group_id = '${groep.id}'`),
      ).toBe(`${schrijver.id} ${eigenaar.id}`);

      const na = await bevestigingen(eigenaar, week);
      expect(na).toHaveLength(1);
      expect(na[0]?.zin).toBeNull();
      expect(na[0]?.naam).toContain('zinmeld-schr');
      // De goedkeuring zelf is niet aangeraakt: alleen de leeskant zwijgt.
      expect(psql(`select comment from public.completion_approvals where id = '${zin}'`)).toBe('Een ongewenste zin');
    },
    TEST_TIMEOUT,
  );

  it(
    'telt een tweede melding over dezelfde zin niet als een tweede rij en niet tegen de dagrem',
    async () => {
      const { groep, zin } = await opzet('Zinmeld-dubbel');
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });
      const over = await roep<number>(eigenaar, 'meldingen_over');
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });
      expect(await roep<number>(eigenaar, 'meldingen_over')).toBe(over);
      expect(psql(`select count(*) from public.reports where group_id = '${groep.id}'`)).toBe('1');
    },
    TEST_TIMEOUT,
  );

  it(
    'laat alleen de eigenaar van de week melden, en nooit een zin die hij niet te zien kreeg',
    async () => {
      const { groep, week, zin } = await opzet('Zinmeld-wie');
      // De bevestigende kant eerst: de eigenaar kán het.
      expect((await bevestigingen(eigenaar, week))[0]?.zin).toBe('Een ongewenste zin');

      expect(await meld(derde, zin)).toEqual({ ok: false, reason: 'unknown_zin' });
      expect(await meld(schrijver, zin)).toEqual({ ok: false, reason: 'unknown_zin' });
      expect(meldingenIn(groep)).toBe('');

      // Zonder zin is er niets te melden.
      const leeg = maakWeek(eigenaar, groep, 'Zinmeld-leeg');
      expect(await meld(eigenaar, await keurGoed(schrijver, leeg, groep, null))).toEqual({
        ok: false,
        reason: 'unknown_zin',
      });

      // Een kale insert langs de policy heen blijft dicht, ook met de nieuwe soort.
      const kaal = await eigenaar.db.from('reports').insert({
        reporter_id: eigenaar.id,
        subject_id: schrijver.id,
        group_id: groep.id,
        reden: 'other',
        soort: 'zin_terug',
      } as never);
      expect(kaal.error).not.toBeNull();
      expect(meldingenIn(groep)).toBe('');
    },
    TEST_TIMEOUT,
  );

  it(
    'meldt niets in een groep die ooit vindbaar was: daar toont de leeskant geen zin (V4)',
    async () => {
      const { groep, week, zin } = await opzet('Zinmeld-vindbaar');
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });
      const tweede = maakWeek(eigenaar, groep, 'Zinmeld-vindbaar-2');
      const zin2 = await keurGoed(schrijver, tweede, groep, 'Nog een');
      psql(`update public.groups set ooit_vindbaar = true where id = '${groep.id}'`);

      expect((await bevestigingen(eigenaar, week))[0]?.zin).toBeNull();
      expect(await meld(eigenaar, zin2)).toEqual({ ok: false, reason: 'unknown_zin' });
      expect(psql(`select count(*) from public.reports where group_id = '${groep.id}'`)).toBe('1');
    },
    TEST_TIMEOUT,
  );

  it(
    'meldt alleen wat de leeskant nu toont: niet na een blokkade, wel weer na het opheffen',
    async () => {
      const { groep, week, zin } = await opzet('Zinmeld-leeskant');
      // De bevestigende kant eerst.
      expect((await bevestigingen(eigenaar, week))[0]?.zin).toBe('Een ongewenste zin');

      psql(`insert into public.user_blocks (blocker_id, blocked_id) values ('${eigenaar.id}', '${schrijver.id}')`);
      expect(await bevestigingen(eigenaar, week)).toEqual([]);
      expect(await meld(eigenaar, zin)).toEqual({ ok: false, reason: 'unknown_zin' });
      psql(`delete from public.user_blocks where blocker_id = '${eigenaar.id}'`);

      // Na het opheffen weer wel: de weigering kwam van de blokkade en niet van iets anders.
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });
      expect(meldingenIn(groep)).toBe('zin_terug:Een ongewenste zin:true');
    },
    TEST_TIMEOUT,
  );

  it(
    'brengt de melding bij een andere beheerder, nooit bij de schrijver of een gewoon lid (V1, route a)',
    async () => {
      const { groep, zin } = await opzet('Zinmeld-lezer');
      maakBeheerder(groep, derde);
      maakBeheerder(groep, schrijver);
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });

      expect(await openVoor(derde, groep)).toMatchObject([
        { soort: 'zin_terug', subject_id: schrijver.id, bericht_kopie: 'Een ongewenste zin', via_escalatie: false },
      ]);
      expect(await openVoor(schrijver, groep), 'de schrijver ziet nooit dat hij gemeld is').toEqual([]);
      const direct = await schrijver.db.from('reports').select('id').eq('group_id', groep.id);
      expect(direct.error).toBeNull();
      expect(direct.data).toEqual([]);
      // Met een andere beheerder in de groep kijkt de platformbeheerder niet mee.
      expect(await openVoor(platform, groep)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'brengt hem bij de platformbeheerder als niemand anders in de groep hem kan beoordelen (V1, route c)',
    async () => {
      const { groep, zin } = await opzet('Zinmeld-platform');
      // De eigenaar is de enige beheerder: de beoordelaar zou de melder zelf zijn.
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });

      expect(await openVoor(platform, groep)).toMatchObject([{ soort: 'zin_terug', via_escalatie: true }]);
      expect(await openVoor(derde, groep), 'een gewoon lid leest geen meldingen').toEqual([]);
      const id = psql(`select id from public.reports where group_id = '${groep.id}'`);
      expect(await roep(platform, 'handel_melding_af', { p_report_id: id, p_status: 'reviewed' })).toEqual({ ok: true });
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een melder die de groep verliet nog melden, en een beheerder die bleef leest het (V5)',
    async () => {
      const { groep, week, zin } = await opzet('Zinmeld-vertrokken');
      maakBeheerder(groep, derde);
      expect(await roep(eigenaar, 'verlaat_groep', { p_group_id: groep.id, p_bevestigd: true, p_nieuwe_beheerder: derde.id })).toMatchObject({ ok: true });
      expect(psql(`select status from public.group_members where group_id = '${groep.id}' and user_id = '${eigenaar.id}'`)).not.toBe('active');

      expect((await bevestigingen(eigenaar, week))[0]?.zin).toBe('Een ongewenste zin');
      expect(await meld(eigenaar, zin)).toEqual({ ok: true, onderwerp: schrijver.id });
      expect(await openVoor(derde, groep)).toMatchObject([{ soort: 'zin_terug', subject_id: schrijver.id }]);
      expect((await bevestigingen(eigenaar, week))[0]?.zin).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'laat melden in een gearchiveerde groep, en een beheerder leest het daar nog (V5)',
    async () => {
      const { groep, zin } = await opzet('Zinmeld-archief');
      maakBeheerder(groep, derde);
      psql(`update public.groups set status = 'archived' where id = '${groep.id}'`);
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });
      expect(await openVoor(derde, groep)).toMatchObject([{ soort: 'zin_terug' }]);
    },
    TEST_TIMEOUT,
  );

  it(
    'neemt de melding mee als de schrijver zijn account verwijdert (V2)',
    async () => {
      const weg = await createTestUser('zinmeld-weg');
      const groep = await maakGroep(eigenaar, 'Zinmeld-wis');
      await doeMee(weg, groep);
      const week = maakWeek(eigenaar, groep, 'Zinmeld-wis');
      const zin = await keurGoed(weg, week, groep, 'Weg ermee');
      expect(await meld(eigenaar, zin)).toMatchObject({ ok: true });
      expect(meldingenIn(groep)).toBe('zin_terug:Weg ermee:true');

      expect(await roep(weg, 'verwijder_mijn_account')).toMatchObject({ ok: true });

      expect(meldingenIn(groep)).toBe('');
      expect(psql(`select coalesce(comment, 'null') from public.completion_approvals where id = '${zin}'`)).toBe('null');
    },
    TEST_TIMEOUT,
  );
});
