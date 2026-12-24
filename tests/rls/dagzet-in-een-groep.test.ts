import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een nieuwe Dagzet is te lezen in één gekozen groep — QS8-956, migratie 0372.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel:** wie wat leest volgt uit de Dagzet, het ja van de schrijver
 *    (QS8-925), het lidmaatschap van de kijker en de groep samen. Elke toets hieronder loopt daarom via PostgREST met een
 *    echt token, van schrijven tot lezen.
 *
 * IJKING (met de hand op de lokale stack, 23-12-2026, één mutatie per grendel): zie de PR-tekst van QS8-956.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
/** De dag van de testgebruikers, uit de database: 0371 weigert een andere dag. */
let DAG = '';

type Rij = { id: string; naam: string; local_date: string; body: string; van_mij: boolean };
const los = (wie: TestUser) => wie.db as SupabaseClient;

async function zegJa(wie: TestUser, groep: string, antwoord: 'ja' | 'nee' = 'ja') {
  const { data } = await los(wie).rpc('zet_groepstoestemming', {
    p_group_id: groep,
    p_antwoord: antwoord,
    p_tekstversie: 1,
  });
  expect((data as { ok?: boolean } | null)?.ok, JSON.stringify(data)).toBe(true);
}

async function maakGroep(wie: TestUser, naam: string, leden: readonly TestUser[]) {
  const r = await los(wie).rpc('create_group', { group_name: naam });
  const groep = (r.data as { group?: { id: string; invite_code: string } }).group;
  if (!groep) throw new Error(`groep ${naam}: ${JSON.stringify(r.data ?? r.error)}`);
  registreerGroep(groep.id);
  for (const lid of leden) await treedToe(lid, groep.invite_code);
  return groep;
}

async function treedToe(wie: TestUser, code: string) {
  const { data } = await los(wie).rpc('join_group_with_code', { code });
  expect((data as { ok?: boolean }).ok, JSON.stringify(data)).toBe(true);
}

const schrijf = (wie: TestUser, body: string, groep: string | null, extra: Record<string, unknown> = {}) =>
  los(wie)
    .from('daily_moves')
    .insert({ user_id: wie.id, body, local_date: DAG, group_id: groep, ...extra })
    .select('id, group_id, visibility')
    .single();

