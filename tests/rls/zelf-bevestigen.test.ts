import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addDays, userCycle, type IsoDate } from '../../src/shared/time';
import { datumOver } from './datums';
import { adminDb, createTestUser, koppelDoel, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een groep kiest of een voltooiing goedkeuring vraagt — QS8-926 (B66), migratie 0387.
 *
 * ⚠️ **1a/2a zijn een aanname die op het besluit van Quinten wacht** (zie de kop van 0387): een zelf bevestigde week laat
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
  /** Een groep die test 9 omzet en aan laat staan; test H3-c zet hem daarna weer uit. */
  omzet: string;
}

let w: Wereld;

/**
 * ⚠️ `database.types.ts` kent de vier kolommen van 0387 pas na de uitrol (zie `goedkeuring.tijdelijk.ts`): vandaar de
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
    const k = await koppelDoel(w.anna.db, { goal_id: d.data.id, group_id: g });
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

// ⚠️ Het tweede slot toetsen zonder een trigger uit te zetten (`disable trigger` geldt voor de hele database, QS8-481): in één
//    transactie gaat de groep even op `goedkeuring_verplicht = true`, zodat H3 de belofte doorlaat en `bevries_belofteperiode()`
//    zelf aan de beurt komt, en gaat hij daarna terug. Faalt het statement, dan rolt de transactie alles terug. De claims zijn
//    die van Anna: `bevries_belofteperiode()` doet niets zonder `auth.uid()`.
function belofteViaTweedeSlot(doelId: string, groupId: string, start: IsoDate, terugNaarUit = true): string {
  return `begin;
    update groups set goedkeuring_verplicht = true where id = '${groupId}';
    select set_config('request.jwt.claims', '{"sub":"${w.anna.id}","role":"authenticated"}', true);
    insert into commitments (goal_id, type, body, confirmed_at, beneficiary_group_id, periode_start, periode_einde)
    values ('${doelId}', 'penalty', 'Ik trakteer als ik mijn week niet haal', now(), '${groupId}', '${start}', '${addDays(start, 7)}');
    ${terugNaarUit ? `update groups set goedkeuring_verplicht = false where id = '${groupId}';` : ''}
    commit;`;
}

/** Alles wat een client terugkrijgt: status, code, tekst, details en hint. Elk verschil is een leespad (QS8-994). */
async function antwoorden(pogingen: Record<string, () => PromiseLike<{ status: number; error: unknown }>>): Promise<Record<string, string[]>> {
  const uit: Record<string, string[]> = {};
  for (const [naam, poging] of Object.entries(pogingen)) {
    const r = await poging();
    const e = r.error as { code: string; message: string; details: string | null; hint: string | null } | null;
    const tekst = e === null ? `${r.status} gelukt` : [r.status, e.code, e.message, e.details, e.hint].join(' | ');
    (uit[tekst] ??= []).push(naam);
  }
  return uit;
}

const policyweigering = (tabel: string): string =>
  [403, '42501', `new row violates row-level security policy for table "${tabel}"`, null, null].join(' | ');

/** Het aantal straffen op `set` (of een doelstraf op `due`) op een doel aan een groep waar goedkeuren uit staat. */
function verbodenTelling(): string {
  return psql(`select count(*) from commitments c
                 join goal_group_links l on l.goal_id = c.goal_id
                 join groups g on g.id = l.group_id
                where c.type = 'penalty' and not g.goedkeuring_verplicht
                  and (c.status = 'set' or (c.status = 'due' and c.periode_start is null))`);
}

function ruimOp(): void {
  psql(`update commitments c set status = 'cancelled' from goals g
         where g.id = c.goal_id and g.owner_id = '${w.anna.id}' and c.status = 'set'`);
}

