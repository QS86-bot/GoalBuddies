/**
 * Het quorumgat: de eigenaar zet de buddy die nog niet stemde eruit (QS8-1027, migratie 0428).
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
  anonDb,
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
  weeklyGoalId: string;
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

  return { eigenaar, goalId: doel.data.id, weeklyGoalId: week.data.id, completionId: c.data.id };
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

/** Als de eigenaar zelf, met zijn JWT: `dien_opnieuw_in()` vervangt de actieve voltooiing door een nieuwe. */
async function dienOpnieuwIn(w: Week): Promise<Week> {
  const { data, error } = await w.eigenaar.db.rpc('dien_opnieuw_in', {
    p_weekly_goal_id: w.weeklyGoalId,
    p_achieved_level: 'ceiling',
    p_note: 'opnieuw af',
  });
  if (error) throw new Error(`opnieuw indienen: ${error.message}`);
  const uit = data as unknown as { ok?: boolean; completion_id?: string; reason?: string };
  if (uit.ok !== true || !uit.completion_id) throw new Error(`opnieuw indienen: ${uit.reason ?? '?'}`);
  return { ...w, completionId: uit.completion_id };
}

/**
 * Een tweede weekdoel van hetzelfde doel, `dagen` naast de eerste week, en meteen ingediend door de eigenaar. Met
 * `dagen = 0` is dat een kopie van de week (0394, A): ook opnieuw indienen.
 *
 * ⚠️ Het weekdoel gaat via de beheerdersclient, net als in `dienWeekIn()`: een eigenaar mag het zelf, maar alleen op zijn
 *    eigen week-startdag, en de test draait elke dag. De indiening is wel van de eigenaar, met zijn JWT.
 */
async function dienKopieIn(w: Week, dagen: number): Promise<Week> {
  const vandaag = localDateIn('UTC' as TimeZone, now()) as IsoDate;
  const cyclus = addDays(vandaag, dagen);
  const week = await adminDb()
    .from('weekly_goals')
    .insert({ goal_id: w.goalId, title: 'QUORUMKOPIE', points_ceiling: 2, points_floor: 1, points_miss: -1, cycle_start_date: cyclus })
    .select('id')
    .single();
  if (week.error || week.data === null) throw new Error(`kopie: ${week.error?.message}`);
  const c = await w.eigenaar.db
    .from('completions')
    .insert({ weekly_goal_id: week.data.id, user_id: w.eigenaar.id, achieved_level: 'ceiling', note: 'af', cycle_start_date: cyclus })
    .select('id')
    .single();
  if (c.error || c.data === null) throw new Error(`kopie indienen: ${c.error?.message}`);
  return { ...w, weeklyGoalId: week.data.id, completionId: c.data.id };
}

