/**
 * Een doorgeschoven ritme-week blijft een ritme-week — QS8-984, migratie 0414.
 *
 * ⚠️⚠️ **De belofte is de geboekte punt en niet de kolomwaarde.** 📏 Gemeten op
 *    22-12-2026 vóór de reparatie, met echte JWT's: een gemiste week van 1 tot 5
 *    dagen doorschuiven, nul dagen afvinken, `ceiling` indienen en laten
 *    goedkeuren boekte **+2**. `schuif_weekdoel_door()` kopieerde de teksten en de
 *    punten, maar niet `floor_days` en `ceiling_days` (0140 kwam later dan 0091),
 *    en met een lege `ceiling_days` doet `niveau_uit_dagen()` niets.
 *
 * ⚠️ Beide functies waren los correct en getest. De fout zat ertussen; daarom
 *    loopt deze suite de hele keten af, met twee week-starts (domeinregel 1).
 *
 * ⚠️ Vloer 1 en alleen vandaag afvinken is met opzet: het is de enige opzet die op
 *    élke weekdag werkt zonder een dag in de toekomst af te vinken. QS8-944 gaat dat
 *    laatste weigeren, en deze suite hoort daar niet van af te hangen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, userCycle } from '../../src/shared/time';
import type { Tables } from '../../src/lib/database.types';
import { adminDb, createTestUser, koppelDoel, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const TZ = 'Europe/Amsterdam';

type Weekdoel = Tables<'weekly_goals'>;
type Ritme = Pick<Weekdoel, 'floor_days' | 'ceiling_days'>;

/** Wat de opvolger van zichzelf heeft. Al het andere is de afspraak en gaat mee. */
// Batch M: `goedkeuring_vereist` (QS8-926, 0387) zet een trigger bij elke insert uit de groep van dat moment, dus
// hij hoort bij de week en gaat niet mee.
const EIGEN_AAN_DE_WEEK = ['beoordeelbaar', 'created_at', 'cycle_start_date', 'goedkeuring_vereist', 'id', 'status'];

/** De afspraak zelf. ⚠️ Een nieuwe kolom hoort in één van deze twee lijsten. */
const GAAT_MEE = [
  'ai_generated',
  'ceiling_days',
  'ceiling_text',
  'floor_days',
  'floor_text',
  'goal_id',
  'milestone_id',
  'points_ceiling',
  'points_floor',
  'points_miss',
  'title',
];

