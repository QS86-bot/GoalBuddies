import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een beheerder zet goedkeuring door een buddy aan of uit — QS8-926 (B66), migratie 0387.
 *
 * ⚠️ **De belofte is dat dit de enige weg is en dat hij niets stilzwijgend doet:** een beheerder, een bevestiging, een rij
 *    in `group_events` en een bericht, in beide richtingen. Geen lid, geen niet-bevestigde aanroep, geen teamgroep, geen
 *    automatisch gevormde groep, geen vindbare groep en geen gearchiveerde groep komt erlangs, en geen client schrijft
 *    de kolom rechtstreeks.
 *
 * ⚠️ **Twee netten achter elkaar voor de directe schrijfweg.** De kolomgrant is een allowlist (een nieuwe kolom is nooit
 *    schrijfbaar); de pin-trigger is het tweede net als iemand ooit een grant toevoegt. De tweede toets hieronder geeft
 *    de grant daarom tijdelijk wél (in een transactie die terugdraait), anders ziet hij de pin nooit.
 *
 * IJKING (met de hand, 22-12-2026): zie het verslag van QS8-926. Pin weg én grant gegeven -> 'de pin houdt een client
 * tegen' valt om; team-CHECK weg -> 'een teamgroep ...' valt om.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;

const stackErIs = stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'zet_groepsgoedkeuring'", import.meta.url);

interface Antwoord {
  readonly ok?: boolean;
  readonly reason?: string;
  readonly goedkeuring?: boolean;
}

async function rpc(wie: TestUser, groupId: string, aan: boolean | null, bevestigd?: boolean): Promise<Antwoord> {
  const args: Record<string, unknown> = { p_group_id: groupId, p_aan: aan };
  if (bevestigd !== undefined) args.p_bevestigd = bevestigd;
  const { data, error } = await wie.db.rpc('zet_groepsgoedkeuring' as never, args as never);
  expect(error).toBeNull();
  return (data ?? {}) as Antwoord;
}

