import { describe, expect, it } from 'vitest';

import { proefCode, proefId } from './proefid';
import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een straf die al liep toen het doel "ja, gezondheid of verslaving" kreeg, vraagt "zo houden of intrekken" — QS8-982, V5, 0369.
 *
 * Twee beloften, en de tweede is de zwaarste:
 *   1. de vraag ontstaat precies bij die straffen, en alleen de eigenaar weet ervan;
 *   2. **zonder reactie blijft de straf gelden**: geen strafpad leest deze tabel.
 *
 * Alles draait als `authenticated` met de claims van de gebruiker, in één transactie die terugdraait.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-23-een-gezondheidsdoel-buiten-de-koppeling.md`.
 */

const STACK = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'houd_straf'",
  import.meta.url,
);

const A = proefId(1);
const B = proefId(2);
const GROEP = proefId(3);
const DOEL = proefId(4);

const als = (wie: string) =>
  `reset role; select set_config('request.jwt.claims', '{"sub":"${wie}","role":"authenticated"}', true) \\g /dev/null
set local role authenticated;`;
const beheer = `reset role; select set_config('request.jwt.claims', '', true) \\g /dev/null`;

const straf = (type = 'penalty', getuige = `'${GROEP}', null`) =>
  `insert into commitments (goal_id, type, body, beneficiary_group_id, beneficiary_user_id, confirmed_at)
   values ('${DOEL}', '${type}', 'ik trakteer', ${getuige}, now());`;
const antwoord = (keuze: string) =>
  `insert into doel_gevoeligheid (goal_id, antwoord) values ('${DOEL}', '${keuze}')
   on conflict (goal_id) do update set antwoord = excluded.antwoord;`;
const DE_STRAF = `(select id from commitments where goal_id = '${DOEL}' and type = 'penalty' and status <> 'cancelled')`;
const VRAGEN = `select 'vragen=' || count(*) || ' open=' || count(*) filter (where gehouden_op is null) from doel_strafvraag;`;
/** `houd_straf()` met een id dat de beheerder opzocht: een ander kan de straf zelf niet lezen. */
const HOUD = (ja = 'true') => `select 'houd=' || houd_straf(current_setting('proef.straf')::uuid, ${ja})::text;`;
const ONTHOUD = `${beheer}
select set_config('proef.straf', ${DE_STRAF}::text, true) \\g /dev/null`;

function speel(...stappen: string[]): string[] {
  const uit = psqlMetInvoer(`begin;
    insert into auth.users (id, email) values ('${A}', '${A}@voorbeeld.test'), ('${B}', '${B}@voorbeeld.test');
    insert into profiles (id, display_name, tz) values ('${A}', 'Anna', 'UTC'), ('${B}', 'Bob', 'UTC')
      on conflict (id) do update set display_name = excluded.display_name;
    insert into groups (id, name, invite_code, created_by) values ('${GROEP}', 'Vrienden', '${proefCode('qs982', 1)}', '${A}');
    insert into group_members (group_id, user_id, status) values ('${GROEP}', '${A}', 'active'), ('${GROEP}', '${B}', 'active')
      on conflict do nothing;
    insert into goals (id, owner_id, title, category, target_date) values ('${DOEL}', '${A}', 'stoppen', 'fitness', '2099-01-01');
    ${stappen.join('\n')}
    rollback;`);
  return uit.split('\n').map((r) => r.trim()).filter((r) => r !== '');
}

/** De fouttekst van een blok dat hoort te weigeren. */
function weigert(...stappen: string[]): string {
  try {
    speel(...stappen);
  } catch (fout) {
    return String((fout as { stderr?: unknown }).stderr ?? fout);
  }
  return 'er werd niets geweigerd';
}

describe.skipIf(!STACK)('de vraag bij een straf van vóór het latere ja (0369)', () => {
  it('ontstaat bij een straf die al liep, met een groep of met een persoon als getuige', () => {
    expect(speel(als(A), straf(), antwoord('nee'), VRAGEN, antwoord('ja'), VRAGEN)).toEqual([
      'vragen=0 open=0',
      'vragen=1 open=1',
    ]);
    expect(speel(als(A), straf('penalty', `null, '${B}'`), antwoord('ja'), VRAGEN)).toEqual(['vragen=1 open=1']);
  });

  it('ontstaat ook bij een lopende weekbelofte', () => {
    const week = `insert into commitments (goal_id, type, body, beneficiary_group_id, confirmed_at, periode_start, periode_einde)
      select '${DOEL}', 'penalty', 'ik trakteer', '${GROEP}', now(),
             d::date, d::date + 7 from profiles p, generate_series(current_date - 6, current_date, interval '1 day') d
       where p.id = '${A}' and extract(isodow from d) % 7 = p.week_start_day % 7;`;
    expect(speel(beheer, week, als(A), antwoord('ja'), VRAGEN)).toEqual(['vragen=1 open=1']);
  });

  it('ontstaat niet bij een straf van ná het ja, ook niet als het ja opnieuw bewaard wordt (V1)', () => {
    expect(speel(als(A), antwoord('ja'), straf(), antwoord('ja'), VRAGEN)).toEqual(['vragen=0 open=0']);
  });

  it('ontstaat niet bij "liever niet", bij een beloning (V4) of bij een ingetrokken straf', () => {
    expect(speel(als(A), straf(), antwoord('liever_niet'), VRAGEN)).toEqual(['vragen=0 open=0']);
    expect(speel(als(A), straf('reward'), antwoord('ja'), VRAGEN)).toEqual(['vragen=0 open=0']);
    const ingetrokken = `update commitments set status = 'cancelled' where goal_id = '${DOEL}';`;
    expect(speel(als(A), straf(), ingetrokken, antwoord('ja'), VRAGEN)).toEqual(['vragen=0 open=0']);
  });

  it('zo houden legt de keuze vast, en vraagt na nee en weer ja niet opnieuw', () => {
    expect(
      speel(als(A), straf(), antwoord('ja'), ONTHOUD, als(A), HOUD(), VRAGEN, antwoord('nee'), antwoord('ja'), VRAGEN),
    ).toEqual(['houd={"ok": true}', 'vragen=1 open=0', 'vragen=1 open=0']);
  });

  it('zonder uitdrukkelijk ja wordt er niets vastgelegd', () => {
    for (const keuze of ['false', 'null']) {
      expect(speel(als(A), straf(), antwoord('ja'), ONTHOUD, als(A), HOUD(keuze), VRAGEN)).toEqual([
        'houd={"ok": false, "reason": "not_confirmed"}',
        'vragen=1 open=1',
      ]);
    }
  });

  it('een groepsgenoot ziet de vraag niet, en krijgt op houd_straf hetzelfde antwoord met en zonder vraag', () => {
    const metVraag = speel(als(A), straf(), antwoord('ja'), ONTHOUD, als(B), VRAGEN, HOUD(), als(A), VRAGEN);
    expect(metVraag).toEqual(['vragen=0 open=0', 'houd={"ok": false, "reason": "not_found"}', 'vragen=1 open=1']);
    const zonderVraag = speel(als(A), straf(), antwoord('nee'), ONTHOUD, als(B), HOUD());
    expect(zonderVraag).toEqual(['houd={"ok": false, "reason": "not_found"}']);
  });

  it('niemand schrijft de tabel zelf, ook de eigenaar niet', () => {
    const basis = [als(A), straf(), antwoord('ja')];
    expect(weigert(...basis, `update doel_strafvraag set gehouden_op = now();`)).toContain('permission denied');
    expect(weigert(...basis, `delete from doel_strafvraag;`)).toContain('permission denied');
    expect(weigert(...basis, `insert into doel_strafvraag (commitment_id, user_id) select ${DE_STRAF}, '${A}';`)).toContain(
      'permission denied',
    );
  });

  it('zonder reactie blijft de straf gelden: ze wordt verschuldigd, en de getuige leest haar', () => {
    const verstreken = `${beheer}
