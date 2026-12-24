import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { meldingNogNietBegonnen } from '../../src/modules/completions/nog-niet-begonnen';
import {
  addDays,
  localDateIn,
  now,
  userCycle,
  type IsoDate,
  type TimeZone,
  type UserClock,
} from '../../src/shared/time';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

/**
 * Een dag of week die nog niet begonnen is, telt niet — QS8-944, migratie 0418.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel.** De client bepaalt "vandaag" met
 *    `shared/time`, de database met `eigenaarsdatum()`. Lopen die uiteen, dan weigert de
 *    app een dag die ze zelf aanbiedt, of laat ze morgen door. Elke toets hieronder
 *    rekent zijn dag daarom met `shared/time` uit en schrijft via de echte API.
 *
 * ## Waarom deze zones
 *
 * De databaseklok is niet te bevriezen. Daarom kiest de opzet de zone bij het moment:
 * op elk uur is er een zone waar het tussen 00:00 en 01:00 is en een waar het tussen
 * 23:00 en 24:00 is. Daarnaast Kiritimati en Niue: 25 uur uit elkaar, dus altijd een
 * andere datum.
 *
 * ⚠️ De weekstart ligt op vandaag of drie dagen terug, zodat morgen altijd binnen de week
 *    valt. Anders geeft de zevendagentoets uit 0140 de weigering en meet dit bestand
 *    niets. Om dezelfde reden toetst elke weigering ook de melding en niet alleen de code.
 *
 * IJKING — met de hand gedraaid, één mutatie per grendel; de uitslag staat in
 * `docs/decisions/2026-12-22-een-dag-die-nog-moet-komen-telt-niet.md`.
 */

const TIMEOUT = 120_000;

const DAG_FOUT = 'Deze dag is nog niet begonnen.';
const WEEK_FOUT = 'Deze week is nog niet begonnen.';

/** De vaste zone met deze afstand tot UTC. In `Etc/` staat het teken omgekeerd. */
function vasteZone(uren: number): TimeZone {
  if (uren === 0) return 'Etc/GMT' as TimeZone;
  return `Etc/GMT${uren > 0 ? '-' : '+'}${Math.abs(uren)}` as TimeZone;
}

const utcUur = now().getUTCHours();
const NET_NA_MIDDERNACHT = vasteZone(utcUur <= 12 ? -utcUur : 24 - utcUur);
const NET_VOOR_MIDDERNACHT = vasteZone(utcUur >= 9 ? 23 - utcUur : -1 - utcUur);
const KIRITIMATI = 'Pacific/Kiritimati' as TimeZone;
const NIUE = 'Pacific/Niue' as TimeZone;

const ZONES = [
  { zone: 'net na middernacht', tz: NET_NA_MIDDERNACHT },
  { zone: 'net voor middernacht', tz: NET_VOOR_MIDDERNACHT },
  { zone: 'Kiritimati', tz: KIRITIMATI },
  { zone: 'Niue', tz: NIUE },
] as const;

const GEVALLEN = ZONES.flatMap((z) => [
  { ...z, start: 'de week begint vandaag', terug: 0 },
  { ...z, start: 'de week begon drie dagen terug', terug: 3 },
]);

let eigenaar: TestUser;
let vreemde: TestUser;

function vandaagIn(tz: TimeZone): IsoDate {
  return localDateIn(tz, now());
}

/** Zet de profielklok zo dat de lopende week `terug` dagen geleden begon. */
async function zetKlok(wie: TestUser, tz: TimeZone, terug: number): Promise<UserClock> {
  const startdag = new Date(`${addDays(vandaagIn(tz), -terug)}T00:00:00Z`).getUTCDay() as UserClock['weekStartDay'];
  const uit = await adminDb().from('profiles').update({ tz, week_start_day: startdag }).eq('id', wie.id);
  if (uit.error) throw new Error(`profiel: ${uit.error.message}`);
  return { tz, weekStartDay: startdag };
}

async function nieuwDoel(wie: TestUser): Promise<string> {
  const doel = await wie.db
    .from('goals')
    .insert({ owner_id: wie.id, title: 'NIETVOORUIT', target_date: '2035-01-01', ritme: 'daily' })
    .select('id')
    .single();
  if (doel.error) throw new Error(`doel: ${doel.error.message}`);
  return doel.data.id;
}

/** Een week via de gewone weg: als de gebruiker zelf, langs `weekdoel_cyclus_klopt()`. */
async function nieuweWeek(
  wie: TestUser,
  start: IsoDate,
  dagen: { floor_days: number; ceiling_days: number } | null,
): Promise<string> {
  const week = await wie.db
    .from('weekly_goals')
    .insert({ goal_id: await nieuwDoel(wie), title: 'NIETVOORUIT', cycle_start_date: start, ...(dagen ?? {}) })
    .select('id')
    .single();
  if (week.error) throw new Error(`weekdoel: ${week.error.message}`);
  return week.data.id;
}

