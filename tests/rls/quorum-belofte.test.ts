/**
 * Een quorum is een belofte over de week (QS8-1048, besluit A van Quinten, migratie 0438).
 *
 * 📏 **Gemeten door de security-review (ronde 3) van QS8-1027**, en hier nagespeeld met de JWT van elke gebruiker:
 *
 *    1. Na het indienen koppelt de eigenaar een eigen groep H met regel `any`. B2 keurt goed onder H en de week is
 *       meteen `approved`, terwijl de quorumgroep G nog op 0 van 2 stond.
 *    2. De eigenaar ontkoppelt G, koppelt H en dient opnieuw in: drempel 1, B2 keurt goed, `approved`, +2.
 *    3. H maskeert de uitzetting van B1 uit G (geen stempel); daarna vertrekt B3 uit H. De termijn keurt goed met 1 van
 *       2 in G.
 *    M1. Een buddy eruit, `approval_rule` naar `any`, opnieuw indienen: drempel 1, `approved`. En de regelwijziging
 *       liet geen rij en geen bericht na.
 *
 * ⚠️ **Elk scenario is een must-deny met de JWT van de gebruiker zelf**: de goedkeuring landt (RLS laat de stem toe),
 *    maar de week wordt er niet `approved` van en levert geen punten op. De must-allows onderaan houden vast dat een
 *    groep die er bij het indienen al was zijn eigen drempel houdt, en dat een later gekoppelde groep met genoeg leden
 *    de week wél kan goedkeuren.
 */
import { afterAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, koppelDoel, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import {
  SETUP_TIMEOUT,
  blijftOpen,
  termijnKeurtGoed,
  vertrek,
  dienKopieIn,
  dienOpnieuwIn,
  dienWeekIn,
  drempel,
  keurGoed,
  maakGroep,
  punten,
  stempel,
  vraagToelichting,
  weekstatus,
  wordLid,
  zetEruit,
  zetRegel,
  type Groep,
  type Week,
} from './quorum-hulp';

async function koppel(w: Week, groep: Groep): Promise<void> {
  const { error } = await koppelDoel(w.eigenaar.db, { goal_id: w.goalId, group_id: groep.id });
  if (error) throw new Error(`koppelen: ${error.message}`);
}

async function ontkoppel(w: Week, groep: Groep): Promise<void> {
  const { error } = await w.eigenaar.db.from('goal_group_links').delete().eq('goal_id', w.goalId).eq('group_id', groep.id);
  if (error) throw new Error(`ontkoppelen: ${error.message}`);
}

/** De stem van een buddy landt (RLS laat hem toe), en de week blijft toch dicht: dat is de must-deny. */
async function stemLandtWeekBlijftDicht(buddy: TestUser, w: Week, groep: Groep): Promise<void> {
  await keurGoed(buddy, w, groep);
  expect(await weekstatus(w), 'de week wordt niet makkelijker dan bij het indienen beloofd').toBe('pending');
  expect(await punten(w), 'geen +2').toBe(0);
}

async function regelgebeurtenissen(groep: Groep) {
  const { data, error } = await adminDb()
    .from('group_events')
    .select('actor_id, subject_id, old_value, new_value')
    .eq('group_id', groep.id)
    .eq('event_type', 'approval_rule_changed');
  if (error) throw new Error(`group_events: ${error.message}`);
  return data ?? [];
}

async function regelberichten(groep: Groep) {
  const { data, error } = await adminDb()
    .from('chat_messages')
    .select('subject_id, actor_id, body, payload')
    .eq('group_id', groep.id)
    .eq('system_event', 'approval_rule_changed');
  if (error) throw new Error(`chat_messages: ${error.message}`);
  return data ?? [];
}

describe.skipIf(!rlsTestsConfigured)('een quorum is een belofte over de week (QS8-1048)', () => {
  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  /** G met quorum 2 en de gegeven buddies; de eigenaar is beheerder. */
  async function quorumgroep(label: string, buddies: number) {
    const o = await createTestUser(`${label}-o`);
    const bs = await Promise.all(Array.from({ length: buddies }, (_, i) => createTestUser(`${label}-b${i + 1}`)));
    const g = await maakGroep(o, `Belofte-${label}`);
    for (const b of bs) await wordLid(b, g);
    await zetRegel(o, g, 'quorum', 2);
    return { o, bs, g };
  }

  it(
    'scenario 1: een groep die na het indienen gekoppeld wordt, krijgt de drempel van de week',
    async () => {
      const { o, bs, g } = await quorumgroep('s1', 2);
      const [, b2] = bs as [TestUser, TestUser];
      const w = await dienWeekIn(o, [g]);

      const h = await maakGroep(o, 'Belofte-s1-H');
      await wordLid(b2, h);
      await koppel(w, h);
      expect(await drempel(w, h), 'de belofte van de week, niet de regel van H').toBe(2);

      await stemLandtWeekBlijftDicht(b2, w, h);
    },
    SETUP_TIMEOUT,
  );

  it(
    'scenario 2: ontkoppelen, een andere groep koppelen en opnieuw indienen maakt de week niet makkelijker',
    async () => {
      const { o, bs, g } = await quorumgroep('s2', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const w = await dienWeekIn(o, [g]);
      await vraagToelichting(b1, w, g);

      const h = await maakGroep(o, 'Belofte-s2-H');
      await wordLid(b2, h);
      await ontkoppel(w, g);
      await koppel(w, h);
      const w2 = await dienOpnieuwIn(w);
      expect(await drempel(w2, h), 'opnieuw indienen bevriest de belofte, niet de regel van H').toBe(2);

      await stemLandtWeekBlijftDicht(b2, w2, h);
    },
    SETUP_TIMEOUT,
  );

  it(
    'scenario 2b: een groep die al eens later gekoppeld was, is bij opnieuw koppelen nog steeds niet oorspronkelijk',
    async () => {
      // ⚠️ De rij die de koppeltrigger op de eerste voltooiing zette (`bron = 'koppeling'`) blijft staan na het
      //    ontkoppelen. Telde die als "bij de eerste indiening gekoppeld", dan kreeg H na opnieuw indienen zonder H
      //    en opnieuw koppelen geen rij, en volgde hij zijn regel van nu.
      const { o, bs, g } = await quorumgroep('s2b', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const w = await dienWeekIn(o, [g]);
      await vraagToelichting(b1, w, g);

      const h = await maakGroep(o, 'Belofte-s2b-H');
      await wordLid(b2, h);
      await koppel(w, h);
      await ontkoppel(w, h);
      const w2 = await dienOpnieuwIn(w);
      await koppel(w2, h);
      expect(await drempel(w2, h), 'een eerdere late koppeling maakt H niet oorspronkelijk').toBe(2);

      await stemLandtWeekBlijftDicht(b2, w2, h);
    },
    SETUP_TIMEOUT,
  );

  // ⚠️ Security-review van deze tak, K1: de koppeltrigger sloeg een groep over die bij de eerste indiening al gekoppeld
  //    was, terwijl hij op de huidige voltooiing geen rij had. Dan volgde `bevestigingsstand()` de regel van nu.
  for (const variant of ['de regel verlaagd', 'een buddy eruit gezet'] as const) {
    it(
      `K1 (${variant}): ontkoppelen, opnieuw indienen zonder groep en dezelfde groep weer koppelen houdt de drempel`,
      async () => {
        const { o, bs, g } = await quorumgroep(`k1${variant.length}`, 2);
        const [b1, b2] = bs as [TestUser, TestUser];
        const w = await dienWeekIn(o, [g]);

        await ontkoppel(w, g);
        const w2 = await dienOpnieuwIn(w);
        if (variant === 'de regel verlaagd') await zetRegel(o, g, 'any');
        else await zetEruit(o, g, b1);
        await koppel(w2, g);
        expect(await drempel(w2, g), 'opnieuw koppelen bevriest wat indienen bevroren had').toBe(2);

        await stemLandtWeekBlijftDicht(b2, w2, g);
      },
      SETUP_TIMEOUT,
    );
  }

  it(
    'K2: een eerste indiening zonder groep neemt de belofte van een latere indiening onder een quorum niet weg',
    async () => {
      const { o, bs, g } = await quorumgroep('k2', 2);
      const [, b2] = bs as [TestUser, TestUser];
      const w0 = await dienWeekIn(o, []);
      await koppel(w0, g);
      const w = await dienOpnieuwIn(w0);
      expect(await drempel(w, g)).toBe(2);

      const h = await maakGroep(o, 'Belofte-k2-H');
      await wordLid(b2, h);
      await koppel(w, h);
      expect(await drempel(w, h), 'de belofte komt van de eerste indiening die een drempel kreeg').toBe(2);

      await stemLandtWeekBlijftDicht(b2, w, h);
    },
    SETUP_TIMEOUT,
  );

  it(
    'een lege groep die bij het indienen meegekoppeld is, zet de belofte niet op 1',
    async () => {
      const { o, bs, g } = await quorumgroep('leeg', 2);
      const [, b2] = bs as [TestUser, TestUser];
      const leeg = await maakGroep(o, 'Belofte-leeg-E');
      const w = await dienWeekIn(o, [g, leeg]);

      const h = await maakGroep(o, 'Belofte-leeg-H');
      await wordLid(b2, h);
      await koppel(w, h);
      expect(await drempel(w, h), 'de belofte is de strengste groep van toen, niet de zwakste').toBe(2);

      await stemLandtWeekBlijftDicht(b2, w, h);
    },
    SETUP_TIMEOUT,
  );

  it(
    'H1 must-allow: de belofte telt niet als "eruit gezet", dus een eerlijke eigenaar krijgt geen stempel',
    async () => {
      // De buddies van G vertrekken uit zichzelf. H (één buddy) wordt later gekoppeld en krijgt de belofte, 2. B3
      // vraagt toelichting en de eigenaar antwoordt door opnieuw in te dienen. Dat is geen handeling die een stem
      // wegneemt, dus geen stempel: niemand kan de week nog halen, en pad 3 keurt haar na zeven dagen goed.
      const { o, bs, g } = await quorumgroep('h1', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const b3 = await createTestUser('h1-b3');
      const w = await dienWeekIn(o, [g]);
      await vertrek(b1, g);
      await vertrek(b2, g);

      const h = await maakGroep(o, 'Belofte-h1-H');
      await wordLid(b3, h);
      await koppel(w, h);
      await vraagToelichting(b3, w, h);
      const w2 = await dienOpnieuwIn(w);
      expect(await drempel(w2, h)).toBe(2);
      expect(await stempel(w2.goalId), 'de belofte is geen buddy die eruit gezet is').toBeNull();

      await keurGoed(b3, w2, h);
      expect(await weekstatus(w2), 'H haalt de belofte niet alleen').toBe('pending');
      await termijnKeurtGoed(w2);
    },
    SETUP_TIMEOUT,
  );

  // ⚠️ Security-review ronde 2, K3: een eerdere indiening onder een makkelijke groep zette de belofte van de week op 1.
  //    De belofte is daarom de hoogste drempel van élke indiening in het weekvenster.
  for (const variant of ['opnieuw ingediend', 'een kopie van het weekdoel'] as const) {
    it(
      `K3 (${variant}): een lokindiening onder een any-groep verlaagt de belofte van een latere indiening niet`,
      async () => {
        const { o, bs, g } = await quorumgroep(`k3${variant.length}`, 2);
        const [, b2] = bs as [TestUser, TestUser];
        const k = await maakGroep(o, `Belofte-k3${variant.length}-K`);
        await wordLid(b2, k);

        const w0 = await dienWeekIn(o, [k]);
        await koppel(w0, g);
        await ontkoppel(w0, k);
        const w1 = variant === 'opnieuw ingediend' ? await dienOpnieuwIn(w0) : await dienKopieIn(w0, -1);
        expect(await drempel(w1, g)).toBe(2);

        await koppel(w1, k);
        expect(await drempel(w1, k), 'de hoogste drempel van de week, niet die van de lokindiening').toBe(2);
        await stemLandtWeekBlijftDicht(b2, w1, k);
      },
      SETUP_TIMEOUT,
    );
  }

  it(
    'V1 must-allow: een groep die de belofte nooit kon halen ontkoppelen, geeft geen stempel',
    async () => {
      // B1 vertrekt uit G (quorum 2), dus niemand kan de week nog halen: pad 3. H (één buddy, lid van vóór het
      // indienen) wordt later gekoppeld en vraagt de belofte, 2. Die kon hij nooit halen, dus hem ontkoppelen neemt
      // geen stem weg die nog kon komen.
      const { o, bs, g } = await quorumgroep('v1', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const b3 = await createTestUser('v1-b3');
      const h = await maakGroep(o, 'Belofte-v1-H');
      await wordLid(b3, h);
      const w = await dienWeekIn(o, [g]);
      await vertrek(b1, g);

      await koppel(w, h);
      expect(await drempel(w, h)).toBe(2);
      await ontkoppel(w, h);
      expect(await stempel(w.goalId), 'H kon de week nooit halen').toBeNull();

      await keurGoed(b2, w, g);
      expect(await weekstatus(w)).toBe('pending');
      await termijnKeurtGoed(w);
    },
    SETUP_TIMEOUT,
  );

  // ⚠️ Security-review ronde 3, K4: een rij die de belofte optilde, maakte de groep een indiening later oorspronkelijk,
  //    en dan begrensde het aantal leden de overdracht tot 1. Eén sokpop vroeg twee keer toelichting en keurde goed.
  for (const variant of ['twee keer opnieuw ingediend', 'drie weekdoelen in dezelfde week'] as const) {
    it(
      `K4 (${variant}): een groep die de belofte kreeg, valt een indiening later niet terug naar zijn eigen regel`,
      async () => {
        const { o, g } = await quorumgroep(`k4${variant.length}`, 2);
        const sokpop = await createTestUser(`k4${variant.length}-s`);
        const k = await maakGroep(o, `Belofte-k4${variant.length}-K`);
        await wordLid(sokpop, k);
        const w1 = await dienWeekIn(o, [g]);
        await koppel(w1, k);

        let w3: Week;
        if (variant === 'twee keer opnieuw ingediend') {
          await vraagToelichting(sokpop, w1, k);
          const w2 = await dienOpnieuwIn(w1);
          expect(await drempel(w2, k)).toBe(2);
          await vraagToelichting(sokpop, w2, k);
          w3 = await dienOpnieuwIn(w2);
        } else {
          const w2 = await dienKopieIn(w1, 0);
          expect(await drempel(w2, k)).toBe(2);
          w3 = await dienKopieIn(w1, -1);
        }
        expect(await drempel(w3, k), 'de belofte blijft, ook een indiening later').toBe(2);
        await stemLandtWeekBlijftDicht(sokpop, w3, k);
      },
      SETUP_TIMEOUT,
    );
  }

  it(
    'V1b: een buddy weghalen uit een groep die met een nieuwkomer de belofte nog kon halen, geeft wel een stempel',
    async () => {
      // Review ronde 3: de V1-uitzondering telde de leden ná het weghalen. B3 en de nieuwkomer B4 konden samen de 2
      // halen; B3 eruit zetten nam dus een stem weg die nog kon komen.
      const { o, bs, g } = await quorumgroep('v1b', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const b3 = await createTestUser('v1b-b3');
      const b4 = await createTestUser('v1b-b4');
      const k = await maakGroep(o, 'Belofte-v1b-K');
      await wordLid(b3, k);
      const w = await dienWeekIn(o, [g]);
      await vertrek(b1, g);
      await koppel(w, k);
      await wordLid(b4, k);
      await keurGoed(b2, w, g);

      await zetEruit(o, k, b3);
      await keurGoed(b4, w, k);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'K5: een groep die gekoppeld wordt terwijl de week goedgekeurd is, krijgt de belofte ook na een intrekking',
    async () => {
      // Security-review ronde 4: `trek_goedkeuring_in()` zet de week terug op `pending` zonder nieuwe indiening.
      const { o, bs, g } = await quorumgroep('k5', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const b3 = await createTestUser('k5-b3');
      const k = await maakGroep(o, 'Belofte-k5-K');
      await wordLid(b3, k);
      const w = await dienWeekIn(o, [g]);
      await keurGoed(b1, w, g);
      await keurGoed(b2, w, g);
      expect(await weekstatus(w)).toBe('approved');

      await koppel(w, k);
      expect(await drempel(w, k), 'ook op een goedgekeurde week bevriest de belofte').toBe(2);

      const gegeven = await adminDb()
        .from('completion_approvals')
        .select('id')
        .eq('completion_id', w.completionId)
        .eq('approver_id', b1.id)
        .single();
      if (gegeven.error || gegeven.data === null) throw new Error(`goedkeuring: ${gegeven.error?.message}`);
      const ingetrokken = await b1.db.rpc('trek_goedkeuring_in', { p_approval_id: gegeven.data.id });
      if (ingetrokken.error) throw new Error(`intrekken: ${ingetrokken.error.message}`);
      expect(await weekstatus(w)).toBe('pending');

      await keurGoed(b3, w, k);
      expect(await weekstatus(w), 'één stem in K haalt de belofte niet').toBe('pending');
    },
    SETUP_TIMEOUT,
  );

  it(
    'R6: een groep die de belofte kreeg, verbergt een eigen uitzetting bij opnieuw indienen niet',
    async () => {
      // Security-review ronde 6 (Hoog). G wordt een `belofte`-groep via ontkoppelen, zonder G indienen en weer
      // koppelen. Daarna de K1-route van 0432: B1 keurt goed, de eigenaar zet B1 eruit, en opnieuw indienen laat de
      // stem van B1 vervallen. Zonder stempel keurde de termijn goed met 1 van 2.
      const { o, bs, g } = await quorumgroep('r6', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const b3 = await createTestUser('r6-b3');
      const k = await maakGroep(o, 'Belofte-r6-K');
      await wordLid(b3, k);
      const w1 = await dienWeekIn(o, [g, k]);
      await ontkoppel(w1, g);
      await vraagToelichting(b3, w1, k);
      const w2 = await dienOpnieuwIn(w1);
      await koppel(w2, g);
      await vraagToelichting(b3, w2, k);
      const w3 = await dienOpnieuwIn(w2);
      expect(await drempel(w3, g)).toBe(2);
      await vertrek(b3, k);

      await keurGoed(b1, w3, g);
      await zetEruit(o, g, b1);
      expect(await stempel(w3.goalId), 'de stem van B1 telt nog').toBeNull();
      await vraagToelichting(b2, w3, g);
      const w4 = await dienOpnieuwIn(w3);
      await keurGoed(b2, w4, g);
      await blijftOpen(w4);
    },
    SETUP_TIMEOUT,
  );

  it(
    'scenario 3: een later gekoppelde groep maskeert de uitzetting niet, en de termijn keurt niet goed',
    async () => {
      const { o, bs, g } = await quorumgroep('s3', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const b3 = await createTestUser('s3-b3');
      const w = await dienWeekIn(o, [g]);

      // H is van B3; de eigenaar wordt lid en koppelt zijn doel.
      const h = await maakGroep(b3, 'Belofte-s3-H');
      await wordLid(o, h);
      await koppel(w, h);

      await zetEruit(o, g, b1);
      await keurGoed(b2, w, g);
      expect(await weekstatus(w), '1 van de 2 in G').toBe('pending');

      const { data, error } = await b3.db.rpc('verlaat_groep', {
        p_group_id: h.id,
        p_bevestigd: true,
        p_nieuwe_beheerder: o.id,
      });
      if (error) throw new Error(`vertrekken: ${error.message}`);
      expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });

      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'M1: een buddy eruit, de regel verlaagd en opnieuw ingediend: de drempel blijft, en de wijziging staat er',
    async () => {
      const { o, bs, g } = await quorumgroep('m1', 3);
      const [b1, b2] = bs as [TestUser, TestUser, TestUser];
      const w = await dienWeekIn(o, [g]);

      await zetEruit(o, g, b1);
      await zetRegel(o, g, 'any');
      const w2 = await dienOpnieuwIn(w);
      expect(await drempel(w2, g), 'een verlaagde regel maakt een ingediende week niet makkelijker').toBe(2);
      await stemLandtWeekBlijftDicht(b2, w2, g);

      const rijen = await regelgebeurtenissen(g);
      // De eerste rij is de opstelling (quorum 2), de laatste de verlaging.
      expect(rijen.length, 'elke wijziging laat een rij na').toBe(2);
      expect(rijen).toContainEqual({
        actor_id: o.id,
        subject_id: o.id,
        old_value: { regel: 'quorum', quorum: 2 },
        new_value: { regel: 'any', quorum: null },
      });

      const berichten = await regelberichten(g);
      expect(berichten.length, 'en een systeembericht').toBe(2);
      for (const b of berichten) {
        expect(b.subject_id, 'het bericht noemt de persoon').toBe(o.id);
        expect(b.payload, 'en geen regel of getal').toBeNull();
        expect(b.body).not.toMatch(/quorum|any|meerderheid|\d/i);
      }
    },
    SETUP_TIMEOUT,
  );

  it(
    'M1 zonder uitzetting: alleen de regel verlagen en opnieuw indienen houdt de drempel ook',
    async () => {
      const { o, bs, g } = await quorumgroep('m1b', 2);
      const [, b2] = bs as [TestUser, TestUser];
      const w = await dienWeekIn(o, [g]);

      await zetRegel(o, g, 'any');
      const w2 = await dienOpnieuwIn(w);
      expect(await drempel(w2, g)).toBe(2);
      await stemLandtWeekBlijftDicht(b2, w2, g);
    },
    SETUP_TIMEOUT,
  );

  it(
    'must-allow: een groep die bij het indienen al gekoppeld was, houdt haar eigen drempel',
    async () => {
      const { o, g } = await quorumgroep('ok-k', 2);
      const k = await maakGroep(o, 'Belofte-ok-K');
      const b = await createTestUser('ok-k-b');
      await wordLid(b, k);
      const w = await dienWeekIn(o, [g, k]);
      expect(await drempel(w, k)).toBe(1);

      await keurGoed(b, w, k);
      expect(await weekstatus(w), 'K kon dit bij het indienen al, en mag dat blijven').toBe('approved');
    },
    SETUP_TIMEOUT,
  );

  it(
    'must-allow: een later gekoppelde groep met genoeg leden keurt de week goed met de drempel van de week',
    async () => {
      const { o, g } = await quorumgroep('ok-h', 2);
      const w = await dienWeekIn(o, [g]);
      const h = await maakGroep(o, 'Belofte-ok-H');
      const [c1, c2] = await Promise.all([createTestUser('ok-h-c1'), createTestUser('ok-h-c2')]);
      await wordLid(c1, h);
      await wordLid(c2, h);
      await koppel(w, h);

      await keurGoed(c1, w, h);
      expect(await weekstatus(w), '1 van de 2').toBe('pending');
      await keurGoed(c2, w, h);
      expect(await weekstatus(w)).toBe('approved');
      expect(await stempel(w.goalId)).toBeNull();
    },
    SETUP_TIMEOUT,
  );

  it(
    'must-allow: een doel zonder koppeling bij het indienen heeft geen belofte, en een later gekoppelde groep volgt haar regel',
    async () => {
      const o = await createTestUser('ok-solo-o');
      const b = await createTestUser('ok-solo-b');
      const w = await dienWeekIn(o, []);
      const h = await maakGroep(o, 'Belofte-solo-H');
      await wordLid(b, h);
      await koppel(w, h);
      expect(await drempel(w, h), 'geen rij: bevestigingsstand() volgt de regel van H').toBeNull();
    },
    SETUP_TIMEOUT,
  );
});
