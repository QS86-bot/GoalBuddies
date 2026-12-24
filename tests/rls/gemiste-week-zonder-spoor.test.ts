import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings; TypeScript leest de JSDoc ernaast.
import { CENSUS } from '../../scripts/groepskolommen-controle.mjs';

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
 * Sluit een week als gemist, dan leest een groepsgenoot geen nieuw spoor — QS8-1019, migratie 0422.
 *
 * ⚠️⚠️ De belofte gaat over alles wat Bram leest en niet over één kolom. Daarom leest deze toets elke relatie
 *    uit `CENSUS`, vóór en na de echte sluiting, en vergelijkt hij de hele toestand. Een volgende kolom die mee
 *    verspringt, onder welke naam ook, is hier rood.
 *
 * ⚠️ Wat wél mag verschillen, staat in `verwachtNa()`, met de reden erbij. De volgorde van de rijen valt erbuiten:
 *    die staat als bevinding in `docs/ENGINEER-REVIEW.md`.
 */

const TIJD = 60_000;
const beschikbaar =
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'sluit_verstreken_weken_af'", import.meta.url) &&
  rlsTestsConfigured;

/** Zonder de gegenereerde types: die kennen geen kolomrechten, en daar gaat het hier over. */
type Rij = Record<string, unknown>;
interface Uitslag {
  data: Rij[] | null;
  error: { code: string } | null;
}
interface Vraag extends PromiseLike<Uitslag> {
  eq(kolom: string, waarde: string): Vraag;
  gt(kolom: string, waarde: string): Vraag;
  order(kolom: string): Vraag;
  limit(n: number): Vraag;
}
interface LosDb {
  from(tabel: string): { select(kolommen: string): Vraag };
}
const los = (wie: TestUser) => wie.db as unknown as LosDb;

/** Alles wat iemand langs PostgREST kan lezen, rij voor rij in een vaste volgorde. */
async function leesAlles(wie: TestUser): Promise<Record<string, Rij[]>> {
  const uitslagen = await Promise.all(
    Object.entries(CENSUS).map(async ([naam, { kolommen }]) => {
      const { data, error } = await los(wie).from(naam).select(kolommen.replace(/\s/g, '')).limit(200);
      if (error) throw new Error(`${naam}: ${error.code}`);
      const rijen = [...(data ?? [])].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
      return [naam, rijen] as const;
    }),
  );
  return Object.fromEntries(uitslagen);
}

/**
 * Wat Bram na de sluiting hoort te lezen: hetzelfde, met precies de drie verschillen die besloten zijn
 * (`docs/decisions/002-domeinregel7-oppervlakken.md`). De gesloten week is weg (§4, een zwak signaal), `weekly_total`
 * telt er een minder, en de groep ziet de reeks (A15).
 *
 * ⚠️ Exact en niet gemaskeerd: wordt de gemiste week zelf leesbaar, dan hoort dit rood te zijn.
 */
function verwachtNa(voor: Record<string, Rij[]>): Record<string, Rij[]> {
  return {
    ...voor,
    weekly_goals: [],
    goal_dashboard: (voor.goal_dashboard ?? []).map((r) => ({ ...r, weekly_total: 0 })),
    group_visible_streaks: [
      { user_id: anna.id, goal_id: doel, current_streak: 0, best_streak: null, last_cycle_start: null },
    ],
  };
}

/** De versie van de rij, en niet `updated_at`: QS8-969 laat die straks met rust als alleen `max_points` meeloopt. */
const versie = () => psql(`select xmin from goals where id = '${doel}'`).trim();

let anna: TestUser;
let bram: TestUser;
let doel: string;
let week: string;

