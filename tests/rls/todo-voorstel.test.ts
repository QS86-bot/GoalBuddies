/**
 * De poort, de uitgifte en het wissen van een ingesproken to-do-lijst — QS8-902, migratie 0368.
 *
 * ⚠️ Drie beloften, en ze horen alle drie bij de database en niet bij een scherm: zonder antwoord op de gezondheidsvraag
 *    of boven een grens ontstaat er geen rij, wat iemand insprak staat er na afloop niet meer, en er ontstaat nergens een
 *    taak. De Edge Function speelt hier alleen als `service_role` mee, zoals ze echt schrijft.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AI_TOESTEMMINGEN } from '../../src/shared/aitoestemming';
import { now } from '../../src/shared/time';
import { VOORSTEL_TEKST_MAX } from '../../src/shared/todovoorstel';

import { adminDb, anonDb, createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psqlParallel, stackBeschikbaarOfFaal } from './psql-stack';

const TIJD = 180_000;
const DAGLIMIET = 5;
const TEKST = 'Morgen de huisarts bellen over mijn knie';
const VOORSTEL = { voorstellen: [{ titel: 'Huisarts bellen', omschrijving: null, datum: null, moment: null }], onvolledig: false };

type Uit = { ok?: boolean; reason?: string; job_id?: string; hergebruikt?: boolean; stand?: string; reden?: string; voorstel?: unknown };
type Rpc = { rpc: (naam: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }> };

const geleden = (uren: number): string => new Date(now().getTime() - uren * 3_600_000).toISOString();

/** ⚠️ De functies van 0368 staan nog niet in de typen; de wekker staat in `typebrug-register.ts`. */
const kaal = (db: unknown): Rpc => db as Rpc;

const PSQL = stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'neem_todo_voorstel'", import.meta.url);

/**
 * Dezelfde aanroep in twee transacties die elkaar zeker overlappen; de eerste blijft een seconde open.
 *
 * ⚠️ **Twaalf verzoeken tegelijk via PostgREST bewijst dit niet.** 📏 Met het slot uit `vraag_todo_voorstel()` weg bleef die
 *    toets groen, en zonder `for update` in `neem_todo_voorstel()` bleef "twee tegelijk" groen.
 */
const overlap = async (userId: string, een: string, twee: string): Promise<string> => {
  const als = (sql: string): string =>
    `set local role authenticated; set local request.jwt.claims = '{"sub":"${userId}","role":"authenticated"}'; ${sql};`;
  return (
    await psqlParallel(
      [`begin; ${als(een)} select pg_sleep(1); commit;`, `select pg_sleep(0.4); begin; ${als(twee)} commit;`],
      { gelijktijdig: 2, timeout: 30_000 },
    )
  ).join('\n');
};

