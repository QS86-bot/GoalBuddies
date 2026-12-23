import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { beforeAll, describe, expect, it } from 'vitest';

import { PSQL_OMGEVING, psql, psqlBasisArgumenten, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Wie zijn account verwijdert, neemt zijn weekafsluitingen mee — QS8-987,
 * migratie 0367. De derde benoemde uitzondering bij domeinregel 7.
 *
 * **De belofte (een eigenschap van het geheel):** na een accountverwijdering
 * staat er nergens meer iets van de vertrekker in een weekafsluiting, ook niet
 * zonder naam, en van een ander verdwijnt alleen wat ónder zijn weekafsluiting
 * hing.
 *
 * ⚠️ **De test leest alle overgebleven tekst van de groep** en zoekt niet op
 *    `user_id`. Die kolom ging vroeger op `null`, en een zoekvraag op `user_id`
 *    vond dan niets terwijl de tekst er nog stond: groen op de kapotte versie.
 *
 * ⚠️ De weekafsluiting van de vertrekker is er een van vóór het schrijfvenster
 *    en een verse. De oude is met de trigger aan niet te maken (zie de kop van
 *    `opruiming.test.ts`), vandaar psql en één transactie die terugrolt.
 *
 * IJKING — met de hand, 23-12-2026, per grendel één mutatie op de lokale stack.
 * De uitslagen staan in
 * `docs/decisions/2026-12-23-een-weekafsluiting-gaat-mee-met-het-account.md`.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_constraint where conname = 'week_reviews_user_id_fkey'",
  import.meta.url,
);

/** De app-weg: de echte RPC, als de ingelogde gebruiker. */
const VIA_DE_APP = `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select weg from o), 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into uitslag select 'rpc ' || (verwijder_mijn_account() ->> 'ok');
  reset role;`;

/** Buiten de app om: een verwijdering in het dashboard. */
const BUITEN_DE_APP = 'delete from auth.users where id = (select weg from o);';

/** Bouwt de groep, verwijdert de vertrekker en geeft elke overgebleven regel terug. */
function watOverblijft(verwijdering: string): string[] {
  const uit = psql(`
    begin;
    create temp table o (weg uuid, blijft uuid, derde uuid, gid uuid);
    create temp table uitslag (regel text);
    grant select, update on o to authenticated;
    grant insert on uitslag to authenticated;
    insert into o (weg, blijft, derde) values (
      shim_maak_gebruiker('gaatmee-weg@proef.test', 'Weg'),
      shim_maak_gebruiker('gaatmee-blijft@proef.test', 'Blijft'),
      shim_maak_gebruiker('gaatmee-derde@proef.test', 'Derde'));

    select set_config('request.jwt.claims',
      json_build_object('sub', (select blijft from o), 'role', 'authenticated')::text, true);
    set local role authenticated;
    update o set gid = ((create_group('Meegroep', 0::smallint) -> 'group' ->> 'id'))::uuid;
    reset role;
    insert into group_members (group_id, user_id, role, status)
      select gid, weg, 'member', 'active' from o
      union all select gid, derde, 'member', 'active' from o;

    alter table week_reviews disable trigger week_reviews_periode_grens;
    insert into week_reviews (group_id, user_id, group_period_start, did_text, blocked_text, next_text)
      select gid, weg, (date_trunc('week', current_date) - interval '1 day')::date,
             'WEG deed vers', 'WEG tegen vers', 'WEG gaat vers' from o
      union all
      select gid, weg, (date_trunc('week', current_date - 69) - interval '1 day')::date,
             'WEG deed oud', 'WEG tegen oud', 'WEG gaat oud' from o
      union all
      select gid, blijft, (date_trunc('week', current_date) - interval '1 day')::date,
             'BLIJFT deed', 'BLIJFT tegen', 'BLIJFT gaat' from o;
    alter table week_reviews enable trigger week_reviews_periode_grens;

    insert into week_review_replies (week_review_id, author_id, body)
      select r.id, o.derde, 'DERDE onder ' || r.did_text from week_reviews r, o where r.group_id = o.gid;
    insert into week_review_replies (week_review_id, author_id, body)
      select r.id, o.weg, 'WEG onder ' || r.did_text from week_reviews r, o where r.group_id = o.gid;
    insert into chat_messages (group_id, sender_id, body) select gid, weg, 'CHAT van de vertrekker' from o;

    insert into uitslag select 'vooraf ketting ' || count(*) from chain_links c, o where c.group_id = o.gid;
    ${verwijdering}
    insert into uitslag select 'profiel ' || count(*) from profiles p, o where p.id = o.weg;
    insert into uitslag select 'review ' || concat_ws('|', did_text, blocked_text, next_text)
      from week_reviews r, o where r.group_id = o.gid;
    -- Zonder join: een reactie die los van haar weekafsluiting bleef hangen, telt ook mee.
    insert into uitslag select 'reactie ' || body from week_review_replies
      where body like 'WEG onder%' or body like 'DERDE onder%';
    insert into uitslag select 'chat ' || body from chat_messages m, o
      where m.group_id = o.gid and m.body = 'CHAT van de vertrekker' and m.sender_id is null;
    insert into uitslag select 'achteraf ketting ' || count(*) from chain_links c, o where c.group_id = o.gid;
    select 'R:' || regel from uitslag;
    rollback;
  `);
  return uit
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('R:'))
    .map((r) => r.slice(2));
}