describe.skipIf(!rlsTestsConfigured || !stackErIs)('een groep kiest of een voltooiing goedkeuring vraagt (0387)', () => {
  beforeAll(async () => {
    const [anna, bram] = await Promise.all([createTestUser('zb-anna'), createTestUser('zb-bram')]);
    psql(`update profiles set tz = 'UTC', week_start_day = 1 where id = '${anna.id}'`);
    const start = userCycle({ weekStartDay: 1, tz: 'UTC' as never }, new Date()).startDate;
    w = { anna, bram, start, uit: '', aan: '', omzet: '' };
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
    const terug = await koppelDoel(w.anna.db, { goal_id: d, group_id: a });
    expect(terug.error).toBeNull();
    expect(await vereist(vooruit)).toBe(true);
  }, TEST_TIMEOUT);

  it('9. omzetten laat een lopende pending pending en een zelf bevestigde week approved', async () => {
    const g = await groep('Zb-9', false);
    w.omzet = g;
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
    const g = w.aan;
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
    ruimOp();
    const g = w.aan;
    const d = await doel('Belofte aan', [g]);
    const wk = await week(d);
    const b = await belofte(d, g, w.start);
    expect(b.error).toBeNull();
    const belofteId = (b.data as { id: string }[])[0]!.id;

    const c = await dienIn(wk);

    expect(await status(wk)).toBe('pending');
    expect(await zelf(c)).toBe(false);
    expect(psql(`select status from commitments where id = '${belofteId}'`)).toBe('set');

    // Na het einde van de week: een week die niet gebroken is, is een gehouden belofte.
    expect(Number(psql(`select beslis_weekbeloftes('${w.anna.id}'::uuid, now() + interval '8 days')`))).toBe(0);
    expect(psql(`select status from commitments where id = '${belofteId}'`)).toBe('cancelled');
  }, TEST_TIMEOUT);

  it('12. het tweede slot: een belofte op een week die al zelf bevestigd is wordt geweigerd, ook als H3 omzeild is', async () => {
    ruimOp();
    const g = w.uit;
    const d = await doel('Al bevestigd', [g]);
    const wk = await week(d);
    await dienIn(wk);
    expect(await status(wk)).toBe('approved');

    // Via de client weigert H3 al (zie test H3-a); hier komt `bevries_belofteperiode()` zelf aan de beurt.
    expect(() => psql(belofteViaTweedeSlot(d, g, w.start))).toThrow(/zelf hebt bevestigd/);
    expect(psql(`select goedkeuring_verplicht from groups where id = '${g}'`)).toBe('f');
    expect(psql(`select count(*) from commitments where goal_id = '${d}'`)).toBe('0');

    // Een ander doel in dezelfde week heeft geen last van deze regel (in een groep die goedkeuring vraagt).
    const d2 = await doel('Nog niet bevestigd', [w.aan]);
    await week(d2);
    expect((await belofte(d2, w.aan, w.start)).error).toBeNull();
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

  it('16. K1: een zelf bevestigde week verdient geen weekpas, een door een buddy goedgekeurde wel', async () => {
    const d = await doel('Zonder pas', [w.uit]);
    await dienIn(await week(d));
    expect(psql(`select count(*) from week_pass_events where goal_id = '${d}'`)).toBe('0');
    expect(psql(`select current_streak from user_streaks where goal_id = '${d}'`)).toBe('1');

    const g = w.aan;
    const d2 = await doel('Met pas', [g]);
    const wk = await week(d2);
    const c = await dienIn(wk);
    const keur = await w.bram.db
      .from('completion_approvals')
      .insert({ completion_id: c, approver_id: w.bram.id, subject_id: w.anna.id, group_id: g, status: 'approved' } as never);
    expect(keur.error).toBeNull();
    expect(psql(`select count(*) from week_pass_events where goal_id = '${d2}'`)).toBe('1');
  }, TEST_TIMEOUT);

  it('NAAD 17. K1 door de echte rollover: zelf bevestigde weken kopen geen weekpas, dus de belofte van de gemiste week wordt verschuldigd', async () => {
    ruimOp();
    const g = w.uit;
    const d = await doel('Rollover', [g]);
    const bevestigd = await week(d);
    await dienIn(bevestigd);
    expect(await status(bevestigd)).toBe('approved');

    // Terug in de tijd (admin): de bevestigde week hoort bij twee cycli terug. De lopende cyclus telt daarna als voorbij
    // doordat de rollover een grens een week verder krijgt. De belofte gaat erin via het tweede slot (H3 omzeild).
    psql(`update weekly_goals set cycle_start_date = '${addDays(w.start, -14)}' where id = '${bevestigd}';
          update completions set cycle_start_date = '${addDays(w.start, -14)}' where weekly_goal_id = '${bevestigd}'`);
    const gemist = await week(d);
    psql(belofteViaTweedeSlot(d, g, w.start));

    psql(`select sluit_verstreken_weken_af('${w.anna.id}'::uuid, '${addDays(w.start, 7)}'::date)`);
    expect(await status(gemist)).toBe('missed');
    expect(psql(`select count(*) from week_pass_events where goal_id = '${d}'`)).toBe('0');

    psql(`select beslis_weekbeloftes('${w.anna.id}'::uuid, now() + interval '8 days')`);
    expect(psql(`select status from commitments where goal_id = '${d}'`)).toBe('due');
  }, TEST_TIMEOUT);

  it('18. H1: een week van een voorbije of een volgende cyclus telt nooit zelf, ook al staat goedkeuren uit', async () => {
    const d = await doel('Cycli', [w.uit]);
    const voorbij = await week(d, addDays(w.start, -7));
    const volgend = await week(d, addDays(w.start, 7));
    expect(await vereist(voorbij)).toBe(false);
    expect(await vereist(volgend)).toBe(false);

    const c1 = await w.anna.db.from('completions').insert(indiening(voorbij, { cycle_start_date: addDays(w.start, -7) }) as never).select('id').single();
    const c2 = await w.anna.db.from('completions').insert(indiening(volgend, { cycle_start_date: addDays(w.start, 7) }) as never).select('id').single();

    expect(c1.error?.message ?? 'geen fout').toBe('geen fout');
    // Batch M: sinds 0418 (QS8-944) is een week die nog niet begonnen is helemaal niet in te dienen. Dat is strenger
    //    dan "telt niet zelf", dus de belofte van H1 blijft: er komt geen punt en geen goedkeuring.
    expect(c2.error?.message).toBe('Deze week is nog niet begonnen');
    expect(await status(voorbij)).toBe('pending');
    expect(await status(volgend)).toBe('todo');
    expect(await ledger(voorbij)).toEqual([]);
    expect(await ledger(volgend)).toEqual([]);
  }, TEST_TIMEOUT);

  it('NAAD 19. H2: afsluiten, ontkoppelen, een nieuwe week in dezelfde cyclus, afronden: pending, ook na terugkoppelen', async () => {
    const a = w.aan;
    const b = w.uit;
    const d = await doel('Omweg', [a, b]);
    const eerste = await week(d);
    expect(await vereist(eerste)).toBe(true);
    expect((await w.anna.db.rpc('sluit_weekdoel_af', { p_weekly_goal_id: eerste })).error).toBeNull();

    expect((await w.anna.db.from('goal_group_links').delete().eq('goal_id', d).eq('group_id', a)).error).toBeNull();
    const tweede = await week(d);
    expect(await vereist(tweede), 'erft true van de afgesloten week van dezelfde cyclus').toBe(true);
    const c = await dienIn(tweede);
    expect(await status(tweede)).toBe('pending');
    expect(await zelf(c)).toBe(false);
  }, TEST_TIMEOUT);

  it('20. H2: een ontkoppeling zonder eerdere week in die cyclus telt ook, en schuif_weekdoel_door erft mee', async () => {
    const a = w.aan;
    const b = w.uit;
    const d = await doel('Alleen ontkoppeld', [a, b]);
    expect((await w.anna.db.from('goal_group_links').delete().eq('goal_id', d).eq('group_id', a)).error).toBeNull();

    const nieuw = await week(d);
    expect(await vereist(nieuw), 'de ontkoppeling van een groep met goedkeuren aan valt in deze cyclus').toBe(true);

    // Een week vooruit (cyclus nog niet begonnen) volgt wel de nieuwe stand.
    const vooruit = await week(d, addDays(w.start, 7));
    expect(await vereist(vooruit)).toBe(false);

    // Een gemiste week doorschuiven maakt een nieuwe rij in een andere cyclus: die erft van die cyclus, niet van deze.
    const gemist = await week(d, addDays(w.start, -7));
    psql(`update weekly_goals set status = 'missed' where id = '${gemist}'`);
    const sch = await w.anna.db.rpc('schuif_weekdoel_door', { p_weekly_goal_id: gemist, p_cycle_start_date: w.start });
    expect((sch.data as { ok?: boolean } | null)?.ok, JSON.stringify(sch.data)).toBe(true);
    const doorgeschoven = psql(`select goedkeuring_vereist from weekly_goals where goal_id = '${d}' and status = 'todo' and cycle_start_date = '${w.start}' and id <> '${nieuw}'`);
    expect(doorgeschoven).toBe('t');
  }, TEST_TIMEOUT);

  it('21. H2: een week die ooit goedkeuring vroeg draagt dat door in dezelfde cyclus, ook als de groep daarna uit gaat', async () => {
    const g = w.omzet;
    const d = await doel('Erft van de week', [g]);
    const eerste = await week(d);
    expect(await vereist(eerste)).toBe(true);
    expect((await w.anna.db.rpc('sluit_weekdoel_af', { p_weekly_goal_id: eerste })).error).toBeNull();

    await zet(g, false);
    try {
      const tweede = await week(d);
      expect(await vereist(tweede)).toBe(true);
      await dienIn(tweede);
      expect(await status(tweede)).toBe('pending');

      // Een week in een cyclus zonder zo'n voorganger volgt de nieuwe stand wel.
      expect(await vereist(await week(d, addDays(w.start, 7)))).toBe(false);
    } finally {
      await zet(g, true);
    }
  }, TEST_TIMEOUT);

  it('22. het tweede slot van de poort: een straf op set die H3 omzeilt, houdt de voltooiing op pending', async () => {
    ruimOp();
    const g = w.uit;
    const d = await doel('Straf via omweg', [g]);
    const wk = await week(d);
    psql(`begin;
      update groups set goedkeuring_verplicht = true where id = '${g}';
      insert into commitments (goal_id, type, body, confirmed_at, beneficiary_group_id)
      values ('${d}', 'penalty', 'Ik trakteer de groep', now(), '${g}');
      update groups set goedkeuring_verplicht = false where id = '${g}';
      commit;`);

    const c = await dienIn(wk);

    expect(await status(wk)).toBe('pending');
    expect(await zelf(c)).toBe(false);
    ruimOp();
  }, TEST_TIMEOUT);

  it('NAAD 23. H4: een doelstraf op due houdt goedkeuren aan, en een goedgekeurd uitstelverzoek zet haar zonder fout terug naar set', async () => {
    ruimOp();
    const g = w.omzet;
    const d = await doel('Straf op due', [g]);
    const s = await straf(d, g);
    expect(s.error).toBeNull();
    const strafId = (s.data as { id: string }[])[0]!.id;
    psql(`update commitments set created_at = now() - interval '3 days' where id = '${strafId}';
          update goals set target_date = current_date - 2 where id = '${d}'`);
    expect(Number(psql(`select maak_straffen_verschuldigd('${w.anna.id}'::uuid)`))).toBeGreaterThanOrEqual(1);
    expect(psql(`select status from commitments where id = '${strafId}'`)).toBe('due');

    const uit = await w.anna.db.rpc('zet_groepsgoedkeuring' as never, { p_group_id: g, p_aan: false, p_bevestigd: true } as never);
    expect(uit.data).toEqual({ ok: false, reason: 'straf_loopt' });

    // De beslissing van de buddy loopt door, ook als de groep goedkeuren uit heeft (de toestand van de herreview, hier met
    // de hand gebouwd): de bewaking geldt alleen voor insert.
    psql(`update groups set goedkeuring_verplicht = false where id = '${g}'`);
    const vraag = await w.anna.db.rpc('vraag_deadline_verschuiving', {
      p_goal_id: d,
      p_group_id: g,
      p_new_date: datumOver(30),
      p_reason: 'Ik was drie weken ziek en kon niet trainen.',
    });
    expect((vraag.data as { ok?: boolean } | null)?.ok, JSON.stringify(vraag.data)).toBe(true);
    const verzoekId = psql(`select id from deadline_requests where goal_id = '${d}'`);
    const besl = await w.bram.db.rpc('beslis_deadline_verzoek', { p_request_id: verzoekId, p_akkoord: true, p_note: null } as never);
    expect(besl.error, JSON.stringify(besl.error)).toBeNull();
    psql(`update groups set goedkeuring_verplicht = true where id = '${g}'`);
    expect(psql(`select status from commitments where id = '${strafId}'`)).toBe('set');
    ruimOp();
  }, TEST_TIMEOUT);

  it('N2. een gearchiveerde groep zonder goedkeuring telt mee: een straf aangaan wordt geweigerd, ook na heropenen geen verboden toestand', async () => {
    ruimOp();
    const g = await groep('Zb-N2', true);
    const d = await doel('Archief', [g]);
    expect((await w.anna.db.rpc('archiveer_groep', { p_group_id: g, p_bevestigd: true })).error).toBeNull();

    const s = await straf(d, g);
    expect(s.error?.code).toBe('23514');
    expect(s.error?.message).toContain('zonder goedkeuring');

    expect((await w.anna.db.rpc('heropen_groep', { p_group_id: g, p_bevestigd: true })).error).toBeNull();
    expect(verbodenTelling(), 'N4 (archiveren en heropenen)').toBe('0');
  }, TEST_TIMEOUT);

  it('NAAD 24. N1: een doel met een doelstraf op due aan een groep zonder goedkeuring koppelen wordt geweigerd', async () => {
    ruimOp();
    const d = await doel('Due, dan koppelen', [w.aan]);
    const s = await straf(d, w.aan);
    expect(s.error).toBeNull();
    const strafId = (s.data as { id: string }[])[0]!.id;
    psql(`update commitments set created_at = now() - interval '3 days' where id = '${strafId}';
          update goals set target_date = current_date - 2 where id = '${d}'`);
    expect(Number(psql(`select maak_straffen_verschuldigd('${w.anna.id}'::uuid)`))).toBeGreaterThanOrEqual(1);
    expect(psql(`select status from commitments where id = '${strafId}'`)).toBe('due');

    const k = await koppelDoel(w.anna.db, { goal_id: d, group_id: w.uit });
    expect(k.error?.code).toBe('23514');
    expect(k.error?.message).toContain('zonder goedkeuring');
    expect(psql(`select count(*) from goal_group_links where goal_id = '${d}' and group_id = '${w.uit}'`)).toBe('0');
    expect(verbodenTelling(), 'N4 (koppelen)').toBe('0');
    ruimOp();
  }, TEST_TIMEOUT);

  it('N4. de verboden toestand ontstaat langs geen van de vier wegen', async () => {
    // Aangaan (H3-a), uitzetten (H3-c en NAAD 23), koppelen (NAAD 24) en archiveren plus heropenen (N2) toetsen elk hun eigen
    // weg met een eigen `verbodenTelling()`. Dit is een momentopname van de stand op dit punt in de reeks, geen invariant
    // over de hele reeks: H3-a en H3-c draaien hierna.
    expect(verbodenTelling()).toBe('0');
  });

  it('L2. koppelen en ontkoppelen in een lus laat het spoor niet groeien: één rij per doel, groep en dag', async () => {
    const d = await doel('Lus', [w.aan]);
    for (let i = 0; i < 3; i++) {
      expect((await w.anna.db.from('goal_group_links').delete().eq('goal_id', d).eq('group_id', w.aan)).error).toBeNull();
      expect((await koppelDoel(w.anna.db, { goal_id: d, group_id: w.aan })).error).toBeNull();
    }
    expect(psql(`select count(*) from goedkeuring_ontkoppelingen where goal_id = '${d}'`)).toBe('1');
  }, TEST_TIMEOUT);

  it('H3-a. een straf of belofte aangaan op een doel dat aan een groep zonder goedkeuring hangt wordt geweigerd', async () => {
    const d = await doel('Straf geweigerd', [w.uit]);
    await week(d);

    const s = await straf(d, w.uit);
    const b = await belofte(d, w.uit, w.start);

    expect(s.error?.code).toBe('23514');
    expect(b.error?.code).toBe('23514');
    // De frontend herkent de weigering aan dit fragment (`strafFoutsleutel`, `koppelDoelAanGroep`): houd het stabiel.
    expect(s.error?.message).toContain('zonder goedkeuring');
    expect(b.error?.message).toContain('zonder goedkeuring');
    expect(psql(`select count(*) from commitments where goal_id = '${d}'`)).toBe('0');
  }, TEST_TIMEOUT);

  it('H3-b. een doel met een straf op set koppelen aan een groep zonder goedkeuring wordt geweigerd', async () => {
    const d = await doel('Koppeling geweigerd', [w.aan]);
    expect((await straf(d, w.aan)).error).toBeNull();

    const k = await koppelDoel(w.anna.db, { goal_id: d, group_id: w.uit });

    expect(k.error?.code).toBe('23514');
    expect(k.error?.message).toContain('zonder goedkeuring');
    expect(psql(`select count(*) from goal_group_links where goal_id = '${d}'`)).toBe('1');
  }, TEST_TIMEOUT);

  it('H3-e. must-deny (QS8-994): wie niet de eigenaar is, leert van een straf aangaan niet of het doel aan een groep zonder goedkeuring hangt', async () => {
    const zonder = await doel('Bram raadt: uit', [w.uit]);
    const met = await doel('Bram raadt: aan', [w.aan]);
    const los = await doel('Bram raadt: los', []);
    const probeer = (doelId: string, start: IsoDate | null) => () =>
      w.bram.db.from('commitments').insert({
        goal_id: doelId,
        type: 'penalty',
        body: 'Ik gok',
        confirmed_at: 'now',
        beneficiary_group_id: w.aan,
        periode_start: start,
      } as never);
    const pogingen = {
      'straf, groep zonder goedkeuring': probeer(zonder, null),
      'straf, groep met goedkeuring': probeer(met, null),
      'straf, los doel': probeer(los, null),
      'straf, bestaat niet': probeer(crypto.randomUUID(), null),
      'belofte, groep zonder goedkeuring': probeer(zonder, w.start),
      'belofte, groep met goedkeuring': probeer(met, w.start),
    };

    expect(await antwoorden(pogingen)).toEqual({ [policyweigering('commitments')]: Object.keys(pogingen) });
  }, TEST_TIMEOUT);

  it('H3-f. must-deny (QS8-994): koppelen verraadt een ander niet dát er een straf op een doel staat, en een niet-lid niet hoe een groep bevestigt', async () => {
    const metStraf = await doel('Koppelgok met straf', [w.aan]);
    expect((await straf(metStraf, w.aan)).error).toBeNull();
    const zonderStraf = await doel('Koppelgok zonder straf', [w.aan]);
    // Twee groepen van Bram waar Anna niet in zit: de ene zonder goedkeuring, de andere met.
    const vanBram = async (naam: string): Promise<string> => {
      const r = await w.bram.db.rpc('create_group', { group_name: naam });
      const id = (r.data as unknown as { group: { id: string } }).group.id;
      registreerGroep(id);
      return id;
    };
    const bramUit = await vanBram('Zb-bram-uit');
    const bramAan = await vanBram('Zb-bram-aan');
    const om = await w.bram.db.rpc('zet_groepsgoedkeuring' as never, { p_group_id: bramUit, p_aan: false, p_bevestigd: true } as never);
    expect((om.data as { ok?: boolean } | null)?.ok, JSON.stringify(om.data)).toBe(true);
    const koppel = (wie: TestUser, goal_id: string, group_id: string) => () =>
      koppelDoel(wie.db, { goal_id, group_id });
    const pogingen = {
      'ander, met straf, gedeelde groep zonder goedkeuring': koppel(w.bram, metStraf, w.uit),
      'ander, zonder straf, gedeelde groep zonder goedkeuring': koppel(w.bram, zonderStraf, w.uit),
      'ander, met straf, eigen groep zonder goedkeuring': koppel(w.bram, metStraf, bramUit),
      'ander, zonder straf, eigen groep zonder goedkeuring': koppel(w.bram, zonderStraf, bramUit),
      'eigenaar, met straf, vreemde groep zonder goedkeuring': koppel(w.anna, metStraf, bramUit),
      'eigenaar, met straf, vreemde groep met goedkeuring': koppel(w.anna, metStraf, bramAan),
    };

    expect(await antwoorden(pogingen)).toEqual({ [policyweigering('goal_group_links')]: Object.keys(pogingen) });
  }, TEST_TIMEOUT);

  it('H3-c. goedkeuren uitzetten kan niet zolang een gekoppeld doel van een actief lid een straf op set heeft', async () => {
    const g = w.omzet;
    const d = await doel('Straf loopt', [g]);
    expect((await straf(d, g)).error).toBeNull();

    const r = await w.anna.db.rpc('zet_groepsgoedkeuring' as never, { p_group_id: g, p_aan: false, p_bevestigd: true } as never);
    expect(r.data).toEqual({ ok: false, reason: 'straf_loopt' });
    expect(psql(`select goedkeuring_verplicht from groups where id = '${g}'`)).toBe('t');

    // Een ingetrokken straf laat het weer toe.
    psql(`update commitments set status = 'cancelled' where goal_id = '${d}'`);
    await zet(g, false);
  }, TEST_TIMEOUT);

  it('H3-d. invariant: nergens staat een straf op set op een doel dat aan een groep zonder goedkeuring hangt', () => {
    // Na de hele reeks hierboven, inclusief de omwegen via het tweede slot: de transactie van de omweg is teruggedraaid.
    expect(
      psql(`select count(*) from commitments c
              join goal_group_links l on l.goal_id = c.goal_id
              join groups g on g.id = l.group_id
             where c.type = 'penalty' and c.status = 'set' and not g.goedkeuring_verplicht`),
    ).toBe('0');
  });
});