async function lees(wie: TestUser, groep: string, extra: Record<string, unknown> = {}): Promise<Rij[]> {
  const { data, error } = await los(wie).rpc('groep_dagzetten', { p_group_id: groep, ...extra });
  expect(error).toBeNull();
  return data as Rij[];
}
const teksten = async (wie: TestUser, groep: string) => (await lees(wie, groep)).map((r) => r.body);

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'dagzet-in-een-groep'))(
  'een Dagzet in één gekozen groep (QS8-956)',
  () => {
    let anna: TestUser; // schrijft
    let bram: TestUser; // lid van beide groepen
    let cor: TestUser; // lid, wordt later opnieuw lid
    let eva: TestUser; // nergens lid
    let g: string;
    let code: string;
    let ander: string;

    beforeAll(async () => {
      DAG = psql("select (now() at time zone 'Europe/Amsterdam')::date").trim();
      [anna, bram, cor, eva] = await Promise.all([
        createTestUser('dagzet-anna'),
        createTestUser('dagzet-bram'),
        createTestUser('dagzet-cor'),
        createTestUser('dagzet-eva'),
      ]);
      const [een, twee] = [await maakGroep(anna, 'Gekozen', [bram, cor]), await maakGroep(anna, 'Niet gekozen', [bram])];
      g = een.id;
      code = een.invite_code;
      ander = twee.id;
    }, SETUP_TIMEOUT);

    afterAll(async () => {
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    it('zonder ja weigert de database een groep, en er staat niets', async () => {
      const uit = await schrijf(anna, 'te vroeg', g);
      expect(uit.error?.code).toBe('42501');
      expect(uit.error?.message).toContain('dagzet_groep_mag_niet');
      expect(psql(`select count(*) from daily_moves where user_id = '${anna.id}'`)).toBe('0');
      const voorkeur = await los(anna).rpc('zet_dagzet_voorkeur', { p_group_id: g });
      expect(voorkeur.data).toEqual({ ok: false, reason: 'not_shareable' });
    }, TEST_TIMEOUT);

    it('met ja leest alleen de gekozen groep hem, met naam, dag en tekst en verder niets', async () => {
      await zegJa(anna, g);
      await zegJa(anna, ander);
      const uit = await schrijf(anna, 'hoofdstuk drie', g);
      expect(uit.error).toBeNull();
      expect(uit.data).toMatchObject({ group_id: g, visibility: 'group' });

      const rijen = await lees(bram, g);
      expect(rijen).toHaveLength(1);
      expect(Object.keys(rijen[0] ?? {}).sort()).toEqual(['body', 'id', 'local_date', 'naam', 'van_mij']);
      expect(rijen[0]).toMatchObject({ body: 'hoofdstuk drie', local_date: DAG, van_mij: false });
      expect((await lees(anna, g))[0]?.van_mij).toBe(true);
      expect(await lees(bram, ander)).toEqual([]);
      expect(await lees(eva, g)).toEqual([]);
    }, TEST_TIMEOUT);

    it('de tabel zelf blijft van de schrijver, ook voor een groepsgenoot', async () => {
      const { data, error } = await los(bram).from('daily_moves').select('id').eq('user_id', anna.id);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }, TEST_TIMEOUT);

    it('zonder groep is hij privé, ook als een oude client `visibility = group` stuurt', async () => {
      const { data, error } = await los(anna)
        .from('daily_moves')
        .insert({ user_id: anna.id, body: 'oude client', local_date: DAG, visibility: 'group' })
        .select('visibility, group_id')
        .single();
      expect(error).toBeNull();
      expect(data).toEqual({ visibility: 'private', group_id: null });
      expect(await teksten(bram, g)).not.toContain('oude client');
    }, TEST_TIMEOUT);

    it('een bestaande Dagzet van vóór 0371 met `visibility = group` blijft onleesbaar', async () => {
      // De vorm van een oude rij: buiten de trigger om, want die zou hem privé maken.
      psql(
        `set session_replication_role = replica; insert into daily_moves (user_id, body, visibility, local_date) ` +
          `values ('${anna.id}', 'van vroeger', 'group', '${DAG}')`,
      );
      expect(await teksten(bram, g)).not.toContain('van vroeger');
      expect(await teksten(bram, ander)).not.toContain('van vroeger');
    }, TEST_TIMEOUT);

    it('niemand schrijft onder andermans naam of in een groep waar hij niet in zit', async () => {
      const namens = await los(bram)
        .from('daily_moves')
        .insert({ user_id: anna.id, body: 'niet van anna', local_date: DAG, group_id: g });
      expect(namens.error?.code).toBe('42501');
      expect((await schrijf(eva, 'indringer', g)).error?.code).toBe('42501');
    }, TEST_TIMEOUT);

    it('een teamgroep, een automatische en een ooit vindbare groep: schrijven en lezen dicht', async () => {
      for (const vlag of [
        'automatisch = true, klassement_aan = false',
        'ooit_vindbaar = true, klassement_aan = false', // Batch M: sinds 0377 (MC3) laat een CHECK geen klassement toe in een ooit vindbare groep.
        'organization_id = gen_random_uuid(), klassement_aan = false',
      ]) {
        const groep = await maakGroep(anna, 'Toestand', [bram]);
        await zegJa(anna, groep.id);
        expect((await schrijf(anna, 'eerst nog wel', groep.id)).error).toBeNull();
        expect(await teksten(bram, groep.id)).toEqual(['eerst nog wel']);
        // Alleen de vlag (en `ruim_standaard` uit, want een CHECK laat dat niet samengaan), zonder de triggers die het ja ook laten vervallen: anders toetst dit het vervallen en niet de poort.
        psql(`set session_replication_role = replica; update groups set ruim_standaard = false, ${vlag} where id = '${groep.id}'`);
        expect((await schrijf(anna, 'nu niet', groep.id)).error?.code, vlag).toBe('42501');
        expect(await lees(bram, groep.id), vlag).toEqual([]);
      }
    }, TEST_TIMEOUT);

    it('een gearchiveerde groep: schrijven en lezen dicht, en de policy weigert ook zonder de trigger', async () => {
      const groep = await maakGroep(anna, 'Archief', [bram]);
      await zegJa(anna, groep.id);
      expect((await schrijf(anna, 'voor het archief', groep.id)).error).toBeNull();
      psql(`set session_replication_role = replica; update groups set status = 'archived' where id = '${groep.id}'`);
      expect((await schrijf(anna, 'na het archief', groep.id)).error?.code).toBe('42501');
      expect(await lees(bram, groep.id)).toEqual([]);
      const zonderTrigger = psql(
        'begin; alter table daily_moves disable trigger dagzetten_zichtbaar; ' +
          `select set_config('request.jwt.claims', '{"sub":"${anna.id}","role":"authenticated"}', true); ` +
          'set local role authenticated; do $$ begin ' +
          `insert into daily_moves (user_id, body, local_date, group_id) values ('${anna.id}', 'x', '${DAG}', '${groep.id}'); ` +
          "perform set_config('app.uit', 'door', true); " +
          "exception when insufficient_privilege then perform set_config('app.uit', 'dicht', true); end $$; " +
          "select 'uitslag=' || current_setting('app.uit'); rollback;",
      );
      expect(zonderTrigger).toContain('uitslag=dicht');
    }, TEST_TIMEOUT);

    it('een blokkade verbergt hem, in beide richtingen', async () => {
      for (const [van, naar] of [[anna, bram], [bram, anna]] as const) {
        psql(`insert into user_blocks (blocker_id, blocked_id) values ('${van.id}', '${naar.id}')`);
        expect(await lees(bram, g)).toEqual([]);
        psql(`delete from user_blocks where blocker_id = '${van.id}'`);
      }
      expect(await teksten(bram, g)).toContain('hoofdstuk drie');
    }, TEST_TIMEOUT);

    it('intrekken sluit direct; opnieuw ja geeft alles terug wat je met deze groep deelde (V2)', async () => {
      await zegJa(anna, g, 'nee');
      expect(await lees(bram, g)).toEqual([]);
      await zegJa(anna, g);
      expect(await teksten(bram, g)).toEqual(['hoofdstuk drie']);
    }, TEST_TIMEOUT);

    it('wie later lid wordt ziet alleen wat daarna geschreven is; wie er al was ziet alles (V3 met V2)', async () => {
      const weg = await los(cor).rpc('verlaat_groep', { p_group_id: g, p_bevestigd: true });
      expect((weg.data as { ok?: boolean }).ok, JSON.stringify(weg.data)).toBe(true);
      expect(await lees(cor, g)).toEqual([]);
      await treedToe(cor, code);
      expect(await lees(cor, g)).toEqual([]);

      // Anna trekt in en zegt opnieuw ja: haar oude Dagzet komt terug, maar niet voor cor.
      await zegJa(anna, g, 'nee');
      await zegJa(anna, g);
      expect((await schrijf(anna, 'na cor', g)).error).toBeNull();
      expect(await teksten(cor, g)).toEqual(['na cor']);
      expect(await teksten(bram, g)).toEqual(['na cor', 'hoofdstuk drie']);
    }, TEST_TIMEOUT);

    it('wie vertrekt, terugkomt en weer ja zegt, ziet zijn eigen oude Dagzet net als de groep', async () => {
      const groep = await maakGroep(bram, 'Heen en terug', [anna]);
      await zegJa(anna, groep.id);
      expect((await schrijf(anna, 'voor vertrek', groep.id)).error).toBeNull();
      await los(anna).rpc('verlaat_groep', { p_group_id: groep.id, p_bevestigd: true });
      expect(await teksten(bram, groep.id)).toEqual([]);
      await treedToe(anna, groep.invite_code);
      await zegJa(anna, groep.id);
      expect(await teksten(bram, groep.id)).toEqual(['voor vertrek']);
      expect(await teksten(anna, groep.id)).toEqual(['voor vertrek']);
    }, TEST_TIMEOUT);

    it('een verzonnen dag gaat niet naar de groep; privé verandert er niets', async () => {
      for (const dag of ['0001-01-01', 'infinity', '2020-02-02']) {
        expect((await schrijf(anna, 'verzonnen', g, { local_date: dag })).error?.message, dag).toContain('dagzet_dag_klopt_niet');
      }
      expect((await schrijf(anna, 'oude dag voor mezelf', null, { local_date: '2020-02-02' })).error).toBeNull();
    }, TEST_TIMEOUT);

    it('de cursor zegt niet waarom een Dagzet weg is', async () => {
      const groep = await maakGroep(bram, 'Cursor', [anna]);
      await zegJa(anna, groep.id);
      await zegJa(bram, groep.id);
      await schrijf(bram, 'van bram', groep.id);
      await schrijf(anna, 'van anna', groep.id);
      const id = (await lees(bram, groep.id)).find((r) => r.body === 'van anna')?.id;
      expect((await lees(bram, groep.id, { p_na: id })).map((r) => r.body)).toEqual(['van bram']);
      await zegJa(anna, groep.id, 'nee');
      expect(await lees(bram, groep.id, { p_na: id })).toEqual([]);
    }, TEST_TIMEOUT);

    it('toont zeven dagen en niet ouder (V4)', async () => {
      psql(
        `update daily_moves set created_at = now() - interval '8 days' where user_id = '${anna.id}' and body = 'hoofdstuk drie'; ` +
          `update group_members set joined_at = now() - interval '30 days' where group_id = '${g}' and user_id = '${bram.id}'`,
      );
      expect(await teksten(bram, g)).toEqual(['na cor']);
      psql(`update daily_moves set created_at = now() - interval '6 days' where user_id = '${anna.id}' and body = 'hoofdstuk drie'`);
      expect(await teksten(bram, g)).toEqual(['na cor', 'hoofdstuk drie']);
    }, TEST_TIMEOUT);

    it('bladert met een cursor, zonder dubbele of gemiste rijen', async () => {
      const een = await lees(bram, g, { p_limiet: 1 });
      const twee = await lees(bram, g, { p_limiet: 1, p_na: een[0]?.id });
      const drie = await lees(bram, g, { p_limiet: 1, p_na: twee[0]?.id });
      expect([...een, ...twee].map((r) => r.body)).toEqual(['na cor', 'hoofdstuk drie']);
      expect(drie).toEqual([]);
    }, TEST_TIMEOUT);

    it('terugtrekken kan alleen de schrijver, en alleen één kant op (V1)', async () => {
      const id = (await lees(bram, g)).find((r) => r.body === 'na cor')?.id ?? '';
      const vreemd = await los(bram).rpc('trek_dagzet_terug', { p_dagzet_id: id });
      expect(vreemd.data).toEqual({ ok: false, reason: 'not_found' });
      expect(await teksten(bram, g)).toContain('na cor');

      expect((await los(anna).rpc('trek_dagzet_terug', { p_dagzet_id: id })).data).toEqual({ ok: true });
      expect(await teksten(bram, g)).not.toContain('na cor');
      expect(psql(`select visibility || ':' || coalesce(group_id::text, '-') from daily_moves where id = '${id}'`)).toBe('private:-');

      const terug = await los(anna).from('daily_moves').update({ group_id: g }).eq('id', id);
      expect(terug.error?.code).toBe('42501');
    }, TEST_TIMEOUT);

    it('de voorkeur is van de eigenaar, gaat via de functie en geeft zelf geen toegang', async () => {
      expect((await los(anna).rpc('zet_dagzet_voorkeur', { p_group_id: g })).data).toEqual({ ok: true });
      expect((await los(anna).from('dagzet_voorkeur').select('group_id')).data).toEqual([{ group_id: g }]);
      expect((await los(bram).from('dagzet_voorkeur').select('group_id')).data).toEqual([]);
      const rechtstreeks = await los(bram).from('dagzet_voorkeur').insert({ user_id: bram.id, group_id: g });
      expect(rechtstreeks.error?.code).toBe('42501');
      expect((await los(anna).rpc('zet_dagzet_voorkeur', { p_group_id: null })).data).toEqual({ ok: true });
      expect((await los(anna).from('dagzet_voorkeur').select('group_id')).data).toEqual([{ group_id: null }]);
    }, TEST_TIMEOUT);

    it('anon komt nergens bij', async () => {
      const db = anonDb() as SupabaseClient;
      for (const [naam, args] of [
        ['groep_dagzetten', { p_group_id: g }],
        ['trek_dagzet_terug', { p_dagzet_id: g }],
        ['zet_dagzet_voorkeur', { p_group_id: null }],
      ] as const) {
        expect((await db.rpc(naam, args)).error?.code, naam).toBe('42501');
      }
    }, TEST_TIMEOUT);

    it('een Dagzet in een groep geeft geen bericht, punt of groepsgebeurtenis (domeinregel 9)', async () => {
      const tel = () =>
        psql(
          `select (select count(*) from chat_messages where group_id = '${g}') || ':' || ` +
            `(select count(*) from group_events where group_id = '${g}') || ':' || ` +
            `(select count(*) from points_ledger where user_id = '${anna.id}')`,
        );
      const vooraf = tel();
      expect((await schrijf(anna, 'telt niet', g)).error).toBeNull();
      expect(tel()).toBe(vooraf);
    }, TEST_TIMEOUT);

    it('een verwijderde groep laat de Dagzet staan, alleen voor de schrijver', async () => {
      const groep = await maakGroep(anna, 'Tijdelijk', [bram]);
      await zegJa(anna, groep.id);
      const uit = await schrijf(anna, 'blijft van mij', groep.id);
      expect(uit.error).toBeNull();
      const weg = await adminDb().from('groups').delete().eq('id', groep.id);
      expect(weg.error).toBeNull();
      const rij = await los(anna).from('daily_moves').select('body, group_id').eq('id', uit.data?.id ?? '');
      expect(rij.data).toEqual([{ body: 'blijft van mij', group_id: null }]);
    }, TEST_TIMEOUT);
  },
);
