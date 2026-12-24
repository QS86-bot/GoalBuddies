import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { adminDb, createTestUser, koppelDoel, registreerGroep, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql, psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * "Nog niets ingediend" is alleen te lezen van wie daar ja op zei — QS8-969, migratie 0420.
 *
 * ⚠️ **De belofte is er een over één API-verzoek**, dus elke toets leest met het JWT van een groepsgenoot uit de tabel
 *    zelf. Een weigering staat steeds naast een rij die hij wél ziet (`approved`): een kijker die niets ziet, is anders
 *    net zo groen.
 *
 * ⚠️ De groepstoestemming zelf (intrekken, blokkade, vervallen) is van `groepstoestemming.test.ts`; hier staat dat déze
 *    policy er echt naar luistert.
 */
const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 60_000;
const STATUSSEN = ['todo', 'pending', 'approved', 'missed', 'carried', 'cancelled', 'excused'] as const;
const TEGENSLAG = ['cancelled', 'carried', 'excused', 'missed'];

const los = (wie: TestUser) => wie.db as SupabaseClient;

async function groepMet(wie: TestUser, naam: string, leden: readonly TestUser[], zichtbaarheid: string): Promise<string> {
  const r = await los(wie).rpc('create_group', { group_name: naam, zichtbaarheid });
  const d = r.data as { ok?: boolean; group?: { id: string; invite_code: string } };
  if (d?.ok !== true || !d.group) throw new Error(`groep ${naam}: ${JSON.stringify(r)}`);
  registreerGroep(d.group.id);
  for (const lid of leden) {
    const mee = await los(lid).rpc('join_group_with_code', { code: d.group.invite_code });
    expect((mee.data as { ok?: boolean }).ok, JSON.stringify(mee)).toBe(true);
  }
  return d.group.id;
}

async function antwoord(wie: TestUser, groep: string, wat: 'ja' | 'nee'): Promise<void> {
  const { data, error } = await los(wie).rpc('zet_groepstoestemming', {
    p_group_id: groep,
    p_antwoord: wat,
    p_tekstversie: 1,
  });
  const uit = data as { ok?: boolean; reason?: string } | null;
  if (error || (uit?.ok !== true && uit?.reason !== 'unchanged')) throw new Error(JSON.stringify({ data, error }));
}

async function statussen(kijker: TestUser, doel: string): Promise<string[]> {
  const { data, error } = await kijker.db.from('weekly_goals').select('status').eq('goal_id', doel);
  if (error) throw new Error(error.message);
  return data.map((r) => r.status).sort();
}

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal('select 1', 'open-week-alleen-met-ja'))(
  'een openstaande week alleen met een ja (QS8-969)',
  () => {
    let anna: TestUser; // kijkt
    let bram: TestUser; // het lid waar het over gaat
    let open: string;
    let open2: string;
    let dicht: string;
    let doel: string;
    let week: Record<(typeof STATUSSEN)[number], string>;

    /** Hangt Brams doel aan precies deze groepen. */
    const koppelAan = async (...groepen: string[]) => {
      psql(`delete from goal_group_links where goal_id = '${doel}'`);
      const { error } = await koppelDoel(adminDb(), groepen.map((g) => ({ goal_id: doel, group_id: g })));
      if (error) throw new Error(error.message);
    };

    beforeAll(async () => {
      [anna, bram] = await Promise.all([createTestUser('week-anna'), createTestUser('week-bram')]);
      open = await groepMet(anna, 'Open week', [bram], 'open');
      open2 = await groepMet(anna, 'Open week twee', [bram], 'open');
      dicht = await groepMet(anna, 'Beschermde week', [bram], 'beschermd');
      doel = psql(
        `insert into goals (owner_id, title, target_date) values ('${bram.id}', 'Weekproef', current_date + 90) returning id`,
      ).trim();
      week = Object.fromEntries(
        STATUSSEN.map((s, i) => [
          s,
          psql(
            `insert into weekly_goals (goal_id, title, cycle_start_date, status) values ('${doel}', '${s}', '2026-0${i + 1}-05', '${s}') returning id`,
          ).trim(),
        ]),
      ) as typeof week;
    }, SETUP_TIMEOUT);

    beforeEach(async () => {
      for (const g of [open, open2, dicht]) await antwoord(bram, g, 'nee');
    }, SETUP_TIMEOUT);

    afterAll(removeTestUsers, SETUP_TIMEOUT);

    it('een open groep ziet zonder ja alles van A41, behalve de openstaande week', async () => {
      await koppelAan(open);
      expect(await statussen(anna, doel)).toEqual(['approved', 'pending', ...TEGENSLAG].sort());
    }, TEST_TIMEOUT);

    it('een lid dat nooit antwoordde telt als geen ja', async () => {
      await koppelAan(open);
      psql(`delete from groep_toestemming where user_id = '${bram.id}' and group_id = '${open}'`);
      expect(await statussen(anna, doel)).not.toContain('todo');
      expect(await statussen(anna, doel)).toContain('approved');
    }, TEST_TIMEOUT);

    it('met een ja in die open groep ziet ze hem wel, en na intrekken niet meer', async () => {
      await koppelAan(open);
      await antwoord(bram, open, 'ja');
      expect(await statussen(anna, doel)).toEqual([...STATUSSEN].sort());
      await antwoord(bram, open, 'nee');
      expect(await statussen(anna, doel)).not.toContain('todo');
    }, TEST_TIMEOUT);

    it('een ja in de ene groep opent niets via een andere', async () => {
      await antwoord(bram, open2, 'ja');
      await koppelAan(open);
      expect(await statussen(anna, doel)).not.toContain('todo');
      // Ja in een beschermde groep, doel ook in een open groep zonder ja: nog steeds niets.
      await antwoord(bram, open2, 'nee');
      await antwoord(bram, dicht, 'ja');
      await koppelAan(open, dicht);
      expect(await statussen(anna, doel)).not.toContain('todo');
    }, TEST_TIMEOUT);

    it('een beschermde groep ziet hem nooit, ook niet met een ja', async () => {
      await koppelAan(dicht);
      // Alleen `pending`: de weken hier liggen in het verleden, en sinds 0434 (QS8-1041) ziet een groepsgenoot in een
      // beschermde groep een oudere `approved` niet meer. Wat wacht, ziet hij wel: dat is de rij die hij wél ziet.
      expect(await statussen(anna, doel)).toEqual(['pending']);
      await antwoord(bram, dicht, 'ja');
      expect(await statussen(anna, doel)).toEqual(['pending']);
    }, TEST_TIMEOUT);

    it.each([
      ['van een organisatie', 'organization_id = gen_random_uuid(), klassement_aan = false'],
      ['automatisch gevormd', 'automatisch = true, klassement_aan = false'],
      ['ooit vindbaar', 'ooit_vindbaar = true'],
      ['gearchiveerd', "status = 'archived'"],
    ])('nooit in een groep die %s is, ook niet met een ja dat bleef staan', async (_naam, zet) => {
      await koppelAan(open);
      await antwoord(bram, open, 'ja');
      // Buiten de triggers en CHECK's om, want die verbieden de toestand al. Rolt terug.
      const lees = (vooraf: string) =>
        psqlMetInvoer(`
          begin;
          set local session_replication_role = replica;
          do $d$ declare c text; begin
            for c in select conname from pg_constraint where conrelid = 'public.groups'::regclass and contype = 'c' loop
              execute format('alter table public.groups drop constraint %I', c);
            end loop;
          end $d$;
          ${vooraf}
          select set_config('request.jwt.claims', json_build_object('sub', '${anna.id}')::text, true);
          set local role authenticated;
          select 'S:' || status from weekly_goals where goal_id = '${doel}';
          rollback;
        `);
      expect(lees('')).toContain('S:todo');
      expect(lees(`update groups set ${zet} where id = '${open}';`)).not.toContain('S:todo');
    }, TEST_TIMEOUT);

    it('de eigenaar ziet al zijn weken, ook zonder ja', async () => {
      await koppelAan(open);
      expect(await statussen(bram, doel)).toEqual([...STATUSSEN].sort());
    }, TEST_TIMEOUT);

    /**
     * ⚠️ **De helper heeft een client-grant en mag niet verklappen wie geen ja gaf.** Een lid zonder ja geeft hetzelfde
     *    antwoord als een week die niet openstaat en als een week die niet bestaat.
     */
    it('de helper onderscheidt "geen ja" niet van "geen openstaande week"', async () => {
      await koppelAan(open);
      const vraag = async (id: string) => (await los(anna).rpc('mag_open_week_zien', { p_weekly_goal_id: id })).data;
      expect(await vraag(week.todo)).toBe(false);
      await antwoord(bram, open, 'ja');
      expect(await vraag(week.todo)).toBe(true);
      expect(await vraag(week.approved)).toBe(false);
      expect(await vraag(week.missed)).toBe(false);
      expect(await vraag('00000000-0000-4000-8000-000000000000')).toBe(false);
    }, TEST_TIMEOUT);

    describe('het moment van indienen', () => {
      let voltooiing: string;

      beforeAll(async () => {
        await koppelAan(dicht);
        const w = await bram.db
          .from('weekly_goals')
          .insert({ goal_id: doel, title: 'Ingediend', cycle_start_date: '2026-09-07' })
          .select('id')
          .single();
        if (w.error) throw new Error(w.error.message);
        const c = await bram.db
          .from('completions')
          .insert({ weekly_goal_id: w.data.id, user_id: bram.id, achieved_level: 'floor', note: 'klaar', cycle_start_date: '2026-09-07' })
          .select('id')
          .single();
        if (c.error) throw new Error(c.error.message);
        voltooiing = c.data.id;
      }, SETUP_TIMEOUT);

      it('een groepsgenoot leest de voltooiing en de drempel, maar niet wanneer', async () => {
        const rij = await anna.db.from('completions').select('id, achieved_level').eq('id', voltooiing);
        expect(rij.data).toEqual([{ id: voltooiing, achieved_level: 'floor' }]);
        const drempel = await anna.db.from('completion_approval_rules').select('approvals_required').eq('completion_id', voltooiing);
        expect(drempel.data).toHaveLength(1);

        const moment = await anna.db.from('completions').select('submitted_at').eq('id', voltooiing);
        expect(moment.error?.code).toBe('42501');
        const viaFilter = await anna.db.from('completions').select('id').gte('submitted_at', '2020-01-01');
        expect(viaFilter.error?.code).toBe('42501');
        const viaRegel = await anna.db.from('completion_approval_rules').select('created_at').eq('completion_id', voltooiing);
        expect(viaRegel.error?.code).toBe('42501');
      }, TEST_TIMEOUT);

      it('het doel zelf verklapt het moment niet, ook niet van een gemiste week', async () => {
        // ⚠️ Sinds 0422 (QS8-1019, batch ronde 2) leest een groepsgenoot `updated_at` helemaal niet meer, en staat hij
        //    niet meer in `goal_dashboard`. Dat is strenger dan wat hier eerst stond; de stempel zelf meten we daarom als
        //    `postgres`, zodat de trigger van 0420 nog steeds onder test staat.
        const dicht = await anna.db.from('goals').select('updated_at').eq('id', doel);
        expect(dicht.error?.code).toBe('42501');
        const stempels = async () => psql(`select updated_at from goals where id = '${doel}'`);
        const voor = await stempels();
        const w = await bram.db
          .from('weekly_goals')
          .insert({ goal_id: doel, title: 'Nog een week', cycle_start_date: '2026-10-05' })
          .select('id')
          .single();
        if (w.error) throw new Error(w.error.message);
        const c = await bram.db
          .from('completions')
          .insert({ weekly_goal_id: w.data.id, user_id: bram.id, achieved_level: 'floor', note: 'ook klaar', cycle_start_date: '2026-10-05' });
        expect(c.error).toBeNull();
        expect(await stempels()).toEqual(voor);

        for (const s of ['missed', 'excused']) psql(`update weekly_goals set status = '${s}' where id = '${w.data.id}'`);
        expect(await stempels()).toEqual(voor);

        // De stempel leeft nog: een wijziging van het doel zelf telt wel.
        const naam = await bram.db.from('goals').update({ title: 'Weekproef twee' }).eq('id', doel);
        expect(naam.error).toBeNull();
        expect(await stempels()).not.toEqual(voor);
      }, TEST_TIMEOUT);

      it('de wachtrij geeft de beoordelaar de week en niet het moment, en hij kan nog goedkeuren', async () => {
        const { data, error } = await los(anna).rpc('openstaande_beoordelingen', { p_limit: 50 });
        expect(error).toBeNull();
        const rij = (data as { completion_id: string; submitted_at: string; note: string; group_id: string }[]).find(
          (r) => r.completion_id === voltooiing,
        );
        expect(Date.parse(rij?.submitted_at ?? '')).toBe(Date.parse('2026-09-07T00:00:00Z'));
        expect(rij?.note).toBe('klaar');
        const ok = await anna.db
          .from('completion_approvals')
          .insert({ completion_id: voltooiing, group_id: dicht, approver_id: anna.id, subject_id: anna.id, status: 'approved' });
        expect(ok.error).toBeNull();
        expect(psql(`select status from weekly_goals w join completions c on c.weekly_goal_id = w.id where c.id = '${voltooiing}'`)).toBe('approved');
      }, TEST_TIMEOUT);
    });
  },
);
