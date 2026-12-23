/**
 * Een slapende groep kan nog keuren (QS8-1050, besluit A van Quinten, migratie 0437).
 *
 * 📏 **Gemeten door de security-review (ronde 4) van QS8-1027:** `slaap_stille_groepen()` zet een groep na dertig
 *    dagen stilte op `sleeping`, en de keten telde die groep daarna als "geen beoordelaar". Twee scenario's:
 *
 *    1. Quorum 2, vier buddies, niemand stemt, de groep slaapt: na zeven dagen `approved`, +2, nul stemmen.
 *    2. B1 vraagt toelichting, de groep slaapt, de eigenaar zet B1 eruit (geen stempel), één chatbericht wekt de
 *       groep, B2 keurt goed: na zeven dagen `approved` met 1 van de 2.
 *
 * ⚠️ **Besluit A:** een slapende groep met leden telt als een groep waarin nog gekeurd kan worden. Indienen en
 *    goedkeuren wekken de groep níet; dat toetst de must-allow onderaan.
 *
 * ⚠️ Alles loopt als de gebruiker zelf, met zijn JWT. Alleen het slapen (de nachtjob), het verouderen en de termijn
 *    gaan via de beheerdersclient, zoals in `quorumgat.test.ts`.
 */
import { afterAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import {
  SETUP_TIMEOUT,
  blijftOpen,
  dienWeekIn,
  draaiTermijn,
  keurGoed,
  maakGroep,
  punten,
  stempel,
  verouder,
  vraagToelichting,
  weekstatus,
  wordLid,
  zetEruit,
  zetRegel,
  type Groep,
} from './quorum-hulp';

/** Wat de nachtjob doet: de groep veertig dagen stil, en dan `slaap_stille_groepen()` op precies deze groep. */
async function laatSlapen(groep: Groep): Promise<void> {
  const admin = adminDb();
  const oud = new Date(Date.now() - 40 * 86_400_000).toISOString();
  const u = await admin.from('groups').update({ last_activity_at: oud }).eq('id', groep.id);
  if (u.error) throw new Error(`stil maken: ${u.error.message}`);
  const { data, error } = await admin.rpc('slaap_stille_groepen', { p_dagen: 30, p_group_ids: [groep.id] });
  if (error) throw new Error(`slapen: ${error.message}`);
  expect(data, 'precies deze groep gaat slapen').toBe(1);
  expect(await groepsstatus(groep)).toBe('sleeping');
}

async function groepsstatus(groep: Groep): Promise<string> {
  const { data, error } = await adminDb().from('groups').select('status').eq('id', groep.id).single();
  if (error) throw new Error(`status: ${error.message}`);
  return data.status as string;
}

async function chat(lid: TestUser, groep: Groep, tekst: string): Promise<void> {
  const { error } = await lid.db.from('chat_messages').insert({ group_id: groep.id, sender_id: lid.id, body: tekst });
  if (error) throw new Error(`chat: ${error.message}`);
}

describe.skipIf(!rlsTestsConfigured)('een slapende groep kan nog keuren (QS8-1050)', () => {
  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  async function quorumgroep(label: string, buddies: number) {
    const o = await createTestUser(`${label}-o`);
    const bs = await Promise.all(Array.from({ length: buddies }, (_, i) => createTestUser(`${label}-b${i + 1}`)));
    const g = await maakGroep(o, `Slaap-${label}`);
    for (const b of bs) await wordLid(b, g);
    await zetRegel(o, g, 'quorum', 2);
    return { o, bs, g };
  }

  it(
    'scenario 1: quorum 2, vier buddies, niemand stemt, de groep slaapt, en de termijn keurt niet goed',
    async () => {
      const { o, g } = await quorumgroep('s1', 4);
      const w = await dienWeekIn(o, [g]);
      await laatSlapen(g);

      // Geen stempel: niemand nam iemand weg. De week hoort hier niet vast te liggen, want vier buddies kunnen stemmen.
      expect(await stempel(w.goalId)).toBeNull();
      const { data, error } = await adminDb().rpc('vastgelopen_goedkeuringen');
      if (error) throw new Error(`vastgelopen: ${error.message}`);
      const rijen = (data ?? []) as { completion_id: string }[];
      expect(rijen.some((r) => r.completion_id === w.completionId), 'een slapende groep met leden is niet vastgelopen').toBe(
        false,
      );

      await verouder(w);
      await draaiTermijn();
      expect(await weekstatus(w), 'geen goedkeuring zonder één stem').toBe('pending');
      expect(await punten(w), 'geen +2').toBe(0);
    },
    SETUP_TIMEOUT,
  );

  it(
    'scenario 2: B1 vraagt toelichting, de groep slaapt, de eigenaar zet B1 eruit, en dat stempelt',
    async () => {
      const { o, bs, g } = await quorumgroep('s2', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      const w = await dienWeekIn(o, [g]);
      await vraagToelichting(b1, w, g);
      await laatSlapen(g);

      await zetEruit(o, g, b1);
      expect(await stempel(w.goalId), 'de lid-trigger telt een slapende groep mee').not.toBeNull();

      await chat(o, g, 'Hallo allemaal');
      expect(await groepsstatus(g), 'een chatbericht wekt de groep').toBe('active');
      await keurGoed(b2, w, g);
      expect(await weekstatus(w), '1 van de 2').toBe('pending');

      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'archiveren vanuit een slapende groep stempelt (de omweg van de groepstrigger, 0437)',
    async () => {
      const { o, g } = await quorumgroep('s-arch', 2);
      const w = await dienWeekIn(o, [g]);
      await laatSlapen(g);

      const { data, error } = await o.db.rpc('archiveer_groep', { p_group_id: g.id, p_bevestigd: true });
      if (error) throw new Error(`archiveren: ${error.message}`);
      expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'ontkoppelen van een slapende groep stempelt (de omweg van de koppeltrigger, 0437)',
    async () => {
      const { o, g } = await quorumgroep('s-los', 2);
      const w = await dienWeekIn(o, [g]);
      await laatSlapen(g);

      const { error } = await o.db.from('goal_group_links').delete().eq('goal_id', w.goalId).eq('group_id', g.id);
      if (error) throw new Error(`ontkoppelen: ${error.message}`);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  /**
   * ⚠️ De spiegel van scenario 2, en de test die `heeft_nog_beoordelaar()` en `drempel_haalbaar()` bewaakt: met de
   *    oude lichamen telde de slapende groep niet mee, dan was er na het eruit zetten "niemand meer", en stempelde
   *    `beoordelaar_valt_weg()` een eerlijke eigenaar vast terwijl zijn slapende groep nog kon keuren.
   */
  it(
    'must-allow: een buddy eruit in groep H terwijl de slapende groep G nog kan keuren, zet geen stempel',
    async () => {
      const o = await createTestUser('s-h-o');
      const [b1, b2] = await Promise.all([createTestUser('s-h-b1'), createTestUser('s-h-b2')]);
      const g = await maakGroep(o, 'Slaap-G');
      const h = await maakGroep(o, 'Wakker-H');
      await wordLid(b2, g);
      await wordLid(b1, h);
      const w = await dienWeekIn(o, [g, h]);
      await laatSlapen(g);

      await zetEruit(o, h, b1);
      expect(await stempel(w.goalId), 'B2 in de slapende groep kan nog stemmen').toBeNull();

      await keurGoed(b2, w, g);
      expect(await weekstatus(w)).toBe('approved');
    },
    SETUP_TIMEOUT,
  );

  /**
   * ⚠️ Security-review van 0437 (Middel, 📏 gemeten): de wachtrij koos de oudste koppeling, ook als die groep
   *    gearchiveerd was. De goedkeuring faalde dan op RLS, en nu een slapende groep kan keuren, lag de week nergens
   *    vast: ze bleef voorgoed open. De buddy keurt hier met precies de groep die zijn wachtrij hem geeft.
   */
  it(
    'must-allow: de wachtrij van de buddy wijst naar de slapende groep en niet naar een gearchiveerde',
    async () => {
      const o = await createTestUser('s-rij-o');
      const b = await createTestUser('s-rij-b');
      const a = await maakGroep(o, 'Oud-A');
      const g = await maakGroep(o, 'Slaap-rij-G');
      await wordLid(b, a);
      await wordLid(b, g);
      const w = await dienWeekIn(o, [a, g]);

      const { data: arch, error: archFout } = await o.db.rpc('archiveer_groep', { p_group_id: a.id, p_bevestigd: true });
      if (archFout) throw new Error(`archiveren: ${archFout.message}`);
      expect((arch ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
      await laatSlapen(g);

      const { data, error } = await b.db.rpc('openstaande_beoordelingen', { p_limit: 20 });
      if (error) throw new Error(`wachtrij: ${error.message}`);
      const rij = ((data ?? []) as { completion_id: string; group_id: string }[]).find(
        (r) => r.completion_id === w.completionId,
      );
      expect(rij?.group_id, 'de groep waarin de buddy nog kan keuren').toBe(g.id);

      await keurGoed(b, w, { id: rij?.group_id ?? '', code: '' });
      expect(await weekstatus(w)).toBe('approved');
    },
    SETUP_TIMEOUT,
  );

  /**
   * ⚠️ `noteer_uitzetting_in_de_keten()` (0432, QS8-1027, "ja, meetellen") heeft dezelfde poort op `groups`, en 0437
   *    trekt hem mee. Twee kanten: slapen neemt niemand weg en stempelt dus ook met een eigen uitzetting in de keten
   *    niet (de L5-rij van 0432), en archiveren vanuit `sleeping` stempelt wél (anders was dat de omweg).
   */
  it(
    'must-allow: een eigen uitzetting in de keten en daarna slaapt de groep: geen stempel, en de week telt nog',
    async () => {
      const { o, bs, g } = await quorumgroep('s-l5', 3);
      const [b1, b2, b3] = bs as [TestUser, TestUser, TestUser];
      const w = await dienWeekIn(o, [g]);
      await zetEruit(o, g, b1);
      expect(await stempel(w.goalId), 'B2 en B3 halen de 2 nog').toBeNull();

      await laatSlapen(g);
      expect(await stempel(w.goalId), 'slapen neemt niemand weg').toBeNull();

      await keurGoed(b2, w, g);
      await keurGoed(b3, w, g);
      expect(await weekstatus(w)).toBe('approved');
    },
    SETUP_TIMEOUT,
  );

  it(
    'een eigen uitzetting in de keten en daarna archiveert een ander de slapende groep: dat stempelt',
    async () => {
      const o = await createTestUser('s-ua-o');
      const a = await createTestUser('s-ua-a');
      const [b1, b2, n] = await Promise.all([
        createTestUser('s-ua-b1'),
        createTestUser('s-ua-b2'),
        createTestUser('s-ua-n'),
      ]);
      const g = await maakGroep(o, 'Slaap-ua-G');
      await wordLid(b1, g);
      await wordLid(b2, g);
      await zetRegel(o, g, 'quorum', 2);
      // H is van een ander: archiveert de eigenaar zelf, dan stempelt de groepstrigger al en toetst dit niets.
      const h = await maakGroep(a, 'Slaap-ua-H');
      await wordLid(o, h);
      await wordLid(n, h);
      const w = await dienWeekIn(o, [g, h]);

      await zetEruit(o, g, b1);
      expect(await stempel(w.goalId), 'N in H kan nog goedkeuren').toBeNull();
      await laatSlapen(h);
      expect(await stempel(w.goalId), 'N in de slapende groep H kan nog goedkeuren').toBeNull();

      const { data, error } = await a.db.rpc('archiveer_groep', { p_group_id: h.id, p_bevestigd: true });
      if (error) throw new Error(`archiveren: ${error.message}`);
      expect((data ?? {}) as { ok?: boolean }).toMatchObject({ ok: true });
      await keurGoed(b2, w, g);
      await blijftOpen(w);
    },
    SETUP_TIMEOUT,
  );

  it(
    'must-allow: in een slapende groep keuren twee buddies goed, de week telt, en de groep blijft slapen',
    async () => {
      const { o, bs, g } = await quorumgroep('s-ok', 2);
      const [b1, b2] = bs as [TestUser, TestUser];
      await laatSlapen(g);
      const w = await dienWeekIn(o, [g]);
      expect(await groepsstatus(g), 'indienen wekt de groep niet').toBe('sleeping');

      await keurGoed(b1, w, g);
      await keurGoed(b2, w, g);
      expect(await weekstatus(w)).toBe('approved');
      expect(await groepsstatus(g), 'goedkeuren wekt de groep niet').toBe('sleeping');
    },
    SETUP_TIMEOUT,
  );
});
