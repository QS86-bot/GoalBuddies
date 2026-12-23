import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { psql, psqlParallel, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een verwijderd account laat geen dagteller achter, en wint er geen nieuwe limiet mee — QS8-988.
 *
 * ⚠️ **De naad.** Wissen en begrenzen zijn elk voor zich makkelijk. Samen botsen ze: een token blijft werken nadat het
 *    account weg is, dus wie de teller wist, geeft dat token een nieuwe ronde. De belofte is allebei tegelijk: er blijft
 *    niets met het id staan, én er komt geen aanroep bij.
 *
 * ⚠️ De route is die van de app: `verwijder_mijn_account()` en `zoek_mensen()` als `authenticated`. Elke toets draait in
 *    één transactie die eindigt op `rollback`, behalve de race; die ruimt zelf op.
 *
 * IJKING: zie het beslisdocument `docs/decisions/2026-12-23-een-verwijderd-account-telt-niet-meer-mee.md`.
 */

const METEN = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'tel_dagteller'",
  import.meta.url,
);

const MIGRATIES = join(process.cwd(), 'supabase', 'migrations');

const als = (wie: 'weg' | 'blijft'): string => `
  select set_config('request.jwt.claims',
    json_build_object('sub', current_setting('t.${wie}'), 'role', 'authenticated')::text, true);
  set local role authenticated;`;

/** Twee accounts en een groepsid, elk met tellers in alle vormen die de app schrijft. */
const OPZET = `
  set local storage.allow_delete_query = 'false';
  select set_config('t.weg',    shim_maak_gebruiker('teller-weg@proef.test', 'Weg')::text, true);
  select set_config('t.blijft', shim_maak_gebruiker('teller-blijft@proef.test', 'Blijft')::text, true);
  select set_config('t.groep', gen_random_uuid()::text, true);
  insert into dagtellers (domein, soort, sleutel, aantal)
  select d.domein, d.soort, d.voor || current_setting(d.wie), 1
    from (values
      ('zoek_mensen',  'gebruiker', '', 't.weg'),
      ('bewijsfotos',  'uploader',  '', 't.weg'),
      ('chatfotos',    'uploader',  current_setting('t.groep') || '/', 't.weg'),
      ('zoek_mensen',  'gebruiker', '', 't.blijft'),
      ('chatfotos',    'uploader',  current_setting('t.groep') || '/', 't.blijft'),
      ('chatfotos',    'groep',     '', 't.groep'),
      ('organisaties', 'organisatie', '', 't.groep')
    ) d (domein, soort, voor, wie);`;

const STAND = `
  reset role;
  select 'STAND:' || case right(sleutel, 36)
           when current_setting('t.weg') then 'weg'
           when current_setting('t.blijft') then 'blijft'
           else 'groep' end || ':' || domein || ':' || soort
    from dagtellers
   where right(sleutel, 36) in (current_setting('t.weg'), current_setting('t.blijft'), current_setting('t.groep'));`;

const BLIJVERS = [
  'STAND:blijft:chatfotos:uploader',
  'STAND:blijft:zoek_mensen:gebruiker',
  'STAND:groep:chatfotos:groep',
  'STAND:groep:organisaties:organisatie',
];

/** Voert een aanroep uit en meldt 'door' of de foutcode, zonder de transactie te breken. */
const probeer = (merk: string, sql: string): string => `
  do $p$ begin
    ${sql}
    perform set_config('t.uit', '${merk}:door', true);
  exception when others then
    perform set_config('t.uit', '${merk}:' || sqlstate, true);
  end $p$;
  select current_setting('t.uit');`;

const inTransactie = (sql: string): string[] => psql(`begin; ${sql} rollback;`).split('\n').filter(Boolean);
const standen = (regels: readonly string[]): string[] => regels.filter((r) => r.startsWith('STAND:')).sort();

const VERWIJDER = `${als('weg')} select 'WEG:' || (verwijder_mijn_account() ->> 'ok');`;
const ZOEK = `perform * from public.zoek_mensen('zz');`;

describe.skipIf(!METEN)('een verwijderd account laat geen dagteller achter (QS8-988)', () => {
  it('wist langs de knop van de app elke teller met dat id, en alleen die', () => {
    const uit = inTransactie(`${OPZET} ${VERWIJDER} ${STAND}`);

    expect(uit).toContain('WEG:true');
    expect(standen(uit)).toEqual(BLIJVERS);
  });

  it('wist ze ook als het account buiten de app om verwijderd wordt', () => {
    const uit = inTransactie(`${OPZET} delete from auth.users where id = current_setting('t.weg')::uuid; ${STAND}`);

    expect(standen(uit)).toEqual(BLIJVERS);
  });

  it('laat de tellers staan als er niets verwijderd wordt', () => {
    expect(standen(inTransactie(`${OPZET} ${STAND}`))).toHaveLength(7);
  });
});

