import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, now, userCycle } from '../../src/shared/time';
import { datumOver } from './datums';
import {
  adminDb,
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een adempauze achteraf verschuift het doel niet en raakt zijn `updated_at` niet — QS8-1040, migratie 0433.
 *
 * ⚠️⚠️ **De naad.** `plan_adempauze()` zet een gemiste week op `excused`. Die telt niet mee in het puntenplafond, dus
 *    de som daalde, `recalc_goal_max_points()` schreef het doel, `goals_touch` zette `updated_at` op `now()`, en de
 *    nieuwe rijversie stond achteraan. Een groepsgenoot in een beschermde groep die `goals` zonder `order` leest (één
 *    API-verzoek, buiten de app om), zag het doel verspringen en de tijd verschuiven, en wist dat er een week gemist
 *    was. Elk onderdeel klopte: de pauze, de som, de trigger, de kolomgrant. 0424 (QS8-1022) sloot alleen het pad
 *    waarop de som gelijk bleef. Besluit Quinten 23-12-2026 (optie C): het plafond wordt bij het lezen geteld.
 *
 * ⚠️ **De volgorde is hier het bewijs, en daarom staat er nergens een `order` en geen filter.** Zie
 *    `tests/rls/rijvolgorde-na-sluiting.test.ts`: met een filter kiest Postgres een indexscan en verschuift er niets,
 *    ook met de grendel eruit.
 *
 * ⚠️ De security-review van QS8-1041 vond hetzelfde kanaal bij de rollover (`goals.updated_at`). De eerste toets
 *    meet dat moment ook.
 */

const TIJD = 120_000;
const beschikbaar =
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'vergrendel_doel_van_weekdoel'", import.meta.url) &&
  rlsTestsConfigured;

interface Uitslag {
  data: { id: string }[] | null;
  error: { code: string } | null;
}
interface LosDb {
  from(tabel: string): { select(kolommen: string): PromiseLike<Uitslag> };
}

let anna: TestUser;
let bram: TestUser;
let groep: string;
const doelen: string[] = [];
const weken = new Map<string, string>();
let week: string;
let doelwit: string;
const deze = userCycle({ weekStartDay: 1, tz: 'Europe/Amsterdam' }, now()).startDate;
const vorige = addDays(deze, -7);

/**
 * Wat Bram van de drie doelen ziet, in de volgorde waarin PostgREST het geeft, met de tijd ernaast.
 *
 * ⚠️ Sinds 0422 (QS8-1019) mag Bram `updated_at` niet meer lezen; de volgorde komt dus van hem en de tijd van psql. Dat
 *    de tijd niet verandert, blijft de belofte: kwam de kolom ooit terug in de grant, dan zou een gewijzigde tijd weer
 *    een gemiste week verraden.
 */
async function beeldVanBram(): Promise<string[]> {
  const db = bram.db as unknown as LosDb;
  const { data, error } = await db.from('goals').select('id');
  if (error) throw new Error(`goals: ${error.code}`);
  const tijd = (id: string) => psql(`select updated_at from goals where id = '${id}'`);
  return (data ?? []).filter((r) => doelen.includes(r.id)).map((r) => `${r.id}@${tijd(r.id)}`);
}

const fysiek = () => psql(`select string_agg(ctid::text, ',' order by title) from goals where id in ('${doelen.join("', '")}')`);

async function plafondVanAnna(goalId: string): Promise<number> {
  const { data, error } = await anna.db.from('mijn_doelvelden').select('max_points').eq('id', goalId).single();
  if (error) throw new Error(`mijn_doelvelden: ${error.message}`);
  return data.max_points as number;
}

describe.skipIf(!beschikbaar)('het puntenplafond wordt bij het lezen geteld en niets schrijft het doel', () => {
  beforeAll(async () => {
    [anna, bram] = await Promise.all([createTestUser('plafond-anna'), createTestUser('plafond-bram')]);

    const gemaakt = await anna.db.rpc('create_group', { group_name: 'Plafond bij het lezen' });
    const g = (gemaakt.data as { group?: { id: string; invite_code: string } } | null)?.group;
    if (!g) throw new Error(`groep: ${JSON.stringify(gemaakt)}`);
    groep = g.id;
    registreerGroep(groep);
    const mee = await bram.db.rpc('join_group_with_code', { code: g.invite_code });
    if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);

    // Na elkaar: de fysieke volgorde is de toestand die getoetst wordt.
    for (const titel of ['ZZP1', 'ZZP2', 'ZZP3']) {
      const d = await anna.db
        .from('goals')
        .insert({ owner_id: anna.id, title: titel, category: 'fitness', target_date: datumOver(60) })
        .select('id')
        .single();
      if (d.error) throw new Error(`doel: ${d.error.message}`);
      const koppel = await koppelDoel(anna.db, { goal_id: d.data.id, group_id: groep });
      if (koppel.error) throw new Error(`koppelen: ${koppel.error.message}`);
      doelen.push(d.data.id);

      // Elk doel een gewone week, met triggers: wat het invoegen schrijft, gebeurt vóór de meting.
      const w = await adminDb()
        .from('weekly_goals')
        .insert({ goal_id: d.data.id, title: `${titel} week`, cycle_start_date: deze, status: 'todo', points_ceiling: 2 })
        .select('id')
        .single();
      if (w.error) throw new Error(`week: ${w.error.message}`);
      weken.set(d.data.id, w.data.id);

    }
    // De klok: de drie weken een cyclus terug, zoals in de naadtest van QS8-1041.
    psql(`
      set session_replication_role = replica;
      update weekly_goals set cycle_start_date = '${vorige}' where id in ('${[...weken.values()].join("', '")}');
      set session_replication_role = origin;
    `);
  }, 240_000);

  afterAll(removeTestUsers, 180_000);

  it('de rollover en een adempauze achteraf laten Bram dezelfde doelen zien, in dezelfde volgorde en tijd', async () => {
    expect(psql(`select zichtbaarheid from groups where id = '${groep}'`), 'de groep is beschermd').toBe('beschermd');

    const voor = await beeldVanBram();
    expect(voor, 'MUST-ALLOW: Bram ziet alle drie de doelen').toHaveLength(3);

    // ⚠️ Het doelwit is het eerste doel in Brams lijst, gekozen nádat alle weken er zijn. 📏 In de volle suite viel
    //    een vast anker om: andere tests laten vrije ruimte in de heap, dus een nieuw doel landt niet vanzelf
    //    achteraan. Het eerste in de lijst is per constructie niet het laatste. Alle drie de weken gaan door de
    //    rollover; alleen die van het doelwit krijgt de pauze, dus een schrijfactie die alleen bij een dalende som
    //    gebeurt (de vorm van 0424, QS8-1022) valt op bij de pauze en niet eerder.
    doelwit = (voor[0] ?? '').split('@')[0] ?? '';
    week = weken.get(doelwit) ?? '';
    const voorFysiek = fysiek();
    const plafondVoor = await plafondVanAnna(doelwit);
    expect(plafondVoor, 'MUST-ALLOW: de eigenaar leest zijn plafond').toBe(2);

    psql(`select sluit_verstreken_weken_af('${anna.id}', date '${deze}')`);
    expect(psql(`select status from weekly_goals where id = '${week}'`), 'de week is echt gemist').toBe('missed');
    expect(await beeldVanBram(), 'na de rollover').toEqual(voor);

    const pauze = await anna.db.rpc('plan_adempauze', { p_goal_id: doelwit, p_starts_cycle: vorige, p_ends_cycle: vorige });
    expect(pauze.error).toBeNull();
    expect((pauze.data as { ok?: boolean } | null)?.ok, JSON.stringify(pauze.data)).toBe(true);
    expect(psql(`select status from weekly_goals where id = '${week}'`), 'de week is echt gepauzeerd').toBe('excused');

    expect(await beeldVanBram(), 'na de adempauze').toEqual(voor);
    expect(fysiek(), 'geen nieuwe rijversie van een doel').toBe(voorFysiek);
    expect(await plafondVanAnna(doelwit), 'MUST-ALLOW: het plafond van de eigenaar volgt de pauze').toBe(0);
  }, TIJD);

  it('Bram leest geen plafond, niet op goals en niet via de view', async () => {
    const opDoel = await bram.db.from('goals').select('id, max_points' as 'id').in('id', doelen);
    expect(opDoel.error, 'goals heeft geen max_points meer').not.toBeNull();
    const viaView = await bram.db.from('mijn_doelvelden').select('id, max_points').in('id', doelen);
    expect(viaView.error).toBeNull();
    expect(viaView.data).toEqual([]);
  }, TIJD);

  it('een wijziging van een weekdoel houdt het doel nog steeds vast (QS8-981)', () => {
    const vast = psql(
      `update weekly_goals set points_ceiling = 3 where id = '${week}';
       select (xmax::text = pg_current_xact_id()::xid::text) from goals where id = '${doelwit}'`,
    );
    expect(vast).toBe('t');
  }, TIJD);
});