const RITME = { floor_days: 1, ceiling_days: 5 };

function vinkAf(wie: TestUser, week: string, dagen: readonly IsoDate[]) {
  return wie.db.from('day_checkins').insert(dagen.map((d) => ({ weekly_goal_id: week, local_date: d })));
}

function dienIn(wie: TestUser, week: string) {
  return wie.db.from('completions').insert({
    weekly_goal_id: week,
    user_id: wie.id,
    achieved_level: 'ceiling',
    note: 'gedaan',
    cycle_start_date: '1970-01-01',
  });
}

async function aantal(tabel: 'day_checkins' | 'completions', week: string): Promise<number> {
  const uit = await adminDb().from(tabel).select('id').eq('weekly_goal_id', week);
  if (uit.error) throw new Error(`${tabel}: ${uit.error.message}`);
  return uit.data.length;
}

describe.skipIf(!rlsTestsConfigured)('een dag of week die nog niet begonnen is', () => {
  beforeAll(async () => {
    eigenaar = await createTestUser('nietvooruit-eigenaar');
    vreemde = await createTestUser('nietvooruit-vreemde');
  }, TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, TIMEOUT);

  describe.each(GEVALLEN)('$zone, $start', ({ tz, terug }) => {
    let klok: UserClock;

    beforeEach(async () => {
      klok = await zetKlok(eigenaar, tz, terug);
    }, TIMEOUT);

    it('morgen afvinken wordt geweigerd, vandaag en eerder in de week niet', async () => {
      const cyclus = userCycle(klok, now());
      const week = await nieuweWeek(eigenaar, cyclus.startDate, RITME);
      const vandaag = vandaagIn(tz);
      const morgen = addDays(vandaag, 1);
      expect(morgen <= cyclus.endDate, 'morgen hoort binnen de week te vallen').toBe(true);

      const vooruit = await vinkAf(eigenaar, week, [morgen]);
      expect(vooruit.error?.code).toBe('23514');
      expect(meldingNogNietBegonnen(vooruit.error)).toBe(DAG_FOUT);

      const geweest = Array.from({ length: terug + 1 }, (_, i) => addDays(cyclus.startDate, i));
      expect(geweest.at(-1)).toBe(vandaag);
      expect((await vinkAf(eigenaar, week, geweest)).error).toBeNull();
      expect(await aantal('day_checkins', week)).toBe(terug + 1);
    }, TIMEOUT);

    it('een gewone week is vanaf haar eerste dag in te dienen en niet eerder', async () => {
      const cyclus = userCycle(klok, now());

      const volgende = await nieuweWeek(eigenaar, addDays(cyclus.startDate, 7), null);
      const vooruit = await dienIn(eigenaar, volgende);
      expect(vooruit.error?.code).toBe('23514');
      expect(meldingNogNietBegonnen(vooruit.error)).toBe(WEEK_FOUT);
      expect(await aantal('completions', volgende)).toBe(0);

      const lopende = await nieuweWeek(eigenaar, cyclus.startDate, null);
      expect((await dienIn(eigenaar, lopende)).error).toBeNull();
    }, TIMEOUT);
  });

  // ⚠️ De rand zelf. Zonder dit geval bleef één dag speling op de weektoets groen: de
  //    volgende week begon hierboven steeds vier of zeven dagen later.
  it.each(ZONES)('een week die morgen begint is vandaag nog niet in te dienen ($zone)', async ({ tz }) => {
    const klok = await zetKlok(eigenaar, tz, 6);
    const start = addDays(userCycle(klok, now()).startDate, 7);
    expect(start).toBe(addDays(vandaagIn(tz), 1));

    const uit = await dienIn(eigenaar, await nieuweWeek(eigenaar, start, null));
    expect(meldingNogNietBegonnen(uit.error)).toBe(WEEK_FOUT);
  }, TIMEOUT);

  it('één dag te ver haalt de hele batch onderuit, en dan is er geen plafond', async () => {
    const klok = await zetKlok(eigenaar, KIRITIMATI, 3);
    const start = userCycle(klok, now()).startDate;
    const week = await nieuweWeek(eigenaar, start, RITME);

    const batch = await vinkAf(eigenaar, week, Array.from({ length: 5 }, (_, i) => addDays(start, i)));
    expect(meldingNogNietBegonnen(batch.error)).toBe(DAG_FOUT);
    expect(await aantal('day_checkins', week)).toBe(0);
  }, TIMEOUT);

  it('een ritme-week van volgende week is niet af te vinken en niet in te dienen', async () => {
    const klok = await zetKlok(eigenaar, NIUE, 0);
    const start = addDays(userCycle(klok, now()).startDate, 7);
    const week = await nieuweWeek(eigenaar, start, RITME);

    expect(meldingNogNietBegonnen((await vinkAf(eigenaar, week, [start])).error)).toBe(DAG_FOUT);

    const ingediend = await dienIn(eigenaar, week);
    expect(meldingNogNietBegonnen(ingediend.error)).toBe(WEEK_FOUT);
    const status = await adminDb().from('weekly_goals').select('status').eq('id', week).single();
    expect(status.data?.status).toBe('todo');
  }, TIMEOUT);

  it('dezelfde datum mag voor de een en niet voor de ander: de eigen tijdzone telt', async () => {
    const datum = vandaagIn(KIRITIMATI);
    const uitslag: Record<string, string | null> = {};

    for (const tz of [KIRITIMATI, NIUE]) {
      const klok = await zetKlok(eigenaar, tz, 0);
      const week = await nieuweWeek(eigenaar, userCycle(klok, now()).startDate, RITME);
      const { error } = await vinkAf(eigenaar, week, [datum]);
      uitslag[tz] = error === null ? null : meldingNogNietBegonnen(error);
    }

    expect(uitslag).toEqual({ [KIRITIMATI]: null, [NIUE]: DAG_FOUT });
  }, TIMEOUT);

  it('opnieuw indienen kan ook niet vooruit', async () => {
    const klok = await zetKlok(eigenaar, NIUE, 0);
    const week = await nieuweWeek(eigenaar, addDays(userCycle(klok, now()).startDate, 7), null);

    // Een voltooiing die er al stond. Besluit QS8-944: zulke rijen blijven staan. En
    // meteen de must-allow: zonder sessie zwijgt de toets.
    const oud = await adminDb().from('completions').insert({
      weekly_goal_id: week,
      user_id: eigenaar.id,
      achieved_level: 'ceiling',
      note: 'stond er al',
      cycle_start_date: '1970-01-01',
    });
    expect(oud.error).toBeNull();

    const uit = await eigenaar.db.rpc('dien_opnieuw_in', {
      p_weekly_goal_id: week,
      p_achieved_level: 'ceiling',
      p_note: 'nog een keer',
    });
    expect(uit.error).toBeNull();
    expect(uit.data).toEqual({ ok: false, reason: 'geweigerd' });
    expect(await aantal('completions', week)).toBe(1);
  }, TIMEOUT);

  it('zonder sessie geldt alleen de zevendagentoets', async () => {
    const klok = await zetKlok(eigenaar, NIUE, 0);
    const start = userCycle(klok, now()).startDate;
    const week = await nieuweWeek(eigenaar, start, RITME);

    const morgen = await adminDb()
      .from('day_checkins')
      .insert({ weekly_goal_id: week, local_date: addDays(start, 1) });
    expect(morgen.error).toBeNull();

    const erbuiten = await adminDb()
      .from('day_checkins')
      .insert({ weekly_goal_id: week, local_date: addDays(start, 7) });
    expect(erbuiten.error?.code).toBe('23514');
  }, TIMEOUT);

  it('een vreemde leest uit de weigering niet welke dag of week het bij de eigenaar is', async () => {
    const klok = await zetKlok(eigenaar, NIUE, 0);
    const start = userCycle(klok, now()).startDate;
    const lopende = await nieuweWeek(eigenaar, start, RITME);
    const volgende = await nieuweWeek(eigenaar, addDays(start, 7), null);

    const pogingen = {
      vandaag: await vinkAf(vreemde, lopende, [start]),
      morgen: await vinkAf(vreemde, lopende, [addDays(start, 1)]),
      'buiten de week': await vinkAf(vreemde, lopende, [addDays(start, 30)]),
      'onbekend weekdoel': await vinkAf(vreemde, crypto.randomUUID(), [start]),
    };
    const meldingen = Object.values(pogingen).map((p) => `${p.error?.code} ${p.error?.message}`);
    expect(meldingen[0]).toMatch(/^42501 /);
    expect(new Set(meldingen).size, `vier keer hetzelfde antwoord: ${meldingen.join(' | ')}`).toBe(1);

    const indienen = await dienIn(vreemde, volgende);
    expect(indienen.error?.message ?? '').not.toContain('nog niet begonnen');
    expect(indienen.error).not.toBeNull();
  }, TIMEOUT);
});
