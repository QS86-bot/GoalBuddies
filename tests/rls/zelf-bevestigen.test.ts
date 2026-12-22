import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, userCycle, type IsoDate } from '../../src/shared/time';
import { datumOver } from './datums';
import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een groep kiest of een voltooiing goedkeuring vraagt — QS8-926 (B66), migratie 0367.
 *
 * ⚠️ **1a/2a zijn een aanname die op het besluit van Quinten wacht** (zie de kop van 0367): een zelf bevestigde week laat
 *    nooit een straf of belofte vervallen, en een doel met een straf of belofte op `set` gaat altijd naar `pending`. De
 *    twee naadtests (hieronder, "NAAD") lopen langs de echte weg: de straf of belofte via PostgREST, de voltooiing via
 *    PostgREST, de beslissing via `maak_straffen_verschuldigd()` en `beslis_weekbeloftes()`.
 *
 * ⚠️ **Wat hier wordt bewaakt is de belofte van het geheel**, niet de onderdelen: de poort (`goedkeuring_nodig()`), de
 *    monotone grendel, de before-trigger die de client overschrijft, de ledgerrij, de reeks en de drift-controle
 *    (`weekdoelstatus_afwijkingen()`) moeten samen één week opleveren die telt zonder dat iemand goedkeurde, en nergens
 *    anders.
 *
 * Ijking (regel 18 vraag 3, met de hand, 22-12-2026): per grendel gebroken; het verslag staat bij QS8-926.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

const stackErIs = stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'goedkeuring_nodig'", import.meta.url);

interface Wereld {
  anna: TestUser; // eigenaar van de doelen, beheerder van haar groepen
  bram: TestUser; // buddy
  start: IsoDate; // start van Anna's lopende cyclus (UTC, maandag)
  /** Gedeelde groepen: een beheerder maakt er hoogstens tien per etmaal (`daily_limit`). */
  uit: string;
  aan: string;
}

let w: Wereld;

/**
 * ⚠️ `database.types.ts` kent de vier kolommen van 0367 pas na de uitrol (zie `goedkeuring.tijdelijk.ts`): vandaar de
 *    ongetypeerde rand voor wat ze leest en schrijft.
 */
const losDb = (): SupabaseClient => adminDb() as unknown as SupabaseClient;

