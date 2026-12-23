/**
 * Het quorumgat: de eigenaar zet de buddy die nog niet stemde eruit (QS8-1027, migratie 0419).
 *
 * 📏 **Gemeten door de security-review van 0394**, op de lokale stack: quorum 2, B2 keurt goed (1 van 2), de
 *    eigenaar zet B1 eruit, `heeft_nog_beoordelaar()` ziet B2 nog en stempelt niet, en na zeven dagen keurt
 *    `keur_vastgelopen_goedkeuringen_goed()` de week goed met één stem: `approved`, +2.
 *
 * ⚠️ **De vraag is per open voltooiing en niet per doel.** "Is er nog een actief lid?" wordt "is er nog een actief
 *    lid dat voor déze voltooiing nog niet gestemd heeft?", de `not exists` van `vastgelopen_goedkeuringen()`. Zo
 *    spreken de stempel en de definitie van "vastgelopen" dezelfde taal.
 *
 * ⚠️ **Alles loopt als de gebruiker zelf, met zijn JWT.** Lid worden, koppelen, indienen, stemmen, eruit zetten,
 *    ontkoppelen, archiveren: daar zit de naad, en daar lopen RLS en de drie stempeltriggers van 0147 mee. Alleen
 *    het verouderen en de termijn gaan via de beheerdersclient, zoals in `vastgelopen.test.ts`.
 *
 * ⚠️ Elke test bouwt zijn eigen groepen en gebruikers: een gedeelde fixture houdt een antwoord overeind dat al
 *    veranderd is (de les uit `hulpfuncties.test.ts`).
 */
import { afterAll, describe, expect, it } from 'vitest';