describe.skipIf(!beschikbaar)('QS8-987 — een weekafsluiting gaat mee met het account', () => {
  for (const [weg, verwijdering] of [
    ['via verwijder_mijn_account()', VIA_DE_APP],
    ['buiten de app om', BUITEN_DE_APP],
  ] as const) {
    describe(weg, () => {
      let regels: string[] = [];

      beforeAll(() => {
        regels = watOverblijft(verwijdering);
      }, 60_000);

      it('de vertrekker is echt weg', () => {
        expect(regels).toContain('profiel 0');
        if (verwijdering === VIA_DE_APP) expect(regels).toContain('rpc true');
      });

      it('van zijn weekafsluitingen blijft niets staan, de oude ook niet', () => {
        expect(regels.filter((r) => r.startsWith('review WEG'))).toEqual([]);
      });

      it('de reacties van anderen onder zijn weekafsluitingen gaan mee', () => {
        expect(regels.filter((r) => r.startsWith('reactie DERDE onder WEG'))).toEqual([]);
      });

      it('zijn eigen reacties bij anderen gaan mee', () => {
        expect(regels.filter((r) => r.startsWith('reactie WEG'))).toEqual([]);
      });

      it('MUST-ALLOW: de weekafsluiting van een ander blijft, met de reactie van een derde', () => {
        expect(regels).toContain('review BLIJFT deed|BLIJFT tegen|BLIJFT gaat');
        expect(regels).toContain('reactie DERDE onder BLIJFT deed');
      });

      it('MUST-ALLOW: zijn chatbericht blijft zonder naam, en De Ketting krimpt niet', () => {
        expect(regels).toContain('chat CHAT van de vertrekker');
        const ketting = (kop: string) => regels.find((r) => r.startsWith(kop))?.split(' ').at(-1);
        expect(Number(ketting('vooraf ketting'))).toBeGreaterThanOrEqual(2);
        expect(ketting('achteraf ketting')).toBe(ketting('vooraf ketting'));
      });
    });
  }
});

interface Sessie {
  readonly schrijf: (sql: string) => void;
  readonly klaar: Promise<string>;
}

/** Een eigen psql-sessie, met een naam die `pg_stat_activity` toont. */
function sessie(naam: string): Sessie {
  const proces = spawn('psql', psqlBasisArgumenten(), { env: { ...PSQL_OMGEVING, PGAPPNAME: naam } });
  let uit = '';
  proces.stdout.on('data', (d: Buffer) => (uit += d.toString()));
  proces.stderr.on('data', (d: Buffer) => (uit += d.toString()));
  return {
    schrijf: (sql) => void proces.stdin.write(`${sql}\n`),
    klaar: new Promise((los) => proces.on('close', () => los(uit))),
  };
}