async function groep(naam: string, uit: boolean): Promise<string> {
  const r = await w.anna.db.rpc('create_group', { group_name: naam });
  const d = r.data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(r.data)}`);
  registreerGroep(d.group.id);
  const mee = await w.bram.db.rpc('join_group_with_code', { code: d.group.invite_code });
  if ((mee.data as { ok?: boolean } | null)?.ok !== true) throw new Error(`meedoen: ${JSON.stringify(mee.data)}`);
  if (uit) await zet(d.group.id, false);
  return d.group.id;
}

async function zet(groupId: string, aan: boolean): Promise<void> {
  const r = await w.anna.db.rpc('zet_groepsgoedkeuring' as never, { p_group_id: groupId, p_aan: aan, p_bevestigd: true } as never);
  expect((r.data as { ok?: boolean } | null)?.ok, JSON.stringify(r.data)).toBe(true);
}

async function doel(titel: string, groepen: readonly string[]): Promise<string> {
  const d = await w.anna.db
    .from('goals')
    .insert({ owner_id: w.anna.id, title: titel, target_date: datumOver(60) })
    .select('id')
    .single();
  if (d.error || d.data === null) throw new Error(`doel: ${d.error?.message}`);
  for (const g of groepen) {
    const k = await w.anna.db.from('goal_group_links').insert({ goal_id: d.data.id, group_id: g });
    if (k.error) throw new Error(`koppelen: ${k.error.message}`);
  }
  return d.data.id;
}

async function week(goalId: string, cyclus: IsoDate = w.start): Promise<string> {
  const r = await w.anna.db
    .from('weekly_goals')
    .insert({ goal_id: goalId, title: 'Week', cycle_start_date: cyclus })
    .select('id')
    .single();
  if (r.error || r.data === null) throw new Error(`weekdoel: ${r.error?.message}`);
  return r.data.id;
}

function indiening(weekId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { weekly_goal_id: weekId, user_id: w.anna.id, achieved_level: 'ceiling', note: 'Gedaan.', cycle_start_date: w.start, ...extra };
}

async function dienIn(weekId: string): Promise<string> {
  const r = await w.anna.db.from('completions').insert(indiening(weekId) as never).select('id').single();
  if (r.error || r.data === null) throw new Error(`indienen: ${r.error?.message}`);
  return r.data.id;
}

async function status(weekId: string): Promise<string> {
  const { data } = await adminDb().from('weekly_goals').select('status').eq('id', weekId).single();
  return data?.status ?? 'onbekend';
}

async function vereist(weekId: string): Promise<boolean> {
  const { data } = await losDb().from('weekly_goals').select('goedkeuring_vereist').eq('id', weekId).single();
  return data?.goedkeuring_vereist === true;
}

async function zelf(completionId: string): Promise<boolean> {
  const { data } = await losDb().from('completions').select('zelf_bevestigd').eq('id', completionId).single();
  return data?.zelf_bevestigd === true;
}

async function ledger(weekId: string) {
  const { data } = await losDb()
    .from('points_ledger')
    .select('delta, reason, group_id, zelf_bevestigd, zonder_beoordelaar, ronde')
    .eq('ref_id', weekId)
    .order('created_at');
  return data ?? [];
}

async function belofte(doelId: string, groupId: string, start: IsoDate) {
  return w.anna.db
    .from('commitments')
    .insert({
      goal_id: doelId,
      type: 'penalty',
      body: 'Ik trakteer als ik mijn week niet haal',
      confirmed_at: 'now',
      beneficiary_group_id: groupId,
      beneficiary_user_id: null,
      periode_start: start,
    } as never)
    .select('id');
}

async function straf(doelId: string, groupId: string) {
  return w.anna.db
    .from('commitments')
    .insert({ goal_id: doelId, type: 'penalty', body: 'Ik trakteer de groep', confirmed_at: 'now', beneficiary_group_id: groupId })
    .select('id');
}

function ruimOp(): void {
  psql(`update commitments c set status = 'cancelled' from goals g
         where g.id = c.goal_id and g.owner_id = '${w.anna.id}' and c.status = 'set'`);
}

describe.skipIf(!rlsTestsConfigured || !stackErIs)('een groep kiest of een voltooiing goedkeuring vraagt (0367)', () => {
  beforeAll(async () => {
    const [anna, bram] = await Promise.all([createTestUser('zb-anna'), createTestUser('zb-bram')]);
    psql(`update profiles set tz = 'UTC', week_start_day = 1 where id = '${anna.id}'`);
    const start = userCycle({ weekStartDay: 1, tz: 'UTC' as never }, new Date()).startDate;
    w = { anna, bram, start, uit: '', aan: '' };
    w.uit = await groep('Zb-uit', true);
    w.aan = await groep('Zb-aan', false);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('5. een doel in één groep met goedkeuren uit telt meteen, en alleen via de punten, de reeks en de drift-controle', async () => {
    const g = await groep('Zb-5', true);
    const d = await doel('Zelf', [g]);
    const wk = await week(d);
    expect(await vereist(wk)).toBe(false);

    const c = await dienIn(wk);

    expect(await status(wk)).toBe('approved');
    expect(await zelf(c)).toBe(true);
    const rijen = await ledger(wk);
    expect(rijen).toEqual([
      { delta: 2, reason: 'completion_approved_ceiling', group_id: g, zelf_bevestigd: true, zonder_beoordelaar: false, ronde: 1 },
    ]);
    const reeks = await adminDb().from('user_streaks').select('current_streak').eq('goal_id', d).eq('user_id', w.anna.id).single();
    expect(reeks.data?.current_streak).toBe(1);

    const goedkeuringen = await adminDb().from('completion_approvals').select('id').eq('completion_id', c);
    expect(goedkeuringen.data).toEqual([]);
    const berichten = await adminDb()
      .from('chat_messages')
      .select('system_event')
      .eq('group_id', g)
      .in('system_event', ['completion_pending', 'completion_approved']);
    expect(berichten.data).toEqual([]);

    // De naad met de drift-controle: `herstel_weekdoelstatus()` zou deze week anders terugzetten naar `pending`.
    const afwijking = await adminDb().rpc('weekdoelstatus_afwijkingen' as never, { p_goal_id: d } as never);
    expect(afwijking.error).toBeNull();
    expect(afwijking.data).toEqual([]);

    // XP volgt uit de ledgerrij (xp_na_weekpunten), en een tweede week van hetzelfde doel boekt een eigen ronde.
    const xp = await adminDb().from('xp_grootboek').select('bedrag, bron').eq('weekdoel_id', wk);
    expect(xp.data).toEqual([{ bedrag: 20, bron: 'weekdoel_plafond' }]);
  }, TEST_TIMEOUT);

  it('6. twee groepen waarvan één goedkeuring vraagt: pending', async () => {
    const { uit, aan } = w;
    const d = await doel('Twee groepen', [uit, aan]);
    const wk = await week(d);
    expect(await vereist(wk)).toBe(true);

    const c = await dienIn(wk);

    expect(await status(wk)).toBe('pending');
    expect(await zelf(c)).toBe(false);
    expect(await ledger(wk)).toEqual([]);
  }, TEST_TIMEOUT);

  it('6b. twee groepen met goedkeuren uit: telt meteen, de punten zonder groep', async () => {
    const a = w.uit;
    const b = await groep('Zb-6b', true);
    const d = await doel('Twee uit', [a, b]);
    const wk = await week(d);
    await dienIn(wk);

    expect(await status(wk)).toBe('approved');
    expect((await ledger(wk)).map((r) => r.group_id)).toEqual([null]);
  }, TEST_TIMEOUT);

  it('7. een doel zonder groep: pending, zoals altijd', async () => {
    const d = await doel('Alleen', []);
    const wk = await week(d);
    expect(await vereist(wk)).toBe(true);

    const c = await dienIn(wk);

    expect(await status(wk)).toBe('pending');
    expect(await zelf(c)).toBe(false);
  }, TEST_TIMEOUT);

  it('8. ontkoppelen van de groep die goedkeuring vraagt laat een lopende week niet los, een week vooruit wel', async () => {
    const a = w.aan;
    const b = w.uit;
    const d = await doel('Ontkoppelen', [a, b]);
    const lopend = await week(d);
    const vooruit = await week(d, addDays(w.start, 7));
    expect(await vereist(lopend)).toBe(true);
    expect(await vereist(vooruit)).toBe(true);

    const los = await w.anna.db.from('goal_group_links').delete().eq('goal_id', d).eq('group_id', a);
    expect(los.error).toBeNull();

    // De lopende week is begonnen: de grendel houdt. De week vooruit is dat niet, en volgt de nieuwe stand.
    expect(await vereist(lopend)).toBe(true);
    expect(await vereist(vooruit)).toBe(false);

    const c = await dienIn(lopend);
    expect(await status(lopend)).toBe('pending');
    expect(await zelf(c)).toBe(false);

    // Terugkoppelen zet een open week weer omhoog.
    const terug = await w.anna.db.from('goal_group_links').insert({ goal_id: d, group_id: a });
    expect(terug.error).toBeNull();
    expect(await vereist(vooruit)).toBe(true);
  }, TEST_TIMEOUT);

  it('9. omzetten laat een lopende pending pending en een zelf bevestigde week approved', async () => {
    const g = await groep('Zb-9', false);
    const d1 = await doel('Pending blijft', [g]);
    const w1 = await week(d1);
    await dienIn(w1);
    expect(await status(w1)).toBe('pending');

    await zet(g, false);
    expect(await status(w1)).toBe('pending');

    const d2 = await doel('Zelf blijft', [g]);
    const w2 = await week(d2);
    const c2 = await dienIn(w2);
    expect(await status(w2)).toBe('approved');

    // Een open week van een ander doel gaat weer omhoog bij aanzetten, en een bevestigde blijft staan.
    const d3 = await doel('Open week', [g]);
    const w3 = await week(d3);
    expect(await vereist(w3)).toBe(false);

    await zet(g, true);

    expect(await status(w2)).toBe('approved');
    expect(await zelf(c2)).toBe(true);
    expect(await vereist(w3)).toBe(true);
    const c3 = await dienIn(w3);
    expect(await status(w3)).toBe('pending');
    expect(await zelf(c3)).toBe(false);
  }, TEST_TIMEOUT);

  it('NAAD 10. een doelstraf op set: afronden geeft pending, de straf blijft set en vervalt niet door deze feature', async () => {
    ruimOp();
    const g = w.uit;
    const d = await doel('Met straf', [g]);
    const wk = await week(d);
    const s = await straf(d, g);
    expect(s.error).toBeNull();
    const strafId = (s.data as { id: string }[])[0]!.id;

    const c = await dienIn(wk);

    expect(await status(wk)).toBe('pending');
    expect(await zelf(c)).toBe(false);
    expect(await ledger(wk)).toEqual([]);
    expect(psql(`select status from commitments where id = '${strafId}'`)).toBe('set');

    // Na de streefdatum maakt de echte weg haar verschuldigd.
    psql(`update goals set target_date = current_date - 3 where id = '${d}'`);
    psql(`update commitments set created_at = now() - interval '2 days' where id = '${strafId}'`);
    expect(Number(psql(`select maak_straffen_verschuldigd('${w.anna.id}'::uuid)`))).toBeGreaterThanOrEqual(1);
    expect(psql(`select status from commitments where id = '${strafId}'`)).toBe('due');
  }, TEST_TIMEOUT);

  it('NAAD 11. een weekbelofte op set: afronden geeft pending, en beslis_weekbeloftes beslist als zonder deze feature', async () => {
    for (const uit of [true, false]) {
      ruimOp();
      const g = uit ? w.uit : w.aan;
      const d = await doel(uit ? 'Belofte uit' : 'Belofte aan', [g]);
      const wk = await week(d);
      const b = await belofte(d, g, w.start);
      expect(b.error, `belofte (${uit ? 'uit' : 'aan'})`).toBeNull();
      const belofteId = (b.data as { id: string }[])[0]!.id;

      const c = await dienIn(wk);

      expect(await status(wk), `week (${uit ? 'uit' : 'aan'})`).toBe('pending');
      expect(await zelf(c)).toBe(false);
      expect(psql(`select status from commitments where id = '${belofteId}'`)).toBe('set');

      // Na het einde van de week: een week die niet gebroken is, is een gehouden belofte, in beide groepen hetzelfde.
      expect(Number(psql(`select beslis_weekbeloftes('${w.anna.id}'::uuid, now() + interval '8 days')`))).toBe(0);
      expect(psql(`select status from commitments where id = '${belofteId}'`)).toBe('cancelled');
    }
  }, TEST_TIMEOUT);

  it('12. een belofte aangaan voor een week die al zelf bevestigd is wordt geweigerd', async () => {
    ruimOp();
    const g = w.uit;
    const d = await doel('Al bevestigd', [g]);
    const wk = await week(d);
    await dienIn(wk);
    expect(await status(wk)).toBe('approved');

    const b = await belofte(d, g, w.start);

    expect(b.error?.code).toBe('23514');
    expect(b.error?.message).toContain('zelf hebt bevestigd');
    expect(psql(`select count(*) from commitments where goal_id = '${d}'`)).toBe('0');

    // Een ander doel in dezelfde week heeft geen last van deze regel.
    const d2 = await doel('Nog niet bevestigd', [g]);
    await week(d2);
    expect((await belofte(d2, g, w.start)).error).toBeNull();
  }, TEST_TIMEOUT);

  it('13. een client kan zelf_bevestigd niet meesturen, en een service_role-insert wordt overschreven', async () => {
    const g = w.aan;
    const d = await doel('Meesturen', [g]);
    const wk = await week(d);

    const client = await w.anna.db.from('completions').insert(indiening(wk, { zelf_bevestigd: true }) as never);
    expect(client.error, 'de kolom is voor een client niet schrijfbaar').not.toBeNull();
    expect(await status(wk)).toBe('todo');

    const admin = await losDb()
      .from('completions')
      .insert(indiening(wk, { zelf_bevestigd: true }))
      .select('id, zelf_bevestigd')
      .single();
    expect(admin.error).toBeNull();
    expect(admin.data?.zelf_bevestigd).toBe(false);
    expect(await status(wk)).toBe('pending');
    expect(await ledger(wk)).toEqual([]);
  }, TEST_TIMEOUT);

  it('14. een buddy die goedkeurt in een groep die het vraagt: het bestaande pad blijft identiek', async () => {
    const g = await groep('Zb-14', false);
    const d = await doel('Gewoon', [g]);
    const wk = await week(d);
    const c = await dienIn(wk);
    expect(await status(wk)).toBe('pending');

    const keur = await w.bram.db
      .from('completion_approvals')
      .insert({ completion_id: c, approver_id: w.bram.id, subject_id: w.anna.id, group_id: g, status: 'approved' } as never);
    expect(keur.error).toBeNull();

    expect(await status(wk)).toBe('approved');
    expect(await zelf(c)).toBe(false);
    expect(await ledger(wk)).toEqual([
      { delta: 2, reason: 'completion_approved_ceiling', group_id: g, zelf_bevestigd: false, zonder_beoordelaar: false, ronde: 1 },
    ]);
    const bericht = await adminDb().from('chat_messages').select('system_event').eq('group_id', g).eq('system_event', 'completion_approved');
    expect(bericht.data).toHaveLength(1);
  }, TEST_TIMEOUT);

  it('15. een eigenaar die niet meer actief lid is van de gekoppelde groep krijgt geen zelf bevestigde week', async () => {
    const g = await groep('Zb-15', true);
    const d = await doel('Niet meer lid', [g]);
    const wk = await week(d);
    expect((await adminDb().from('group_members').update({ status: 'inactive' }).eq('group_id', g).eq('user_id', w.anna.id)).error).toBeNull();

    const c = await dienIn(wk);

    expect(await status(wk)).toBe('pending');
    expect(await zelf(c)).toBe(false);
  }, TEST_TIMEOUT);
});