async function groep(eigenaar: TestUser, naam: string): Promise<{ id: string; code: string }> {
  const g = await eigenaar.db.rpc('create_group', { group_name: naam });
  const d = g.data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(g.data)}`);
  registreerGroep(d.group.id);
  return { id: d.group.id, code: d.group.invite_code };
}

// ⚠️ `database.types.ts` kent `goedkeuring_verplicht` pas na de uitrol van 0387 (zie `goedkeuring.tijdelijk.ts`).
async function verplicht(groupId: string): Promise<boolean> {
  const { data } = await (adminDb() as unknown as SupabaseClient).from('groups').select('goedkeuring_verplicht').eq('id', groupId).single();
  return data?.goedkeuring_verplicht === true;
}

async function sporen(groupId: string): Promise<{ events: number; berichten: number }> {
  const e = await adminDb().from('group_events').select('id').eq('group_id', groupId).eq('event_type', 'approval_required_changed');
  const m = await adminDb()
    .from('chat_messages')
    .select('id')
    .eq('group_id', groupId)
    .in('system_event', ['approval_required_on', 'approval_required_off']);
  return { events: (e.data ?? []).length, berichten: (m.data ?? []).length };
}

describe.skipIf(!rlsTestsConfigured || !stackErIs)('een beheerder zet goedkeuring door een buddy aan of uit (0387)', () => {
  let anna: TestUser; // beheerder
  let bram: TestUser; // lid
  let cor: TestUser; // buitenstaander
  let g: { id: string; code: string };

  beforeAll(async () => {
    [anna, bram, cor] = await Promise.all([createTestUser('gk-anna'), createTestUser('gk-bram'), createTestUser('gk-cor')]);
    g = await groep(anna, 'Zet-goedkeuring');
    const mee = await bram.db.rpc('join_group_with_code', { code: g.code });
    expect((mee.data as { ok?: boolean } | null)?.ok).toBe(true);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it('begint aan: een nieuwe groep vraagt goedkeuring', async () => {
    expect(await verplicht(g.id)).toBe(true);
  }, TEST_TIMEOUT);

  it('schrijft een beheerder de kolom niet rechtstreeks (kolomgrant)', async () => {
    const upd = await anna.db.from('groups').update({ goedkeuring_verplicht: false } as never).eq('id', g.id).select();
    expect(upd.error, 'een directe update door een beheerder hoort te falen').not.toBeNull();
    const ins = await anna.db.from('groups').insert({ name: 'Zelf uit', goedkeuring_verplicht: false } as never);
    expect(ins.error).not.toBeNull();
    expect(await verplicht(g.id)).toBe(true);
  }, TEST_TIMEOUT);

  /**
   * ⚠️ Het tweede net. De grant wordt hier gegeven binnen een transactie die terugdraait, zodat de pin-trigger het enige
   *    is dat tussen de beheerder en de kolom staat. Zonder de pin gaat deze update gewoon door.
   */
  it('houdt de pin een client tegen, ook als de kolomgrant er ooit wel zou zijn', () => {
    const sql = `
      begin;
      grant update (goedkeuring_verplicht) on public.groups to authenticated;
      set local role authenticated;
      select set_config('request.jwt.claims', '{"sub":"${anna.id}","role":"authenticated"}', true);
      update public.groups set goedkeuring_verplicht = false where id = '${g.id}';
      rollback;
    `;
    let melding = '';
    try {
      psqlMetInvoer(sql);
    } catch (e) {
      melding = `${(e as { stderr?: string }).stderr ?? ''}${(e as Error).message}`;
    }
    expect(melding).toContain('zet_groepsgoedkeuring()');
  }, TEST_TIMEOUT);

  it('zet uit en weer aan, elke keer met één rij en één bericht, en zonder titel of lid in de tekst', async () => {
    const uit = await rpc(anna, g.id, false, true);
    expect(uit).toMatchObject({ ok: true, goedkeuring: false });
    expect(await verplicht(g.id)).toBe(false);
    expect(await sporen(g.id)).toEqual({ events: 1, berichten: 1 });

    const weer = await rpc(anna, g.id, true, true);
    expect(weer).toMatchObject({ ok: true, goedkeuring: true });
    expect(await verplicht(g.id)).toBe(true);
    expect(await sporen(g.id)).toEqual({ events: 2, berichten: 2 });

    const { data } = await adminDb()
      .from('chat_messages')
      .select('body, subject_id, actor_id, payload')
      .eq('group_id', g.id)
      .in('system_event', ['approval_required_on', 'approval_required_off']);
    for (const bericht of data ?? []) {
      expect(bericht.subject_id).toBe(anna.id);
      expect(bericht.body).not.toMatch(/Anna|gk-anna|doel|week/i);
      expect(bericht.payload).toBeNull();
    }
  }, TEST_TIMEOUT);

  it('weigert een lid, een niet-bevestigde aanroep en een ongewijzigde stand, zonder gevolg', async () => {
    const voor = await sporen(g.id);
    expect((await rpc(bram, g.id, false, true)).reason).toBe('not_admin');
    expect((await rpc(anna, g.id, false)).reason).toBe('not_confirmed');
    expect((await rpc(anna, g.id, false, false)).reason).toBe('not_confirmed');
    expect((await rpc(anna, g.id, true, true)).reason).toBe('unchanged');
    expect((await rpc(anna, g.id, null, true)).reason).toBe('unknown_state');
    expect(await verplicht(g.id)).toBe(true);
    expect(await sporen(g.id)).toEqual(voor);
  }, TEST_TIMEOUT);

  it('geeft een buitenstaander `not_admin`, ook voor een onbekende groep', async () => {
    const voor = await sporen(g.id);
    expect((await rpc(cor, g.id, false, true)).reason).toBe('not_admin');
    expect((await rpc(cor, '00000000-0000-4000-8000-000000000000', false, true)).reason).toBe('not_admin');
    expect(await sporen(g.id)).toEqual(voor);
  }, TEST_TIMEOUT);

  it('weigert een gearchiveerde groep', async () => {
    const a = await groep(anna, 'Zet-goedkeuring-archief');
    expect((await adminDb().from('groups').update({ status: 'archived' } as never).eq('id', a.id)).error).toBeNull();
    expect((await rpc(anna, a.id, false, true)).reason).toBe('archived');
    expect((await rpc(cor, a.id, false, true)).reason, 'een buitenstaander leert niet dat de groep gearchiveerd is').toBe('not_admin');
    expect(await verplicht(a.id)).toBe(true);
  }, TEST_TIMEOUT);

  it('houdt een automatisch gevormde groep aan, in de RPC en in de CHECK', async () => {
    const a = await groep(anna, 'Zet-goedkeuring-automatisch');
    expect((await adminDb().from('groups').update({ klassement_aan: false } as never).eq('id', a.id)).error).toBeNull();
    expect((await adminDb().from('groups').update({ automatisch: true } as never).eq('id', a.id)).error).toBeNull();
    expect((await rpc(anna, a.id, false, true)).reason).toBe('automatisch');
    expect((await rpc(cor, a.id, false, true)).reason, 'een buitenstaander leert het soort groep niet').toBe('not_admin');
    const direct = await adminDb().from('groups').update({ goedkeuring_verplicht: false } as never).eq('id', a.id);
    expect(direct.error?.code).toBe('23514');
    expect(direct.error?.message).toContain('groups_automatisch_goedkeuring_verplicht');
    expect(await verplicht(a.id)).toBe(true);
  }, TEST_TIMEOUT);

  it('houdt een vindbare groep aan, en laat een groep zonder goedkeuring niet vindbaar worden', async () => {
    const a = await groep(anna, 'Zet-goedkeuring-vindbaar');
    expect((await adminDb().from('groups').update({ categorie: 'fitness', ontdekbaar: true } as never).eq('id', a.id)).error).toBeNull();
    expect((await rpc(anna, a.id, false, true)).reason).toBe('vindbaar');
    const direct = await adminDb().from('groups').update({ goedkeuring_verplicht: false } as never).eq('id', a.id);
    expect(direct.error?.code).toBe('23514');
    expect(direct.error?.message).toContain('groups_vindbaar_goedkeuring_verplicht');
    expect(await verplicht(a.id)).toBe(true);

    // De andere kant: eerst uit, dan vindbaar maken geeft een eigen reden en geen kale 23514.
    const b = await groep(anna, 'Zet-goedkeuring-vindbaar-na');
    expect((await adminDb().from('groups').update({ categorie: 'fitness' } as never).eq('id', b.id)).error).toBeNull();
    expect(await rpc(anna, b.id, false, true)).toMatchObject({ ok: true });
    const vind = await anna.db.rpc('zet_groepsontdekbaarheid', { p_group_id: b.id, p_naar: true, p_bevestigd: true });
    expect(vind.error).toBeNull();
    expect((vind.data as { reason?: string }).reason).toBe('goedkeuring_uit');
  }, TEST_TIMEOUT);

  it('weigert een teamgroep, ook voor de organisatiebeheerder, en houdt hem aan in de CHECK', async () => {
    await laatOrganisatieAanmaken(anna);
    const o = await anna.db.rpc('maak_organisatie' as never, { p_naam: 'Goedkeuring BV' } as never);
    const org = (o.data as unknown as { organization_id: string }).organization_id;
    try {
      const t = await anna.db.rpc('maak_teamgroep' as never, { p_organization_id: org, p_naam: 'Team Goedkeuring' } as never);
      const team = (t.data as unknown as { group_id?: string } | null)?.group_id;
      expect(team, JSON.stringify(t.data)).toBeDefined();
      registreerGroep(team as string);
      expect((await rpc(anna, team as string, false, true)).reason).toBe('teamgroep');
      expect((await rpc(cor, team as string, false, true)).reason).toBe('not_admin');

      const direct = await adminDb().from('groups').update({ goedkeuring_verplicht: false } as never).eq('id', team as string);
      expect(direct.error?.code).toBe('23514');
      expect(direct.error?.message).toContain('groups_team_goedkeuring_verplicht');
      expect(await verplicht(team as string)).toBe(true);
    } finally {
      await adminDb().from('groups').delete().eq('organization_id' as never, org as never);
      await adminDb().from('organization_members' as never).delete().eq('organization_id' as never, org as never);
      await adminDb().from('organizations' as never).delete().eq('id' as never, org as never);
    }
  }, TEST_TIMEOUT);
});
