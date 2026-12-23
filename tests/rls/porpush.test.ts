import { describe, expect, it } from 'vitest';

import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De pushmelding bij een por houdt zijn beloftes in de database — QS8-976, migratie 0370.
 *
 * ⚠️ **De belofte is er een van het geheel:** er gaat niets de deur uit zolang de vlag uit staat, zonder jouw opt-in of
 *    bij Samenvatting, en nooit over een por die je in de app niet zou zien. De job vraagt, `porpush_voor()` beslist en
 *    de trigger op `notifications_sent` houdt dezelfde grens. Elk geval hieronder leest allebei.
 *
 * ⚠️ **De poorten van `mijn_porren()` (0368) zijn hier overgeschreven en kunnen dus uit elkaar lopen.** Daarom leest elk
 *    geval over een por ook `mijn_porren()`: wat de app niet toont, mag niet bellen.
 *
 * ⚠️ Via psql met een rolwissel, zoals `groepsdigest.test.ts`. Elk scenario wordt teruggerold.
 *
 * IJKING: met de hand, één mutatie per grendel; de uitslagen staan in de PR-tekst.
 */

const TEST_TIMEOUT = 60_000;

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'porpush_voor'",
  import.meta.url,
);

const VLAG_AAN =
  'create or replace function public.porpush_aan() returns boolean language sql stable as $$ select true $$;';

/** Bob en Carol in één groep; Carol zei ja, wil de melding en kreeg een uur geleden een por van Bob. */
const KLAAR = `
  ${VLAG_AAN}
  update profiles set notify_por = true where id = pg_temp.id('carol');
  select pg_temp.por(interval '1 hour');`;

function scenario(opbouw: string): Record<string, string> {
  const sql = `
begin;
create temp table r (k text, v text);
create temp table w (naam text primary key, id uuid);
grant all on r, w to public;
create function pg_temp.poging(q text) returns text language plpgsql as $f$
begin execute q; return 'ok'; exception when others then return sqlstate; end $f$;
insert into w select 'bob', public.shim_maak_gebruiker('pp-bob-' || gen_random_uuid() || '@example.com', 'Bob');
insert into w select 'carol', public.shim_maak_gebruiker('pp-carol-' || gen_random_uuid() || '@example.com', 'Carol');
create function pg_temp.id(n text) returns uuid language sql as $f$ select id from w where naam = n $f$;
insert into groups (name, invite_code) values ('Porpush', substr(md5(random()::text), 1, 10));
insert into w select 'groep', id from groups where name = 'Porpush' order by created_at desc limit 1;
insert into group_members (group_id, user_id, role) select pg_temp.id('groep'), id, 'member' from w where naam <> 'groep';
create function pg_temp.zet(k text, v text) returns void language sql as $f$ insert into r values (k, v) $f$;
create function pg_temp.por(leeftijd interval) returns void language plpgsql as $f$
begin
  set local session_replication_role = replica;
  insert into groep_toestemming (group_id, user_id, antwoord, tekstversie)
    values (pg_temp.id('groep'), pg_temp.id('carol'), 'ja', 1) on conflict do nothing;
  insert into porren (gever_id, ontvanger_id, group_id, gever_datum, ontvanger_datum, created_at)
    values (pg_temp.id('bob'), pg_temp.id('carol'), pg_temp.id('groep'),
            (now() - leeftijd)::date, (now() - leeftijd)::date, now() - leeftijd);
  set local session_replication_role = origin;
end $f$;
-- Wat de job doet: vragen, en vastleggen. De twee antwoorden horen gelijk te zijn.
create function pg_temp.push(dag date default current_date) returns text language plpgsql as $f$
declare v_rpc boolean; v_insert text;
begin
  v_rpc := public.porpush_voor(pg_temp.id('carol'), dag);
  begin
    insert into notifications_sent (user_id, kind, local_date) values (pg_temp.id('carol'), 'por_received', dag);
    raise exception using errcode = 'ZZ999';
  exception when sqlstate 'ZZ999' then v_insert := 'ok'; when others then v_insert := sqlstate; end;
  return v_rpc::text || '/' || v_insert;
end $f$;
-- Wat de app Carol toont.
create function pg_temp.kaart() returns text language plpgsql as $f$
declare n int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('carol'), 'role', 'authenticated')::text, true);
  select count(*) into n from public.mijn_porren();
  perform set_config('request.jwt.claims', '', true);
  return n::text;
end $f$;
${opbouw}
select k || '=' || v from r order by k;
rollback;
`;
  const uit: Record<string, string> = {};
  for (const regel of psqlMetInvoer(sql).split('\n')) {
    const i = regel.indexOf('=');
    if (i > 0) uit[regel.slice(0, i)] = regel.slice(i + 1).trim();
  }
  return uit;
}