import { addDays, localDateIn, now, type IsoDate, type TimeZone } from '../../src/shared/time';
import {
  adminDb,
  createTestUser,
  eigenGebruikers,
  koppelDoel,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';

const SETUP_TIMEOUT = 180_000;

interface Groep {
  id: string;
  code: string;
}

interface Week {
  eigenaar: TestUser;
  goalId: string;
  completionId: string;
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<Groep> {
  const { data } = await eigenaar.db.rpc('create_group', { group_name: naam });
  const uit = data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (uit.ok !== true || !uit.group) throw new Error(`groep: ${JSON.stringify(data)}`);
  return { id: uit.group.id, code: uit.group.invite_code };
}

async function wordLid(lid: TestUser, groep: Groep): Promise<void> {
  const { data } = await lid.db.rpc('join_group_with_code', { code: groep.code });
  const uit = (data ?? {}) as { ok?: boolean; reason?: string };
  if (uit.ok !== true) throw new Error(`lid worden: ${uit.reason ?? 'geen reden'}`);
}

/** Als de beheerder zelf: `approval_rule` en `approval_quorum` staan in zijn kolomgrant op `groups`. */
async function zetRegel(eigenaar: TestUser, groep: Groep, regel: 'any' | 'majority' | 'quorum', quorum?: number) {
  const { error } = await eigenaar.db
    .from('groups')
    .update({ approval_rule: regel, approval_quorum: quorum ?? null })
    .eq('id', groep.id);
  if (error) throw new Error(`regel: ${error.message}`);
}

/** Een doel aan de gegeven groepen, één weekdoel van vandaag, en de ingediende voltooiing. */
async function dienWeekIn(eigenaar: TestUser, groepen: Groep[]): Promise<Week> {
  const vandaag = localDateIn('UTC' as TimeZone, now()) as IsoDate;
  const doel = await eigenaar.db
    .from('goals')
    .insert({ owner_id: eigenaar.id, title: 'QUORUMDOEL', target_date: addDays(vandaag, 90) })
    .select('id')
    .single();
  if (doel.error || doel.data === null) throw new Error(`doel: ${doel.error?.message}`);

  for (const g of groepen) {
    const k = await koppelDoel(eigenaar.db, { goal_id: doel.data.id, group_id: g.id });
    if (k.error) throw new Error(`koppeling: ${k.error.message}`);
  }

  // Opstelling via de beheerdersclient: de puntenkolommen zijn niet van `authenticated` (zie vastgelopen.test.ts).
  const week = await adminDb()
    .from('weekly_goals')
    .insert({
      goal_id: doel.data.id,
      title: 'QUORUMWEEK',
      points_ceiling: 2,
      points_floor: 1,
      points_miss: -1,
      cycle_start_date: vandaag,
    })
    .select('id')
    .single();
  if (week.error || week.data === null) throw new Error(`weekdoel: ${week.error?.message}`);

  const c = await eigenaar.db
    .from('completions')
    .insert({
      weekly_goal_id: week.data.id,
      user_id: eigenaar.id,
      achieved_level: 'ceiling',
      note: 'af',
      cycle_start_date: vandaag,
    })
    .select('id')
    .single();
  if (c.error || c.data === null) throw new Error(`voltooiing: ${c.error?.message}`);

  return { eigenaar, goalId: doel.data.id, completionId: c.data.id };
}

async function stem(buddy: TestUser, w: Week, groep: Groep, status: 'approved' | 'more_info'): Promise<void> {
  const { error } = await buddy.db.from('completion_approvals').insert({
    completion_id: w.completionId,
    approver_id: buddy.id,
    subject_id: w.eigenaar.id,
    group_id: groep.id,
    status,
    comment: status === 'more_info' ? 'Hoe ver ben je gekomen?' : null,
  });
  if (error) throw new Error(`stemmen: ${error.message}`);
}

const keurGoed = (buddy: TestUser, w: Week, groep: Groep) => stem(buddy, w, groep, 'approved');
const vraagToelichting = (buddy: TestUser, w: Week, groep: Groep) => stem(buddy, w, groep, 'more_info');

async function zetEruit(beheerder: TestUser, groep: Groep, lid: TestUser): Promise<void> {
  const { data, error } = await beheerder.db.rpc('verwijder_lid', {
    p_group_id: groep.id,
    p_user_id: lid.id,
    p_bevestigd: true,
  });
  if (error) throw new Error(`eruit zetten: ${error.message}`);
  expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
}

async function vertrek(lid: TestUser, groep: Groep): Promise<void> {
  const { data, error } = await lid.db.rpc('verlaat_groep', { p_group_id: groep.id, p_bevestigd: true });
  if (error) throw new Error(`vertrekken: ${error.message}`);
  expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
}

async function stempel(goalId: string): Promise<string | null> {
  const { data, error } = await adminDb().from('goals').select('beoordelaar_weggehaald_op').eq('id', goalId).single();
  if (error) throw new Error(`stempel: ${error.message}`);
  return data.beoordelaar_weggehaald_op;
}

async function weekstatus(w: Week): Promise<string> {
  const c = await adminDb().from('completions').select('weekly_goal_id').eq('id', w.completionId).single();
  if (c.error) throw new Error(`voltooiing: ${c.error.message}`);
  const s = await adminDb().from('weekly_goals').select('status').eq('id', c.data.weekly_goal_id).single();
  if (s.error) throw new Error(`weekdoel: ${s.error.message}`);
  return s.data.status as string;
}

async function punten(w: Week): Promise<number> {
  const { data, error } = await adminDb().from('points_ledger').select('delta').eq('goal_id', w.goalId);
  if (error) throw new Error(`punten: ${error.message}`);
  return (data ?? []).reduce((som, r) => som + (r.delta as number), 0);
}

/** Het indienen én de stempel twintig dagen terug, zodat de termijn verstreken is en de volgorde blijft staan. */
async function verouder(w: Week): Promise<void> {
  const admin = adminDb();
  const terug = (t: string): string => new Date(new Date(t).getTime() - 20 * 86_400_000).toISOString();
  const c = await admin.from('completions').select('submitted_at').eq('id', w.completionId).single();
  if (c.error || c.data.submitted_at === null) throw new Error(`verouderen: ${c.error?.message}`);
  const u = await admin.from('completions').update({ submitted_at: terug(c.data.submitted_at) }).eq('id', w.completionId);
  if (u.error) throw new Error(`verouderen: ${u.error.message}`);
  const s = await stempel(w.goalId);
  if (s === null) return;
  const g = await admin.from('goals').update({ beoordelaar_weggehaald_op: terug(s) }).eq('id', w.goalId);
  if (g.error) throw new Error(`verouderen: ${g.error.message}`);
}

async function draaiTermijn(): Promise<void> {
  const { error } = await adminDb().rpc('keur_vastgelopen_goedkeuringen_goed', {
    p_termijn_dagen: 7,
    p_owner_ids: eigenGebruikers(),
  });
  if (error) throw new Error(`termijn: ${error.message}`);
}

/** De uitkomst die het gat opleverde, omgedraaid: de week blijft open en levert niets op. */
async function blijftOpen(w: Week): Promise<void> {
  expect(await stempel(w.goalId), 'de eigenaar nam de laatste stem weg die nog kon komen').not.toBeNull();
  await verouder(w);
  await draaiTermijn();
  expect(await weekstatus(w), 'geen goedkeuring met te weinig stemmen').toBe('pending');
  expect(await punten(w), 'geen +2').toBe(0);
}

/** Pad 3 van domeinregel 11: niemand van de eigenaar nam iets weg, dus de termijn keurt goed. */
async function termijnKeurtGoed(w: Week): Promise<void> {
  expect(await stempel(w.goalId), 'de eigenaar nam niemand weg').toBeNull();
  await verouder(w);
  await draaiTermijn();
  expect(await weekstatus(w)).toBe('approved');
}

describe.skipIf(!rlsTestsConfigured)('de eigenaar haalt de stem weg die nog kon komen (QS8-1027)', () => {
  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  async function quorumgroep(label: string) {
    const o = await createTestUser(`${label}-o`);
    const b1 = await createTestUser(`${label}-b1`);
    const b2 = await createTestUser(`${label}-b2`);
    const g = await maakGroep(o, `Quorum-${label}`);
    await wordLid(b1, g);
    await wordLid(b2, g);
    await zetRegel(o, g, 'quorum', 2);
    return { o, b1, b2, g };
  }

  it(
    'quorum 2: B2 stemde, de eigenaar zet B1 eruit, en de week keurt niet goed met één stem',
    async () => {
      const { o, b1, b2, g } = await quorumgroep('q-lid');
      const w = await dienWeekIn(o, [g]);
      await keurGoed(b2, w, g);
      expect(await weekstatus(w), '1 van de 2').toBe('pending');

      await zetEruit(o, g, b1);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'meerderheid van drie: één stem, de eigenaar zet de tweede eruit (geen stempel), daarna de derde (stempel)',
    async () => {
      const o = await createTestUser('m-o');
      const [b1, b2, b3] = await Promise.all([
        createTestUser('m-b1'),
        createTestUser('m-b2'),
        createTestUser('m-b3'),
      ]);
      const g = await maakGroep(o, 'Meerderheid');
      for (const b of [b1, b2, b3]) await wordLid(b, g);
      await zetRegel(o, g, 'majority');
      const w = await dienWeekIn(o, [g]);
      await keurGoed(b1, w, g);
      expect(await weekstatus(w), '1 van de 2').toBe('pending');

      await zetEruit(o, g, b2);
      expect(await stempel(w.goalId), 'B3 kan nog stemmen, dus er viel niets weg').toBeNull();

      await zetEruit(o, g, b3);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'must-allow: de buddy die nog niet stemde vertrekt zelf, en de termijn keurt goed (pad 3)',
    async () => {
      const { o, b1, b2, g } = await quorumgroep('q-zelf');
      const w = await dienWeekIn(o, [g]);
      await keurGoed(b2, w, g);

      await vertrek(b1, g);
      await termijnKeurtGoed(w);
    },
    SETUP_TIMEOUT,
  );

  /**
   * ⚠️ **Wat wegvalt moet zelf nog iets kunnen.** De week lag al vast doordat B3 uit zichzelf vertrok (pad 3). Zet
   *    de eigenaar daarna een buddy eruit die al stemde, dan nam hij geen stem weg die nog kon komen. Zonder die
   *    voorwaarde stempelt tak 2 hier, en dan blijft een eerlijke week voorgoed open.
   */
  it(
    'must-allow: B3 vertrok zelf, en daarna zet de eigenaar een buddy eruit die al stemde',
    async () => {
      const o = await createTestUser('qa-o');
      const [b1, b2, b3] = await Promise.all([
        createTestUser('qa-b1'),
        createTestUser('qa-b2'),
        createTestUser('qa-b3'),
      ]);
      const g = await maakGroep(o, 'Quorum-al-gestemd');
      for (const b of [b1, b2, b3]) await wordLid(b, g);
      await zetRegel(o, g, 'quorum', 3);
      const w = await dienWeekIn(o, [g]);
      await keurGoed(b1, w, g);
      await keurGoed(b2, w, g);
      expect(await weekstatus(w), '2 van de 3').toBe('pending');
      await vertrek(b3, g);

      await zetEruit(o, g, b2);
      await termijnKeurtGoed(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'must-allow: de eigenaar zet een buddy eruit die al stemde, terwijl er nog een stem kan komen',
    async () => {
      const { o, b2, g } = await quorumgroep('q-nog');
      const b3 = await createTestUser('q-nog-b3');
      await wordLid(b3, g);
      await zetRegel(o, g, 'quorum', 3);
      const w = await dienWeekIn(o, [g]);
      await keurGoed(b2, w, g);

      await zetEruit(o, g, b2);
      expect(await stempel(w.goalId), 'B1 en B3 kunnen nog stemmen').toBeNull();
      expect(await weekstatus(w)).toBe('pending');
    },
    SETUP_TIMEOUT,
  );

  /**
   * ⚠️ **De twee andere routes vragen een tweede groep**, want met één groep stempelt 0394 al: na ontkoppelen of
   *    archiveren is er geen actief lid meer. Het gat zit waar een tweede groep wél nog een lid heeft, maar alleen
   *    een lid dat al stemde. B3 vertrekt eerst zelf uit die groep; dat is geen handeling van de eigenaar.
   */
  async function tweeGroepen(label: string) {
    const o = await createTestUser(`${label}-o`);
    const [b1, b2, b3] = await Promise.all([
      createTestUser(`${label}-b1`),
      createTestUser(`${label}-b2`),
      createTestUser(`${label}-b3`),
    ]);
    const x = await maakGroep(o, `X-${label}`);
    await wordLid(b1, x);
    const y = await maakGroep(o, `Y-${label}`);
    await wordLid(b2, y);
    await wordLid(b3, y);
    await zetRegel(o, y, 'quorum', 2);
    await zetRegel(o, x, 'quorum', 2);
    const w = await dienWeekIn(o, [x, y]);
    await keurGoed(b2, w, y);
    await vertrek(b3, y);
    expect(await stempel(w.goalId), 'B3 vertrok zelf').toBeNull();
    expect(await weekstatus(w), 'B1 in X kan nog stemmen').toBe('pending');
    return { o, x, w };
  }

  it(
    'ontkoppelen: de eigenaar haalt het doel weg uit de groep met de enige stem die nog kon komen',
    async () => {
      const { o, x, w } = await tweeGroepen('q-ontk');
      const { error } = await o.db.from('goal_group_links').delete().eq('goal_id', w.goalId).eq('group_id', x.id);
      if (error) throw new Error(`ontkoppelen: ${error.message}`);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'archiveren: de eigenaar archiveert de groep met de enige stem die nog kon komen',
    async () => {
      const { o, x, w } = await tweeGroepen('q-arch');
      const { data } = await o.db.rpc('archiveer_groep', { p_group_id: x.id, p_bevestigd: true });
      expect((data as { ok?: boolean } | null)?.ok).toBe(true);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  /**
   * ⚠️ **De twee gevallen van de vraag om toelichting** (de tweede helft van `beurt_bij_eigenaar`, 0394). Een lid
   *    dat om toelichting vroeg, kan nog iets: wachten op het antwoord. Zonder dat stempelt een `any`-groep een
   *    eerlijke eigenaar (eerste test), en laat een quorumgroep een stem weghalen die nog kon komen (tweede).
   */
  it(
    'must-allow, any: B2 vraagt om toelichting, de eigenaar zet B1 eruit, en de beurt blijft bij de eigenaar zonder stempel',
    async () => {
      const o = await createTestUser('t-o');
      const [b1, b2] = await Promise.all([createTestUser('t-b1'), createTestUser('t-b2')]);
      const g = await maakGroep(o, 'Toelichting-any');
      await wordLid(b1, g);
      await wordLid(b2, g);
      const w = await dienWeekIn(o, [g]);
      await vraagToelichting(b2, w, g);

      await zetEruit(o, g, b1);
      expect(await stempel(w.goalId), 'B2 wacht op het antwoord van de eigenaar; er viel niemand weg').toBeNull();
    },
    SETUP_TIMEOUT,
  );

  it(
    'quorum 2: B2 keurt goed, B1 vraagt om toelichting, en de eigenaar zet B1 eruit',
    async () => {
      const { o, b1, b2, g } = await quorumgroep('q-toel');
      const w = await dienWeekIn(o, [g]);
      await keurGoed(b2, w, g);
      await vraagToelichting(b1, w, g);

      await zetEruit(o, g, b1);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );
});
