/**
 * De vier policies op `storage.objects` — migratie 0126.
 *
 * ⚠️ **De belofte is niet "de policy staat er".** Die is: *een pad in andermans
 *    map is niet te schrijven, en een avatar van een vreemde is niet te lezen* —
 *    ook niet met één verzoek buiten de UI om. Dat is de tweede vraag uit
 *    CLAUDE.md domeinregel 7, en de les van EPIC 5: de schermen hielden de regel
 *    netjes aan terwijl de database hem lekte.
 *
 * ⚠️ **Waarom deze suite psql gebruikt en niet de harness.** `storage.objects`
 *    is geen PostgREST-oppervlak: het schema `storage` staat niet in de
 *    exposed schemas, en de storage-API zelf draait lokaal niet. De policies
 *    zijn echter gewoon RLS-expressies, en die zijn met `set local role
 *    authenticated` plus `request.jwt.claims` exact zo te toetsen als PostgREST
 *    ze aanroept. Dat is dichter bij de waarheid dan een mock, en het is de enige
 *    manier waarop deze grens hier meetbaar is.
 *
 * ⚠️ **Draait alleen tegen de lokale stack**, want daar is een supergebruiker.
 *    Zonder draaiende stack wordt deze suite overgeslagen — en dat is
 *    *ongemeten* en niet groen. `npm run poort` houdt dat onderscheid vast.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { psql as psqlKaal, stackBeschikbaarOfFaal } from './psql-stack';

/** Dit bestand leest de uitgebreide foutmeldingen van Postgres. */
const psql = (sql: string) => psqlKaal(sql, { verbose: true });


/** Draait de stack, en kent hij de bucket van 0126? */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from storage.buckets where id = 'avatars'",
  import.meta.url,
);

/**
 * Voert SQL uit alsof PostgREST het namens deze gebruiker doet.
 *
 * ⚠️ `set local role authenticated` én de claims, want de policies leunen op
 *    allebei: de rol bepaalt wélke policies gelden, `auth.uid()` bepaalt de
 *    uitkomst. Alleen de rol zetten geeft `auth.uid() is null` en dan weigert
 *    álles — groen om de verkeerde reden.
 */
function als(userId: string, sql: string): string {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' }).replace(/'/g, "''");
  const uitvoer = psql(
    `begin;
     select set_config('request.jwt.claims', '${claims}', true);
     set local role authenticated;
     ${sql};
     rollback;`,
  );

  // ⚠️ De eerste regel is de uitvoer van `set_config` zelf. Zou die blijven
  //    staan, dan bevat élk antwoord de claims — en dan vergelijkt de test een
  //    string die altijd verschilt, of erger: hij slaagt op de verkeerde helft.
  return uitvoer.split('\n').slice(1).join('\n').trim();
}

/**
 * Zoals `als`, maar de transactie mag omvallen — dan komt de SQLSTATE terug.
 *
 * ⚠️ **De code komt uit psql en niet uit de mélding**, want `VERBOSITY=verbose`
 *    zet hem er letterlijk bij (`ERROR:  23514: …`). Een eerdere versie herkende
 *    de fout aan woorden als "violates check constraint", en die zag de
 *    `raise exception` van de triggerfunctie in 0130 níét — die schrijft zijn
 *    eigen zin. De test was dan rood terwijl de grendel werkte.
 */
function alsMetFout(userId: string, sql: string): string {
  try {
    return `ok:${als(userId, sql)}`;
  } catch (fout) {
    const tekst = fout instanceof Error ? `${fout.message}` : String(fout);
    const code = /ERROR:\s+([0-9A-Z]{5}):/.exec(tekst);
    return code === null ? tekst : (code[1] ?? tekst);
  }
}

