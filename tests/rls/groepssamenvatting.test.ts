import { describe, expect, it } from 'vitest';

import { psql, psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De avondsamenvatting houdt haar beloftes in de database — QS8-938, migratie 0368.
 *
 * ⚠️ **De belofte is een eigenschap van het geheel:** wie `samenvatting` koos krijgt hoogstens één
 *    melding per avond, nooit een losse ernaast, alleen met toestemming, en er is nooit een gemiste
 *    week uit af te leiden. De RPC kiest en de trigger bewaakt; deze test voert ze door één echte
 *    database en kijkt alleen naar wat eruit komt.
 *
 * ⚠️ Via psql met een rolwissel, zelfde opzet en zelfde grens als `groepsdigest.test.ts`. Elk
 *    scenario draait in één transactie die wordt teruggerold.
 *
 * IJKING: met de hand, één mutatie per grendel; de uitslagen staan in het beslisdocument.
 */

const TEST_TIMEOUT = 60_000;

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'groepssamenvatting_voor'",
  import.meta.url,
);

const VLAG_AAN = `
  create or replace function public.groepsdigest_aan() returns boolean language sql stable as $$ select true $$;`;
/** Vlag aan, en iedereen gaf toestemming en koos de samenvatting. */
const ALLES_AAN = `${VLAG_AAN}
  update public.profiles set notify_group_digest = true, meldingsrust = 'samenvatting' where id in (select id from w);`;

const SAMENVATTING = `insert into notifications_sent (user_id, kind, local_date) values (pg_temp.id(''carol''), ''group_summary'', current_date)`;

function scenario(opbouw: string): Record<string, string> {
  const sql = `
begin;
create temp table r (k text, v text);
create temp table w (naam text primary key, id uuid);
grant all on r, w to public;
create function pg_temp.poging(q text) returns text language plpgsql as $f$
begin execute q; return 'ok'; exception when others then return sqlstate; end $f$;
create function pg_temp.maak_groep(p_naam text) returns uuid language plpgsql as $f$
declare g uuid;
begin
  insert into public.groups (name, invite_code) values (p_naam, substr(md5(random()::text), 1, 10)) returning id into g;
  insert into public.group_members (group_id, user_id, role, joined_at) select g, id, 'member', now() - interval '9 days' from w;
  return g;
end $f$;
insert into w select 'bob', public.shim_maak_gebruiker('gs-bob-' || gen_random_uuid() || '@example.com', 'Bob');
insert into w select 'carol', public.shim_maak_gebruiker('gs-carol-' || gen_random_uuid() || '@example.com', 'Carol');
insert into w select 'dave', public.shim_maak_gebruiker('gs-dave-' || gen_random_uuid() || '@example.com', 'Dave');
create function pg_temp.id(n text) returns uuid language sql as $f$ select id from w where naam = n $f$;
create function pg_temp.g(n text) returns uuid language sql as $f$ select id from groups where name = n $f$;
create function pg_temp.bericht(g uuid, ev text, wie text, leeftijd interval, door text default null) returns void language plpgsql as $f$
begin
  -- De servertijdstempeltrigger (0173) zet created_at op now(); hier is het verleden nodig.
  set local session_replication_role = replica;
  insert into public.chat_messages (group_id, type, body, system_event, subject_id, actor_id, created_at)
  values (g, 'system', ev, ev, pg_temp.id(wie), pg_temp.id(door), now() - leeftijd);
  set local session_replication_role = origin;
end $f$;
create function pg_temp.zet(k text, v text) returns void language sql as $f$ insert into r values (k, v) $f$;
create function pg_temp.voor(n text, van interval default '24 hours', tot interval default '0') returns text language sql as $f$
  select coalesce(string_agg(groepsnaam, ',' order by rij), '') from (
    select groepsnaam, row_number() over () as rij
    from public.groepssamenvatting_voor(pg_temp.id(n), now() - van, now() - tot)) x $f$;
create function pg_temp.los(n text) returns text language sql as $f$
  select coalesce(string_agg(groepsnaam, ',' order by groepsnaam), '') from public.groepsdigest_voor(pg_temp.id(n), current_date) $f$;
${opbouw}
select k || '=' || coalesce(v, '') from r order by k;
rollback;
`;
  const uit: Record<string, string> = {};
  for (const regel of psqlMetInvoer(sql).split('\n')) {
    const i = regel.indexOf('=');
    if (i > 0) uit[regel.slice(0, i)] = regel.slice(i + 1).trim();
  }
  return uit;
}