/** De bevroren drempel van deze voltooiing in deze groep (`completion_approval_rules`, 0111). */
async function drempel(w: Week, groep: Groep): Promise<number | null> {
  const { data, error } = await adminDb()
    .from('completion_approval_rules')
    .select('approvals_required')
    .eq('completion_id', w.completionId)
    .eq('group_id', groep.id)
    .maybeSingle();
  if (error) throw new Error(`drempel: ${error.message}`);
  return data?.approvals_required ?? null;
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

/** Na `verouder()`: de lidmaatschapsdatum mee terug, anders is iedereen een nieuwkomer voor de verouderde week. */
async function lidmaatschapTerug(groep: Groep): Promise<void> {
  const leden = await adminDb().from('group_members').select('user_id, joined_at').eq('group_id', groep.id);
  if (leden.error) throw new Error(`leden: ${leden.error.message}`);
  for (const l of leden.data) {
    const terug = new Date(new Date(l.joined_at).getTime() - 30 * 86_400_000).toISOString();
    const u = await adminDb().from('group_members').update({ joined_at: terug }).eq('group_id', groep.id).eq('user_id', l.user_id);
    if (u.error) throw new Error(`terugzetten: ${u.error.message}`);
  }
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

  /**
   * ⚠️⚠️ **Besluit (a) van Quinten (23-12, reactie op QS8-1027): de volgorde maakt niet uit.** De security-review
   *    vond dat een eerste vorm van 0428 alleen "eerst stemmen, dan eruit zetten" dicht had. Een stempel komt er
   *    zodra het eruit zetten de bevroren drempel onbereikbaar maakt, ook als er daarna nog iemand kan stemmen.
   */
  describe('de volgorde maakt niet uit: eerst eruit zetten, dan stemmen (besluit (a))', () => {
    it(
      'quorum 2: de eigenaar zet B1 eruit vóór iemand stemt, en B2 keurt daarna goed',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('omg-q2');
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        await keurGoed(b2, w, g);
        expect(await weekstatus(w), '1 van de 2').toBe('pending');
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'quorum 3: de eigenaar zet twee van de drie eruit, en de derde keurt goed',
      async () => {
        const o = await createTestUser('omg-q3-o');
        const [b1, b2, b3] = await Promise.all([
          createTestUser('omg-q3-b1'),
          createTestUser('omg-q3-b2'),
          createTestUser('omg-q3-b3'),
        ]);
        const g = await maakGroep(o, 'Quorum3-omgekeerd');
        for (const b of [b1, b2, b3]) await wordLid(b, g);
        await zetRegel(o, g, 'quorum', 3);
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        await zetEruit(o, g, b3);
        await keurGoed(b2, w, g);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'quorum 2: B1 vraagt om toelichting, de eigenaar zet B1 eruit, en B2 keurt daarna goed',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('omg-toel');
        const w = await dienWeekIn(o, [g]);
        await vraagToelichting(b1, w, g);
        await zetEruit(o, g, b1);
        await keurGoed(b2, w, g);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een no-show eruit zetten terwijl de drempel met wie overblijft nog te halen is',
      async () => {
        const o = await createTestUser('omg-ok-o');
        const [b1, b2, b3] = await Promise.all([
          createTestUser('omg-ok-b1'),
          createTestUser('omg-ok-b2'),
          createTestUser('omg-ok-b3'),
        ]);
        const g = await maakGroep(o, 'Quorum2-van-drie');
        for (const b of [b1, b2, b3]) await wordLid(b, g);
        await zetRegel(o, g, 'quorum', 2);
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'B2 en B3 halen de 2 nog').toBeNull();
        await keurGoed(b2, w, g);
        await keurGoed(b3, w, g);
        expect(await weekstatus(w)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );
  });

  /**
   * ⚠️ **De tweede route uit besluit (a): opnieuw indienen.** `bevries_goedkeuringsdrempel()` bevroor bij een
   *    nieuwe indiening `least(quorum, wie er nog is)`, dus na een buddy eruit zetten zakte de drempel en keurde de
   *    overgebleven buddy de week meteen goed, zonder termijn. 0428 legt een ondergrens: de drempel van de vorige
   *    indiening, met eruit gezette leden meegeteld.
   */
  describe('opnieuw indienen laat de drempel niet zakken door een eruit gezette buddy', () => {
    it(
      'quorum 2: B1 vraagt om toelichting, de eigenaar zet B1 eruit en dient opnieuw in, en B2 alleen is te weinig',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('her-q2');
        const w = await dienWeekIn(o, [g]);
        expect(await drempel(w, g)).toBe(2);
        await vraagToelichting(b1, w, g);
        await zetEruit(o, g, b1);

        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g), 'de drempel zakt niet door de eruit gezette buddy').toBe(2);
        await keurGoed(b2, nieuw, g);
        expect(await weekstatus(nieuw), '1 van de 2').toBe('pending');
        expect(await punten(nieuw)).toBe(0);
        await blijftOpen(nieuw);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: B1 vertrekt zelf, de eigenaar dient opnieuw in, en de drempel zakt naar wie er is',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('her-zelf');
        const w = await dienWeekIn(o, [g]);
        await vraagToelichting(b2, w, g);
        await vertrek(b1, g);

        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g), 'een buddy die zelf ging, is echt weg').toBe(1);
        await keurGoed(b2, nieuw, g);
        expect(await weekstatus(nieuw)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een gewone eerste indiening na het eruit zetten volgt de groep zoals hij nu is',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('her-eerst');
        await zetEruit(o, g, b1);
        const w = await dienWeekIn(o, [g]);
        expect(await drempel(w, g), 'geen vorige indiening, dus geen ondergrens').toBe(1);
        await keurGoed(b2, w, g);
        expect(await weekstatus(w)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );
    it(
      'quorum 2: B1 keurt goed, de eigenaar zet B1 eruit en dient opnieuw in: stempel, want zijn stem vervalt (review K1)',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('her-stem');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b1, w, g);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'de stem van B1 telt nog: niets onbereikbaar').toBeNull();

        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g)).toBe(2);
        expect(await stempel(w.goalId), 'opnieuw indienen nam de stem weg die niet meer kan komen').not.toBeNull();
        await keurGoed(b2, nieuw, g);
        expect(await weekstatus(nieuw), '1 van de 2').toBe('pending');
        await blijftOpen(nieuw);
      },
      SETUP_TIMEOUT,
    );

    it(
      'quorum 2: een kopie van het weekdoel in dezelfde week krijgt dezelfde ondergrens (review K2)',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('her-kopie');
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId)).not.toBeNull();

        const kopie = await dienKopieIn(w, 0);
        expect(await drempel(kopie, g), 'een kopie is opnieuw indienen').toBe(2);
        await keurGoed(b2, kopie, g);
        expect(await weekstatus(kopie), '1 van de 2').toBe('pending');
        expect(await punten(kopie)).toBe(0);
        await blijftOpen(kopie);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een andere week van hetzelfde doel (zeven dagen ernaast) volgt de groep zoals hij nu is',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('her-volgende');
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);

        // Zeven dagen eerder en niet later: een week die nog niet begonnen is, kun je niet indienen.
        const volgende = await dienKopieIn(w, -7);
        expect(await drempel(volgende, g), 'buiten het venster van de week geen ondergrens').toBe(1);
        await keurGoed(b2, volgende, g);
        expect(await weekstatus(volgende)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: B1 keurt goed en vertrekt zelf, de eigenaar dient opnieuw in: geen stempel',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('her-zelfstem');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b1, w, g);
        await vertrek(b1, g);

        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g)).toBe(1);
        expect(await stempel(w.goalId), 'niemand eruit gezet').toBeNull();
        await keurGoed(b2, nieuw, g);
        expect(await weekstatus(nieuw)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );
    it(
      'must-allow: de ondergrens bindt in de ene groep, maar de andere kan de week nog goedkeuren: geen stempel',
      async () => {
        const { o, b1, g } = await quorumgroep('her-tweede');
        const b3 = await createTestUser('her-tweede-b3');
        const a = await maakGroep(o, 'Any-her-tweede');
        await wordLid(b3, a);
        const w = await dienWeekIn(o, [g, a]);
        await keurGoed(b1, w, g);
        await zetEruit(o, g, b1);

        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g), 'in de quorumgroep bindt de ondergrens').toBe(2);
        expect(await stempel(w.goalId), 'in de andere groep kan B3 nog goedkeuren').toBeNull();
        await keurGoed(b3, nieuw, a);
        expect(await weekstatus(nieuw)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );
    it(
      'must-allow: een andere beheerder zet B1 eruit, de eigenaar antwoordt op een vraag om toelichting: geen stempel',
      async () => {
        const a = await createTestUser('her-ander-a');
        const o = await createTestUser('her-ander-o');
        const b1 = await createTestUser('her-ander-b1');
        const g = await maakGroep(a, 'Quorum-her-ander');
        await wordLid(o, g);
        await wordLid(b1, g);
        await zetRegel(a, g, 'quorum', 2);
        const w = await dienWeekIn(o, [g]);
        expect(await drempel(w, g)).toBe(2);

        await zetEruit(a, g, b1);
        await vraagToelichting(a, w, g);
        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g), 'de eigenaar haalde niemand weg: de groep is echt kleiner').toBe(1);
        expect(await stempel(w.goalId), 'review ronde 3, K1').toBeNull();
        await keurGoed(a, nieuw, g);
        expect(await weekstatus(nieuw)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );
  });
  /**
   * ⚠️ **Besluit Quinten 23-12, vraag 1 = (b)** (security-review ronde 3). Na een vrijwillig vertrek was de drempel al
   *    niet te halen, en dan stempelde tak 2 niet: de eigenaar zette een buddy eruit die om toelichting vroeg, en de
   *    termijn keurde de week goed met één stem van de drie. Nu stempelt het zodra wie wegviel nog kon stemmen of
   *    reageren en de drempel daarna nergens te halen is.
   */
  describe('na een vrijwillig vertrek is een buddy die nog kon reageren eruit zetten ook een stempel (besluit (b))', () => {
    async function quorumDrie(label: string) {
      const o = await createTestUser(`${label}-o`);
      const [b1, b2, b3] = await Promise.all([
        createTestUser(`${label}-b1`),
        createTestUser(`${label}-b2`),
        createTestUser(`${label}-b3`),
      ]);
      const g = await maakGroep(o, `Quorum3-${label}`);
      await wordLid(b1, g);
      await wordLid(b2, g);
      await wordLid(b3, g);
      await zetRegel(o, g, 'quorum', 3);
      const w = await dienWeekIn(o, [g]);
      expect(await drempel(w, g)).toBe(3);
      await vertrek(b3, g);
      expect(await stempel(w.goalId), 'B3 vertrok zelf').toBeNull();
      return { o, b1, b2, g, w };
    }

    it(
      'quorum 3: B3 vertrekt zelf, B1 vraagt om toelichting, de eigenaar zet B1 eruit: stempel, en B2 alleen is te weinig',
      async () => {
        const { o, b1, b2, g, w } = await quorumDrie('vb-toel');
        await vraagToelichting(b1, w, g);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId)).not.toBeNull();
        await keurGoed(b2, w, g);
        expect(await weekstatus(w), '1 van de 3').toBe('pending');
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'quorum 3: B3 vertrekt zelf, de eigenaar zet B1 eruit die nog niet stemde: stempel',
      async () => {
        const { o, b1, b2, g, w } = await quorumDrie('vb-nog');
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId)).not.toBeNull();
        await keurGoed(b2, w, g);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: B3 vertrekt zelf, de eigenaar zet B1 eruit die al goedkeurde: geen stempel, pad 3',
      async () => {
        const { o, b1, b2, g, w } = await quorumDrie('vb-stemde');
        await keurGoed(b1, w, g);
        await keurGoed(b2, w, g);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'B1 kon niets meer doen').toBeNull();
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );
    it(
      'must-allow: een nieuwkomer die na het indienen toetrad eruit zetten, zet geen stempel en tilt de drempel niet op',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('vb-nieuw');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b2, w, g);
        await vertrek(b1, g);
        // De week was nu al niet te halen: pad 3. Dan treedt een vreemde toe die nooit stemt (security-review ronde 4).
        const s = await createTestUser('vb-nieuw-s');
        await wordLid(s, g);
        await zetEruit(o, g, s);
        expect(await stempel(w.goalId), 'de nieuwkomer bepaalde de bevroren drempel niet').toBeNull();

        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g), 'de nieuwkomer telt niet mee in de ondergrens').toBe(1);
        expect(await stempel(w.goalId)).toBeNull();
      },
      SETUP_TIMEOUT,
    );
    it(
      'must-allow: een groep met een nieuwkomer ontkoppelen terwijl de week al nergens te halen was: geen stempel, pad 3',
      async () => {
        const o = await createTestUser('vb-ont-o');
        const [b1, b2, c, d] = await Promise.all([
          createTestUser('vb-ont-b1'),
          createTestUser('vb-ont-b2'),
          createTestUser('vb-ont-c'),
          createTestUser('vb-ont-d'),
        ]);
        const g = await maakGroep(o, 'Quorum-vb-ont-g');
        await wordLid(b1, g);
        await wordLid(b2, g);
        await zetRegel(o, g, 'quorum', 2);
        const h = await maakGroep(o, 'Quorum-vb-ont-h');
        await wordLid(c, h);
        await wordLid(d, h);
        await zetRegel(o, h, 'quorum', 2);
        const w = await dienWeekIn(o, [g, h]);
        await keurGoed(b2, w, g);
        await keurGoed(c, w, h);
        await vertrek(b1, g);
        await vertrek(d, h);
        const s = await createTestUser('vb-ont-s');
        await wordLid(s, g);

        const { error } = await o.db.from('goal_group_links').delete().eq('goal_id', w.goalId).eq('group_id', g.id);
        if (error) throw new Error(`ontkoppelen: ${error.message}`);
        expect(await stempel(w.goalId), 'de nieuwkomer in G maakte de drempel niet te halen').toBeNull();
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );
    it(
      'quorum 2: B2 trad toe vóór het opnieuw indienen en verhoogde zo de drempel; hem eruit zetten is een stempel (review ronde 5)',
      async () => {
        const o = await createTestUser('vb-tussen-o');
        const b1 = await createTestUser('vb-tussen-b1');
        const g = await maakGroep(o, 'Quorum-vb-tussen');
        await wordLid(b1, g);
        await zetRegel(o, g, 'quorum', 2);
        const w = await dienWeekIn(o, [g]);
        expect(await drempel(w, g), 'alleen B1 is lid').toBe(1);
        await vraagToelichting(b1, w, g);

        const b2 = await createTestUser('vb-tussen-b2');
        await wordLid(b2, g);
        const nieuw = await dienOpnieuwIn(w);
        expect(await drempel(nieuw, g), 'B2 bepaalde deze drempel').toBe(2);
        await keurGoed(b1, nieuw, g);
        await vraagToelichting(b2, nieuw, g);
        await zetEruit(o, g, b2);
        expect(await stempel(w.goalId)).not.toBeNull();

        // Vóór `blijftOpen()`: die zet `submitted_at` twintig dagen terug, en dan lijkt B2 een nieuwkomer.
        const derde = await dienOpnieuwIn(nieuw);
        expect(await drempel(derde, g), 'de ondergrens telt B2, die vóór de vorige indiening toetrad').toBe(2);
        await keurGoed(b1, derde, g);
        await blijftOpen(derde);
      },
      SETUP_TIMEOUT,
    );
    it(
      'quorum 2: een nieuwkomer maskeert geen eerdere uitzetting: B1 eruit, dan de nieuwkomer eruit, is een stempel (review ronde 6)',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('vb-masker');
        const w = await dienWeekIn(o, [g]);
        const n = await createTestUser('vb-masker-n');
        await wordLid(n, g);

        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'B2 en de nieuwkomer kunnen nog').toBeNull();
        await zetEruit(o, g, n);
        expect(await stempel(w.goalId), 'zonder B1, die de eigenaar zelf eruit zette, is 2 niet te halen').not.toBeNull();
        await keurGoed(b2, w, g);
        expect(await weekstatus(w), '1 van de 2').toBe('pending');
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );
    it(
      'must-allow: twee nieuwkomers na elkaar eruit zetten terwijl de week al niet te halen was: geen stempel, pad 3',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('vb-twee-nieuw');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b2, w, g);
        await vertrek(b1, g);
        const m = await createTestUser('vb-twee-nieuw-m');
        await wordLid(m, g);
        await zetEruit(o, g, m);
        const n = await createTestUser('vb-twee-nieuw-n');
        await wordLid(n, g);
        await zetEruit(o, g, n);
        expect(await stempel(w.goalId), 'geen van beide bepaalde de bevroren drempel').toBeNull();
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );
  });
  /**
   * ⚠️⚠️ **Besluit Quinten 23-12-2026, "ja, meetellen"** (security-review ronde 7, M1 en de maskering over twee
   *    groepen). Zat er in deze week een uitzetting door de eigenaar in de keten en is de drempel daarna nergens te
   *    halen, dan volgt een stempel, ook als de laatste stap van een ander is.
   */
  describe('een eigen uitzetting in de keten telt mee (besluit "ja, meetellen")', () => {
    async function drieBuddies(label: string) {
      const o = await createTestUser(`${label}-o`);
      const [b1, b2, b3] = await Promise.all([
        createTestUser(`${label}-b1`),
        createTestUser(`${label}-b2`),
        createTestUser(`${label}-b3`),
      ]);
      const g = await maakGroep(o, `Quorum-${label}`);
      await wordLid(b1, g);
      await wordLid(b2, g);
      await wordLid(b3, g);
      await zetRegel(o, g, 'quorum', 2);
      return { o, b1, b2, b3, g };
    }

    it(
      'eerst eruit zetten, dan vertrekt een ander zelf: stempel bij het vertrek',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-a');
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'B2 en B3 kunnen nog').toBeNull();
        await vertrek(b3, g);
        expect(await stempel(w.goalId), 'zonder B1 is de drempel nergens meer te halen').not.toBeNull();
        await keurGoed(b2, w, g);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'eerst vertrekt een ander zelf, dan eruit zetten: stempel bij het eruit zetten',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-b');
        const w = await dienWeekIn(o, [g]);
        await vertrek(b3, g);
        expect(await stempel(w.goalId), 'B3 vertrok zelf').toBeNull();
        await zetEruit(o, g, b1);
        await keurGoed(b2, w, g);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'maskering over twee groepen: een nieuwkomer elders houdt de drempel haalbaar en wordt daarna eruit gezet',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-twee');
        await vertrek(b3, g);
        const h = await maakGroep(o, 'Quorum-kt-twee-h');
        const w = await dienWeekIn(o, [g, h]);
        const n = await createTestUser('kt-twee-n');
        await wordLid(n, h);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'de nieuwkomer in H kan nog goedkeuren').toBeNull();
        await zetEruit(o, h, n);
        expect(await stempel(w.goalId), 'de uitzetting van B1 in G zat in de keten').not.toBeNull();
        await keurGoed(b2, w, g);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'maskering over twee groepen, en dan de groep met de nieuwkomer ontkoppelen: stempel bij het ontkoppelen',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-ontk');
        await vertrek(b3, g);
        const h = await maakGroep(o, 'Quorum-kt-ontk-h');
        const w = await dienWeekIn(o, [g, h]);
        const n = await createTestUser('kt-ontk-n');
        await wordLid(n, h);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'de nieuwkomer in H kan nog goedkeuren').toBeNull();
        const { error } = await o.db.from('goal_group_links').delete().eq('goal_id', w.goalId).eq('group_id', h.id);
        if (error) throw new Error(`ontkoppelen: ${error.message}`);
        expect(await stempel(w.goalId), 'de uitzetting van B1 in G zat in de keten').not.toBeNull();
        await keurGoed(b2, w, g);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    /** Ronde 8 (M1): de eigenaar haalt daarna de groep van het spook zelf weg, en H houdt de week tot N vertrekt. */
    async function spookgroepWeg(
      label: string,
      weg: (o: TestUser, g: Groep, w: Week) => Promise<void>,
      opnieuw = false,
    ) {
      const o = await createTestUser(`${label}-o`);
      const [b1, b2, n] = await Promise.all([
        createTestUser(`${label}-b1`),
        createTestUser(`${label}-b2`),
        createTestUser(`${label}-n`),
      ]);
      const g = await maakGroep(o, `Quorum-${label}-g`);
      await wordLid(b1, g);
      await wordLid(b2, g);
      await zetRegel(o, g, 'quorum', 2);
      const h = await maakGroep(o, `Quorum-${label}-h`);
      const w = await dienWeekIn(o, [g, h]);
      await wordLid(n, h);
      await zetEruit(o, g, b1);
      await weg(o, g, w);
      expect(await stempel(w.goalId), 'N in H kan nog goedkeuren').toBeNull();
      const week = opnieuw ? await dienOpnieuwIn(w) : w;
      await vertrek(n, h);
      await blijftOpen(week);
    }

    /** Ontkoppelen als de eigenaar zelf, met zijn JWT. */
    async function ontkoppel(o: TestUser, groep: Groep, w: Week): Promise<void> {
      const { error } = await o.db.from('goal_group_links').delete().eq('goal_id', w.goalId).eq('group_id', groep.id);
      if (error) throw new Error(`ontkoppelen: ${error.message}`);
    }

    it(
      'de groep van het spook ontkoppelen haalt de uitzetting niet uit de keten (review ronde 8, M1)',
      async () => {
        await spookgroepWeg('kt-ontkg', async (o, g, w) => {
          const { error } = await o.db.from('goal_group_links').delete().eq('goal_id', w.goalId).eq('group_id', g.id);
          if (error) throw new Error(`ontkoppelen: ${error.message}`);
        });
      },
      SETUP_TIMEOUT,
    );

    it(
      'de groep van het spook archiveren haalt de uitzetting niet uit de keten (review ronde 8, M1)',
      async () => {
        await spookgroepWeg('kt-archg', async (o, g) => {
          const { data } = await o.db.rpc('archiveer_groep', { p_group_id: g.id, p_bevestigd: true });
          expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
        });
      },
      SETUP_TIMEOUT,
    );

    it(
      'opnieuw indienen na het ontkoppelen haalt de groep van het spook niet uit de keten (herreview ronde 8, M1\')',
      async () => {
        await spookgroepWeg('kt-opn', (o, g, w) => ontkoppel(o, g, w), true);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een overbodige uitzetting en daarna de groep ontkoppelen geeft pad 3 (herreview ronde 8, R1)',
      async () => {
        const o = await createTestUser('kt-overb-o');
        const [b1, b2, n] = await Promise.all([
          createTestUser('kt-overb-b1'),
          createTestUser('kt-overb-b2'),
          createTestUser('kt-overb-n'),
        ]);
        const g = await maakGroep(o, 'Quorum-kt-overb-g');
        await wordLid(b1, g);
        await wordLid(b2, g);
        const h = await maakGroep(o, 'Quorum-kt-overb-h');
        await wordLid(n, h);
        const w = await dienWeekIn(o, [g, h]);
        await zetEruit(o, g, b1);
        expect(await stempel(w.goalId), 'G blijft haalbaar via B2').toBeNull();
        await ontkoppel(o, g, w);
        expect(await stempel(w.goalId), 'H houdt de week open').toBeNull();
        // Zonder de uitzetting van B1 is dit pad 3 (gemeten door de herreview): de uitzetting veranderde aan G niets.
        await vertrek(n, h);
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een oude week die terecht vastzit, laat een latere week zonder eigen uitzetting niet vastlopen (review ronde 8, M2)',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-twee-weken');
        const w1 = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        await vertrek(b3, g);
        expect(await stempel(w1.goalId), 'week 1 zit terecht vast').not.toBeNull();
        await verouder(w1);
        // ⚠️ Verouderen zet de indiening twintig dagen terug; zonder dit was B1 daarna een nieuwkomer en geen spook
        //    meer, en dan toetst deze test de grens niet (📏 bij de ijking bleef hij zo groen).
        const leden = await adminDb().from('group_members').select('user_id, joined_at').eq('group_id', g.id);
        if (leden.error) throw new Error(`leden: ${leden.error.message}`);
        for (const l of leden.data) {
          const terug = new Date(new Date(l.joined_at).getTime() - 30 * 86_400_000).toISOString();
          const u = await adminDb().from('group_members').update({ joined_at: terug }).eq('group_id', g.id).eq('user_id', l.user_id);
          if (u.error) throw new Error(`terugzetten: ${u.error.message}`);
        }
        const oud = await stempel(w1.goalId);

        const w2 = await dienKopieIn(w1, -7);
        const n = await createTestUser('kt-twee-weken-n');
        await wordLid(n, g);
        await keurGoed(b2, w2, g);
        await vertrek(n, g);
        expect(await stempel(w1.goalId), 'het vertrek van N haalde voor week 1 niets weg').toBe(oud);

        await verouder(w2);
        await draaiTermijn();
        expect(await weekstatus(w2), 'in week 2 zette de eigenaar niemand eruit: pad 3').toBe('approved');
        expect(await weekstatus(w1), 'week 1 blijft vastzitten').toBe('pending');
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een eigen handeling terwijl een oude week terecht vastzit, laat een latere week niet vastlopen (herreview ronde 8, M2\')',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-eigen-weken');
        const h = await maakGroep(o, 'Quorum-kt-eigen-weken-h');
        const w1 = await dienWeekIn(o, [g, h]);
        await zetEruit(o, g, b1);
        await vertrek(b3, g);
        expect(await stempel(w1.goalId), 'week 1 zit terecht vast').not.toBeNull();
        await verouder(w1);
        const leden = await adminDb().from('group_members').select('user_id, joined_at').eq('group_id', g.id);
        if (leden.error) throw new Error(`leden: ${leden.error.message}`);
        for (const l of leden.data) {
          const terug = new Date(new Date(l.joined_at).getTime() - 30 * 86_400_000).toISOString();
          const u = await adminDb().from('group_members').update({ joined_at: terug }).eq('group_id', g.id).eq('user_id', l.user_id);
          if (u.error) throw new Error(`terugzetten: ${u.error.message}`);
        }
        const oud = await stempel(w1.goalId);

        const w2 = await dienKopieIn(w1, -7);
        await keurGoed(b2, w2, g);
        await ontkoppel(o, h, w1);
        expect(await stempel(w1.goalId), 'een lege groep ontkoppelen haalde voor week 2 niets weg').toBe(oud);

        await verouder(w2);
        await draaiTermijn();
        expect(await weekstatus(w2), 'in week 2 zette de eigenaar niemand eruit: pad 3').toBe('approved');
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een uitzetting vóór de eerste indiening van de week zit niet in de keten',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-voor');
        await zetEruit(o, g, b1);
        const w = await dienWeekIn(o, [g]);
        await vertrek(b3, g);
        expect(await stempel(w.goalId), 'B1 telde niet mee in de bevroren drempel').toBeNull();
        await keurGoed(b2, w, g);
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een nieuwkomer die eruit gezet wordt, zit niet in de keten',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-nieuw');
        const w = await dienWeekIn(o, [g]);
        const n = await createTestUser('kt-nieuw-n');
        await wordLid(n, g);
        await zetEruit(o, g, n);
        await vertrek(b1, g);
        await vertrek(b3, g);
        expect(await stempel(w.goalId), 'de nieuwkomer hoorde niet bij de bevroren drempel').toBeNull();
        await keurGoed(b2, w, g);
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een uitzetting door een andere beheerder zit niet in de keten van de eigenaar',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-ander');
        const beheer = await adminDb()
          .from('group_members')
          .update({ role: 'admin' })
          .eq('group_id', g.id)
          .eq('user_id', b2.id);
        if (beheer.error) throw new Error(`beheerder maken: ${beheer.error.message}`);
        const w = await dienWeekIn(o, [g]);
        await zetEruit(b2, g, b1);
        await vertrek(b3, g);
        expect(await stempel(w.goalId), 'de eigenaar zette niemand eruit').toBeNull();
        await keurGoed(b2, w, g);
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: telt alleen de laatste uitzetting, en die was van een andere beheerder',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-tweemaal');
        const beheer = await adminDb()
          .from('group_members')
          .update({ role: 'admin' })
          .eq('group_id', g.id)
          .eq('user_id', b2.id);
        if (beheer.error) throw new Error(`beheerder maken: ${beheer.error.message}`);
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        const terug = await adminDb()
          .from('group_members')
          .update({ status: 'active' })
          .eq('group_id', g.id)
          .eq('user_id', b1.id);
        if (terug.error) throw new Error(`terugzetten: ${terug.error.message}`);
        await zetEruit(b2, g, b1);
        await vertrek(b3, g);
        expect(await stempel(w.goalId), 'B1 ging de laatste keer door een ander').toBeNull();
        await keurGoed(b2, w, g);
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: wie eruit gezet werd, terugkwam en daarna zelf vertrok, zit niet in de keten',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-terug');
        const w = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        // De terugkeer van een aangenomen verzoek (`beslis_lidmaatschapsverzoek()`) laat `joined_at` staan; dat vraagt
        // een vindbare groep, dus hier zet de beheerdersclient B1 terug. Het vertrek daarna loopt met zijn eigen JWT.
        // 📏 Bij de ijking: `verlaat_groep()` laat geen rij achter, dus het spook kan er niet meer uit ontstaan. Een
        //    aparte toets op `member_left` bleef bij breken groen en is daarom niet gebouwd.
        const terug = await adminDb()
          .from('group_members')
          .update({ status: 'active' })
          .eq('group_id', g.id)
          .eq('user_id', b1.id);
        if (terug.error) throw new Error(`terugzetten: ${terug.error.message}`);
        await vertrek(b1, g);
        await vertrek(b3, g);
        expect(await stempel(w.goalId), 'het laatste vertrek van B1 was vrijwillig').toBeNull();
        await keurGoed(b2, w, g);
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );
    it(
      'must-allow: een vreemde die tussen twee indieningen kwam en eruit ging, zit niet in de keten (herreview ronde 9, M1)',
      async () => {
        const o = await createTestUser('kt-tussen-o');
        const [b1, b2] = await Promise.all([createTestUser('kt-tussen-b1'), createTestUser('kt-tussen-b2')]);
        const g = await maakGroep(o, 'Quorum-kt-tussen');
        await wordLid(b1, g);
        await wordLid(b2, g);
        await zetRegel(o, g, 'quorum', 2);
        const w = await dienWeekIn(o, [g]);
        const n = await createTestUser('kt-tussen-n');
        await wordLid(n, g);
        await zetEruit(o, g, n);
        await vraagToelichting(b1, w, g);
        const w2 = await dienOpnieuwIn(w);
        await vertrek(b2, g);
        expect(await stempel(w.goalId), 'N was bij geen enkele indiening lid').toBeNull();
        await keurGoed(b1, w2, g);
        await termijnKeurtGoed(w2);
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een uitzetting uit een eerdere week tilt de ondergrens van een latere week niet op (herreview ronde 9, M3)',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-vorige');
        const w1 = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        await keurGoed(b2, w1, g);
        await keurGoed(b3, w1, g);
        expect(await weekstatus(w1), 'week 1 is gewoon goedgekeurd').toBe('approved');

        const w2 = await dienKopieIn(w1, -7);
        await vertrek(b3, g);
        await vraagToelichting(b2, w2, g);
        const w2b = await dienOpnieuwIn(w2);
        expect(await stempel(w1.goalId), 'B1 ging eruit vóór deze week').toBeNull();
        await keurGoed(b2, w2b, g);
        if ((await weekstatus(w2b)) === 'pending') {
          await verouder(w2b);
          await draaiTermijn();
        }
        expect(await weekstatus(w2b)).toBe('approved');
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een vastzittende week opnieuw indienen laat een latere week niet vastlopen (herreview ronde 9, M2)',
      async () => {
        const { o, b1, b2, b3, g } = await drieBuddies('kt-herin');
        const w1 = await dienWeekIn(o, [g]);
        await zetEruit(o, g, b1);
        await vertrek(b3, g);
        expect(await stempel(w1.goalId), 'week 1 zit terecht vast').not.toBeNull();
        await verouder(w1);
        await lidmaatschapTerug(g);
        const oud = await stempel(w1.goalId);

        const n = await createTestUser('kt-herin-n');
        await wordLid(n, g);
        await lidmaatschapTerug(g);
        const w2 = await dienKopieIn(w1, -7);
        await keurGoed(b2, w2, g);
        await vertrek(n, g);
        await dienOpnieuwIn(w1);
        expect(await stempel(w1.goalId), 'week 1 opnieuw indienen voegt niets toe aan een stempel die hem al dekt').toBe(oud);

        await verouder(w2);
        await draaiTermijn();
        expect(await weekstatus(w2), 'in week 2 zette de eigenaar niemand eruit: pad 3').toBe('approved');
      },
      SETUP_TIMEOUT,
    );
  });
  /**
   * ⚠️ **QS8-1053: tekst A op Vandaag.** `mijn_weken_zonder_termijn()` (0431) zegt de eigenaar welke van zijn open weken
   *    niet vanzelf goedgekeurd worden. De stempel zelf blijft onleesbaar (0236); dit geeft alleen ids, en alleen aan
   *    de eigenaar. De belofte is dat de tekst zegt wat de termijn doet: staat hij er, dan keurt de termijn niet goed;
   *    staat hij er niet, dan is de week nog te halen of is er geen stempel.
   */
  describe('de eigenaar leest welke week niet vanzelf wordt goedgekeurd (QS8-1053)', () => {
    // Typebrug tot 0431 op productie staat: de functie staat nog niet in `database.types.ts` (QS8-569).
    interface LosRpc {
      rpc(
        f: string,
        a: object,
      ): PromiseLike<{ data: { weekly_goal_id: string }[] | null; error: { message: string } | null }>;
    }
    const los = (db: unknown) => db as LosRpc;
    async function zonderTermijn(wie: TestUser, ids: string[]): Promise<string[]> {
      const { data, error } = await los(wie.db).rpc('mijn_weken_zonder_termijn', { p_weekly_goal_ids: ids });
      if (error) throw new Error(`zonder termijn: ${error.message}`);
      return (data ?? []).map((r) => r.weekly_goal_id);
    }

    it(
      'na een stempel ziet de eigenaar zijn week, en de termijn keurt hem ook echt niet goed',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('zt-ja');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b2, w, g);
        expect(await zonderTermijn(o, [w.weeklyGoalId]), 'nog geen stempel').toEqual([]);

        await zetEruit(o, g, b1);
        expect(await zonderTermijn(o, [w.weeklyGoalId])).toEqual([w.weeklyGoalId]);
        await blijftOpen(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'een groepsgenoot en een vreemde krijgen niets, ook niet met het id van die week',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('zt-ander');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b2, w, g);
        await zetEruit(o, g, b1);
        const vreemde = await createTestUser('zt-ander-v');

        expect(await zonderTermijn(o, [w.weeklyGoalId]), 'de ijking: de eigenaar ziet hem wel').toEqual([w.weeklyGoalId]);
        expect(await zonderTermijn(b2, [w.weeklyGoalId]), 'groepsgenoot').toEqual([]);
        expect(await zonderTermijn(vreemde, [w.weeklyGoalId]), 'vreemde').toEqual([]);
        const anoniem = await los(anonDb()).rpc('mijn_weken_zonder_termijn', { p_weekly_goal_ids: [w.weeklyGoalId] });
        expect(anoniem.error, 'anon mag de functie niet uitvoeren').not.toBeNull();
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: komt er na de stempel een nieuwe buddy bij, dan is de week weer te halen en staat de tekst er niet',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('zt-nieuw');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b2, w, g);
        await zetEruit(o, g, b1);
        expect(await zonderTermijn(o, [w.weeklyGoalId])).toEqual([w.weeklyGoalId]);

        const b3 = await createTestUser('zt-nieuw-b3');
        await wordLid(b3, g);
        expect(await zonderTermijn(o, [w.weeklyGoalId]), 'B3 kan nog stemmen').toEqual([]);
        await keurGoed(b3, w, g);
        expect(await weekstatus(w), 'en de week wordt ook echt goedgekeurd').toBe('approved');
      },
      SETUP_TIMEOUT,
    );

    it(
      'must-allow: een buddy die zelf vertrekt is geen stempel, en dan keurt de termijn goed zonder tekst (pad 3)',
      async () => {
        const { o, b1, b2, g } = await quorumgroep('zt-pad3');
        const w = await dienWeekIn(o, [g]);
        await keurGoed(b2, w, g);
        await vertrek(b1, g);
        expect(await zonderTermijn(o, [w.weeklyGoalId])).toEqual([]);
        await termijnKeurtGoed(w);
      },
      SETUP_TIMEOUT,
    );

    it(
      'meer dan honderd weekdoelen geeft een fout en geen stille afkapping',
      async () => {
        const o = await createTestUser('zt-veel');
        const ids = Array.from({ length: 101 }, () => crypto.randomUUID());
        const { error } = await los(o.db).rpc('mijn_weken_zonder_termijn', { p_weekly_goal_ids: ids });
        expect(error?.message).toContain('te_veel_weekdoelen');
      },
      SETUP_TIMEOUT,
    );
  });
});
