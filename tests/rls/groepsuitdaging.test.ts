import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { adminDb, anonDb, createTestUser, koppelDoel, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';
import { aftellingVan, uitdagingseinde, uitdagingsstarten } from '../../src/modules/buddies/periods';
import { addDays, localDateIn, now, type IsoDate, type TimeZone } from '../../src/shared/time';

/**
 * Een beheerder start een uitdaging, en de groep ziet een aftelling en één groepstotaal — QS8-935, migratie 0397.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel:** alleen een beheerder zet hem, hij valt op de klok van de groep,
 *    en geen enkel antwoord zegt iets over één persoon of over wat er niet gelukt is. Daarom rekent dit bestand de
 *    periodestart met dezelfde functies als het scherm (`uitdagingsstarten`, `aftellingVan`) en geeft die aan de
 *    echte RPC. Dat is de naad: twee klokken die uit elkaar lopen, geven `invalid_start`.
 *
 * ⚠️ **Twee huddledagen.** `TWEE_DAGEN` ligt drie en vijf dagen vóór vandaag, zodat geen van beide op vandaag valt.
 *
 * Met de hand gebroken: zie de PR.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const ZONE: TimeZone = 'Europe/Amsterdam';
const vandaag = (): IsoDate => localDateIn(ZONE, now());
const weekdag = (d: IsoDate): number => new Date(`${d}T12:00:00Z`).getUTCDay();
const TWEE_DAGEN = [weekdag(addDays(vandaag(), -3)), weekdag(addDays(vandaag(), -5))] as const;

interface Uitkomst {
  readonly ok?: boolean;
  readonly reason?: string;
}
interface Stand {
  readonly actief: { starts_on: string; ends_on: string; regels: string | null } | null;
  readonly laatste: { starts_on: string; ends_on: string; stand: string; weken: number | null } | null;
}
interface Groep {
  readonly id: string;
  readonly code: string;
  readonly dag: number;
}
interface Rij {
  readonly regels: string | null;
  readonly result_weken: number | null;
}
const LEEG: Stand = { actief: null, laatste: null };

async function roep(wie: TestUser, functie: string, args: Record<string, unknown>): Promise<Uitkomst> {
  const { data, error } = await wie.db.rpc(functie as never, args as never);
  expect(error, `${functie}: ${error?.message ?? ''}`).toBeNull();
  return data as unknown as Uitkomst;
}

async function maakGroep(wie: TestUser, naam: string, dag: number): Promise<Groep> {
  const g = await wie.db.rpc('create_group', { group_name: naam, huddle_day: dag, tz: ZONE, zichtbaarheid: 'beschermd' });
  const d = g.data as unknown as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(g)}`);
  registreerGroep(d.group.id);
  return { id: d.group.id, code: d.group.invite_code, dag };
}

async function laatMeedoen(wie: TestUser, code: string): Promise<void> {
  const mee = await wie.db.rpc('join_group_with_code', { code });
  if ((mee.data as { ok?: boolean } | null)?.ok !== true) throw new Error(`lid worden: ${JSON.stringify(mee)}`);
}

const starten = (groep: Groep) => uitdagingsstarten({ huddle_day: groep.dag, tz: ZONE }, now());

function start(wie: TestUser, groep: Groep, over: Record<string, unknown> = {}): Promise<Uitkomst> {
  return roep(wie, 'start_groepsuitdaging', {
    p_group_id: groep.id, p_start: starten(groep).lopend, p_weken: 6, p_regels: null, p_bevestigd: true, ...over,
  });
}
const stop = (wie: TestUser, groep: Groep, bevestigd = true) =>
  roep(wie, 'stop_groepsuitdaging', { p_group_id: groep.id, p_bevestigd: bevestigd });
const lees = async (wie: TestUser, groep: Groep): Promise<Stand> =>
  (await roep(wie, 'groepsuitdaging', { p_group_id: groep.id })) as unknown as Stand;

/** Een afgelopen uitdaging bestaat pas na vier weken; die zet de beheerkant neer, langs dezelfde CHECKs. */
async function zetAfgelopen(groep: Groep, einde: IsoDate): Promise<{ id: string; van: IsoDate }> {
  const van = addDays(einde, -27);
  const r = await adminDb().from('group_challenges' as never)
    .insert({ group_id: groep.id, starts_on: van, ends_on: einde } as never).select('id').single();
  if (r.error) throw new Error(`afgelopen: ${r.error.message}`);
  return { id: (r.data as unknown as { id: string }).id, van };
}

async function rijen(groep: Groep): Promise<Rij[]> {
  const r = await adminDb().from('group_challenges' as never).select('regels, result_weken').eq('group_id' as never, groep.id as never);
  expect(r.error).toBeNull();
  return r.data as unknown as Rij[];
}

async function sporen(groep: Groep, soort: string): Promise<{ actor_id: string; new_value: unknown }[]> {
  const r = await adminDb().from('group_events').select('actor_id, new_value').eq('group_id', groep.id).eq('event_type', soort);
  return (r.data ?? []) as { actor_id: string; new_value: unknown }[];
}

describe.runIf(rlsTestsConfigured)('de groepsuitdaging (0397)', () => {
  let anna: TestUser; // beheerder
  let bram: TestUser; // lid
  let cor: TestUser; // geen lid

  // ⚠️ Verse gebruikers per test: `create_group()` heeft een daglimiet per persoon, en dit bestand maakt er meer.
  beforeEach(async () => {
    [anna, bram, cor] = await Promise.all([createTestUser('uitd-anna'), createTestUser('uitd-bram'), createTestUser('uitd-cor')]);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  async function groepMetLid(naam: string, dag: number = TWEE_DAGEN[0]): Promise<Groep> {
    const g = await maakGroep(anna, naam, dag);
    await laatMeedoen(bram, g.code);
    return g;
  }

  // --- De naad: de klok van het scherm en die van de database ---------------------------------

  it.each(TWEE_DAGEN)('neemt de periodestart van het scherm aan en geeft een kloppende aftelling (huddledag %i)', async (dag) => {
    const g = await groepMetLid(`Uitd-naad-${dag}`, dag);
    const { lopend, volgend } = starten(g);
    expect(weekdag(lopend)).toBe(dag);

    // ⚠️ Een dag ernaast valt op een andere weekdag; een week ernaast op de goede dag maar buiten het venster.
    expect(await start(anna, g, { p_start: addDays(lopend, 1) })).toEqual({ ok: false, reason: 'invalid_start' });
    expect(await start(anna, g, { p_start: addDays(lopend, -7) })).toEqual({ ok: false, reason: 'invalid_start' });
    expect(await start(anna, g, { p_start: addDays(volgend, 7) })).toEqual({ ok: false, reason: 'invalid_start' });
    expect(await rijen(g)).toEqual([]);

    expect((await start(anna, g, { p_start: lopend, p_weken: 4 })).ok).toBe(true);
    const { actief } = await lees(bram, g);
    expect(actief).toEqual({ starts_on: lopend, ends_on: uitdagingseinde(lopend, 4), regels: null, id: expect.any(String), schrijver: null, schrijver_bestaat: false, schrijver_vertrokken: false, van_mij: false });
    const verstreken = dag === TWEE_DAGEN[0] ? 3 : 5;
    expect(aftellingVan({ huddle_day: dag, tz: ZONE }, actief ?? { starts_on: '', ends_on: '' }, now()))
      .toEqual({ fase: 'loopt', dagen: 28 - verstreken, week: 1, weken: 4 });
  }, TEST_TIMEOUT);

  it('laat hem ook bij de volgende groepsweek beginnen, en de groep ziet dat', async () => {
    const g = await groepMetLid('Uitd-gepland', TWEE_DAGEN[1]);
    const { volgend } = starten(g);
    expect((await start(anna, g, { p_start: volgend, p_weken: 13, p_regels: '  Elke week één ding.\n' })).ok).toBe(true);
    const { actief } = await lees(bram, g);
    expect(actief).toEqual({ starts_on: volgend, ends_on: uitdagingseinde(volgend, 13), regels: 'Elke week één ding.',
      id: expect.any(String), schrijver: expect.stringContaining('uitd-anna'), schrijver_bestaat: true, schrijver_vertrokken: false, van_mij: false });
    expect(aftellingVan({ huddle_day: g.dag, tz: ZONE }, actief ?? { starts_on: '', ends_on: '' }, now())).toEqual({ fase: 'gepland', dagen: 2 });
  }, TEST_TIMEOUT);

  // --- Wie mag het ----------------------------------------------------------------------------

  it('alleen een beheerder start en stopt; een lid en een buitenstaander krijgen not_admin en laten niets achter', async () => {
    const g = await groepMetLid('Uitd-wie');
    for (const wie of [bram, cor]) expect(await start(wie, g)).toEqual({ ok: false, reason: 'not_admin' });
    expect(await rijen(g)).toEqual([]);
    expect(await sporen(g, 'challenge_started')).toEqual([]);

    expect((await start(anna, g)).ok).toBe(true);
    for (const wie of [bram, cor]) expect(await stop(wie, g)).toEqual({ ok: false, reason: 'not_admin' });
    expect((await rijen(g)).length).toBe(1);
  }, TEST_TIMEOUT);

  it('een niet-ingelogde aanroeper komt er helemaal niet in', async () => {
    for (const [f, args] of [
      ['start_groepsuitdaging', { p_group_id: crypto.randomUUID(), p_start: vandaag(), p_weken: 4 }],
      ['stop_groepsuitdaging', { p_group_id: crypto.randomUUID() }],
      ['groepsuitdaging', { p_group_id: crypto.randomUUID() }],
    ] as const) {
      const { error } = await anonDb().rpc(f as never, args as never);
      expect(error?.code, `${f} is aanroepbaar zonder account`).toBe('42501');
    }
  }, TEST_TIMEOUT);

  it('geen enkele client leest of schrijft de tabel zelf, ook de beheerder niet', async () => {
    const g = await groepMetLid('Uitd-tabel');
    expect((await start(anna, g)).ok).toBe(true);
    const tabel = 'group_challenges' as never;
    const rij = { group_id: g.id, starts_on: '2026-01-04', ends_on: '2026-01-31' } as never;
    for (const db of [anna.db, bram.db]) {
      expect((await db.from(tabel).select('*')).error?.code).toBe('42501');
      expect((await db.from(tabel).insert(rij)).error?.code).toBe('42501');
      expect((await db.from(tabel).update({ regels: 'x' } as never).eq('group_id' as never, g.id as never)).error?.code).toBe('42501');
      expect((await db.from(tabel).delete().eq('group_id' as never, g.id as never)).error?.code).toBe('42501');
    }
    expect((await rijen(g)).length).toBe(1);
  }, TEST_TIMEOUT);

  // --- Wat er niet doorheen komt --------------------------------------------------------------

  it('vraagt een bevestiging, een lengte van 4 tot 13 weken en regels van hoogstens 280 tekens', async () => {
    const g = await groepMetLid('Uitd-invoer');
    expect(await start(anna, g, { p_bevestigd: false })).toEqual({ ok: false, reason: 'not_confirmed' });
    for (const n of [3, 14, null]) expect(await start(anna, g, { p_weken: n })).toEqual({ ok: false, reason: 'invalid_length' });
    for (const r of ['a'.repeat(281), 'omge\u202Ekeerd', 'on\u200Bzichtbaar', '\u00A0\u2800', '\u200Fkeert om', '\u061Ckeert om', ' \u200Ekeert om', '\u00A0\u200Fkeert om', '\u2800\u061Ckeert om', `a${'\n'.repeat(11)}b`]) {
      expect(await start(anna, g, { p_regels: r })).toEqual({ ok: false, reason: 'invalid_rules' });
    }
    expect(await start(anna, g, { p_start: null })).toEqual({ ok: false, reason: 'invalid_start' });
    expect(await rijen(g)).toEqual([]);
    // ⚠️ 280 emoji zijn 560 UTF-16-eenheden: de grens telt codepunten, net als het scherm.
    expect((await start(anna, g, { p_regels: '😀'.repeat(280) })).ok).toBe(true);
  }, TEST_TIMEOUT);

  it('laat een richtingsteken midden in de tekst staan, en de tabel weigert er zelf een vooraan', async () => {
    const g = await groepMetLid('Uitd-richting');
    const regels = 'samen \u200F\u0645\u0639\u0627';
    expect((await start(anna, g, { p_regels: regels })).ok).toBe(true);
    expect((await lees(bram, g)).actief?.regels).toBe(regels);
    // ⚠️ Langs de RPC heen, met de beheerkant: de CHECK is de grendel en niet alleen de weigerreden.
    for (const teken of ['\u061C', '\u200E', '\u200F']) {
      const r = await adminDb().from('group_challenges' as never).update({ regels: `${teken}x` } as never).eq('group_id' as never, g.id as never);
      expect(r.error?.message).toContain('group_challenges_regels_geen_richting_vooraan');
    }
  }, TEST_TIMEOUT);

  it('laat er nooit twee tegelijk lopen, ook niet als twee starts elkaar kruisen', async () => {
    const g = await groepMetLid('Uitd-dubbel');
    const { lopend, volgend } = starten(g);
    const uit = await Promise.all([start(anna, g, { p_start: lopend }), start(anna, g, { p_start: volgend })]);
    expect(uit.filter((u) => u.ok === true).length).toBe(1);
    expect(uit.filter((u) => u.reason === 'already_running').length).toBe(1);
    expect((await rijen(g)).length).toBe(1);
  }, TEST_TIMEOUT);

  it('een nieuwe mag niet over een afgelopen uitdaging heen vallen, en daarna wel', async () => {
    const g = await groepMetLid('Uitd-aansluitend');
    const { lopend, volgend } = starten(g);
    await zetAfgelopen(g, addDays(vandaag(), -1));
    expect(await start(anna, g, { p_start: lopend })).toEqual({ ok: false, reason: 'already_running' });
    expect((await start(anna, g, { p_start: volgend })).ok).toBe(true);
  }, TEST_TIMEOUT);

  it('een gearchiveerde groep weigert, en leest leeg', async () => {
    const g = await groepMetLid('Uitd-archief');
    expect((await start(anna, g)).ok).toBe(true);
    expect((await adminDb().from('groups').update({ status: 'archived' } as never).eq('id', g.id)).error).toBeNull();
    expect(await start(anna, g)).toEqual({ ok: false, reason: 'archived' });
    expect(await stop(anna, g)).toEqual({ ok: false, reason: 'archived' });
    // Een buitenstaander leert niet dát de groep gearchiveerd is.
    expect(await start(cor, g)).toEqual({ ok: false, reason: 'not_admin' });
    expect(await stop(cor, g)).toEqual({ ok: false, reason: 'not_admin' });
    expect(await lees(bram, g)).toEqual(LEEG);
  }, TEST_TIMEOUT);

  it('een automatisch gevormde groep heeft er nooit een', async () => {
    const g = await groepMetLid('Uitd-automatisch');
    await zetAfgelopen(g, addDays(vandaag(), -20));
    // ⚠️ Een automatische groep heeft geen klassement; dat gaat eerst uit, anders houdt een andere CHECK dit tegen.
    const om = await adminDb().from('groups').update({ klassement_aan: false, automatisch: true } as never).eq('id', g.id);
    expect(om.error).toBeNull();
    expect(await start(anna, g)).toEqual({ ok: false, reason: 'automatic_group' });
    expect(await start(cor, g)).toEqual({ ok: false, reason: 'not_admin' });
    expect(await lees(bram, g)).toEqual(LEEG);
  }, TEST_TIMEOUT);

  it('een teamgroep heeft er nooit een, ook niet via een organisatiebeheerder', async () => {
    await laatOrganisatieAanmaken(anna);
    const o = await anna.db.rpc('maak_organisatie' as never, { p_naam: 'Uitdaging BV' } as never);
    const org = (o.data as unknown as { organization_id: string }).organization_id;
    try {
      const t = await anna.db.rpc('maak_teamgroep' as never, { p_organization_id: org, p_naam: 'Team Uitdaging' } as never);
      const id = (t.data as unknown as { group_id: string }).group_id;
      registreerGroep(id);
      const team: Groep = { id, code: '', dag: TWEE_DAGEN[0] };
      expect(await start(anna, team)).toEqual({ ok: false, reason: 'team_group' });
      await zetAfgelopen(team, addDays(vandaag(), -20));
      // ⚠️ Een écht teamlid: de maker is er geen, en dan houdt de ledenpoort dit tegen in plaats van de teamtoets.
      const lid = await adminDb().from('group_members').upsert({ group_id: id, user_id: anna.id, role: 'member', status: 'active' } as never);
      expect(lid.error).toBeNull();
      expect(await lees(anna, team)).toEqual(LEEG);
      // Beheerder van de organisatie maar geen lid meer van het team: dezelfde weigering, geen rij.
      expect((await adminDb().from('group_members').delete().eq('group_id', id).eq('user_id', anna.id)).error).toBeNull();
      expect(await start(anna, team)).toEqual({ ok: false, reason: 'team_group' });
      expect((await rijen(team)).length).toBe(1);
      expect(await start(cor, team)).toEqual({ ok: false, reason: 'not_admin' });
    } finally {
      await adminDb().from('groups').delete().eq('organization_id' as never, org as never);
      await adminDb().from('organization_members' as never).delete().eq('organization_id' as never, org as never);
      await adminDb().from('organizations' as never).delete().eq('id' as never, org as never);
    }
  }, TEST_TIMEOUT);

  // --- Het spoor en het stoppen ---------------------------------------------------------------

  it('laat een spoor na zonder de tekst van de regels, en plaatst geen bericht', async () => {
    const g = await groepMetLid('Uitd-spoor');
    const voor = await adminDb().from('chat_messages').select('id').eq('group_id', g.id);
    expect((await start(anna, g, { p_regels: 'GEHEIM-MERK' })).ok).toBe(true);
    expect(await stop(anna, g, false)).toEqual({ ok: false, reason: 'not_confirmed' });
    expect((await stop(anna, g)).ok).toBe(true);
    const spoor = await sporen(g, 'challenge_started');
    expect(spoor.length).toBe(1);
    expect(spoor[0]?.actor_id).toBe(anna.id);
    expect(JSON.stringify(spoor)).not.toContain('GEHEIM-MERK');
    expect((await sporen(g, 'challenge_stopped')).length).toBe(1);
    const na = await adminDb().from('chat_messages').select('id').eq('group_id', g.id);
    expect(na.data?.length).toBe(voor.data?.length);
  }, TEST_TIMEOUT);

  it('gestopt is weg voor de groep, geeft geen uitslag en maakt plaats voor een nieuwe', async () => {
    const g = await groepMetLid('Uitd-stop');
    expect(await stop(anna, g)).toEqual({ ok: false, reason: 'none_running' });
    expect((await start(anna, g)).ok).toBe(true);
    expect((await stop(anna, g)).ok).toBe(true);
    // ⚠️ De rij zelf is weg, en de afspraak dus ook: niet alleen uit beeld.
    expect(await rijen(g)).toEqual([]);
    expect(await lees(bram, g)).toEqual(LEEG);
    expect(await stop(anna, g)).toEqual({ ok: false, reason: 'none_running' });
    expect((await start(anna, g)).ok).toBe(true);
  }, TEST_TIMEOUT);

  it('na de laatste dag is hij niet meer te stoppen: een uitslag is niet te wissen', async () => {
    const g = await groepMetLid('Uitd-testop');
    await zetAfgelopen(g, addDays(vandaag(), -1));
    expect(await stop(anna, g)).toEqual({ ok: false, reason: 'already_ended' });
    expect((await lees(bram, g)).laatste?.stand).toBe('wordt_geteld');
  }, TEST_TIMEOUT);

  // --- De uitslag -----------------------------------------------------------------------------

  /** Eén gekoppeld doel van Bram met een week per opgegeven stand, in de eerste week van de uitdaging. */
  async function weekdoelen(g: Groep, van: IsoDate, standen: readonly string[], gekoppeld: IsoDate = van): Promise<string> {
    const doel = await bram.db.from('goals').insert({ owner_id: bram.id, title: 'UITD doel', target_date: '2028-06-30' }).select('id').single();
    if (doel.error) throw new Error(`doel: ${doel.error.message}`);
    const koppel = await koppelDoel(bram.db, { goal_id: doel.data.id, group_id: g.id });
    if (koppel.error) throw new Error(`koppel: ${koppel.error.message}`);
    // Koppelen gebeurt vandaag en de week ligt in het verleden: de beheerkant zet de koppeldatum terug.
    const terug = await adminDb().from('goal_group_links').update({ linked_at: `${gekoppeld}T12:00:00Z` } as never).eq('goal_id', doel.data.id);
    if (terug.error) throw new Error(`koppeldatum: ${terug.error.message}`);
    const w = await adminDb().from('weekly_goals')
      .insert(standen.map((status) => ({ goal_id: doel.data.id, title: 'UITD week', cycle_start_date: van, status })) as never);
    if (w.error) throw new Error(`weken: ${w.error.message}`);
    return doel.data.id;
  }

  it('geeft tot en met veertien dagen na het einde geen getal, en daarna één groepstotaal van goedgekeurde weken', async () => {
    const g = await groepMetLid('Uitd-uitslag');
    const { id, van } = await zetAfgelopen(g, addDays(vandaag(), -14));
    await weekdoelen(g, van, ['approved', 'approved', 'missed', 'pending']);
    expect((await lees(bram, g)).laatste).toMatchObject({ stand: 'wordt_geteld', weken: null });
    expect((await rijen(g))[0]?.result_weken).toBeNull();

    const schuif = await adminDb().from('group_challenges' as never)
      .update({ starts_on: addDays(van, -1), ends_on: addDays(vandaag(), -15) } as never).eq('id' as never, id as never);
    expect(schuif.error).toBeNull();
    expect((await lees(bram, g)).laatste).toEqual({
      starts_on: addDays(van, -1), ends_on: addDays(vandaag(), -15), stand: 'afgerond', weken: 2,
    });
  }, TEST_TIMEOUT);

  it('legt de uitslag één keer vast: hij daalt niet als een doel later verdwijnt', async () => {
    const g = await groepMetLid('Uitd-vast');
    const { van } = await zetAfgelopen(g, addDays(vandaag(), -20));
    const doelId = await weekdoelen(g, van, ['approved', 'approved', 'approved']);
    const samen = await Promise.all([lees(bram, g), lees(anna, g)]);
    for (const s of samen) expect(s.laatste?.weken).toBe(3);
    expect((await adminDb().from('goals').delete().eq('id', doelId)).error).toBeNull();
    expect((await lees(bram, g)).laatste?.weken).toBe(3);
  }, TEST_TIMEOUT);

  it('noemt nul niet: een lege uitdaging is afgerond zonder getal', async () => {
    const g = await groepMetLid('Uitd-nul');
    const { van } = await zetAfgelopen(g, addDays(vandaag(), -20));
    await weekdoelen(g, van, ['missed']);
    expect((await lees(bram, g)).laatste).toMatchObject({ stand: 'afgerond', weken: null });
    expect((await rijen(g))[0]?.result_weken).toBe(0);
  }, TEST_TIMEOUT);

  it('telt een week alleen als het doel uiterlijk op haar laatste dag aan de groep hing', async () => {
    const g = await groepMetLid('Uitd-laat');
    const { van } = await zetAfgelopen(g, addDays(vandaag(), -20));
    await weekdoelen(g, van, ['approved'], addDays(van, 6));
    await weekdoelen(g, van, ['approved', 'approved'], addDays(van, 7));
    await weekdoelen(g, van, ['approved', 'approved', 'approved', 'approved'], vandaag());
    expect((await lees(anna, g)).laatste?.weken).toBe(1);
  }, TEST_TIMEOUT);

  it('laat de uitslag tot en met 42 dagen na het einde lezen, en daarna niet meer', async () => {
    const g = await groepMetLid('Uitd-venster');
    const { id, van } = await zetAfgelopen(g, addDays(vandaag(), -42));
    expect((await lees(bram, g)).laatste?.stand).toBe('afgerond');
    const schuif = await adminDb().from('group_challenges' as never)
      .update({ starts_on: addDays(van, -1), ends_on: addDays(vandaag(), -43) } as never).eq('id' as never, id as never);
    expect(schuif.error).toBeNull();
    expect(await lees(bram, g)).toEqual(LEEG);
  }, TEST_TIMEOUT);

  it('wist de afspraak ook als de eerste lezer langskomt na de laatste dag, en niet op die dag zelf', async () => {
    const g = await groepMetLid('Uitd-leeswis');
    const { id, van } = await zetAfgelopen(g, vandaag());
    const zet = async (velden: Record<string, unknown>) =>
      expect((await adminDb().from('group_challenges' as never).update(velden as never).eq('id' as never, id as never)).error).toBeNull();
    await zet({ regels: 'Over iemand' });
    expect((await lees(bram, g)).actief?.regels).toBe('Over iemand');
    await zet({ starts_on: addDays(van, -1), ends_on: addDays(vandaag(), -1) });
    await lees(cor, g);
    expect((await rijen(g))[0]?.regels).toBe('Over iemand');
    await lees(bram, g);
    expect((await rijen(g))[0]?.regels).toBeNull();
  }, TEST_TIMEOUT);

  it('de opruiming wist de afspraak na de laatste dag en de rij na 42 dagen, en laat een lopende met rust', async () => {
    const [lopend, klaar, oud] = [await groepMetLid('Uitd-ruim-1'), await groepMetLid('Uitd-ruim-2'), await groepMetLid('Uitd-ruim-3')];
    const zet = async (g: Groep, einde: IsoDate) => {
      const { id } = await zetAfgelopen(g, einde);
      const r = await adminDb().from('group_challenges' as never).update({ regels: 'Over iemand' } as never).eq('id' as never, id as never);
      expect(r.error).toBeNull();
    };
    await zet(lopend, vandaag());
    await zet(klaar, addDays(vandaag(), -42));
    await zet(oud, addDays(vandaag(), -43));
    expect((await anna.db.rpc('ruim_uitdagingen_op' as never)).error?.code).toBe('42501');
    expect((await adminDb().rpc('ruim_uitdagingen_op' as never)).error).toBeNull();
    expect((await rijen(lopend))[0]?.regels).toBe('Over iemand');
    expect((await rijen(klaar)).map((r) => r.regels)).toEqual([null]);
    expect(await rijen(oud)).toEqual([]);
  }, TEST_TIMEOUT);

  // --- Wat de groep leest ---------------------------------------------------------------------

  it('het antwoord heeft een vaste veldenlijst: alleen de schrijver van de afspraak bij naam, geen tussenstand', async () => {
    const g = await groepMetLid('Uitd-velden');
    await zetAfgelopen(g, addDays(starten(g).lopend, -20));
    expect((await start(anna, g, { p_regels: 'Regel' })).ok).toBe(true);
    const s = await lees(bram, g);
    expect(Object.keys(s).sort()).toEqual(['actief', 'laatste']);
    // De schrijver staat er sinds 0398 bij (QS8-948, besluit Quinten 23-12); de uitslag blijft zonder naam.
    // `schrijver_bestaat` sinds 0447 (QS8-1074): een boolean, geen naam; hij scheidt "geen account" van "nog geen naam".
    // `schrijver_vertrokken` sinds 0449 (QS8-1082): ook een boolean; hij scheidt "geen lid meer" van "nog geen naam".
    expect(Object.keys(s.actief ?? {}).sort()).toEqual(['ends_on', 'id', 'regels', 'schrijver', 'schrijver_bestaat', 'schrijver_vertrokken', 'starts_on', 'van_mij']);
    expect(Object.keys(s.laatste ?? {}).sort()).toEqual(['ends_on', 'stand', 'starts_on', 'weken']);
  }, TEST_TIMEOUT);

  it('een niet-lid en een uitgezet lid lezen leeg, en leggen ook geen uitslag vast', async () => {
    const g = await groepMetLid('Uitd-poort');
    await zetAfgelopen(g, addDays(vandaag(), -20));
    expect((await adminDb().from('group_members').update({ status: 'inactive' } as never).eq('group_id', g.id).eq('user_id', bram.id)).error).toBeNull();
    expect(await lees(cor, g)).toEqual(LEEG);
    expect(await lees(bram, g)).toEqual(LEEG);
    expect((await rijen(g))[0]?.result_weken).toBeNull();
    expect((await lees(anna, g)).laatste?.stand).toBe('afgerond');
  }, TEST_TIMEOUT);
});
