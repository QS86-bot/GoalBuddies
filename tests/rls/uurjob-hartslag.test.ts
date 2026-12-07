import { describe, expect, it } from 'vitest';

import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * De uurjobs op `pg_cron`: wat er de deur uitgaat, en wat de hartslag telt — QS8-835,
 * migratie 0345.
 *
 * ⚠️⚠️ **De naad is tussen `roep_uurjob_aan()` en de Edge Function.** Die functie
 *    stuurt een verzoek dat `toegangVan()` in `src/shared/aanroeper` moet
 *    doorlaten: de anon-key als Bearer en het cron-geheim in `x-cron-geheim`. Elk
 *    onderdeel kan apart kloppen terwijl de header een andere naam draagt dan de
 *    functie leest. Deze test leest daarom de headernaam uit dezelfde constante
 *    (`CRON_HEADER`) en niet uit een letterlijke tekst.
 *
 * ⚠️ **`pg_net` en Vault worden nagespeeld.** CI bouwt op een kale Postgres 16, en
 *    daar bestaan ze niet. De nabootsing heeft dezelfde namen en kolommen als het
 *    platform (`net.http_post` met benoemde argumenten, `net._http_response`,
 *    `vault.decrypted_secrets`). Draait de suite tegen een Supabase-stack waar ze
 *    wél bestaan, dan slaat dit bestand zichzelf over: de echte extensies vervangen
 *    is geen test meer.
 *
 * ⚠️ Alles in één transactie met een `rollback`: de nabootsing blijft nooit staan.
 */

const beschikbaar = stackBeschikbaarOfFaal(
  `select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'roep_uurjob_aan'`,
  import.meta.url,
);

const zonderEchtePlatform =
  beschikbaar &&
  psqlMetInvoer(`select (to_regnamespace('net') is null and to_regnamespace('vault') is null)::int;`).trim() === '1';

const URL = 'https://wehgocadxehottiiyvsc.supabase.co';
const GEHEIM = 'g'.repeat(64);

/** De nabootsing van `pg_net` en Vault, met het verzoek in een tabel. */
const NABOOTSING = `
create schema net;
create table net.verzoeken (id bigserial primary key, url text, headers jsonb, body jsonb, timeout_milliseconds integer);
create table net._http_response (id bigint, status_code integer, content text, timed_out boolean, error_msg text,
                                 created timestamptz not null default now());
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
                              headers jsonb default '{}', timeout_milliseconds integer default 2000)
returns bigint language sql as $f$
  insert into net.verzoeken (url, headers, body, timeout_milliseconds)
  values (url, headers, body, timeout_milliseconds) returning id
$f$;
create schema vault;
create table vault.decrypted_secrets (name text, decrypted_secret text);
`;

function geheimen(url = URL): string {
  return `insert into vault.decrypted_secrets values
    ('uurjobs_project_url', '${url}'), ('uurjobs_anon_key', 'anon.jwt.sleutel'), ('uurjobs_cron_geheim', '${GEHEIM}');`;
}

/** Een opstelling in één transactie; geeft stdout of de foutmelding terug. */
function meet(sql: string): string {
  try {
    return psqlMetInvoer(`begin;\n${NABOOTSING}\n${sql}\nrollback;`);
  } catch (fout) {
    return fout instanceof Error ? fout.message : String(fout);
  }
}