update goals set target_date = current_date - 5 where id = '${DOEL}';
      update commitments set created_at = now() - interval '2 days' where goal_id = '${DOEL}';
      select maak_straffen_verschuldigd('${A}') \\g /dev/null`;
    const stand = `select 'getuige leest=' || count(*) from commitments where goal_id = '${DOEL}' and status = 'due';`;
    expect(speel(als(A), straf(), antwoord('ja'), verstreken, als(B), stand)).toEqual(['getuige leest=1']);
  });

  it('na het verschuldigd worden is er niets meer te kiezen', () => {
    const due = `${ONTHOUD}
update commitments set status = 'due' where goal_id = '${DOEL}';`;
    expect(speel(als(A), straf(), antwoord('ja'), due, als(A), HOUD())).toEqual([
      'houd={"ok": false, "reason": "al_beslist"}',
    ]);
  });

  it('intrekken loopt over de gewone weg, en de getuige krijgt niets te zien', () => {
    const intrekken = `update commitments set status = 'cancelled' where goal_id = '${DOEL}';`;
    const ziet = `select 'getuige ziet=' || (select count(*) from commitments where goal_id = '${DOEL}')
      || '/' || (select count(*) from chat_messages where group_id = '${GROEP}' and system_event like 'commitment%');`;
    expect(speel(als(A), straf(), antwoord('ja'), intrekken, als(B), ziet)).toEqual(['getuige ziet=0/0']);
  });

  it('de tabel staat niet in de realtime-publicatie', () => {
    expect(speel(`select 'realtime=' || count(*) from pg_publication_tables where tablename = 'doel_strafvraag';`)).toEqual([
      'realtime=0',
    ]);
  });
});
