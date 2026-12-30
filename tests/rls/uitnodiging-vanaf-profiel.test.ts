import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  anonDb,
  createTestUser,
  registreerGroep,
  removeTestUsers,
  rlsTestsConfigured,
  type TestUser,
} from './harness';
import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Uitnodigen vanaf een profiel — QS8-1065 (K39), migratie 0442.
 *
 * ⚠️ **Elke aanroep onder toets loopt met een echt JWT via PostgREST.** Alleen de opbouw en de controle van wat er
 *    fysiek staat gaan via psql als superuser.
 *
 * ⚠️ **Elke weigering heeft een geslaagde aanroep naast zich** (regel 18, vraag 3): `paar()` maakt elke keer een
 *    uitnodiger, een groep en een vindbare ontvanger waarvoor het wél lukt.
 */

const SETUP_TIMEOUT = 180_000;
const TEST_TIMEOUT = 60_000;

const beschikbaar =
  rlsTestsConfigured &&
  stackBeschikbaarOfFaal("select count(*) from pg_proc where proname = 'nodig_uit_voor_groep'", import.meta.url);

interface Uit {
  readonly ok?: boolean;
  readonly reason?: string;
  readonly group_id?: string;
}

async function rpc<T>(wie: TestUser, naam: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await wie.db.rpc(naam as never, args as never);
  expect(error).toBeNull();
  return data as T;
}

const nodigUit = (wie: TestUser, ontvanger: string, groep: string, bevestigd = true): Promise<Uit> =>
  rpc<Uit>(wie, 'nodig_uit_voor_groep', { p_ontvanger: ontvanger, p_group_id: groep, p_bevestigd: bevestigd });

interface Uitnodiging {
  id: string;
  groepsnaam: string;
  uitnodiger_voornaam: string;
  created_at: string;
}
const mijne = (wie: TestUser): Promise<Uitnodiging[]> => rpc<Uitnodiging[]>(wie, 'mijn_groepsuitnodigingen');
const beantwoord = (wie: TestUser, id: string, ja: boolean): Promise<Uit> =>
  rpc<Uit>(wie, 'beantwoord_groepsuitnodiging', { p_id: id, p_ja: ja });
const groepenVoor = (wie: TestUser, ontvanger: string) =>
  rpc<{ group_id: string; naam: string; legt_vast: boolean }[]>(wie, 'uitnodigbare_groepen_voor', {
    p_ontvanger: ontvanger,
  });

async function mens(label: string, vindbaar = true): Promise<TestUser> {
  const u = await createTestUser(label);
  if (vindbaar) psql(`update public.profiles set vindbaar = true where id = '${u.id}'`);
  return u;
}

async function maakGroep(eigenaar: TestUser, naam: string): Promise<{ id: string; code: string }> {
  const uit = await rpc<{ ok?: boolean; group?: { id: string; invite_code: string } }>(eigenaar, 'create_group', {
    group_name: naam,
  });
  if (uit.ok !== true || !uit.group) throw new Error(`groep ${naam}: ${JSON.stringify(uit)}`);
  registreerGroep(uit.group.id);
  return { id: uit.group.id, code: uit.group.invite_code };
}

async function doeMee(wie: TestUser, code: string): Promise<void> {
  expect((await rpc<Uit>(wie, 'join_group_with_code', { code })).ok).toBe(true);
}

const groepsrij = (id: string): string =>
  psql(`select ooit_vindbaar, klassement_aan, zichtbaarheid from public.groups where id = '${id}'`);
const rijenIn = (groep: string): string =>
  psql(`select count(*) from public.groepsuitnodigingen where group_id = '${groep}'`);
const teller = (wie: TestUser): string =>
  psql(`select coalesce(sum(aantal), 0) from public.dagtellers
        where domein = 'groepsuitnodiging' and sleutel = '${wie.id}'`);
const blokkeer = (wie: TestUser, ander: TestUser): void => {
  psql(`insert into public.user_blocks (blocker_id, blocked_id) values ('${wie.id}', '${ander.id}')`);
};

