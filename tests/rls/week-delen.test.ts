import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { userCycle } from '../../src/shared/time';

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
import { proefId } from './proefid';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Zelf een notitie of bewijsfoto van één week met één groep delen — 0423, QS8-962.
 *
 * De belofte: **zonder jouw schakelaar leest een groepsgenoot niets, ook niet met één verzoek aan de lijst of aan de
 * opslag; met jouw schakelaar precies dat ene ding.** Elke toets hieronder leest daarom alle drie de wegen: de lijst, de
 * opslagpolicy en de eigen stand.
 *
 * ⚠️ De beginstand voor elke toets is "gedeeld en zichtbaar". Een toets die alleen "nul rijen" ziet, blijft groen op een
 *    functie die niemand iets geeft.
 *
 * IJKING, met de hand, 23-12-2026: 23 grendels van 0423 één voor één gebroken op de lokale stack, en alle 23 werden rood op
 * de toets die ze noemt. Onder meer de soort-toets (notitie en foto door elkaar), `approved`, de 7 dagen, het aansluitmoment,
 * `groep_deelleden()`, `lid_deelt_met_groep()`, de eigenaarstoets, de foreign key op de koppeling, de trigger, de
 * select-policy, de schrijfgrants en de storage-tak. Niet getoetst: `for share`, want daar zijn twee sessies voor nodig.
 */
const SETUP_TIMEOUT = 240_000;
const NOTITIE = 'langs het kanaal, met regen';
const FOTO_EN_NOTITIE = { lijst: [NOTITIE, 'pad'], foto: true };
const NIETS = { lijst: [], foto: false };

type Uitkomst = { ok?: boolean; reason?: string };
type Rij = { weekly_goal_id: string; note: string | null; attachment_url: string | null };

const rpc = (wie: TestUser, naam: string, args: Record<string, unknown>) => (wie.db as SupabaseClient).rpc(naam, args);