describe.skipIf(!rlsTestsConfigured)('een ingesproken lijst wordt een voorstel', () => {
  let alice: TestUser;
  let bob: TestUser;

  const vraag = async (u: TestUser, tekst: string | null = TEKST, toestemming: string | null = 'niet_gevoelig'): Promise<Uit> =>
    (await kaal(u.db).rpc('vraag_todo_voorstel', { p_tekst: tekst, p_toestemming: toestemming })).data as Uit;
  const neem = async (u: TestUser, id: string): Promise<Uit> =>
    (await kaal(u.db).rpc('neem_todo_voorstel', { p_job_id: id })).data as Uit;
  const rij = async (id: string) => (await adminDb().from('ai_jobs').select('*').eq('id', id).single()).data;
  const jobs = async (u: TestUser) => (await adminDb().from('ai_jobs').select('id').eq('user_id', u.id)).data ?? [];
  const zet = async (id: string, velden: Record<string, unknown>) => {
    const { error } = await adminDb().from('ai_jobs').update(velden as never).eq('id', id);
    expect(error).toBeNull();
  };
  const klaar = (id: string) => zet(id, { status: 'done', output: VOORSTEL, cost_cents: 1.5 });

  beforeAll(async () => {
    alice = await createTestUser('voorstel-alice');
    bob = await createTestUser('voorstel-bob');
  }, TIJD);
  afterAll(removeTestUsers, TIJD);
  beforeEach(async () => {
    await adminDb().from('ai_jobs').delete().in('user_id', [alice.id, bob.id]);
  });

  describe('de poort', () => {
    it.each(AI_TOESTEMMINGEN)('%s: een job met de tekst, en geen taak', async (toestemming) => {
      const uit = await vraag(alice, TEKST, toestemming);
      expect(uit).toMatchObject({ ok: true, hergebruikt: false });
      expect(await rij(uit.job_id!)).toMatchObject({
        user_id: alice.id, kind: 'todos', status: 'queued', input: { tekst: TEKST, toestemming },
      });
      expect((await adminDb().from('todo_items').select('id').eq('user_id', alice.id)).data).toEqual([]);
    });

    it.each<[string, string | null, string | null, string]>([
      ['geen antwoord op de gezondheidsvraag', TEKST, null, 'toestemming_ontbreekt'],
      ['een onbekend antwoord', TEKST, 'gevoelig', 'toestemming_ontbreekt'],
      ['geen tekst', null, 'niet_gevoelig', 'lege_tekst'],
      ['alleen witruimte', ' \n\t ', 'niet_gevoelig', 'lege_tekst'],
      ['een teken te veel', 'a'.repeat(VOORSTEL_TEKST_MAX + 1), 'niet_gevoelig', 'invoer_te_groot'],
    ])('%s: geweigerd, en er blijft niets staan', async (_naam, tekst, toestemming, reden) => {
      expect(await vraag(alice, tekst, toestemming)).toMatchObject({ ok: false, reason: reden });
      expect(await jobs(alice)).toEqual([]);
    });

    it('stuurtekens die in JSON te lang worden: een weigering, en geen fout met de tekst erin', async () => {
      expect(await vraag(alice, '\u0001'.repeat(VOORSTEL_TEKST_MAX), 'niet_gevoelig')).toMatchObject({ ok: false, reason: 'invoer_te_groot' });
    });

    it('de grens telt codepunten, net als de app', async () => {
      expect(await vraag(alice, '😀'.repeat(VOORSTEL_TEKST_MAX))).toMatchObject({ ok: true });
    });

    it('dezelfde tekst nog een keer geeft de lopende job, en geen tweede', async () => {
      const een = await vraag(alice);
      expect(await vraag(alice)).toEqual({ ok: true, job_id: een.job_id, hergebruikt: true });
      expect(await jobs(alice)).toHaveLength(1);
      expect((await vraag(bob)).job_id).not.toBe(een.job_id);
    });

    it('een vastgelopen job houdt een nieuwe poging niet tegen', async () => {
      const een = await vraag(alice);
      await zet(een.job_id!, { status: 'running', created_at: geleden(2) });
      expect(await vraag(alice)).toMatchObject({ ok: true, hergebruikt: false });
    });

    it('zonder inloggen kan niemand erbij', async () => {
      const { error } = await kaal(anonDb()).rpc('vraag_todo_voorstel', { p_tekst: TEKST, p_toestemming: 'niet_gevoelig' });
      expect(error?.code).toBe('42501');
    });
  });

  describe.skipIf(!PSQL)('twee transacties die overlappen', () => {
    it('krijgen samen niet meer dan de daglimiet', async () => {
      for (let i = 1; i < DAGLIMIET; i += 1) await vraag(alice, `taak ${i}`);
      const uit = await overlap(
        alice.id,
        "select public.vraag_todo_voorstel('de vijfde', 'niet_gevoelig')",
        "select public.vraag_todo_voorstel('de zesde', 'niet_gevoelig')",
      );
      expect(uit).toContain('dag_limiet');
      expect(await jobs(alice)).toHaveLength(DAGLIMIET);
    });

    it('krijgen het voorstel niet allebei', async () => {
      const { job_id } = await vraag(alice);
      await klaar(job_id!);
      const neemSql = `select public.neem_todo_voorstel('${job_id}')`;
      const uit = await overlap(alice.id, neemSql, neemSql);
      expect(uit.match(/Huisarts bellen/g)).toHaveLength(1);
      expect(uit).toContain('al_opgehaald');
    });
  });

  describe('de grenzen per dag', () => {
    it('na vijf keer is het op, ook als ze tegelijk komen', async () => {
      const uit = await Promise.all(Array.from({ length: 12 }, (_, i) => vraag(alice, `taak ${i}`)));
      expect(uit.filter((u) => u.ok)).toHaveLength(DAGLIMIET);
      expect(new Set(uit.filter((u) => !u.ok).map((u) => u.reason))).toEqual(new Set(['dag_limiet']));
      expect(await vraag(bob)).toMatchObject({ ok: true });
    });

    it('een mislukte job kost geen beurt, en een job van gisteren ook niet', async () => {
      for (let i = 0; i < DAGLIMIET; i += 1) await vraag(alice, `taak ${i}`);
      const [een, twee] = await jobs(alice);
      await zet(een!.id, { status: 'failed' });
      expect(await vraag(alice, 'nog een')).toMatchObject({ ok: true });
      expect(await vraag(alice, 'en nog een')).toMatchObject({ reason: 'dag_limiet' });
      await zet(twee!.id, { created_at: geleden(25) });
      expect(await vraag(alice, 'en nog een')).toMatchObject({ ok: true });
    });

    it('het dagbudget van alle AI-jobs samen geldt hier ook', async () => {
      const { error } = await adminDb().from('ai_jobs').insert({
        user_id: alice.id, kind: 'plan', status: 'done', input: { zin: 'x' }, input_hash: 'x', cost_cents: 30,
      });
      expect(error).toBeNull();
      expect(await vraag(alice)).toMatchObject({ ok: false, reason: 'quota_reached' });
      expect(await jobs(alice)).toHaveLength(1);
    });
  });

  describe('wat er blijft staan', () => {
    it.each(['done', 'failed'])('na %s is de tekst weg, en het bedrag niet', async (status) => {
      const { job_id } = await vraag(alice);
      await zet(job_id!, { status, output: status === 'done' ? VOORSTEL : { rest: TEKST }, cost_cents: 1.5 });
      const na = await rij(job_id!);
      expect(na).toMatchObject({ input: {}, input_hash: '', cost_cents: 1.5 });
      expect(JSON.stringify(na)).not.toContain('knie');
    });

    it('het voorstel komt er één keer uit, ook als er twee tegelijk vragen', async () => {
      const { job_id } = await vraag(alice);
      expect(await neem(alice, job_id!)).toEqual({ stand: 'bezig' });
      await klaar(job_id!);
      const beide = await Promise.all([neem(alice, job_id!), neem(alice, job_id!)]);
      expect(beide).toContainEqual({ stand: 'klaar', voorstel: VOORSTEL });
      expect(beide).toContainEqual({ stand: 'al_opgehaald' });
      expect(await rij(job_id!)).toMatchObject({ status: 'done', output: null });
    });

    it('een ander krijgt niets te zien, en haalt niets weg', async () => {
      const { job_id } = await vraag(alice);
      await klaar(job_id!);
      expect(await neem(bob, job_id!)).toEqual({ stand: 'onbekend' });
      expect((await rij(job_id!))?.output).toEqual(VOORSTEL);
    });

    it('een andere soort job van jezelf blijft ongemoeid', async () => {
      const { data } = await adminDb().from('ai_jobs').insert({
        user_id: alice.id, kind: 'plan', status: 'done', input: { zin: 'x' }, input_hash: 'x', output: { titel: 'x' },
      }).select('id').single();
      expect(await neem(alice, data!.id)).toEqual({ stand: 'onbekend' });
      expect(await rij(data!.id)).toMatchObject({ input: { zin: 'x' }, output: { titel: 'x' } });
    });

    it('mislukt geeft de reden terug', async () => {
      const { job_id } = await vraag(alice);
      await zet(job_id!, { status: 'failed', error: 'geen_antwoord' });
      expect(await neem(alice, job_id!)).toEqual({ stand: 'mislukt', reden: 'geen_antwoord' });
    });
  });

  describe('de opruimer', () => {
    it('sluit wat vastliep en wist wat niemand ophaalde, en laat de rest staan', async () => {
      const ids = [];
      for (const naam of ['oud lopend', 'oud klaar', 'vers lopend', 'vers klaar']) ids.push((await vraag(alice, naam)).job_id!);
      const [oudLopend, oudKlaar, versLopend, versKlaar] = ids as [string, string, string, string];
      await zet(oudLopend, { status: 'running', created_at: geleden(2) });
      await klaar(oudKlaar);
      await zet(oudKlaar, { created_at: geleden(2) });
      await klaar(versKlaar);

      expect((await kaal(adminDb()).rpc('ruim_todo_voorstellen_op')).error).toBeNull();
      expect(await rij(oudLopend)).toMatchObject({ status: 'failed', input: {}, error: 'verlopen' });
      expect(await rij(oudKlaar)).toMatchObject({ status: 'done', output: null });
      expect(await rij(versLopend)).toMatchObject({ status: 'queued', input: { tekst: 'vers lopend', toestemming: 'niet_gevoelig' } });
      expect(await rij(versKlaar)).toMatchObject({ output: VOORSTEL });
    });

    it('een gebruiker mag hem niet aanroepen', async () => {
      expect((await kaal(alice.db).rpc('ruim_todo_voorstellen_op')).error?.code).toBe('42501');
    });
  });
});