describe.skipIf(!METEN)('het token van een verwijderd account wint geen nieuwe limiet (QS8-988)', () => {
  it('wordt geweigerd bij zoeken, een organisatiecode en een avatar, ook na nog een keer verwijderen', () => {
    const uit = inTransactie(`
      ${OPZET} ${VERWIJDER}
      ${probeer('zoek', ZOEK)}
      select verwijder_mijn_account();
      ${probeer('nogmaals', ZOEK)}
      ${probeer('code', `perform public.word_organisatielid('bestaat-niet');`)}
      ${probeer(
        'avatar',
        `insert into storage.objects (bucket_id, name) values ('avatars', current_setting('t.weg') || '/a.jpg');`,
      )}
      ${STAND}`);

    expect(uit).toEqual(expect.arrayContaining(['zoek:42501', 'nogmaals:42501', 'code:42501', 'avatar:42501']));
    expect(standen(uit)).toEqual(BLIJVERS);
  });

  it('laat een gewoon account op dezelfde drie plekken door', () => {
    const uit = inTransactie(`
      ${OPZET} ${als('blijft')}
      ${probeer('zoek', ZOEK)}
      ${probeer('code', `perform public.word_organisatielid('bestaat-niet');`)}
      ${probeer(
        'avatar',
        `insert into storage.objects (bucket_id, name) values ('avatars', current_setting('t.blijft') || '/a.jpg');`,
      )}`);

    expect(uit).toEqual(expect.arrayContaining(['zoek:door', 'code:door', 'avatar:door']));
  });

  // Storage rondt een upload af als `service_role`, zonder gebruiker in de claims (securityreview, M1).
  const RONDAF = (wie: 'weg' | 'blijft'): string => `
    reset role;
    select set_config('request.jwt.claims', '{"role":"service_role"}', true);
    ${probeer(
      'afronden',
      `insert into storage.objects (bucket_id, name)
         select 'avatars', current_setting('t.${wie}') || '/' || i || '.jpg' from generate_series(1, 3) i;`,
    )}`;

  it('weigert ook een upload die pas na de verwijdering afgerond wordt', () => {
    const uit = inTransactie(`${OPZET} ${VERWIJDER} ${RONDAF('weg')} ${STAND}`);

    expect(uit).toContain('afronden:42501');
    expect(standen(uit)).toEqual(BLIJVERS);
  });

  it('laat diezelfde afronding door als het account er nog is', () => {
    expect(inTransactie(`${OPZET} ${RONDAF('blijft')}`)).toContain('afronden:door');
  });

  it('raakt de teller van een groep of organisatie niet', () => {
    const uit = inTransactie(
      `select 'TEL:' || tel_dagteller('proef', 'organisatie', '${randomUUID()}', 5, interval '1 day', 'proef');`,
    );

    expect(uit).toContain('TEL:1');
  });
});

describe.skipIf(!METEN)('een aanroep tijdens de verwijdering laat ook niets achter (QS8-988)', () => {
  const id = randomUUID();

  afterAll(() => {
    psql(`delete from dagtellers where sleutel = '${id}'; delete from auth.users where id = '${id}';`);
  });

  it('wacht op een aanroep die nog loopt, en neemt zijn teller dan mee', async () => {
    psql(`insert into auth.users (id, email) values ('${id}', 'teller-race-${id}@proef.test');`);
    const claims = `select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true);`;

    // De eerste telt en houdt zijn transactie open; de tweede verwijdert zodra die teller er is. Het slot meldt dat.
    const slot = `(select 1 from pg_locks where locktype = 'advisory' and objid = 988 and classid = 988 and granted)`;
    const [, tweede] = await psqlParallel(
      [
        `begin; ${claims} set local role authenticated; select count(*) from zoek_mensen('zz');
         reset role; select pg_advisory_xact_lock(988, 988); select pg_sleep(1.5); commit;`,
        `do $w$ begin for i in 1..200 loop exit when exists ${slot}; perform pg_sleep(0.05); end loop; end $w$;
         select 'BEZET:' || exists ${slot};
         delete from auth.users where id = '${id}';`,
      ],
      { gelijktijdig: 2 },
    );
    expect(tweede).toContain('BEZET:true');

    expect(psql(`select count(*) from dagtellers where sleutel = '${id}'`).trim()).toBe('0');
  });
});

describe.skipIf(!METEN)('de eenmalige opruiming in de migratie (QS8-988)', () => {
  const bestand = readdirSync(MIGRATIES).find((f) => f.endsWith('_een_verwijderd_account_laat_geen_dagteller_achter.sql'));

  // ⚠️ Het echte blok uit de migratie, met één toevoeging: het raakt alleen rijen van deze toets. Zonder die grens pakt
  //    het tijdens een volle run ook de tellers van andere suites vast (`tellerbereik:controle`).
  const WAAR = "where d.soort in ('uploader', 'gebruiker')";
  const blok = (/^do \$\$[\s\S]*?^\$\$;/m.exec(readFileSync(join(MIGRATIES, bestand ?? 'ontbreekt'), 'utf8')) ?? [''])[0];
  const begrensd = blok.replace(
    WAAR,
    `${WAAR} and (d.domein = current_setting('t.merk')
       or right(d.sleutel, 36) in (current_setting('t.weg'), current_setting('t.blijft'), current_setting('t.groep')))`,
  );

  it('wist elke wees en laat een bestaand account, een groep en een onherkenbare sleutel staan', () => {
    expect(begrensd).not.toBe(blok);

    const uit = inTransactie(`
      ${OPZET}
      select set_config('t.wees', gen_random_uuid()::text, true);
      select set_config('t.merk', 'proef-' || current_setting('t.wees'), true);
      insert into dagtellers (domein, soort, sleutel, aantal) values
        (current_setting('t.merk'), 'gebruiker', current_setting('t.wees'), 1),
        (current_setting('t.merk'), 'uploader', current_setting('t.groep') || '/' || current_setting('t.wees'), 1),
        (current_setting('t.merk'), 'uploader', 'map-' || current_setting('t.wees'), 1);
      ${begrensd}
      select 'WEES:' || count(*) from dagtellers where sleutel ~ ('(^|/)' || current_setting('t.wees') || '$');
      select 'ONHERKENBAAR:' || count(*) from dagtellers
       where sleutel = 'map-' || current_setting('t.wees') and domein = current_setting('t.merk');
      ${STAND}`);

    expect(uit).toEqual(expect.arrayContaining(['WEES:0', 'ONHERKENBAAR:1']));
    expect(standen(uit)).toHaveLength(7);
  });
});