let volgnummer = 0;
async function paar(label: string) {
  volgnummer += 1;
  const [a, x] = await Promise.all([mens(`uitn-${label}-a`), mens(`uitn-${label}-x`)]);
  const groep = await maakGroep(a, `Uitnodiggroep ${volgnummer}`);
  return { a, x, groep };
}

describe.skipIf(!beschikbaar)('K39 — uitnodigen vanaf een profiel', () => {
  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  describe('de weg die lukt', () => {
    let a: TestUser;
    let x: TestUser;
    let groep: { id: string; code: string };

    beforeAll(async () => {
      ({ a, x, groep } = await paar('goed'));
      psql(`update public.profiles set display_name = 'Sanne de Vries' where id = '${a.id}'`);
    }, SETUP_TIMEOUT);

    it(
      'vraagt eerst bevestiging, en die weigering kost en verandert niets',
      async () => {
        expect(await groepenVoor(a, x.id)).toEqual([
          { group_id: groep.id, naam: expect.any(String), legt_vast: true },
        ]);
        expect(await nodigUit(a, x.id, groep.id, false)).toEqual({ ok: false, reason: 'needs_confirmation' });
        expect(teller(a)).toBe('0');
        expect(rijenIn(groep.id)).toBe('0');
        expect(groepsrij(groep.id)).toBe('f|t|beschermd');
      },
      TEST_TIMEOUT,
    );

    it(
      'legt de groep vast, zet het klassement uit en meldt dat met een bestaand bericht',
      async () => {
        expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
        expect(teller(a)).toBe('1');
        expect(groepsrij(groep.id)).toBe('t|f|beschermd');
        expect(
          psql(`select count(*) from public.chat_messages
                where group_id = '${groep.id}' and system_event = 'leaderboard_disabled'`),
        ).toBe('1');
        expect((await groepenVoor(a, x.id))[0]?.legt_vast).toBe(false);
      },
      TEST_TIMEOUT,
    );

    it(
      'kan daarna niet meer open, ook niet door de beheerder',
      async () => {
        expect(
          await rpc<Uit>(a, 'zet_groepszichtbaarheid', { p_group_id: groep.id, p_naar: 'open', p_bevestigd: true }),
        ).toEqual({ ok: false, reason: 'met_onbekenden' });
        expect(groepsrij(groep.id)).toBe('t|f|beschermd');
      },
      TEST_TIMEOUT,
    );

    it(
      'toont de ontvanger precies een groepsnaam en een voornaam',
      async () => {
        const lijst = await mijne(x);
        expect(lijst).toHaveLength(1);
        expect(Object.keys(lijst[0] ?? {}).sort()).toEqual(['created_at', 'groepsnaam', 'id', 'uitnodiger_voornaam']);
        expect(lijst[0]?.uitnodiger_voornaam).toBe('Sanne');
        // Verder niets: als niet-lid leest hij de groep en haar leden niet.
        expect((await x.db.from('groups').select('id').eq('id', groep.id)).data).toEqual([]);
        expect((await x.db.from('group_members').select('user_id').eq('group_id', groep.id)).data).toEqual([]);
      },
      TEST_TIMEOUT,
    );

    it(
      'geeft de tabel aan niemand rechtstreeks, en de functies niet aan anon',
      async () => {
        for (const wie of [a, x]) {
          const gelezen = await wie.db.from('groepsuitnodigingen' as never).select('*');
          expect(gelezen.error?.code).toBe('42501');
          const geschreven = await wie.db
            .from('groepsuitnodigingen' as never)
            .insert({ group_id: groep.id, uitnodiger_id: wie.id, ontvanger_id: randomUUID() } as never);
          expect(geschreven.error?.code).toBe('42501');
          expect((await wie.db.from('groepsuitnodigingen' as never).delete().eq('group_id', groep.id)).error?.code).toBe(
            '42501',
          );
        }
        for (const naam of ['groepsuitnodiging_geldig', 'groep_kan_uitnodigen']) {
          const args = naam === 'groep_kan_uitnodigen' ? { p_group_id: groep.id } : { p_id: randomUUID() };
          expect((await x.db.rpc(naam as never, args as never)).error?.code).toBe('42501');
        }
        expect((await anonDb().rpc('mijn_groepsuitnodigingen' as never)).error?.code).toBe('42501');
      },
      TEST_TIMEOUT,
    );

    it(
      'laat een ander het antwoord niet geven',
      async () => {
        const [u] = await mijne(x);
        expect(await mijne(a)).toEqual([]);
        expect(await beantwoord(a, u?.id ?? '', true)).toEqual({ ok: false, reason: 'not_found' });
      },
      TEST_TIMEOUT,
    );

    it(
      'maakt van ja een lidmaatschap en ruimt de uitnodiging op',
      async () => {
        const [u] = await mijne(x);
        expect(await beantwoord(x, u?.id ?? '', true)).toEqual({ ok: true, group_id: groep.id });
        expect(
          psql(`select status, role from public.group_members where group_id = '${groep.id}' and user_id = '${x.id}'`),
        ).toBe('active|member');
        expect(rijenIn(groep.id)).toBe('0');
        expect(await mijne(x)).toEqual([]);
        expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: false, reason: 'already_member' });
      },
      TEST_TIMEOUT,
    );
  });

  it(
    'vertelt de uitnodiger niets over een nee, ook niet bij opnieuw uitnodigen',
    async () => {
      const { a, x, groep } = await paar('nee');
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      const [u] = await mijne(x);
      expect(await beantwoord(x, u?.id ?? '', false)).toEqual({ ok: true });
      expect(await mijne(x)).toEqual([]);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(await mijne(x)).toEqual([]);
      expect(await groepenVoor(a, x.id)).toHaveLength(1);
      // ⚠️ Ook een herhaling kost een plek (security-review 24-12, M1): anders zegt de teller of er nee gezegd is.
      expect(teller(a)).toBe('2');
      expect(await beantwoord(x, u?.id ?? '', true)).toEqual({ ok: false, reason: 'not_found' });

      // Een nee geldt voor deze groep voorgoed, ook na veertien dagen (M3).
      psql(`update public.groepsuitnodigingen set created_at = now() - interval '30 days' where group_id = '${groep.id}'`);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(await mijne(x)).toEqual([]);

      // Vertrekt de uitnodiger, dan stelt een andere beheerder de vraag niet opnieuw over dat nee heen, en hij betaalt
      // er net zo voor als voor een nieuwe vraag.
      const lid = await mens('uitn-nee-b');
      await doeMee(lid, groep.code);
      psql(`update public.group_members set role = 'admin' where group_id = '${groep.id}' and user_id = '${lid.id}'`);
      psql(`update public.group_members set status = 'inactive' where group_id = '${groep.id}' and user_id = '${a.id}'`);
      expect(await nodigUit(lid, x.id, groep.id)).toEqual({ ok: true });
      expect(await mijne(x)).toEqual([]);
      expect(teller(lid)).toBe('1');
    },
    TEST_TIMEOUT,
  );

  it(
    'houdt een uitnodiging per persoon, en na veertien dagen kan een onbeantwoorde vraag opnieuw',
    async () => {
      const { a, x, groep } = await paar('verloop');
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(rijenIn(groep.id)).toBe('1');
      expect(teller(a)).toBe('2');
      const [oud] = await mijne(x);
      psql(`update public.groepsuitnodigingen set created_at = now() - interval '15 days'
            where group_id = '${groep.id}'`);
      expect(await mijne(x)).toEqual([]);
      expect(await beantwoord(x, oud?.id ?? '', true)).toEqual({ ok: false, reason: 'not_found' });
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      const [nieuw] = await mijne(x);
      expect(nieuw?.id).not.toBe(oud?.id);
      expect(rijenIn(groep.id)).toBe('1');
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert wie niet in de groep zit, en jezelf',
    async () => {
      const { a, x, groep } = await paar('buiten');
      const buiten = await mens('uitn-buiten-b');
      expect(await nodigUit(buiten, x.id, groep.id)).toEqual({ ok: false, reason: 'group_not_eligible' });
      expect(await groepenVoor(buiten, x.id)).toEqual([]);
      expect(await nodigUit(a, a.id, groep.id)).toEqual({ ok: false, reason: 'self' });
      expect(await groepenVoor(a, a.id)).toEqual([]);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert een gewoon lid, en een uitnodiging vervalt als wie haar stuurde geen beheerder meer is',
    async () => {
      // Besluit Quinten 24-12-2026 (optie a): alleen een beheerder, afgedwongen in de RPC.
      const { a, x, groep } = await paar('lid');
      const lid = await mens('uitn-lid-b');
      await doeMee(lid, groep.code);
      expect(await groepenVoor(lid, x.id)).toEqual([]);
      expect(await nodigUit(lid, x.id, groep.id)).toEqual({ ok: false, reason: 'group_not_eligible' });
      expect(teller(lid)).toBe('0');
      expect(rijenIn(groep.id)).toBe('0');
      expect(groepsrij(groep.id)).toBe('f|t|beschermd');
      expect(await mijne(x)).toEqual([]);

      // Als beheerder lukt het wel; treedt hij terug, dan vervalt zijn vraag.
      psql(`update public.group_members set role = 'admin' where group_id = '${groep.id}' and user_id = '${lid.id}'`);
      expect(await groepenVoor(lid, x.id)).toHaveLength(1);
      expect(await nodigUit(lid, x.id, groep.id)).toEqual({ ok: true });
      expect(await mijne(x)).toHaveLength(1);
      psql(`update public.group_members set role = 'member' where group_id = '${groep.id}' and user_id = '${lid.id}'`);
      expect(await mijne(x)).toEqual([]);
      expect(await nodigUit(lid, x.id, groep.id)).toEqual({ ok: false, reason: 'group_not_eligible' });
      // Een andere beheerder neemt de dode vraag over.
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(await mijne(x)).toHaveLength(1);
    },
    TEST_TIMEOUT,
  );

  it.each([
    ['open', "zichtbaarheid = 'open'"],
    ['gearchiveerd', "status = 'archived'"],
    ['link ingetrokken', 'invite_revoked = true'],
    ['automatisch', 'automatisch = true'],
  ])(
    'weigert een groep die %s is, en een openstaande vraag vervalt dan',
    async (_naam, zet) => {
      const { a, x, groep } = await paar('soort');
      const later = await mens('uitn-soort-y');
      expect(await nodigUit(a, later.id, groep.id)).toEqual({ ok: true });
      // `ooit_vindbaar` gaat niet terug; een open groep die dat al is, kan alleen zo bestaan.
      psql(`update public.groups set ${zet} where id = '${groep.id}'`);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: false, reason: 'group_not_eligible' });
      expect(await groepenVoor(a, x.id)).toEqual([]);
      expect(await mijne(later)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert een teamgroep',
    async () => {
      const { a, x, groep } = await paar('team');
      expect(await groepenVoor(a, x.id)).toHaveLength(1);
      const org = psql(`insert into public.organizations (name) values ('Org uitnodigen') returning id`).split('\n')[0];
      psql(`insert into public.organization_members (organization_id, user_id, role)
            values ('${org}', '${a.id}', 'admin')`);
      // Een teamgroep wordt zo geboren; een bestaande groep naar een organisatie verzetten kan niet.
      const team = psql(`insert into public.groups (name, invite_code, organization_id, created_by)
            values ('Teamgroep uitnodigen', 'team-' || gen_random_uuid(), '${org}', '${a.id}') returning id`).split('\n')[0];
      psql(`insert into public.group_members (group_id, user_id, role) values ('${team}', '${a.id}', 'admin')
            on conflict do nothing`);
      try {
        expect(await nodigUit(a, x.id, team ?? '')).toEqual({ ok: false, reason: 'group_not_eligible' });
        // De gewone groep blijft wel in de lijst; de teamgroep niet.
        expect((await groepenVoor(a, x.id)).map((g) => g.group_id)).toEqual([groep.id]);
      } finally {
        psql(`delete from public.groups where organization_id = '${org}';
              delete from public.organization_members where organization_id = '${org}';
              delete from public.organizations where id = '${org}'`);
      }
    },
    TEST_TIMEOUT,
  );

  it(
    'geeft voor niet vindbaar, onbestaand en zelf geblokkeerd hetzelfde antwoord, en verraadt een blokkade van de ander niet',
    async () => {
      const { a, x, groep } = await paar('vind');
      const [stil, weert, geweerd] = await Promise.all([
        mens('uitn-vind-stil', false),
        mens('uitn-vind-weert'),
        mens('uitn-vind-geweerd'),
      ]);
      blokkeer(weert, a);
      blokkeer(a, geweerd);
      for (const ander of [stil.id, geweerd.id, randomUUID()]) {
        expect(await nodigUit(a, ander, groep.id)).toEqual({ ok: false, reason: 'not_available' });
        expect(await groepenVoor(a, ander)).toEqual([]);
      }
      expect(teller(a)).toBe('0');
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });

      // ⚠️ QS8-1084 (0450): wie a blokkeerde, krijgt van a hetzelfde antwoord als elke vindbare vreemde. Anders leest
      //    a aan `not_available` af dát hij geblokkeerd is. De vraag komt wel in de tabel, maar `weert` ziet haar
      //    nooit (`groepsuitnodiging_geldig()` vindt de blokkade met a als actief lid), en a ziet zijn verzonden
      //    vragen niet. Zelfde vorm als de test hieronder.
      expect(await groepenVoor(a, weert.id)).toHaveLength(1);
      expect(await nodigUit(a, weert.id, groep.id)).toEqual({ ok: true });
      expect(await mijne(weert)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'verraadt de uitnodiger geen blokkade met een ander lid, en toont de vraag dan niet',
    async () => {
      const { a, x, groep } = await paar('derde');
      const derde = await mens('uitn-derde-c');
      await doeMee(derde, groep.code);
      blokkeer(x, derde);
      expect(await groepenVoor(a, x.id)).toHaveLength(1);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(teller(a)).toBe('1');
      expect(await mijne(x)).toEqual([]);
      const id = psql(`select id from public.groepsuitnodigingen where group_id = '${groep.id}'`);
      expect(await beantwoord(x, id, true)).toEqual({ ok: false, reason: 'not_found' });
    },
    TEST_TIMEOUT,
  );

  it(
    'laat een vraag vervallen als een van beiden de ander daarna blokkeert',
    async () => {
      const { a, x, groep } = await paar('later');
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(await mijne(x)).toHaveLength(1);
      blokkeer(a, x);
      expect(await mijne(x)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'weigert wie eerder lid was',
    async () => {
      const { a, x, groep } = await paar('oud');
      await doeMee(x, groep.code);
      psql(`update public.group_members set status = 'inactive' where group_id = '${groep.id}' and user_id = '${x.id}'`);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: false, reason: 'removed' });
      expect(await groepenVoor(a, x.id)).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'houdt het ledenplafond aan, bij het uitnodigen en bij het ja',
    async () => {
      const { a, x, groep } = await paar('vol');
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      const [u] = await mijne(x);
      const vullers = await Promise.all(Array.from({ length: 11 }, (_, i) => mens(`uitn-vol-${i}`, false)));
      for (const v of vullers) {
        psql(`insert into public.group_members (group_id, user_id) values ('${groep.id}', '${v.id}')`);
      }
      expect(await beantwoord(x, u?.id ?? '', true)).toEqual({ ok: false, reason: 'group_full' });
      expect(rijenIn(groep.id)).toBe('1');
      const later = await mens('uitn-vol-later');
      expect(await nodigUit(a, later.id, groep.id)).toEqual({ ok: false, reason: 'group_full' });
      expect(await groepenVoor(a, later.id)).toEqual([]);
    },
    SETUP_TIMEOUT,
  );

  it(
    'houdt bij het ja het plafond van tien groepen aan',
    async () => {
      const { a, x, groep } = await paar('tien');
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      const vul = psql(`with g as (
              insert into public.groups (name, invite_code)
              select 'Vulgroep', 'vul-' || gen_random_uuid() from generate_series(1, 10) returning id),
            m as (insert into public.group_members (group_id, user_id) select id, '${x.id}' from g)
            select id from g`);
      for (const id of vul.split('\n')) registreerGroep(id);
      const [u] = await mijne(x);
      expect(await beantwoord(x, u?.id ?? '', true)).toEqual({ ok: false, reason: 'too_many_groups' });
      expect(await mijne(x)).toHaveLength(1);
    },
    TEST_TIMEOUT,
  );

  it(
    'staat vijf uitnodigingen per dag toe en de zesde niet',
    async () => {
      const { a, groep } = await paar('vijf');
      const zes = await Promise.all(Array.from({ length: 6 }, (_, i) => mens(`uitn-vijf-${i}`)));
      for (const ander of zes.slice(0, 5)) expect(await nodigUit(a, ander.id, groep.id)).toEqual({ ok: true });
      expect(await nodigUit(a, zes[5]?.id ?? '', groep.id)).toEqual({ ok: false, reason: 'rate_limited' });
      expect(teller(a)).toBe('5');
      expect(rijenIn(groep.id)).toBe('5');
    },
    SETUP_TIMEOUT,
  );

  it(
    'laat gegeven toestemmingen vervallen zodra de groep vastligt',
    async () => {
      const { a, x, groep } = await paar('ja');
      psql(`insert into public.groep_toestemming (user_id, group_id, antwoord, tekstversie)
            values ('${a.id}', '${groep.id}', 'ja', 1)
            on conflict (user_id, group_id) do update set antwoord = 'ja'`);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(psql(`select count(*) from public.groep_toestemming where group_id = '${groep.id}'`)).toBe('0');
      expect(psql(`select ruim_standaard from public.groups where id = '${groep.id}'`)).toBe('f');
    },
    TEST_TIMEOUT,
  );

  // M4, besluit Quinten 24-12-2026 (migratie 0444): een groep met onbekenden vraagt altijd bevestiging door een buddy.
  it(
    'weigert zolang goedkeuren uit staat, en daarna gaat goedkeuren niet meer uit',
    async () => {
      const { a, x, groep } = await paar('m4');
      const zet = (aan: boolean) =>
        rpc<Uit>(a, 'zet_groepsgoedkeuring', { p_group_id: groep.id, p_aan: aan, p_bevestigd: true });

      expect((await zet(false)).ok).toBe(true);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: false, reason: 'goedkeuring_uit' });
      // De weigering kost niets en legt niets vast.
      expect(teller(a)).toBe('0');
      expect(rijenIn(groep.id)).toBe('0');
      expect(groepsrij(groep.id)).toBe('f|t|beschermd');

      expect((await zet(true)).ok).toBe(true);
      expect(await nodigUit(a, x.id, groep.id)).toEqual({ ok: true });
      expect(await zet(false)).toEqual({ ok: false, reason: 'met_onbekenden' });
      expect(psql(`select goedkeuring_verplicht from public.groups where id = '${groep.id}'`)).toBe('t');

      // De CHECK is de grendel, ook buiten de functie om.
      expect(() =>
        psql(`update public.groups set goedkeuring_verplicht = false where id = '${groep.id}'`),
      ).toThrow(/groups_vindbaar_goedkeuring_verplicht/);
    },
    TEST_TIMEOUT,
  );
});
