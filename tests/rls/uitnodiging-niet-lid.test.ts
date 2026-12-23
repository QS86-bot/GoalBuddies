import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  adminDb,
  anonDb,
  createTestUser,
  koppelDoel,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { laatOrganisatieAanmaken } from './organisatie-toelating';

/**
 * Een niet-lid ziet via de uitnodiging alleen de groepsnaam en het aantal leden — QS8-947, migratie 0371
 * (voorlopig nummer; wacht op het besluit van Quinten, optie b).
 *
 * ⚠️⚠️ **De belofte is niet "`detailed` is false" maar: wie geen actief lid van díe groep is, leest in het héle
 *    antwoord geen weergavenaam en geen doeltitel van een lid.** Daarom zoekt de toets de echte namen en titels
 *    in `JSON.stringify` van het antwoord en niet alleen in `members`.
 *
 * ⚠️ **Wie het toetst is een echte JWT** (PostgREST) voor vier rollen — een lid, een ingelogd niet-lid, een
 *    genodigde die al een uitnodiging in handen heeft (een tweede niet-lid dat de code kent) en anon — in drie
 *    groepen: beschermd, open en een teamgroep. Een lid ziet wat hij vandaag ziet.
 *
 * IJKING — met de hand te draaien: zet in de functie `lid := ingelogd and public.mag_groep_lezen(g.id)` terug naar
 * `lid := ingelogd` (of haal de `if not (lid or teamlid)`-tak weg) en deze toets wordt rood op niet-lid, genodigde en anon.
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 120_000;
const DOELTITEL = 'Stoppen met drinken, geheim doel';
const EIGENAARNAAM = 'Olivia Onthulbaar';

const SLEUTELS = [
  'detailed',
  'group_id',
  'group_name',
  'huddle_day',
  'icon',
  'klassement_aan',
  'member_count',
  'members',
  // Batch M: QS8-925 (0370) zet deze boolean over de groep op de kaart. Een niet-lid is wie de uitnodiging opent, dus
  // daar hoort de uitleg; een teamgroep heeft hem nooit (CHECK groups_ruim_standaard_alleen_bekenden).
  'ruim_standaard',
  'teamgroep',
  'zichtbaarheid',
].sort();

type Kaart = Record<string, unknown>;
interface Groep {
  naam: string;
  code: string;
  teamgroep: boolean;
}

describe.skipIf(!rlsTestsConfigured)('een niet-lid ziet via de uitnodiging alleen naam en aantal', () => {
  let eigenaar: TestUser;
  let nietLid: TestUser;
  let genodigde: TestUser;
  let orglid: TestUser;
  const groepen: Record<'beschermd' | 'open' | 'team', Groep> = {} as never;
  const organisaties: string[] = [];
  const groepIds: string[] = [];

  async function rpc(wie: TestUser, naam: string, args: Record<string, unknown>) {
    const r = await wie.db.rpc(naam as never, args as never);
    if (r.error) throw new Error(`${naam}: ${r.error.message}`);
    return r.data as unknown as Record<string, unknown> | null;
  }

  async function kaart(wie: TestUser | null, code: string): Promise<Kaart> {
    const db = wie === null ? anonDb() : wie.db;
    const { data, error } = await db.rpc('invite_preview', { code });
    if (error) throw new Error(`invite_preview: ${error.message}`);
    expect(data, 'geen kaart voor een geldige code').not.toBeNull();
    return data as unknown as Kaart;
  }

  async function koppelNieuwDoel(wie: TestUser, groepId: string): Promise<void> {
    const doel = await wie.db
      .from('goals')
      .insert({
        owner_id: wie.id,
        title: DOELTITEL,
        target_date: new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10),
      } as never)
      .select('id')
      .single();
    expect(doel.error, doel.error?.message).toBeNull();
    const k = await koppelDoel(wie.db, {
      goal_id: (doel.data as { id: string }).id,
      group_id: groepId,
    });
    expect(k.error, k.error?.message).toBeNull();
  }

  async function codeVan(id: string): Promise<string> {
    const rij = await adminDb().from('groups').select('invite_code').eq('id', id).single();
    return (rij.data as { invite_code: string } | null)?.invite_code ?? '';
  }

  beforeAll(async () => {
    [eigenaar, nietLid, genodigde, orglid] = await Promise.all([
      createTestUser('niet-lid-eigenaar'),
      createTestUser('niet-lid-vreemde'),
      createTestUser('niet-lid-genodigde'),
      createTestUser('niet-lid-orglid'),
    ]);
    const hernoem = await adminDb()
      .from('profiles')
      .update({ display_name: EIGENAARNAAM } as never)
      .eq('id', eigenaar.id);
    expect(hernoem.error, hernoem.error?.message).toBeNull();

    for (const zicht of ['beschermd', 'open'] as const) {
      const g = await rpc(eigenaar, 'create_group', {
        group_name: `Groep ${zicht}`,
        huddle_day: 1,
        zichtbaarheid: zicht,
      });
      const groep = g?.group as { id: string; invite_code: string };
      groepIds.push(groep.id);
      registreerGroep(groep.id);
      await koppelNieuwDoel(eigenaar, groep.id);
      groepen[zicht] = { naam: `Groep ${zicht}`, code: groep.invite_code, teamgroep: false };
    }

    await laatOrganisatieAanmaken(eigenaar);
    const org = (await rpc(eigenaar, 'maak_organisatie', { p_naam: 'Niet-lid BV' }))?.organization_id as string;
    organisaties.push(org);
    const orgcode = (await rpc(eigenaar, 'organisatie_uitnodigcode', { p_organization_id: org }))?.code as string;
    expect((await rpc(orglid, 'word_organisatielid', { p_code: orgcode }))?.ok).toBe(true);
    const team = (await rpc(eigenaar, 'maak_teamgroep', { p_organization_id: org, p_naam: 'Groep team' }))
      ?.group_id as string;
    groepIds.push(team);
    registreerGroep(team);
    groepen.team = { naam: 'Groep team', code: await codeVan(team), teamgroep: true };
    expect(groepen.team.code, 'een teamgroep zonder code toetst niets').toBeTruthy();
    // Een lid met de naam erin, anders is `member_count` nul en toetst de teamgroep niets.
    expect((await rpc(eigenaar, 'join_group_with_code', { code: groepen.team.code }))?.ok).toBe(true);
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    const admin = adminDb();
    if (groepIds.length > 0) {
      await admin.from('group_members').delete().in('group_id', groepIds);
      await admin.from('groups').delete().in('id', groepIds);
    }
    if (organisaties.length > 0) {
      await admin
        .from('organization_members' as never)
        .delete()
        .in('organization_id' as never, organisaties as never);
      await admin
        .from('organizations' as never)
        .delete()
        .in('id' as never, organisaties as never);
    }
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  function kaal(uit: Kaart) {
    const tekst = JSON.stringify(uit);
    return {
      sleutels: Object.keys(uit).sort(),
      detailed: uit.detailed,
      leden: Array.isArray(uit.members) ? uit.members.length : 'geen array',
      naam: uit.group_name,
      aantal_positief: typeof uit.member_count === 'number' && uit.member_count > 0,
      teamgroep: uit.teamgroep,
      geen_weergavenaam: !tekst.includes(EIGENAARNAAM) && !tekst.includes('Olivia'),
      geen_doeltitel: !tekst.includes(DOELTITEL),
    };
  }

  const KAAL_UIT = (groep: Groep) => ({
    sleutels: SLEUTELS,
    detailed: false,
    leden: 0,
    naam: groep.naam,
    aantal_positief: true,
    teamgroep: false,
    geen_weergavenaam: true,
    geen_doeltitel: true,
  });

  for (const soort of ['beschermd', 'open', 'team'] as const) {
    it(
      `${soort}: een niet-lid, een genodigde en anon krijgen alleen naam en aantal; een lid ziet wat hij vandaag ziet`,
      async () => {
        const groep = groepen[soort];
        const gelezen = {
          nietLid: kaal(await kaart(nietLid, groep.code)),
          genodigde: kaal(await kaart(genodigde, groep.code)),
          anon: kaal(await kaart(null, groep.code)),
        };
        // Een actief organisatielid buiten de groep: kaal bij een gewone groep, de volle kaart bij een teamgroep
        // (besluit Quinten 22-12-2026, d2 b, zoals QS8-807).
        const org = await kaart(orglid, groep.code);
        if (groep.teamgroep) {
          expect(org.detailed).toBe(true);
          expect(org.teamgroep).toBe(true);
          expect(JSON.stringify(org)).toContain(EIGENAARNAAM);
        } else {
          expect(kaal(org)).toEqual(KAAL_UIT(groep));
        }
        const verwacht = {
          nietLid: KAAL_UIT(groep),
          genodigde: KAAL_UIT(groep),
          anon: KAAL_UIT(groep),
        };
        expect(gelezen).toEqual(verwacht);

        // Het lid: de eigenaar leest zijn eigen naam en zijn doel (alleen in de gewone groepen heeft hij er een).
        const lid = await kaart(eigenaar, groep.code);
        expect(lid.detailed).toBe(true);
        expect(JSON.stringify(lid)).toContain(EIGENAARNAAM);
        if (!groep.teamgroep) expect(JSON.stringify(lid)).toContain(DOELTITEL);
      },
      TEST_TIMEOUT,
    );
  }
});