describe.runIf(beschikbaar)('de avatar-bucket (0126)', () => {
  const alice = randomUUID();
  const bob = randomUUID();
  const vreemde = randomUUID();
  let groepId = '';
  const code = `AV${alice.slice(0, 8)}`;

  beforeAll(() => {
    // Drie profielen, en Alice en Bob in dezelfde groep. `shares_group_with_user`
    // is de enige reden dat Bob Alice' avatar mag zien.
    for (const [id, naam] of [
      [alice, 'Alice'],
      [bob, 'Bob'],
      [vreemde, 'Vreemde'],
    ] as const) {
      // ⚠️ Eerst `auth.users`: `profiles.id` heeft er een foreign key naartoe. Op
      //    de lokale stack is dat een schil (`supabase/shim/0000_supabase_shim.sql`)
      //    en niet GoTrue — genoeg om de sleutel te laten kloppen.
      psql(
        `insert into auth.users (id, email) values ('${id}', '${id}@avatartest.local')
         on conflict (id) do nothing`,
      );
      psql(
        `insert into public.profiles (id, display_name) values ('${id}', '${naam}')
         on conflict (id) do nothing`,
      );
    }

    // ⚠️ **De uitnodigingscode is per run uniek, en dat is een gemeten
    //    reparatie (QS8-336).** Hier stond `'AVTST1'`, en `invite_code` draagt
    //    een UNIQUE-constraint: draaien er twee suites tegen dezelfde stack, dan
    //    valt de tweede insert om met 23505 en heeft dit bestand geen groep. Het
    //    gevolg landde niet op deze regel maar drie tests verderop, waar Bob de
    //    avatar van Alice ineens niet meer mocht zien — `shares_group_with_user`
    //    is dan onwaar omdat de groep er niet is.
    const groep = psql(
      `insert into public.groups (name, created_by, invite_code)
       values ('Avatartest', '${alice}', '${code}') returning id`,
    );
    groepId = groep;
    for (const id of [alice, bob]) {
      psql(
        `insert into public.group_members (group_id, user_id, role, status)
         values ('${groep}', '${id}', 'member', 'active') on conflict do nothing`,
      );
    }

    // Eén avatar van Alice, neergezet met de rechten van de eigenaar van de tabel.
    psql(
      `insert into storage.objects (bucket_id, name, owner)
       values ('avatars', '${alice}/foto.jpg', '${alice}') on conflict do nothing`,
    );
  });

  afterAll(() => {
    psql(`delete from storage.objects where bucket_id = 'avatars' and name like '${alice}/%'`);
    psql(`delete from public.group_members where user_id in ('${alice}', '${bob}')`);
    // ⚠️ **Op id en niet op naam.** Op naam haalt deze opruiming de groep van
    //    een gelijktijdige run weg — dezelfde fout als in `policies.test.ts`,
    //    daar gerepareerd in QS8-329. Een naam is geen identiteit.
    psql(`delete from public.groups where id = '${groepId}'`);
    psql(`delete from public.profiles where id in ('${alice}', '${bob}', '${vreemde}')`);
    psql(`delete from auth.users where id in ('${alice}', '${bob}', '${vreemde}')`);
  });

  // -------------------------------------------------------------------------
  // Lezen
  // -------------------------------------------------------------------------

  it('laat je je eigen avatar zien', () => {
    expect(als(alice, `select count(*) from storage.objects where name like '${alice}/%'`)).toBe(
      '1',
    );
  });

  // ⚠️ De must-allow-helft, en die telt even zwaar: een policy die álles weigert
  //    is groen op elke weigertest en breekt het groepsoverzicht.
  it('laat een groepsgenoot je avatar zien', () => {
    expect(als(bob, `select count(*) from storage.objects where name like '${alice}/%'`)).toBe('1');
  });

  it('laat een vreemde niets zien', () => {
    expect(
      als(vreemde, `select count(*) from storage.objects where name like '${alice}/%'`),
    ).toBe('0');
  });

  // ---------------------------------------------------------------------------
  // De derde tak: vindbaar buiten je groep (0272, QS8-476)
  // ---------------------------------------------------------------------------
  //
  // ⚠️⚠️ **Deze twee staan hier en niet bij de RPC, want ze toetsen deze policy.**
  //    De belofte van QS8-476 is *"naam én foto buiten je groep"*, en die keten
  //    loopt over twee objecten: `zoek_mensen()` geeft het `avatar_url`, en deze
  //    policy bepaalt of er een ondertekende URL uit komt. `zoek_mensen()`
  //    testen bewijst de helft — precies het patroon van regel 18 vraag 5, waar
  //    elk schakeltje af is en de keten onderbroken.
  //
  // 📏 **De aanleiding is gemeten en niet bedacht.** De eerste vorm van die tak
  //    was `exists (select 1 from public.profiles p where p.vindbaar and …)`
  //    rechtstreeks in de policy. Een policy-expressie draait met de rechten van
  //    wie de query stelt, en `authenticated` heeft op `profiles` een kolomgrant
  //    zonder `vindbaar`. Dat gaf geen stille *nee* maar
  //    `ERROR: 42501: permission denied for table profiles` op de héle policy —
  //    zes tests in dít bestand werden er rood van, het lezen van je eigen foto
  //    incluis. Vandaar `vindbaar_voor_mij()`, `security definer`, net als
  //    `shares_group_with_user()` ernaast.
  it('laat een vreemde de avatar zien van wie zichzelf vindbaar maakte', () => {
    psql(`update public.profiles set vindbaar = true where id = '${alice}'`);
    try {
      expect(
        als(vreemde, `select count(*) from storage.objects where name like '${alice}/%'`),
      ).toBe('1');
    } finally {
      psql(`update public.profiles set vindbaar = false where id = '${alice}'`);
    }
  });

  // ⚠️ De must-deny-helft, en zonder haar bewijst de test hierboven niets: een
  //    tak die iedereen doorlaat is groen op "de vreemde ziet de foto".
  it('laat de vindbaarheid van de één de foto van de ánder niet openen', () => {
    psql(`update public.profiles set vindbaar = true where id = '${vreemde}'`);
    try {
      expect(
        als(vreemde, `select count(*) from storage.objects where name like '${alice}/%'`),
      ).toBe('0');
    } finally {
      psql(`update public.profiles set vindbaar = false where id = '${vreemde}'`);
    }
  });

  // -------------------------------------------------------------------------
  // Schrijven — hier hangt de grens aan het pad en niet aan `owner`
  // -------------------------------------------------------------------------

  it('laat je in je eigen map schrijven', () => {
    expect(
      als(
        alice,
        `insert into storage.objects (bucket_id, name) values ('avatars', '${alice}/nieuw.png')`,
      ),
    ).toBe('');
  });

  /**
   * ⚠️ **De kern van 0126.** `owner` wordt door de storage-API gezet en is dus
   *    niet de grens; het eerste padsegment is het enige dat de cliënt niet kan
   *    vervalsen zonder de WITH CHECK te breken. Deze test zet `owner` expliciet
   *    op de schrijver zelf — precies wat de API zou doen — en tóch moet hij eraf
   *    vallen, want het pad is van iemand anders.
   */
  it('weigert een insert in andermans map, ook met je eigen owner erbij', () => {
    expect(
      alsMetFout(
        bob,
        `insert into storage.objects (bucket_id, name, owner)
         values ('avatars', '${alice}/gekaapt.png', '${bob}')`,
      ),
    ).toBe('42501');
  });

  it('weigert het verwijderen van andermans avatar', () => {
    expect(
      als(bob, `with weg as (delete from storage.objects where name = '${alice}/foto.jpg'
                 returning 1) select count(*) from weg`),
    ).toBe('0');
  });

  it('weigert het hernoemen van andermans avatar naar je eigen map', () => {
    expect(
      als(
        bob,
        `with om as (update storage.objects set name = '${bob}/gestolen.jpg'
                     where name = '${alice}/foto.jpg' returning 1) select count(*) from om`,
      ),
    ).toBe('0');
  });

  /**
   * ⚠️ Een pad zónder map heeft geen eerste segment: `storage.foldername()` geeft
   *    dan een lege array en `[1]` is NULL. NULL = uid is niet waar, dus dit valt
   *    af — maar dat is een eigenschap van drie-waardige logica en niet van een
   *    regel die iemand opgeschreven heeft. Vandaar deze test: hij houdt vast dat
   *    de bodem van de bucket dicht is.
   */
  it('weigert een bestand zonder map — daar is geen eigenaar uit te lezen', () => {
    expect(
      alsMetFout(alice, `insert into storage.objects (bucket_id, name) values ('avatars', 'los.png')`),
    ).toBe('42501');
  });

  // -------------------------------------------------------------------------

  it('is privé, dus er is geen weg om de policies heen', () => {
    expect(psql("select public from storage.buckets where id = 'avatars'")).toBe('f');
  });

  // -------------------------------------------------------------------------
  // Wat er in `profiles.avatar_url` mag staan — migratie 0127
  // -------------------------------------------------------------------------
  //
  // ⚠️ **Dit is de naad tussen de bucket en de kolom.** 0126 zegt in vier
  //    policies dat het eerste padsegment de eigenaar is; de kolom zei daar niets
  //    over. `authenticated` heeft UPDATE op `avatar_url` (gemeten in
  //    `information_schema.column_privileges`, veertien kolommen), dus wat er in
  //    staat is niet noodzakelijk door de app geschreven.
  //
  //    De ondertekening in `metGetekendeAvatars` ving de externe URL al — maar
  //    dat is de datalaag, en CLAUDE.md zegt dat de regel pas afgedwongen is als
  //    de dátabase hem afdwingt.

  it('laat je een pad in je eigen map zetten', () => {
    expect(
      als(alice, `update public.profiles set avatar_url = '${alice}/foto.jpg' where id = '${alice}'`),
    ).toBe('');
  });

  it('laat je hem leegmaken', () => {
    expect(
      als(alice, `update public.profiles set avatar_url = null where id = '${alice}'`),
    ).toBe('');
  });

  it('weigert een externe URL — anders laadt elk groepslid dat adres', () => {
    expect(
      alsMetFout(
        alice,
        `update public.profiles set avatar_url = 'https://volgmij.example/pixel.gif'
         where id = '${alice}'`,
      ),
    ).toBe('23514');
  });

  // ⚠️ Dit geval is *niet* door de ondertekening gedekt: Bob mág Alice' avatar
  //    lezen, dus die URL zou netjes getekend worden en haar foto zou naast zíjn
  //    naam staan. Geen lek — hij zag die foto al — maar wel iemand anders'
  //    gezicht onder zijn berichten.
  it('weigert het pad van een groepsgenoot, ook al mag je dat bestand lezen', () => {
    expect(
      alsMetFout(
        bob,
        `update public.profiles set avatar_url = '${alice}/foto.jpg' where id = '${bob}'`,
      ),
    ).toBe('23514');
  });

  /**
   * ⚠️ **De drie vormen die de CHECK van 0127 doorliet — migratie 0129.** Die
   *    toetste `like id || '/%'`, en dat kijkt naar het begin en verder niet.
   *    `<mij>/../<ander>/a.png` kwam er dus door: precies de impersonatie die
   *    0127 in zijn eigen kop zegt te sluiten. Dat het misschien niet
   *    exploiteerbaar is — dat hangt ervan af of de Storage-API `..` normaliseert,
   *    en dat is hier niet te meten — is geen reden om het open te laten.
   */
  it.each([
    ['een bovenliggende map', `/../`],
    ['een regeleinde met een URL erachter', `/\nhttps://volgmij.example/x.gif`],
    ['een dieper subpad', `/map/dieper.png`],
  ])('weigert %s in het pad', (_naam, staart) => {
    expect(
      alsMetFout(
        alice,
        `update public.profiles set avatar_url = '${alice}' || E'${staart.replace(/\\n/g, '\\n')}' where id = '${alice}'`,
      ),
    ).toBe('23514');
  });

  // -------------------------------------------------------------------------
  // Migratie 0130 — de bucket valt niet om en loopt niet vol
  // -------------------------------------------------------------------------

  /**
   * ⚠️ **Eén vreemde map legde het lezen van de hele bucket plat.** De kale cast
   *    `((storage.foldername(name))[1])::uuid` gooit op élke rij waarvan het
   *    eerste segment geen uuid is, en een fout in een policy-expressie sloopt de
   *    hele query — niet alleen die rij. `authenticated` kan zo'n object niet
   *    maken, maar het dashboard zet bij "nieuwe map" een
   *    `<map>/.emptyFolderPlaceholder` neer.
   */
  it('valt niet om op een map die geen uuid is', () => {
    // ⚠️⚠️ **De mapnaam is per run een andere, en dat is sinds QS8-262 ronde 9
    //    geen smaak maar een reparatie.** Hier stond `tmp`, en dat is een
    //    lettérlijke sleutel: `bewaak_avatar_aantal()` telt per map in
    //    `dagtellers` en een `delete` haalt die telling er niet af — dat is
    //    precies wat migratie 0233 wilde. Dus telde élke run van dit bestand er
    //    één bij op dezelfde rij, en bij de elfde run viel deze test om met
    //    `23514` op een stack waar niets mis mee was.
    //
    //    📏 Gemeten op 10-09-2026: de rij `avatars/uploader/tmp` stond op 6 na
    //    een dag testen. Met de hand op 10 gezet werd deze test rood zonder dat
    //    er één regel code veranderd was — en `rls:dekking` las dat rood als
    //    "deze policy is bewaakt" en eiste dat er twee terechte registerrijen
    //    uit gehaald werden. Het instrument is daar apart voor gerepareerd
    //    (`weegTegenBaseline()`), maar de vaste sleutel hoort hier weg: een test
    //    die na tien runs omvalt, is een landmijn onder élke poortrun.
    //
    //    Een uuid mag het niet zijn — dat is nu juist wat deze test uitsluit.
    const geenUuid = `map-${randomUUID()}`;

    psql(
      `insert into storage.objects (bucket_id, name)
       values ('avatars', '${geenUuid}/.emptyFolderPlaceholder') on conflict do nothing`,
    );

    expect(als(alice, `select count(*) from storage.objects where bucket_id = 'avatars'`)).toBe(
      '1',
    );

    psql(`delete from storage.objects where name = '${geenUuid}/.emptyFolderPlaceholder'`);
  });

  /**
   * ⚠️ **Zonder grens legt één account de opslag van iedereen plat.** De gratis
   *    tier is 1 GB en de bucket laat 2 MB per bestand toe: 512 uploads. Dat
   *    `uploadAvatar` de vorige opruimt helpt niet — dat is applicatielogica, en
   *    wie dit doet praat rechtstreeks met de storage-API.
   */
  it('laat niet meer dan tien avatars per map toe', () => {
    expect(
      alsMetFout(
        alice,
        `insert into storage.objects (bucket_id, name)
         select 'avatars', '${alice}/n' || g || '.png' from generate_series(1, 20) g`,
      ),
    ).toBe('23514');
  });

  // ⚠️ De must-allow-helft: de grens mag de gewone vervanging niet raken.
  it('laat een gewone tweede upload gewoon toe', () => {
    expect(
      als(
        alice,
        `insert into storage.objects (bucket_id, name) values ('avatars', '${alice}/tweede.png')`,
      ),
    ).toBe('');
  });

  // -------------------------------------------------------------------------
  // Migratie 0128 — de uitnodiging noemt geen avatarpad
  // -------------------------------------------------------------------------

  /**
   * ⚠️ **Een uitnodigingscode verloopt nooit en wordt doorgestuurd.** Tot 0126 was
   *    `profiles.avatar_url` altijd leeg, dus dat `invite_preview` hem aan elke
   *    ingelogde aanroeper gaf, was inert. Sinds 0126 is het eerste padsegment de
   *    `auth.uid()` van dat lid — en ondertekenen helpt niet, want het pad zit in
   *    de signed URL. Alleen wegláten helpt.
   */
  it('geeft geen avatarpad meer mee met een uitnodiging', () => {
    psql(
      `update public.profiles set avatar_url = '${alice}/foto.jpg' where id = '${alice}'`,
    );

    // QS8-947 (0367): alleen een lid krijgt nog een ledenlijst, dus lezen we als lid.
    const uit = als(
      alice,
      `select jsonb_path_query_array(invite_preview('${code}'), '$.members[*].avatar_url')::text`,
    );

    // Twee leden in deze groep, dus twee posities — en beide leeg.
    expect(JSON.parse(uit)).toEqual([null, null]);
    // ⚠️ En niet alleen "geen pad": geen enkel gebruikers-id, in welke vorm dan ook.
    expect(uit).not.toContain(alice);

    psql(`update public.profiles set avatar_url = null where id = '${alice}'`);
  });
});