describe.skipIf(!beschikbaar)('een gemiste week laat geen spoor na bij een groepsgenoot', () => {
  beforeAll(async () => {
    [anna, bram] = await Promise.all([createTestUser('spoor-anna'), createTestUser('spoor-bram')]);

    const gemaakt = await anna.db.rpc('create_group', { group_name: 'Zonder spoor' });
    const groep = (gemaakt.data as { group?: { id: string; invite_code: string } } | null)?.group;
    if (!groep) throw new Error(`groep: ${JSON.stringify(gemaakt)}`);
    registreerGroep(groep.id);
    const mee = await bram.db.rpc('join_group_with_code', { code: groep.invite_code });
    if (mee.error) throw new Error(`meedoen: ${mee.error.message}`);

    const d = await anna.db
      .from('goals')
      .insert({ owner_id: anna.id, title: 'ZZ doel', category: 'fitness', target_date: datumOver(60) })
      .select('id')
      .single();
    if (d.error) throw new Error(`doel: ${d.error.message}`);
    doel = d.data.id;
    const koppel = await koppelDoel(anna.db, { goal_id: doel, group_id: groep.id });
    if (koppel.error) throw new Error(`koppelen: ${koppel.error.message}`);

    const w = await adminDb()
      .from('weekly_goals')
      .insert({ goal_id: doel, title: 'ZZ week', cycle_start_date: '2026-08-03', status: 'todo' })
      .select('id')
      .single();
    if (w.error) throw new Error(`week: ${w.error.message}`);
    week = w.data.id;
  }, 180_000);

  afterAll(removeTestUsers, 180_000);

  it('alles wat Bram leest is na de sluiting gelijk, op de drie besloten verschillen na', async () => {
    const voor = await leesAlles(bram);
    const versieVoor = versie();
    expect(voor.goals?.map((r) => r.id), 'MUST-ALLOW: Bram ziet het doel').toEqual([doel]);
    expect(voor.goal_dashboard?.map((r) => r.id), 'MUST-ALLOW: ook in het dashboard').toEqual([doel]);
    // ⚠️ Sinds 0420 (QS8-969, batch ronde 2) leest een groepsgenoot in een beschermde groep geen week op `todo` meer:
    //    de week is vóór de sluiting al onzichtbaar, en het verschil op `weekly_goals` vervalt.
    expect(voor.weekly_goals ?? [], 'de week op todo is vóór de sluiting al dicht').toEqual([]);

    psql(`select * from sluit_verstreken_weken_af('${anna.id}', date '2026-09-01')`);
    psql(`select herbereken_reeks('${anna.id}', '${doel}')`); // zoals de rollover daarna doet

    // Zonder deze regel bewijst de rest niets: de week is echt gemist.
    expect(psql(`select status from weekly_goals where id = '${week}'`).trim()).toBe('missed');
    // ⚠️ Omgezet in de batch van ronde 2 (QS8-1022, 0424). Hier stond dat de sluiting het doel schrijft; sinds 0424 schrijft
    //    `recalc_goal_max_points()` het doel alleen als de som verandert, en `todo` naar `missed` verandert hem niet. Er komt
    //    dus geen nieuwe rijversie, en dat is nu zelf de belofte (`tests/rls/rijvolgorde-na-sluiting.test.ts`).
    expect(versie(), 'de sluiting schrijft het doel niet').toBe(versieVoor);

    expect(voor.goal_dashboard?.[0]?.weekly_total, 'het dashboard telt dezelfde weken als `weekly_goals` (0420)').toBe(0);
    expect(await leesAlles(bram)).toEqual(verwachtNa(voor));
  }, TIJD);

  it('Bram leest `updated_at` langs geen enkele weg', async () => {
    const goals = (k: string) => los(bram).from('goals').select(k);
    const wegen: Record<string, PromiseLike<Uitslag>> = {
      kolom: goals('id,updated_at').eq('id', doel),
      filter: goals('id').gt('updated_at', '2020-01-01'),
      sortering: goals('id').order('updated_at'),
      ingebed: los(bram).from('goal_group_links').select('goal_id,goals(updated_at)').eq('goal_id', doel),
    };
    for (const [weg, vraag] of Object.entries(wegen)) expect((await vraag).error?.code, weg).toBe('42501');

    const dashboard = await los(bram).from('goal_dashboard').select('updated_at').eq('id', doel);
    expect(dashboard.error?.code, 'de view heeft de kolom niet').toBe('42703');
    const eigenaarsview = await los(bram).from('mijn_doelvelden').select('updated_at').eq('id', doel);
    expect(eigenaarsview).toMatchObject({ error: null, data: [] });
  }, TIJD);

  it('MUST-ALLOW: Anna leest hem nog, en het dashboard werkt met select=*', async () => {
    const eigen = await los(anna).from('mijn_doelvelden').select('updated_at').eq('id', doel);
    expect(eigen.error).toBeNull();
    expect(Date.parse(String(eigen.data?.[0]?.updated_at))).toBeGreaterThan(0);

    for (const wie of [anna, bram]) {
      const alles = await los(wie).from('goal_dashboard').select('*').eq('id', doel);
      expect(alles.error).toBeNull();
      expect(Object.keys(alles.data?.[0] ?? {})).not.toContain('updated_at');
    }
  }, TIJD);
});