const JA = 'true/ok';
const NEE = 'false/P0001';

describe.skipIf(!beschikbaar)('de pushmelding bij een por (0370)', () => {
  it('staat uit zoals de migratie hem achterlaat, ook met opt-in en een verse por', () => {
    const u = scenario(`
      update profiles set notify_por = true where id = pg_temp.id('carol');
      select pg_temp.por(interval '1 hour');
      select pg_temp.zet('vlag', public.porpush_aan()::text);
      select pg_temp.zet('push', pg_temp.push());
    `);
    expect(u).toEqual({ vlag: 'false', push: NEE });
  }, TEST_TIMEOUT);

  it('komt met vlag, opt-in, Direct en een ongeziene por van vandaag', () => {
    const u = scenario(`${KLAAR}
      select pg_temp.zet('push', pg_temp.push());
      select pg_temp.zet('kaart', pg_temp.kaart());
      select pg_temp.zet('antwoord', pg_get_function_result('public.porpush_voor(uuid,date)'::regprocedure));
    `);
    // Alleen ja of nee: geen gever, groep of aantal.
    expect(u).toEqual({ push: JA, kaart: '1', antwoord: 'boolean' });
  }, TEST_TIMEOUT);

  it.each([
    ['zonder opt-in', "update profiles set notify_por = false where id = pg_temp.id('carol')"],
    ['bij Samenvatting', "update profiles set meldingsrust = 'samenvatting' where id = pg_temp.id('carol')"],
    ['uit een gedempte groep', "insert into groep_demping (user_id, group_id) values (pg_temp.id('carol'), pg_temp.id('groep'))"],
  ])('zwijgt %s, terwijl de kaart in de app blijft', (_naam, wijziging) => {
    const u = scenario(`${KLAAR}
      ${wijziging};
      select pg_temp.zet('push', pg_temp.push());
      select pg_temp.zet('kaart', pg_temp.kaart());
    `);
    expect(u).toEqual({ push: NEE, kaart: '1' });
  }, TEST_TIMEOUT);

  it.each([
    ['een geziene por', "update porren set gezien_op = now() where ontvanger_id = pg_temp.id('carol')"],
    ['"niet porren"', "insert into por_uit (user_id) values (pg_temp.id('carol'))"],
    ['een ingetrokken ja', "update groep_toestemming set antwoord = 'nee' where user_id = pg_temp.id('carol')"],
    ['een vertrokken gever', "update group_members set status = 'inactive' where user_id = pg_temp.id('bob')"],
    ['een vertrokken ontvanger', "update group_members set status = 'inactive' where user_id = pg_temp.id('carol')"],
    ['een blokkade door de gever', "insert into user_blocks (blocker_id, blocked_id) values (pg_temp.id('bob'), pg_temp.id('carol'))"],
    ['een blokkade door de ontvanger', "insert into user_blocks (blocker_id, blocked_id) values (pg_temp.id('carol'), pg_temp.id('bob'))"],
  ])('zwijgt bij %s, net als de kaart in de app', (_naam, wijziging) => {
    const u = scenario(`${KLAAR}
      set local session_replication_role = replica;
      ${wijziging};
      set local session_replication_role = origin;
      select pg_temp.zet('push', pg_temp.push());
      select pg_temp.zet('kaart', pg_temp.kaart());
    `);
    expect(u).toEqual({ push: NEE, kaart: '0' });
  }, TEST_TIMEOUT);

  it('zwijgt over een por van 24 uur of ouder, en nog niet over een van 23 uur', () => {
    const u = scenario(`
      ${VLAG_AAN}
      update profiles set notify_por = true where id = pg_temp.id('carol');
      select pg_temp.por(interval '24 hours');
      select pg_temp.zet('oud', pg_temp.push());
      delete from porren;
      select pg_temp.por(interval '23 hours');
      select pg_temp.zet('jong', pg_temp.push());
    `);
    expect(u).toEqual({ oud: NEE, jong: JA });
  }, TEST_TIMEOUT);

  it('komt hooguit één keer per dag, en meldt dezelfde por de volgende dag niet nog eens', () => {
    const u = scenario(`${KLAAR}
      insert into notifications_sent (user_id, kind, local_date, sent_at)
        values (pg_temp.id('carol'), 'por_received', current_date, now() - interval '30 minutes');
      select pg_temp.zet('morgen_zelfde', pg_temp.push(current_date + 1));
      -- Een nieuwe por van ná die melding: vandaag niet meer, morgen wel.
      delete from porren;
      select pg_temp.por(interval '5 minutes');
      select pg_temp.zet('vandaag_nieuw', pg_temp.push());
      select pg_temp.zet('morgen_nieuw', pg_temp.push(current_date + 1));
    `);
    expect(u).toEqual({ morgen_zelfde: NEE, vandaag_nieuw: NEE, morgen_nieuw: JA });
  }, TEST_TIMEOUT);

  it('houdt één per dag ook zonder de trigger: de index en de lege ref_id', () => {
    const u = scenario(`${KLAAR}
      set local session_replication_role = replica;
      insert into notifications_sent (user_id, kind, local_date) values (pg_temp.id('carol'), 'por_received', current_date);
      select pg_temp.zet('tweede', pg_temp.poging(format(
        $q$insert into notifications_sent (user_id, kind, local_date) values (%L, 'por_received', current_date)$q$, pg_temp.id('carol'))));
      select pg_temp.zet('met_ref', pg_temp.poging(format(
        $q$insert into notifications_sent (user_id, kind, local_date, ref_type, ref_id)
           values (%L, 'por_received', current_date, 'group', %L)$q$, pg_temp.id('carol'), pg_temp.id('groep'))));
      set local session_replication_role = origin;
    `);
    expect(u).toEqual({ tweede: '23505', met_ref: '23514' });
  }, TEST_TIMEOUT);

  it('is opt-in, alleen voor jezelf leesbaar, en een client kan niets vragen of schrijven', () => {
    const u = scenario(`${KLAAR}
      select pg_temp.zet('standaard', (select notify_por::text from profiles where id = pg_temp.id('bob')));
      select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('bob'), 'role', 'authenticated')::text, true);
      set local role authenticated;
      select pg_temp.zet('eigen_lezen', (select notify_por::text from mijn_profiel));
      select pg_temp.zet('eigen_schrijven', pg_temp.poging('update profiles set notify_por = true where id = auth.uid()'));
      select pg_temp.zet('ander_lezen', pg_temp.poging('select notify_por from profiles'));
      with x as (update profiles set notify_por = false where id = pg_temp.id('carol') returning id)
        select pg_temp.zet('ander_schrijven', count(*)::text) from x;
      select pg_temp.zet('vlag_lezen', pg_temp.poging('select porpush_aan()'));
      select pg_temp.zet('rpc', pg_temp.poging('select porpush_voor(pg_temp.id(''carol''), current_date)'));
      select pg_temp.zet('bron_schrijven', pg_temp.poging('insert into notifications_sent (user_id, kind, local_date) values (auth.uid(), ''por_received'', current_date)'));
      reset role;
      set local role anon;
      select pg_temp.zet('anon_vlag', pg_temp.poging('select porpush_aan()'));
      reset role;
    `);
    expect(u).toEqual({
      standaard: 'false',
      eigen_lezen: 'false',
      eigen_schrijven: 'ok',
      ander_lezen: '42501',
      ander_schrijven: '0',
      vlag_lezen: 'ok',
      rpc: '42501',
      bron_schrijven: '42501',
      anon_vlag: '42501',
    });
  }, TEST_TIMEOUT);

  it('de verzender (service_role) mag vragen en vastleggen', () => {
    const u = scenario(`${KLAAR}
      grant execute on all functions in schema pg_temp to service_role;
      set local role service_role;
      select pg_temp.zet('push', pg_temp.push());
      reset role;
    `);
    expect(u.push).toBe(JA);
  }, TEST_TIMEOUT);
});