async function wachtTot(vraag: string, wat: string): Promise<void> {
  const tot = Date.now() + 10_000;
  while (Date.now() < tot) {
    if (psql(vraag).trim() === 't') return;
    await new Promise((los) => setTimeout(los, 50));
  }
  throw new Error(`niet gezien binnen 10 s: ${wat}`);
}

/**
 * ⚠️ **De rem maakt de race vast in plaats van zeldzaam.** Anna en Ben reageerden op elkaar. Zonder sectie 3 van 0367
 *    wist een vertrekker eerst zijn éígen reactie en daarna die onder zijn weekafsluiting. Een derde sessie houdt Bens
 *    reactie vast. Ben vertrekt als eerste en wacht daarop; dan vertrekt Anna: zij wist haar eigen reactie en wacht op
 *    die van Ben. Laat de rem los, dan krijgt Ben de zijne en wil hij die van Anna: ze wachten op elkaar.
 *
 * ⚠️ De rem hoort dus op de reactie van wie het **eerst** vertrekt. Op die van Anna bleef deze test groen zonder de
 *    trigger, en bewaakte hij niets.
 */
describe.skipIf(!beschikbaar)('QS8-987 — twee buddy’s verwijderen tegelijk hun account', () => {
  it('geen van beide valt om op 40P01', async () => {
    const [anna, ben, gid] = [randomUUID(), randomUUID(), randomUUID()];
    const merk = `qs8987-${gid.slice(0, 8)}`;
    const wacht = (naam: string) =>
      wachtTot(
        `select count(*) = 1 from pg_stat_activity where application_name = '${merk}-${naam}' and wait_event_type = 'Lock'`,
        `${naam} wacht op een slot`,
      );
    const vertrek = (wie: string) =>
      `select set_config('request.jwt.claims', '{"sub":"${wie}","role":"authenticated"}', false);
       set role authenticated; select 'UIT ' || (verwijder_mijn_account() ->> 'ok');\n\\q`;

    psql(`
      insert into auth.users (id, email) values ('${anna}', '${anna}@proef.test'), ('${ben}', '${ben}@proef.test');
      insert into groups (id, name, invite_code) values ('${gid}', 'Samen weg', generate_invite_code());
      insert into group_members (group_id, user_id, role, status)
        values ('${gid}', '${anna}', 'admin', 'active'), ('${gid}', '${ben}', 'admin', 'active');
      insert into week_reviews (group_id, user_id, group_period_start, did_text)
        select '${gid}', u::uuid, (date_trunc('week', current_date) - interval '1 day')::date, 'x'
          from unnest(array['${anna}', '${ben}']) u;
      insert into week_review_replies (week_review_id, author_id, body)
        select r.id, case r.user_id when '${anna}' then '${ben}' else '${anna}' end::uuid, 'y'
          from week_reviews r where r.group_id = '${gid}';`);

    try {
      const rem = sessie(`${merk}-rem`);
      rem.schrijf(`begin; select 1 from week_review_replies where author_id = '${ben}' for update;`);
      await wachtTot(
        `select count(*) = 1 from pg_stat_activity where application_name = '${merk}-rem' and state = 'idle in transaction'`,
        'de rem houdt vast',
      );
      const b = sessie(`${merk}-ben`);
      b.schrijf(vertrek(ben));
      await wacht('ben');
      const a = sessie(`${merk}-anna`);
      a.schrijf(vertrek(anna));
      await wacht('anna');
      rem.schrijf('rollback;\n\\q');

      const uit = await Promise.all([a.klaar, b.klaar, rem.klaar]);
      expect(uit.join('\n')).not.toContain('deadlock detected');
      expect(uit[0]).toContain('UIT true');
      expect(uit[1]).toContain('UIT true');
    } finally {
      psql(`delete from groups where id = '${gid}'; delete from auth.users where id in ('${anna}', '${ben}');`);
    }
  }, 60_000);
});