describe.skipIf(!beschikbaar)('de avondsamenvatting (0368)', () => {
  it('staat uit zolang de vlag uit staat, ook met toestemming en keuze', () => {
    const u = scenario(`
      update profiles set notify_group_digest = true, meldingsrust = 'samenvatting' where id in (select id from w);
      select pg_temp.bericht(pg_temp.maak_groep('Uit'), 'completion_approved', 'bob', '2 hours');
      select pg_temp.zet('vlag', groepsdigest_aan()::text);
      select pg_temp.zet('rpc', pg_temp.voor('carol'));
      select pg_temp.zet('insert', pg_temp.poging('${SAMENVATTING}'));
    `);
    expect(u.vlag).toBe('false');
    expect(u.rpc).toBe('');
    expect(u.insert).toBe('P0001');
  }, TEST_TIMEOUT);

  it('vraagt de toestemming én de keuze, in de RPC en in de trigger', () => {
    const u = scenario(`${VLAG_AAN}
      select pg_temp.bericht(pg_temp.maak_groep('Keuze'), 'completion_approved', 'bob', '2 hours');
      update profiles set meldingsrust = 'samenvatting' where id = pg_temp.id('carol');
      select pg_temp.zet('zonder_toestemming', pg_temp.voor('carol'));
      select pg_temp.zet('zonder_toestemming_insert', pg_temp.poging('${SAMENVATTING}'));
      update profiles set notify_group_digest = true, meldingsrust = 'direct' where id = pg_temp.id('carol');
      select pg_temp.zet('direct', pg_temp.voor('carol'));
      select pg_temp.zet('direct_insert', pg_temp.poging('${SAMENVATTING}'));
      update profiles set meldingsrust = 'samenvatting' where id = pg_temp.id('carol');
      select pg_temp.zet('beide', pg_temp.voor('carol'));
      select pg_temp.zet('beide_insert', pg_temp.poging('${SAMENVATTING}'));
    `);
    expect(u.zonder_toestemming).toBe('');
    expect(u.zonder_toestemming_insert).toBe('P0001');
    expect(u.direct).toBe('');
    expect(u.direct_insert).toBe('P0001');
    expect(u.beide).toBe('Keuze');
    expect(u.beide_insert).toBe('ok');
  }, TEST_TIMEOUT);

  it('geeft nooit een samenvatting én een losse melding: de keuze sluit de ander uit', () => {
    const u = scenario(`${ALLES_AAN}
      select pg_temp.bericht(pg_temp.maak_groep('Een van twee'), 'completion_approved', 'bob', '2 hours');
      select pg_temp.zet('s_samenvatting', pg_temp.voor('carol'));
      select pg_temp.zet('s_los', pg_temp.los('carol'));
      select pg_temp.zet('s_los_insert', pg_temp.poging(format('insert into notifications_sent (user_id, kind, local_date, ref_type, ref_id) values (%L, ''group_digest'', current_date, ''group'', %L)', pg_temp.id('carol'), pg_temp.g('Een van twee'))));
      update profiles set meldingsrust = 'direct' where id = pg_temp.id('carol');
      select pg_temp.zet('d_samenvatting', pg_temp.voor('carol'));
      select pg_temp.zet('d_los', pg_temp.los('carol'));
    `);
    expect(u.s_samenvatting).toBe('Een van twee');
    expect(u.s_los).toBe('');
    expect(u.s_los_insert).toBe('P0001');
    expect(u.d_samenvatting).toBe('');
    expect(u.d_los).toBe('Een van twee');
  }, TEST_TIMEOUT);

  it('vertelt na een wissel van keuze hetzelfde nieuws niet nog een keer', () => {
    // Twaalf en elf uur geleden: buiten de tien uur, zodat alleen "al verteld" hier iets tegenhoudt.
    const u = scenario(`${ALLES_AAN}
      select pg_temp.bericht(pg_temp.maak_groep('Verteld'), 'completion_approved', 'bob', '13 hours');
      select pg_temp.bericht(pg_temp.maak_groep('Nieuw'), 'completion_approved', 'bob', '13 hours');
      update profiles set meldingsrust = 'direct' where id = pg_temp.id('carol');
      insert into notifications_sent (user_id, kind, local_date, ref_type, ref_id, sent_at)
        values (pg_temp.id('carol'), 'group_digest', current_date - 1, 'group', pg_temp.g('Verteld'), now() - interval '12 hours');
      update profiles set meldingsrust = 'samenvatting' where id = pg_temp.id('carol');
      select pg_temp.zet('naar_samenvatting', pg_temp.voor('carol'));
      insert into notifications_sent (user_id, kind, local_date, sent_at)
        values (pg_temp.id('carol'), 'group_summary', current_date - 1, now() - interval '11 hours');
      update profiles set meldingsrust = 'direct' where id = pg_temp.id('carol');
      select pg_temp.zet('naar_direct', pg_temp.los('carol'));
    `);
    expect(u.naar_samenvatting).toBe('Nieuw');
    expect(u.naar_direct).toBe('');
  }, TEST_TIMEOUT);

  it('geeft ook op de avond van een wissel het een of het ander, in beide richtingen', () => {
    const los = (naam: string) =>
      `pg_temp.poging(format('insert into notifications_sent (user_id, kind, local_date, ref_type, ref_id) values (%L, ''group_digest'', current_date, ''group'', %L)', pg_temp.id('carol'), pg_temp.g('${naam}')))`;
    const u = scenario(`${ALLES_AAN}
      select pg_temp.bericht(pg_temp.maak_groep('Een'), 'completion_approved', 'bob', '2 hours');
      select pg_temp.bericht(pg_temp.maak_groep('Twee'), 'completion_approved', 'bob', '20 minutes');
      update profiles set meldingsrust = 'direct' where id = pg_temp.id('carol');
      select pg_temp.zet('a_los', ${los('Een')});
      update profiles set meldingsrust = 'samenvatting' where id = pg_temp.id('carol');
      select pg_temp.zet('a_rpc', pg_temp.voor('carol'));
      select pg_temp.zet('a_insert', pg_temp.poging('${SAMENVATTING}'));
      delete from notifications_sent where user_id = pg_temp.id('carol');
      insert into notifications_sent (user_id, kind, local_date, sent_at)
        values (pg_temp.id('carol'), 'group_summary', current_date, now() - interval '1 hour');
      update profiles set meldingsrust = 'direct' where id = pg_temp.id('carol');
      select pg_temp.zet('b_rpc', pg_temp.los('carol'));
      select pg_temp.zet('b_insert', ${los('Twee')});
      select pg_temp.zet('sleutels', string_agg(coalesce(substring(pg_get_functiondef(oid) from 'hashtextextended\\(''([a-z_]+:)'), 'geen'), ','))
        from pg_proc where proname in ('notifications_sent_groepssamenvatting_grens', 'notifications_sent_groepsdigest_grens');
    `);
    expect(u.a_los).toBe('ok');
    expect(u.a_rpc).toBe('');
    expect(u.a_insert).toBe('P0001');
    expect(u.b_rpc).toBe('');
    expect(u.b_insert).toBe('P0001');
    // Eén slot voor beide soorten, anders zien twee gelijktijdige runs elkaar niet.
    expect(u.sleutels).toBe('groepsnieuws:,groepsnieuws:');
  }, TEST_TIMEOUT);

  it('vertelt een venster dat al verteld is niet nog eens, ook niet na tien uur', () => {
    // Stille uren tot 08:00: verstuurd om 08:30, en om 19:00 geldt nog steeds hetzelfde venster.
    const u = scenario(`${ALLES_AAN}
      select pg_temp.bericht(pg_temp.maak_groep('Ochtend'), 'completion_approved', 'bob', '14 hours');
      insert into notifications_sent (user_id, kind, local_date, sent_at)
        values (pg_temp.id('carol'), 'group_summary', current_date, now() - interval '10 hours 30 minutes');
      select pg_temp.zet('zelfde_venster', pg_temp.voor('carol', '35 hours', '11 hours'));
      select pg_temp.bericht(pg_temp.g('Ochtend'), 'goal_completed', 'bob', '3 hours');
      select pg_temp.zet('volgend_venster', pg_temp.voor('carol', '11 hours', '0'));
    `);
    expect(u.zelfde_venster).toBe('');
    expect(u.volgend_venster).toBe('Ochtend');
  }, TEST_TIMEOUT);

  it('is er hoogstens één per avond, ook als de lokale datum door een tijdzonewissel verspringt', () => {
    const u = scenario(`${ALLES_AAN}
      select pg_temp.bericht(pg_temp.maak_groep('Eenmaal'), 'completion_approved', 'bob', '2 hours');
      insert into notifications_sent (user_id, kind, local_date) values (pg_temp.id('carol'), 'group_summary', current_date);
      select pg_temp.zet('rpc_na', pg_temp.voor('carol'));
      select pg_temp.zet('andere_datum', pg_temp.poging(replace('${SAMENVATTING}', 'current_date', 'current_date + 1')));
      -- Twee tijdzones naar het westen: een nieuw venster met nieuw nieuws, twee uur na de vorige.
      update notifications_sent set sent_at = now() - interval '2 hours' where kind = 'group_summary';
      select pg_temp.bericht(pg_temp.g('Eenmaal'), 'goal_completed', 'bob', '1 hour');
      select pg_temp.zet('rpc_westwaarts', pg_temp.voor('carol'));
      update notifications_sent set sent_at = now() - interval '11 hours' where kind = 'group_summary';
      select pg_temp.zet('zelfde_datum', pg_temp.poging('${SAMENVATTING}'));
      select pg_temp.zet('volgende_dag', pg_temp.poging(replace('${SAMENVATTING}', 'current_date', 'current_date + 1')));
    `);
    expect(u.rpc_na).toBe('');
    expect(u.rpc_westwaarts).toBe('');
    expect(u.andere_datum).toBe('P0001');
    expect(u.zelfde_datum).toBe('23505');
    expect(u.volgende_dag).toBe('ok');
  }, TEST_TIMEOUT);

  it('kan geen groep in de verzendrij bewaren', () => {
    const u = scenario(`${ALLES_AAN}
      select pg_temp.maak_groep('Ref');
      select pg_temp.zet('met_ref', pg_temp.poging(format('insert into notifications_sent (user_id, kind, local_date, ref_type, ref_id) values (%L, ''group_summary'', current_date, ''group'', %L)', pg_temp.id('carol'), pg_temp.g('Ref'))));
    `);
    expect(u.met_ref).toBe('23514');
  }, TEST_TIMEOUT);

  it('maakt geen tegenslag afleidbaar, in een beschermde en een open groep gelijk', () => {
    const u = scenario(`${ALLES_AAN}
      select pg_temp.maak_groep('Tegenslag');
      select pg_temp.bericht(pg_temp.g('Tegenslag'), e, 'bob', '3 hours')
        from unnest(array['completion_pending','deadline_requested','commitment_due','commitment_unlocked',
                          'group_sleeping','member_joined','milestone_done','chain_milestone']) e;
      select pg_temp.zet('a_beschermd', pg_temp.voor('carol'));
      update groups set zichtbaarheid = 'open' where name = 'Tegenslag';
      select pg_temp.zet('a_open', pg_temp.voor('carol'));
      select pg_temp.bericht(pg_temp.g('Tegenslag'), 'goal_completed', 'bob', '3 hours');
      select pg_temp.zet('b_open', pg_temp.voor('carol'));
      update groups set zichtbaarheid = 'beschermd' where name = 'Tegenslag';
      select pg_temp.zet('b_beschermd', pg_temp.voor('carol'));
      select pg_temp.zet('kolommen', pg_get_function_result('public.groepssamenvatting_voor(uuid,timestamptz,timestamptz)'::regprocedure));
    `);
    expect(u.a_beschermd).toBe('');
    expect(u.a_open).toBe('');
    expect(u.b_open).toBe('Tegenslag');
    expect(u.b_beschermd).toBe('Tegenslag');
    // Geen persoon, aantal of tijdstip in de uitvoer.
    expect(u.kolommen).toBe('TABLE(group_id uuid, groepsnaam text)');
  }, TEST_TIMEOUT);

  it('laat gedempt, slapend, verlaten, te klein, eigen nieuws, eigen klik en van vóór je lidmaatschap weg', () => {
    const u = scenario(`${ALLES_AAN}
      select pg_temp.bericht(pg_temp.maak_groep(n), 'completion_approved', 'bob', '2 hours')
        from unnest(array['Goed','Gedempt','Slaapt','Verlaten','Twee','Laat']) n;
      select pg_temp.bericht(pg_temp.maak_groep('Eigen'), 'completion_approved', 'carol', '2 hours');
      select pg_temp.bericht(pg_temp.maak_groep('Klik'), 'completion_approved', 'bob', '2 hours', 'carol');
      insert into groep_demping (user_id, group_id) values (pg_temp.id('carol'), pg_temp.g('Gedempt'));
      update groups set status = 'sleeping' where name = 'Slaapt';
      update group_members set status = 'inactive' where user_id = pg_temp.id('carol') and group_id = pg_temp.g('Verlaten');
      -- Een vierde lid: zonder hem zakt "Verlaten" onder de drie actieve leden en vangt díe regel het af.
      insert into group_members (group_id, user_id, role) values (pg_temp.g('Verlaten'),
        shim_maak_gebruiker('gs-erin-' || gen_random_uuid() || '@example.com', 'Erin'), 'member');
      update group_members set status = 'inactive' where user_id = pg_temp.id('dave') and group_id = pg_temp.g('Twee');
      update group_members set joined_at = now() - interval '1 hour' where user_id = pg_temp.id('carol') and group_id = pg_temp.g('Laat');
      select pg_temp.zet('carol', pg_temp.voor('carol'));
      select pg_temp.zet('teamgroep', (position('not public.is_teamgroep(g.id)' in
        pg_get_functiondef('public.groepssamenvatting_voor(uuid,timestamptz,timestamptz)'::regprocedure)) > 0)::text);
    `);
    expect(u.carol).toBe('Goed');
    expect(u.teamgroep).toBe('true');
  }, TEST_TIMEOUT);

  it('noemt elk nieuws in precies één venster, met het nieuwste eerst, en wacht het intrekvenster af', () => {
    const u = scenario(`${ALLES_AAN}
      select pg_temp.bericht(pg_temp.maak_groep('Oud'), 'completion_approved', 'bob', '30 hours');
      select pg_temp.bericht(pg_temp.maak_groep('Rand'), 'completion_approved', 'bob', '24 hours 5 minutes');
      select pg_temp.bericht(pg_temp.maak_groep('A eerder'), 'completion_approved', 'bob', '9 hours');
      select pg_temp.bericht(pg_temp.maak_groep('B later'), 'completion_approved', 'bob', '2 hours');
      select pg_temp.bericht(pg_temp.maak_groep('Jong'), 'completion_approved', 'bob', '1 minute');
      select pg_temp.zet('gisteren', pg_temp.voor('carol', '48 hours', '24 hours'));
      select pg_temp.zet('vandaag', pg_temp.voor('carol'));
      select pg_temp.zet('toekomst', pg_temp.voor('carol', '1 hour', '-20 hours'));
      select pg_temp.zet('te_breed', pg_temp.voor('carol', '72 hours'));
    `);
    expect(u.gisteren).toBe('Oud');
    expect(u.vandaag).toBe('B later,A eerder,Rand');
    // Een venster dat in de toekomst eindigt, haalt het intrekvenster niet onderuit.
    expect(u.toekomst).toBe('');
    expect(u.te_breed).toBe('');
  }, TEST_TIMEOUT);

  it('is dicht voor een client, en gaat mee met het account', () => {
    const u = scenario(`${ALLES_AAN}
      insert into notifications_sent (user_id, kind, local_date) values (pg_temp.id('carol'), 'group_summary', current_date);
      select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id('carol'), 'role', 'authenticated')::text, true);
      set local role authenticated;
      select pg_temp.zet('rpc', pg_temp.poging('select * from groepssamenvatting_voor(auth.uid(), now() - interval ''1 day'', now())'));
      select pg_temp.zet('schrijven', pg_temp.poging('insert into notifications_sent (user_id, kind, local_date) values (auth.uid(), ''group_summary'', current_date)'));
      select pg_temp.zet('verwijderen', pg_temp.poging('select verwijder_mijn_account()'));
      reset role;
      select pg_temp.zet('over', (select count(*) from notifications_sent where user_id = pg_temp.id('carol'))::text);
      select pg_temp.zet('profiel_over', (select count(*) from profiles where id = pg_temp.id('carol'))::text);
    `);
    expect(u.rpc).toBe('42501');
    expect(u.schrijven).toBe('42501');
    expect(u.verwijderen).toBe('ok');
    expect(u.profiel_over).toBe('0');
    expect(u.over).toBe('0');
  }, TEST_TIMEOUT);

  it('leest de keuze alleen waar dat hoort: bron en toegang van de functies', () => {
    const uitvoerders = psql(
      "select string_agg(r, ',' order by r) from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r, 'public.groepssamenvatting_voor(uuid,timestamptz,timestamptz)', 'execute')",
    );
    expect(uitvoerders).toBe('service_role');
    const bron = psql("select pg_get_functiondef('public.groepssamenvatting_voor(uuid,timestamptz,timestamptz)'::regprocedure)");
    expect(bron).not.toContain('zichtbaarheid');
    expect(bron).toContain('groepsdigest_gebeurtenissen()');
  }, TEST_TIMEOUT);
});