describe.skipIf(!rlsTestsConfigured).each([
  { naam: 'maandag', startdag: 1 as const },
  { naam: 'zondag', startdag: 0 as const },
])('een ritme-week doorschuiven, week begint op $naam', ({ naam, startdag }) => {
  const klok = { weekStartDay: startdag, tz: TZ };
  const cyclus = userCycle(klok, now());
  const vorigeWeek = addDays(cyclus.startDate, -7);

  let anna: TestUser;
  let bram: TestUser;
  let groepId: string;
  let doelId: string;

  beforeAll(async () => {
    anna = await createTestUser(`schuifritme-anna-${naam}`);
    bram = await createTestUser(`schuifritme-bram-${naam}`);

    const profiel = await adminDb()
      .from('profiles')
      .update({ week_start_day: startdag, tz: TZ })
      .eq('id', anna.id);
    if (profiel.error) throw new Error(`profiel: ${profiel.error.message}`);

    const g = await anna.db.rpc('create_group', { group_name: 'Schuifritme' });
    const uit = (g.data ?? {}) as { ok?: boolean; group?: { id: string; invite_code: string } };
    if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(g)}`);
    groepId = uit.group.id;

    const mee = await bram.db.rpc('join_group_with_code', { code: uit.group.invite_code });
    if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);

    const doel = await anna.db
      .from('goals')
      .insert({
        owner_id: anna.id,
        title: 'Schuifritme',
        target_date: addDays(cyclus.startDate, 60),
        ritme: 'times_per_week',
      })
      .select('id')
      .single();
    if (doel.error) throw new Error(`doel: ${doel.error.message}`);
    doelId = doel.data.id;

    const link = await koppelDoel(anna.db, { goal_id: doelId, group_id: groepId });
    if (link.error) throw new Error(`koppeling: ${link.error.message}`);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  /** Anna maakt haar week van vorige week, met een ritme of zonder. */
  async function maakWeek(ritme: Ritme): Promise<Weekdoel> {
    const week = await anna.db
      .from('weekly_goals')
      .insert({ goal_id: doelId, title: 'Hardlopen', cycle_start_date: vorigeWeek, ...ritme })
      .select('*')
      .single();
    if (week.error) throw new Error(`weekdoel: ${week.error.message}`);
    return week.data;
  }

  /** De rollover stempelt hem gemist, en Anna schuift hem door naar deze week. */
  async function schuifDoor(weekId: string): Promise<Weekdoel> {
    const gemist = await adminDb()
      .from('weekly_goals')
      .update({ status: 'missed' })
      .eq('id', weekId);
    if (gemist.error) throw new Error(`missed: ${gemist.error.message}`);

    const door = await anna.db.rpc('schuif_weekdoel_door', {
      p_weekly_goal_id: weekId,
      p_cycle_start_date: cyclus.startDate,
    });
    const uit = (door.data ?? {}) as { ok?: boolean; weekdoel?: Weekdoel };
    if (uit.ok !== true || !uit.weekdoel) throw new Error(`doorschuiven: ${JSON.stringify(door)}`);

    // ⚠️ De rij zoals hij in de tabel staat, en niet de envelop van de RPC.
    const nieuw = await anna.db.from('weekly_goals').select('*').eq('id', uit.weekdoel.id).single();
    if (nieuw.error) throw new Error(`opvolger lezen: ${nieuw.error.message}`);
    return nieuw.data;
  }

  async function dienPlafondIn(weekId: string) {
    return anna.db
      .from('completions')
      .insert({
        weekly_goal_id: weekId,
        user_id: anna.id,
        achieved_level: 'ceiling',
        note: 'af',
        cycle_start_date: cyclus.startDate,
      })
      .select('id, achieved_level')
      .single();
  }

  async function bramKeurtGoed(completionId: string): Promise<void> {
    const keur = await bram.db.from('completion_approvals').insert({
      completion_id: completionId,
      group_id: groepId,
      approver_id: bram.id,
      subject_id: anna.id,
      status: 'approved',
    });
    if (keur.error) throw new Error(`goedkeuring: ${keur.error.message}`);
  }

  async function boekingen(weekId: string) {
    const uit = await adminDb()
      .from('points_ledger')
      .select('delta, reason')
      .eq('ref_type', 'weekly_goal')
      .eq('ref_id', weekId);
    if (uit.error) throw new Error(`boekingen: ${uit.error.message}`);
    return uit.data;
  }

  it(
    'zonder één afvinking is er niets in te dienen en komt er geen punt',
    async () => {
      const nieuw = await schuifDoor((await maakWeek({ floor_days: 1, ceiling_days: 5 })).id);

      const poging = await dienPlafondIn(nieuw.id);
      // ⚠️ Lukt het indienen toch, dan loopt de keten door tot het punt: rood hoort te
      //    zeggen wat het kost en niet alleen dat er een kolom leeg is.
      if (poging.data !== null) await bramKeurtGoed(poging.data.id);

      expect(await boekingen(nieuw.id), 'een week zonder afvinking leverde punten op').toEqual([]);
      expect(poging.error?.code).toBe('23514');
      expect(poging.error?.message).toContain('0 van de 1 dagen');
    },
    TEST_TIMEOUT,
  );

  it(
    'één afgevinkte dag is de vloer: +1, ook als de client het plafond claimt',
    async () => {
      const nieuw = await schuifDoor((await maakWeek({ floor_days: 1, ceiling_days: 5 })).id);

      const vink = await anna.db
        .from('day_checkins')
        .insert({ weekly_goal_id: nieuw.id, local_date: localDateIn(TZ, now()) });
      expect(vink.error).toBeNull();

      const vol = await dienPlafondIn(nieuw.id);
      if (vol.error) throw new Error(`voltooiing: ${vol.error.message}`);
      expect(vol.data.achieved_level).toBe('floor');

      await bramKeurtGoed(vol.data.id);
      expect(await boekingen(nieuw.id)).toEqual([
        { delta: 1, reason: 'completion_approved_floor' },
      ]);
    },
    TEST_TIMEOUT,
  );

  it.each<Ritme>([
    { floor_days: 3, ceiling_days: 5 },
    { floor_days: null, ceiling_days: 7 },
    // ⚠️ De must-allow: een gewoon weekdoel wordt van doorschuiven geen ritme-week.
    { floor_days: null, ceiling_days: null },
  ])(
    'neemt vloer $floor_days en plafond $ceiling_days ongewijzigd mee',
    async (ritme) => {
      const nieuw = await schuifDoor((await maakWeek(ritme)).id);
      expect({ floor_days: nieuw.floor_days, ceiling_days: nieuw.ceiling_days }).toEqual(ritme);
    },
    TEST_TIMEOUT,
  );

  /**
   * ⚠️ **De fout was een vergeten kolom, dus de grendel gaat over élke kolom.** 0140
   *    voegde er twee toe en niets vroeg wat doorschuiven ermee moest. Komt er een
   *    kolom bij, dan is deze test rood tot iemand kiest: meenemen, of eigen aan de week.
   */
  it(
    'kent van elke kolom of hij meegaat',
    async () => {
      const mijlpaal = await anna.db
        .from('milestones')
        .insert({ goal_id: doelId, title: 'Vijf kilometer', order_index: 0 })
        .select('id')
        .single();
      if (mijlpaal.error) throw new Error(`mijlpaal: ${mijlpaal.error.message}`);

      // ⚠️ Overal iets anders dan de default. Anders is een vergeten kolom aan beide
      //    kanten dezelfde default, en blijft deze test groen op precies zijn fout.
      const week = await adminDb()
        .from('weekly_goals')
        .insert({
          goal_id: doelId,
          milestone_id: mijlpaal.data.id,
          title: 'Hardlopen',
          floor_text: 'een keer',
          ceiling_text: 'vier keer',
          floor_days: 2,
          ceiling_days: 4,
          points_ceiling: 4,
          points_floor: 3,
          points_miss: -2,
          ai_generated: true,
          cycle_start_date: vorigeWeek,
        })
        .select('*')
        .single();
      if (week.error) throw new Error(`weekdoel: ${week.error.message}`);
      const oud = week.data;
      const nieuw = await schuifDoor(oud.id);

      expect(Object.keys(nieuw).sort()).toEqual([...GAAT_MEE, ...EIGEN_AAN_DE_WEEK].sort());

      // ⚠️ Zet iemand een nieuwe kolom alleen in `GAAT_MEE`, dan dwingt dit een eigen
      //    waarde in de fixture af. `goal_id` en `title` hebben geen default.
      const kaal = await maakWeek({ floor_days: null, ceiling_days: null });
      const opDeDefault = GAAT_MEE.filter(
        (kolom) =>
          !['goal_id', 'title'].includes(kolom) &&
          oud[kolom as keyof Weekdoel] === kaal[kolom as keyof Weekdoel],
      );
      expect(opDeDefault, 'deze kolommen toetsen niets: de fixture draagt de default').toEqual([]);

      const afspraak = (rij: Weekdoel) =>
        Object.fromEntries(Object.entries(rij).filter(([kolom]) => GAAT_MEE.includes(kolom)));
      expect(afspraak(nieuw)).toEqual(afspraak(oud));
    },
    TEST_TIMEOUT,
  );
});