describe.skipIf(!zonderEchtePlatform)('de uurjobs op pg_cron (0345)', () => {
  const TIMEOUT = 30_000;

  it(
    'stuurt de anon-key als Bearer en het cron-geheim in de header die de functie leest',
    async () => {
      const { CRON_HEADER } = await import('../../src/shared/aanroeper');
      const uit = meet(`${geheimen()}
        select public.roep_uurjob_aan('rollover');
        select url || '|' || (headers->>'Authorization') || '|' || coalesce(headers->>'${CRON_HEADER}', 'GEEN') || '|' ||
               timeout_milliseconds from net.verzoeken;`);
      expect(uit).toContain(`${URL}/functions/v1/rollover|Bearer anon.jwt.sleutel|${GEHEIM}|240000`);
    },
    TIMEOUT,
  );

  it(
    'zet de timeout boven de wandklok van de functie, nooit op de standaard van twee seconden',
    () => {
      const uit = meet(`${geheimen()}
        select public.roep_uurjob_aan('notificaties');
        select 'timeout=' || timeout_milliseconds from net.verzoeken;`);
      expect(uit).toMatch(/timeout=(\d+)/);
      expect(Number(/timeout=(\d+)/.exec(uit)?.[1])).toBeGreaterThanOrEqual(240_000);
    },
    TIMEOUT,
  );

  it(
    'faalt luid zonder geheim, bij een vreemde host en bij een onbekende job, en noemt het geheim nooit',
    () => {
      const zonder = meet(`select public.roep_uurjob_aan('rollover');`);
      expect(zonder).toMatch(/Vault-geheim ontbreekt/);

      // Een vreemde host en een ánder Supabase-project (security-review, punt 6).
      for (const host of ['https://aanvaller.example.com', 'https://anderproject.supabase.co', `${URL}.evil`]) {
        const vreemd = meet(`${geheimen(host)} select public.roep_uurjob_aan('rollover');`);
        expect(vreemd).toMatch(/uurjobs_project_url is niet/);
        expect(vreemd).not.toContain(GEHEIM);
      }

      const onbekend = meet(`${geheimen()} select public.roep_uurjob_aan('doelcoach');`);
      expect(onbekend).toMatch(/onbekende uurjob/);
    },
    TIMEOUT,
  );

  it(
    'telt alleen een 200 met ok:true en zonder volledig:false als geslaagd, ook als timed_out leeg blijft',
    () => {
      const uit = meet(`${geheimen()}
        select public.roep_uurjob_aan('rollover') from generate_series(1, 5);
        insert into net._http_response (id, status_code, content, timed_out, error_msg) values
          (1, 200, '{"ok":true,"volledig":true}', null, null),
          (2, 200, '{"ok":true,"volledig":false}', null, null),
          (3, 500, '{"error":"x"}', null, null),
          (4, null, null, null, 'Timeout of 240000 ms reached');
        select job || ':' || aangevraagd || '/' || geslaagd || '/' || mislukt || '/' || open
          from public.uurjob_hartslag(24);`);
      expect(uit).toContain('rollover:5/1/3/1');
      expect(uit).toContain('notificaties:0/0/0/0');
    },
    TIMEOUT,
  );

  it(
    'telt per venster: een run van gisteren telt niet mee in 24 uur, en wat zes uur open bleef is mislukt',
    () => {
      const uit = meet(`${geheimen()}
        select public.roep_uurjob_aan('notificaties') from generate_series(1, 3);
        update public.uurjob_aanroepen set aangevraagd_op = now() - interval '25 hours' where request_id = 1;
        update public.uurjob_aanroepen set aangevraagd_op = now() - interval '7 hours'  where request_id = 2;
        insert into net._http_response (id, status_code, content) values (1, 200, '{"ok":true}'), (3, 200, '{"ok":true}');
        select job || ':' || aangevraagd || '/' || geslaagd || '/' || mislukt || '/' || open
          from public.uurjob_hartslag(24) where job = 'notificaties';
        select 'tweede=' || coalesce(fout, '-') from public.uurjob_aanroepen where request_id = 2;`);
      expect(uit).toContain('notificaties:2/1/1/0');
      expect(uit).toContain('tweede=geen antwoord binnen 6 uur');
    },
    TIMEOUT,
  );

  it(
    'is voor authenticated en anon niet aan te roepen en niet te lezen',
    () => {
      const uit = meet(`
        select 'roep_auth=' || has_function_privilege('authenticated', 'public.roep_uurjob_aan(text)', 'execute');
        select 'roep_service=' || has_function_privilege('service_role', 'public.roep_uurjob_aan(text)', 'execute');
        select 'hartslag_auth=' || has_function_privilege('authenticated', 'public.uurjob_hartslag(integer)', 'execute');
        select 'hartslag_anon=' || has_function_privilege('anon', 'public.uurjob_hartslag(integer)', 'execute');
        select 'hartslag_service=' || has_function_privilege('service_role', 'public.uurjob_hartslag(integer)', 'execute');
        select 'oogst_auth=' || has_function_privilege('authenticated', 'public.oogst_uurjob_antwoorden()', 'execute');
        select 'oogst_service=' || has_function_privilege('service_role', 'public.oogst_uurjob_antwoorden()', 'execute');
        select 'slot_auth=' || has_function_privilege('authenticated', 'public.neem_uurjob_slot(text)', 'execute');
        select 'slot_service=' || has_function_privilege('service_role', 'public.neem_uurjob_slot(text)', 'execute');
        select 'venster_auth=' || has_function_privilege('authenticated', 'public.sluit_uurjob_venster(text)', 'execute');
        select 'venster_anon=' || has_function_privilege('anon', 'public.sluit_uurjob_venster(text)', 'execute');
        select 'venster_service=' || has_function_privilege('service_role', 'public.sluit_uurjob_venster(text)', 'execute');
        select 'herkans_auth=' || has_function_privilege('authenticated', 'public.herkans_uurjob(text)', 'execute');
        select 'herkans_service=' || has_function_privilege('service_role', 'public.herkans_uurjob(text)', 'execute');
        select 'slottabel_auth=' || has_table_privilege('authenticated', 'public.uurjob_slot', 'select');
        select 'tabel_auth=' || has_table_privilege('authenticated', 'public.uurjob_aanroepen', 'select');`);
      expect(uit).toContain('roep_auth=false');
      expect(uit).toContain('roep_service=false');
      expect(uit).toContain('hartslag_auth=false');
      expect(uit).toContain('hartslag_anon=false');
      expect(uit).toContain('hartslag_service=true');
      expect(uit).toContain('oogst_auth=false');
      expect(uit).toContain('oogst_service=false');
      expect(uit).toContain('slot_auth=false');
      expect(uit).toContain('slot_service=true');
      expect(uit).toContain('venster_auth=false');
      expect(uit).toContain('venster_anon=false');
      expect(uit).toContain('venster_service=true');
      expect(uit).toContain('herkans_auth=false');
      expect(uit).toContain('herkans_service=false');
      expect(uit).toContain('slottabel_auth=false');
      expect(uit).toContain('tabel_auth=false');
    },
    TIMEOUT,
  );

  it(
    'geeft het slot van een job maar aan één run tegelijk, en weer vrij na de huurtermijn',
    () => {
      const uit = meet(`
        select 'een=' || public.neem_uurjob_slot('rollover');
        select 'twee=' || public.neem_uurjob_slot('rollover');
        select 'ander=' || public.neem_uurjob_slot('notificaties');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second' where job = 'rollover';
        select 'drie=' || public.neem_uurjob_slot('rollover');`);
      expect(uit).toContain('een=true');
      expect(uit).toContain('twee=false');
      expect(uit).toContain('ander=true');
      expect(uit).toContain('drie=true');
    },
    TIMEOUT,
  );

  // ⚠️⚠️ QS8-846 (0349): het gat zelf. Tot 0349 gaf deze reeks `na_sluiten=true`: de
  //    huur was om, en een tweede run in hetzelfde uur mocht alles opnieuw doen. Alles
  //    staat in één transactie, dus `now()` en het uurvenster liggen vast.
  it(
    'laat in een uur dat volledig gedraaid heeft geen tweede run toe, ook niet na de huur',
    () => {
      const uit = meet(`
        select 'een=' || public.neem_uurjob_slot('rollover');
        select 'sluit=' || public.sluit_uurjob_venster('rollover');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second' where job = 'rollover';
        select 'na_sluiten=' || public.neem_uurjob_slot('rollover');
        select 'ander=' || public.neem_uurjob_slot('notificaties');`);
      expect(uit).toContain('een=true');
      expect(uit).toContain('sluit=true');
      expect(uit).toContain('na_sluiten=false');
      // Het venster is per job: de notificaties houden hun eigen uur.
      expect(uit).toContain('ander=true');
    },
    TIMEOUT,
  );

  it(
    'geeft een afgekapte run in hetzelfde uur een herkansing na de huur, en het volgende uur weer vrij',
    () => {
      const uit = meet(`
        select 'een=' || public.neem_uurjob_slot('notificaties');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second' where job = 'notificaties';
        select 'herkansing=' || public.neem_uurjob_slot('notificaties');
        select 'sluit=' || public.sluit_uurjob_venster('notificaties');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second',
                                      venster_af = venster_af - interval '1 hour'
         where job = 'notificaties';
        select 'volgend_uur=' || public.neem_uurjob_slot('notificaties');
        select 'venster=' || (venster_lopend = date_trunc('hour', now(), 'UTC'))
          from public.uurjob_slot where job = 'notificaties';`);
      expect(uit).toContain('een=true');
      expect(uit).toContain('herkansing=true');
      expect(uit).toContain('sluit=true');
      expect(uit).toContain('volgend_uur=true');
      expect(uit).toContain('venster=true');
    },
    TIMEOUT,
  );

  it(
    'sluit niets zonder slot, sluit een venster maar één keer, en kent alleen de twee jobs',
    () => {
      const uit = meet(`
        select 'zonder_slot=' || public.sluit_uurjob_venster('rollover');
        select public.neem_uurjob_slot('rollover');
        select 'eerste=' || public.sluit_uurjob_venster('rollover');
        select 'tweede=' || public.sluit_uurjob_venster('rollover');`);
      expect(uit).toContain('zonder_slot=false');
      expect(uit).toContain('eerste=true');
      expect(uit).toContain('tweede=false');

      expect(meet(`select public.sluit_uurjob_venster('doelcoach');`)).toMatch(/onbekende uurjob/);
    },
    TIMEOUT,
  );

  // ⚠️⚠️ QS8-847 (0350): de herkansing. De hoofdrun nam het slot en werd afgekapt
  //    (geen `sluit`); na de huur gaat er om :15 een aanroep uit, en de Edge Function
  //    krijgt dan het slot. Is het uur al dicht, dan gaat er niets uit en komt er geen
  //    rij in het logboek: een lege herkansing mag de hartslag niet vullen.
  it(
    'herkanst een afgekapte run: één aanroep, als herkansing gelogd, en de functie krijgt het slot',
    () => {
      const uit = meet(`${geheimen()}
        select public.neem_uurjob_slot('rollover');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second' where job = 'rollover';
        select 'herkans=' || (public.herkans_uurjob('rollover') is not null);
        select 'verzoeken=' || count(*) || '|' || coalesce(max(url), '-') from net.verzoeken;
        select 'gelogd=' || job || '/' || herkansing from public.uurjob_aanroepen;
        select 'slot=' || public.neem_uurjob_slot('rollover');
        select 'telt=' || herkansingen from public.uurjob_hartslag(24) where job = 'rollover';`);
      expect(uit).toContain('herkans=true');
      expect(uit).toContain(`verzoeken=1|${URL}/functions/v1/rollover`);
      expect(uit).toContain('gelogd=rollover/true');
      expect(uit).toContain('slot=true');
      expect(uit).toContain('telt=1');
    },
    TIMEOUT,
  );

  it(
    'herkanst niet als het uur al volledig gedraaid heeft, en logt dan niets',
    () => {
      const dicht = meet(`${geheimen()}
        select public.neem_uurjob_slot('notificaties');
        select public.sluit_uurjob_venster('notificaties');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second' where job = 'notificaties';
        select 'herkans=' || coalesce(public.herkans_uurjob('notificaties')::text, 'null');
        select 'verzoeken=' || count(*) from net.verzoeken;
        select 'rijen=' || count(*) from public.uurjob_aanroepen;`);
      expect(dicht).toContain('herkans=null');
      expect(dicht).toContain('verzoeken=0');
      expect(dicht).toContain('rijen=0');
    },
    TIMEOUT,
  );

  it(
    'herkanst niet zolang de hoofdrun nog loopt (de huur)',
    () => {
      const loopt = meet(`${geheimen()}
        select public.neem_uurjob_slot('rollover');
        select 'herkans=' || coalesce(public.herkans_uurjob('rollover')::text, 'null');
        select 'verzoeken=' || count(*) from net.verzoeken;`);
      expect(loopt).toContain('herkans=null');
      expect(loopt).toContain('verzoeken=0');
    },
    TIMEOUT,
  );

  it(
    'herkanst ook als de hoofdrun het slot nooit nam, en het venster van een vorig uur houdt hem niet tegen',
    () => {
      const uit = meet(`${geheimen()}
        select 'nooit=' || (public.herkans_uurjob('notificaties') is not null);
        select public.neem_uurjob_slot('rollover');
        select public.sluit_uurjob_venster('rollover');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second',
                                      venster_af = venster_af - interval '1 hour'
         where job = 'rollover';
        select 'vorig_uur=' || (public.herkans_uurjob('rollover') is not null);`);
      expect(uit).toContain('nooit=true');
      expect(uit).toContain('vorig_uur=true');
      expect(meet(`${geheimen()} select public.herkans_uurjob('doelcoach');`)).toMatch(/onbekende uurjob/);
    },
    TIMEOUT,
  );
  // ⚠️⚠️ QS8-839, migratie 0351: de koppelpas op `pg_cron`. Zijn slot is het
  //    uurvenster van 0349 plus een minimumpauze van 50 minuten: `vorm_buddygroepen()`
  //    vormt bij drie mensen, dus vaker draaien maakt kleinere groepen. De pauze is
  //    de rem tegen een gelekt cron-geheim. Koppelen krijgt geen herkansing.
  it(
    'roept ook de koppelpas aan, met hetzelfde geheim en dezelfde timeout, en telt hem in de hartslag',
    async () => {
      const { CRON_HEADER } = await import('../../src/shared/aanroeper');
      const uit = meet(`${geheimen()}
        select public.roep_uurjob_aan('koppelen');
        select url || '|' || coalesce(headers->>'${CRON_HEADER}', 'GEEN') || '|' || timeout_milliseconds from net.verzoeken;
        select 'rij=' || job || ':' || aangevraagd || ':' || herkansingen from public.uurjob_hartslag(24) where job = 'koppelen';`);
      expect(uit).toContain(`${URL}/functions/v1/koppelen|${GEHEIM}|240000`);
      expect(uit).toContain('rij=koppelen:1:0');
    },
    TIMEOUT,
  );

  it(
    'houdt het slot van de koppelpas 50 minuten bezet, en dat van rollover en notificaties niet langer dan 300 s',
    () => {
      const uit = meet(`
        select 'een=' || public.neem_uurjob_slot('koppelen');
        select 'twee=' || public.neem_uurjob_slot('koppelen');
        select 'rollover=' || public.neem_uurjob_slot('rollover');
        select 'notificaties=' || public.neem_uurjob_slot('notificaties');
        select 'termijn_' || job || '=' || round(extract(epoch from bezet_tot - now()))::int from public.uurjob_slot order by job;
        update public.uurjob_slot set bezet_tot = now() - interval '1 second' where job = 'koppelen';
        select 'drie=' || public.neem_uurjob_slot('koppelen');`);
      expect(uit).toContain('een=true');
      expect(uit).toContain('twee=false');
      expect(uit).toContain('rollover=true');
      expect(uit).toContain('notificaties=true');
      expect(uit).toContain('termijn_koppelen=3000');
      expect(uit).toContain('termijn_rollover=300');
      expect(uit).toContain('termijn_notificaties=300');
      expect(uit).toContain('drie=true');
    },
    TIMEOUT,
  );

  it(
    'houdt ook voor de koppelpas het uurvenster: na een gesloten uur geen tweede run, ook niet na de huur',
    () => {
      const uit = meet(`
        select 'neem=' || public.neem_uurjob_slot('koppelen');
        select 'sluit=' || public.sluit_uurjob_venster('koppelen');
        update public.uurjob_slot set bezet_tot = now() - interval '1 second' where job = 'koppelen';
        select 'na_sluiten=' || public.neem_uurjob_slot('koppelen');
        update public.uurjob_slot set venster_af = venster_af - interval '1 hour' where job = 'koppelen';
        select 'volgend_uur=' || public.neem_uurjob_slot('koppelen');`);
      expect(uit).toContain('neem=true');
      expect(uit).toContain('sluit=true');
      expect(uit).toContain('na_sluiten=false');
      expect(uit).toContain('volgend_uur=true');
    },
    TIMEOUT,
  );

  it(
    'geeft de koppelpas geen herkansing, en weigert een onbekende job in het slot en het venster',
    () => {
      expect(meet(`${geheimen()} select public.herkans_uurjob('koppelen');`)).toMatch(/onbekende uurjob/);
      expect(meet(`select public.neem_uurjob_slot('doelcoach');`)).toMatch(/onbekende uurjob/);
      expect(meet(`select public.neem_uurjob_slot(null);`)).toMatch(/onbekende uurjob/);
      expect(meet(`select public.sluit_uurjob_venster('doelcoach');`)).toMatch(/onbekende uurjob/);
    },
    TIMEOUT,
  );
});