async function gelukt(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<unknown> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

describe.runIf(rlsTestsConfigured && stackBeschikbaarOfFaal("select count(*) from pg_class where oid = to_regclass('public.week_delingen')", import.meta.url))(
  'een notitie of foto delen (0423, QS8-962)',
  () => {
    let alice: TestUser; // eigenaar
    let bob: TestUser; // groepsgenoot en beoordelaar
    let carol: TestUser; // geen lid
    let groep: { id: string; invite_code: string };
    let tweede: { id: string; invite_code: string };
    let doel: string;
    let week: string;
    let voltooiing: string;
    let pad: string;

    async function nieuweGroep(naam: string) {
      const d = (await gelukt(rpc(alice, 'create_group', { group_name: naam }))) as {
        group: { id: string; invite_code: string };
      };
      registreerGroep(d.group.id);
      await gelukt(rpc(bob, 'join_group_with_code', { code: d.group.invite_code }));
      await antwoord('ja', d.group.id);
      return d.group;
    }

    const antwoord = (wat: 'ja' | 'nee', bij = groep.id) =>
      gelukt(rpc(alice, 'zet_groepstoestemming', { p_group_id: bij, p_antwoord: wat, p_tekstversie: 1 }));

    const zet = async (notitie: boolean | null, foto: boolean | null, bij = groep.id, wie = alice): Promise<Uitkomst> =>
      (await gelukt(
        rpc(wie, 'zet_weekdeling', { p_weekly_goal_id: week, p_group_id: bij, p_notitie: notitie, p_foto: foto }),
      )) as Uitkomst;

    const lijst = async (wie: TestUser, bij = groep.id): Promise<Rij[]> =>
      (await gelukt(rpc(wie, 'gedeeld_in_groep', { p_group_id: bij }))) as Rij[];

    /** Laat de opslagpolicy deze gebruiker het bestand lezen? */
    function leestFoto(wie: TestUser): boolean {
      const claims = JSON.stringify({ sub: wie.id, role: 'authenticated' });
      return psql(
        `begin;
         select set_config('request.jwt.claims', '${claims}', true);
         set local role authenticated;
         select 'aantal=' || count(*) from storage.objects where bucket_id = 'bewijsfotos' and name = '${pad}';
         rollback;`,
      ).includes('aantal=1');
    }

    /** Alle wegen in één keer: wat de lijst geeft en wat de opslag geeft. */
    async function ziet(wie: TestUser, bij = groep.id) {
      const rijen = await lijst(wie, bij);
      return {
        lijst: rijen.flatMap((r) => [r.note, r.attachment_url === null ? null : 'pad']),
        foto: leestFoto(wie),
      };
    }

    const status = (s: string) => psql(`update weekly_goals set status = '${s}' where id = '${week}'`);

    beforeAll(async () => {
      [alice, bob, carol] = await Promise.all(
        ['delen-alice', 'delen-bob', 'delen-carol'].map((n) => createTestUser(n)),
      ) as [TestUser, TestUser, TestUser];
      groep = await nieuweGroep('Delen een');
      tweede = await nieuweGroep('Delen twee');

      const cyclus = userCycle({ weekStartDay: 1, tz: 'Europe/Amsterdam' }, new Date());
      const d = await alice.db
        .from('goals')
        .insert({ owner_id: alice.id, title: 'Deeldoel', target_date: cyclus.endDate })
        .select('id')
        .single();
      doel = d.data!.id;
      for (const g of [groep, tweede]) {
        const k = await koppelDoel(alice.db, { goal_id: doel, group_id: g.id });
        if (k.error) throw new Error(k.error.message);
      }
      const w = await alice.db
        .from('weekly_goals')
        .insert({ goal_id: doel, title: 'Deelweek', cycle_start_date: cyclus.startDate })
        .select('id')
        .single();
      week = w.data!.id;
      pad = `${week}/${alice.id}/bewijs.jpg`;
      const c = await alice.db
        .from('completions')
        .insert({
          weekly_goal_id: week,
          user_id: alice.id,
          achieved_level: 'ceiling',
          note: NOTITIE,
          attachment_url: pad,
          cycle_start_date: cyclus.startDate,
        })
        .select('id')
        .single();
      voltooiing = c.data!.id;
      psql(`insert into storage.objects (bucket_id, name) values ('bewijsfotos', '${pad}')`);
      status('approved');
    }, SETUP_TIMEOUT);

    beforeEach(async () => {
      psql(`delete from week_delingen where completion_id = '${voltooiing}'`);
      expect(await zet(true, true)).toEqual({ ok: true });
    });

    afterAll(async () => {
      psql(`delete from storage.objects where name = '${pad}'`);
      await adminDb().from('goals').delete().eq('id', doel);
      await removeTestUsers();
    }, SETUP_TIMEOUT);

    describe('wat er opengaat', () => {
      it('ziet de groepsgenoot de notitie en de foto, een niet-lid en een uitgelogde niets', async () => {
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
        expect(await ziet(carol)).toEqual(NIETS);
        const anon = await (anonDb() as SupabaseClient).rpc('gedeeld_in_groep', { p_group_id: groep.id });
        expect(anon.error?.code).toBe('42501');
      });

      it('ziet niemand iets zolang er niets aanstaat', async () => {
        expect(await zet(false, false)).toEqual({ ok: true });
        expect(await ziet(bob)).toEqual(NIETS);
      });

      it('opent een gedeelde notitie de foto niet', async () => {
        await zet(true, false);
        expect(await ziet(bob)).toEqual({ lijst: [NOTITIE, null], foto: false });
      });

      it('opent een gedeelde foto de notitie niet', async () => {
        await zet(false, true);
        expect(await ziet(bob)).toEqual({ lijst: [null, 'pad'], foto: true });
      });

      it('geeft de andere groep van hetzelfde doel niets', async () => {
        expect(await lijst(bob, tweede.id)).toEqual([]);
        // Bob zit in allebei. Staat alleen de tweede aan, dan is de eerste leeg.
        await zet(false, false);
        await zet(true, false, tweede.id);
        expect(await lijst(bob)).toEqual([]);
        expect(await lijst(bob, tweede.id)).toHaveLength(1);
      });

      it('leest een groepsgenoot de deelkeuzes zelf niet, en schrijft niemand ze rechtstreeks', async () => {
        const tabel = (wie: TestUser) => (wie.db as SupabaseClient).from('week_delingen');
        expect((await tabel(alice).select('*')).data).toHaveLength(2);
        expect((await tabel(bob).select('*')).data).toEqual([]);
        const rij = { completion_id: voltooiing, group_id: tweede.id, soort: 'foto', user_id: alice.id, goal_id: doel };
        expect((await tabel(alice).insert(rij)).error?.code).toBe('42501');
        expect((await tabel(alice).update({ soort: 'foto' }).eq('group_id', groep.id)).error?.code).toBe('42501');
        expect((await tabel(alice).delete().eq('group_id', groep.id)).error?.code).toBe('42501');
      });

      it.each(['zichtbare_delingen', 'foto_gedeeld_met_mij'])('is de helper %s niet aan te roepen', async (naam) => {
        const arg = naam === 'zichtbare_delingen' ? { p_group_id: groep.id } : { p_completion_id: voltooiing };
        expect((await rpc(bob, naam, arg)).error?.code).toBe('42501');
      });
    });

    describe('de toestemming', () => {
      it('sluit een nee alles, en maakt een nieuw ja het oude weer zichtbaar', async () => {
        await antwoord('nee');
        expect(await ziet(bob)).toEqual(NIETS);
        await antwoord('ja');
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
      });

      it('weigert zonder ja het aanzetten, en laat intrekken altijd door', async () => {
        await zet(true, false);
        await antwoord('nee');
        expect(await zet(true, true)).toEqual({ ok: false, reason: 'not_allowed' });
        expect(await zet(false, false)).toEqual({ ok: true });
        await antwoord('ja');
        expect(await ziet(bob)).toEqual(NIETS);
      });

      it('sluit een blokkade de lijst en de foto', async () => {
        psql(`insert into user_blocks (blocker_id, blocked_id) values ('${alice.id}', '${bob.id}')`);
        expect(await ziet(bob)).toEqual(NIETS);
        psql(`delete from user_blocks where blocker_id = '${alice.id}'`);
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
      });

      it('deelt niets met een groep die ooit vindbaar was', async () => {
        // In één teruggedraaide transactie: de trigger houdt `ooit_vindbaar` vast en moet er even af (QS8-481).
        const uit = psql(
          `begin;
           alter table groups disable trigger user;
           update groups set ooit_vindbaar = true, ruim_standaard = false, klassement_aan = false where id = '${groep.id}';
           select set_config('request.jwt.claims', '${JSON.stringify({ sub: bob.id, role: 'authenticated' })}', true);
           set local role authenticated;
           select 'lijst=' || count(*) from gedeeld_in_groep('${groep.id}');
           select 'foto=' || count(*) from storage.objects where name = '${pad}';
           rollback;`,
        );
        expect(uit).toContain('lijst=0');
        expect(uit).toContain('foto=0');
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
      });

      it('deelt niets met een teamgroep, ook niet met een geplante rij', async () => {
        await laatOrganisatieAanmaken(alice);
        const org = (await gelukt(rpc(alice, 'maak_organisatie', { p_naam: 'Delen BV' }))) as Record<string, unknown>;
        const orgId = JSON.stringify(org).match(/[0-9a-f-]{36}/)![0];
        const t = await gelukt(rpc(alice, 'maak_teamgroep', { p_organization_id: orgId, p_naam: 'Team' }));
        const team = JSON.stringify(t).match(/[0-9a-f-]{36}/)![0];
        registreerGroep(team);
        psql(`insert into group_members (group_id, user_id) values ('${team}', '${alice.id}') on conflict do nothing;
              insert into groep_toestemming (user_id, group_id, antwoord, tekstversie) values ('${alice.id}', '${team}', 'ja', 1);
              insert into goal_group_links (goal_id, group_id) values ('${doel}', '${team}');`);
        expect(await zet(true, true, team)).toEqual({ ok: false, reason: 'not_allowed' });
        psql(`insert into week_delingen (completion_id, group_id, soort, user_id, goal_id, zichtbaar_vanaf)
              values ('${voltooiing}', '${team}', 'notitie', '${alice.id}', '${doel}', now())`);
        expect(await lijst(alice, team)).toEqual([]);
        psql(`delete from goal_group_links where group_id = '${team}'`);
      });
    });

    describe('de week', () => {
      it.each(['pending', 'missed'])('geeft de lijst niets zolang de week op %s staat', async (stand) => {
        status(stand);
        expect(await lijst(bob)).toEqual([]);
        // Bij `pending` leest bob de foto als beoordelaar (0419); daarna via niets meer.
        expect(leestFoto(bob)).toBe(stand === 'pending');
        status('approved');
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
      });

      it('begint de termijn bij de goedkeuring en niet bij het delen', async () => {
        psql(`delete from week_delingen where completion_id = '${voltooiing}'`);
        status('pending');
        await zet(true, false);
        expect(psql(`select zichtbaar_vanaf is null from week_delingen where completion_id = '${voltooiing}'`)).toBe('t');
        status('approved');
        expect(await ziet(bob)).toEqual({ lijst: [NOTITIE, null], foto: false });
      });

      it('sluit na zeven dagen ook de database, en begint opnieuw als de eigenaar het weer aanzet', async () => {
        const verouder = (dagen: string) =>
          psql(`update week_delingen set zichtbaar_vanaf = now() - interval '${dagen}' where completion_id = '${voltooiing}'`);
        psql(`update group_members set joined_at = now() - interval '30 days' where user_id = '${bob.id}'`);
        verouder('6 days 23 hours');
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
        verouder('7 days 1 minute');
        expect(await ziet(bob)).toEqual(NIETS);
        const stand = (await gelukt(rpc(alice, 'mijn_weekdelingen', { p_weekly_goal_id: week }))) as {
          group_id: string;
          deelt_foto: boolean;
        }[];
        expect(stand.find((s) => s.group_id === groep.id)?.deelt_foto).toBe(false);
        await zet(false, true);
        expect(await ziet(bob)).toEqual({ lijst: [null, 'pad'], foto: true });
      });

      it('begint er geen nieuwe termijn als een goedkeuring wordt ingetrokken en opnieuw gegeven', async () => {
        psql(`update week_delingen set zichtbaar_vanaf = now() - interval '8 days' where completion_id = '${voltooiing}'`);
        status('pending');
        status('approved');
        expect(await ziet(bob)).toEqual(NIETS);
      });

      it('ziet wie later lid wordt alleen wat daarna zichtbaar werd; de eigenaar altijd', async () => {
        psql(`update group_members set joined_at = now() + interval '1 minute' where group_id = '${groep.id}'`);
        expect(await ziet(bob)).toEqual(NIETS);
        expect((await lijst(alice)).length).toBe(1);
        psql(`update group_members set joined_at = now() - interval '30 days' where group_id = '${groep.id}'`);
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
      });

      it('gaat een vervangen voltooiing niet mee', async () => {
        const uit = psql(
          `begin;
           insert into completions (id, weekly_goal_id, user_id, achieved_level, note, cycle_start_date, superseded_by)
           select '${proefId(1)}', weekly_goal_id, user_id, achieved_level, 'oud', cycle_start_date, id
             from completions where id = '${voltooiing}';
           insert into week_delingen (completion_id, group_id, soort, user_id, goal_id, zichtbaar_vanaf)
             values ('${proefId(1)}', '${groep.id}', 'notitie', '${alice.id}', '${doel}', now());
           update weekly_goals set status = 'approved' where id = '${week}';
           select set_config('request.jwt.claims', '${JSON.stringify({ sub: bob.id, role: 'authenticated' })}', true);
           set local role authenticated;
           select 'noten=' || string_agg(note, '+') from gedeeld_in_groep('${groep.id}');
           rollback;`,
        );
        expect(uit).toContain(`noten=${NOTITIE}`);
        expect(uit).not.toContain('oud');
      });
    });

    describe('wie mag zetten', () => {
      it('zet of leest een ander niets van jouw week', async () => {
        expect(await zet(true, true, groep.id, bob)).toEqual({ ok: false, reason: 'not_found' });
        expect(await gelukt(rpc(bob, 'mijn_weekdelingen', { p_weekly_goal_id: week }))).toEqual([]);
      });

      it('zegt de eigen stand per groep, en of het doel gevoelig is', async () => {
        const stand = () => gelukt(rpc(alice, 'mijn_weekdelingen', { p_weekly_goal_id: week }));
        const basis = {
          mag_delen: true, heeft_notitie: true, heeft_foto: true, gevoelig: false, completion_id: voltooiing, bevestigd: true,
        };
        expect(await stand()).toEqual([
          { group_id: groep.id, group_name: 'Delen een', ...basis, deelt_notitie: true, deelt_foto: true },
          { group_id: tweede.id, group_name: 'Delen twee', ...basis, deelt_notitie: false, deelt_foto: false },
        ]);
        // ⚠️ Sinds 0368 (QS8-977) ligt er bij het koppelen al een antwoord, dus dit is een wijziging en geen nieuwe rij
        //    (batch ronde 2).
        await gelukt((alice.db as SupabaseClient).from('doel_gevoeligheid').update({ antwoord: 'ja' }).eq('goal_id', doel).select('goal_id'));
        expect(await stand()).toEqual([expect.objectContaining({ gevoelig: true }), expect.objectContaining({ gevoelig: true })]);
        await gelukt((alice.db as SupabaseClient).from('doel_gevoeligheid').update({ antwoord: 'nee' }).eq('goal_id', doel).select('goal_id'));
      });

      // ⚠️ 0427, besluit Quinten 23-12-2026 (QS8-962): een gevoelig doel zonder `doel_deelbevestiging` voor die groep deelt
      //    niets. Hier wordt het doel gevoelig nádat er al gedeeld is: dat is precies de toestand zonder bevestiging.
      it('deelt een gevoelig doel pas met een groep die het bevestigd heeft, en verbergt wat er al gedeeld was', async () => {
        const gevoelig = (antwoord: 'ja' | 'nee') => gelukt(
          (alice.db as SupabaseClient).from('doel_gevoeligheid').update({ antwoord }).eq('goal_id', doel).select('goal_id'),
        );
        const stand = async () => (await gelukt(rpc(alice, 'mijn_weekdelingen', { p_weekly_goal_id: week })) as
          { group_id: string; bevestigd: boolean }[]).map((r) => [r.group_id, r.bevestigd]);
        expect(await ziet(bob)).toEqual(FOTO_EN_NOTITIE);
        await gevoelig('ja');
        try {
          expect(await ziet(bob), 'al gedeeld, nu gevoelig zonder bevestiging').toEqual(NIETS);
          expect(await zet(true, null, tweede.id)).toEqual({ ok: false, reason: 'not_confirmed' });
          expect(await stand()).toEqual([[groep.id, false], [tweede.id, false]]);
          // Uitzetten gaat altijd door.
          expect(await zet(false, null)).toEqual({ ok: true });

          await gelukt(rpc(alice, 'bevestig_delen', {
            p_goal_id: doel, p_group_id: groep.id, p_zichtbaarheid: 'beschermd', p_bevestigd: true,
          }));
          expect(await stand()).toEqual([[groep.id, true], [tweede.id, false]]);
          expect(await zet(true, null)).toEqual({ ok: true });
          expect(await ziet(bob), 'na bevestiging weer zichtbaar').toEqual(FOTO_EN_NOTITIE);
          expect(await zet(true, null, tweede.id), 'een bevestiging geldt voor één groep').toEqual(
            { ok: false, reason: 'not_confirmed' },
          );

          // V5 (22-12-2026): bevestigd bij "beschermd" dekt geen open groep, zoals `koppelvraag()` in de app.
          psql(`update groups set zichtbaarheid = 'open' where id = '${groep.id}'`);
          expect(await ziet(bob), 'de groep ging open na de bevestiging').toEqual(NIETS);
          expect(await zet(false, null)).toEqual({ ok: true });
          expect(await zet(true, null), 'opnieuw aanzetten na het opengaan').toEqual({ ok: false, reason: 'not_confirmed' });
          expect(await stand()).toEqual([[groep.id, false], [tweede.id, false]]);
          await gelukt(rpc(alice, 'bevestig_delen', {
            p_goal_id: doel, p_group_id: groep.id, p_zichtbaarheid: 'open', p_bevestigd: true,
          }));
          expect(await stand()).toEqual([[groep.id, true], [tweede.id, false]]);
          expect(await zet(true, null)).toEqual({ ok: true });
          expect(await ziet(bob), 'opnieuw bevestigd voor de open groep').toEqual(FOTO_EN_NOTITIE);
        } finally {
          psql(`update groups set zichtbaarheid = 'beschermd' where id = '${groep.id}'`);
          psql(`delete from doel_deelbevestiging where goal_id = '${doel}'`);
          await gevoelig('nee');
        }
      });

      it('deelt niet met een groep waar het doel niet aan hangt, en wist ontkoppelen de keuze', async () => {
        await gelukt(alice.db.from('goal_group_links').delete().eq('goal_id', doel).eq('group_id', groep.id));
        expect(await zet(true, true)).toEqual({ ok: false, reason: 'not_allowed' });
        const k = await koppelDoel(alice.db, { goal_id: doel, group_id: groep.id });
        expect(k.error).toBeNull();
        expect(await ziet(bob)).toEqual(NIETS);
      });

      it('zegt nee als er geen notitie is om te delen', async () => {
        const uit = psql(
          `begin;
           alter table completions disable trigger user;
           update completions set note = null where id = '${voltooiing}';
           select set_config('request.jwt.claims', '${JSON.stringify({ sub: alice.id, role: 'authenticated' })}', true);
           set local role authenticated;
           select zet_weekdeling('${week}', '${groep.id}', true, false) ->> 'reason';
           rollback;`,
        );
        expect(uit).toContain('nothing_to_share');
      });

      it('zet een paneel dat achterloopt een ingetrokken foto niet weer aan', async () => {
        await zet(null, false);
        expect(await ziet(bob)).toEqual({ lijst: [NOTITIE, null], foto: false });
        expect(await zet(false, null)).toEqual({ ok: true });
        expect(await ziet(bob)).toEqual(NIETS);
      });

      it('zet niets aan voor een andere indiening dan het paneel toonde; uitzetten gaat door', async () => {
        const [k] = (await gelukt(rpc(alice, 'mijn_weekdelingen', { p_weekly_goal_id: week }))) as { completion_id: string }[];
        expect(k?.completion_id).toBe(voltooiing);
        const oud = (notitie: boolean) =>
          gelukt(rpc(alice, 'zet_weekdeling', { p_weekly_goal_id: week, p_group_id: groep.id, p_notitie: notitie, p_foto: null, p_completion_id: proefId(2) }));
        expect(await oud(false)).toEqual({ ok: true });
        expect(await oud(true)).toEqual({ ok: false, reason: 'stale' });
        expect(await ziet(bob)).toEqual({ lijst: [null, 'pad'], foto: true });
      });

      it('komen er geen systeembericht en geen punten bij', async () => {
        const tel = () =>
          psql(`select (select count(*) from chat_messages where group_id = '${groep.id}') || '/' ||
                (select count(*) from points_ledger where user_id = '${alice.id}')`);
        const voor = tel();
        await zet(false, false);
        await zet(true, true);
        expect(tel()).toBe(voor);
      });
    });
  },
);
