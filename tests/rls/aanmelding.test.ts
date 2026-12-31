/**
 * Wat er van een aanmelding een profiel maakt — QS8-197, migratie 0154.
 *
 * `handle_new_user()` draait **ín de transactie** van de `auth.users`-insert.
 * Faalt hij, dan rolt die insert terug en bestaat het account niet. Deze trigger
 * is dus geen bijwerking van aanmelden maar een voorwaarde ervoor.
 *
 * ⚠️⚠️ **Aanmelden met Google was onmogelijk, en niemand kon dat zien.** Gemeten
 *    op 03-09: een insert zoals Supabase die voor Google aanmaakt liep stuk op
 *    `profiles_avatar_url_eigen_pad`, want de trigger schreef de
 *    `https://lh3.googleusercontent.com/...`-URL van de provider ongefilterd in
 *    een kolom die een opslagpad verwacht. Een naam van 125 tekens liep stuk op
 *    `profiles_display_name_len`.
 *
 *    **De naad is 125 migraties breed.** De trigger schrijft `avatar_url` sinds
 *    0002; de CHECKs kwamen in 0127 en 0129 bij de avatar-upload. Beide kanten
 *    waren op zichzelf correct — dit is regel 18 in zijn zuiverste vorm.
 *
 *    Het bleef onzichtbaar omdat de providers uitstaan: er is nooit een gebruiker
 *    langs deze route gekomen, en geen enkele test deed dat ook.
 *    `createTestUser()` in de harness stuurt geen `avatar_url` mee, dus de hele
 *    RLS-suite raakte deze tak niet.
 *
 * ⚠️ **Daarom psql en niet de harness.** Deze test móét `raw_user_meta_data`
 *    zelf samenstellen — dat is precies het verschil tussen een provider- en een
 *    e-mailaanmelding, en het is wat `createTestUser()` niet doet. Elk geval
 *    draait in een eigen transactie die teruggerold wordt, dus er blijft niets
 *    achter.
 *
 * ⚠️ **De must-allow staat er met opzet bij.** "De avatar wordt genegeerd" is
 *    goedkoop te halen door hem altijd op `null` te zetten; de laatste test
 *    bewijst dat een pad dat wél aan de CHECK voldoet er nog steeds in komt.
 *    Zonder die helft zou een kapotte reparatie er groen uitzien.
 */
import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

import { PSQL_OMGEVING, psqlBasisArgumenten, stackBeschikbaarOfFaal } from './psql-stack';
import { proefId } from './proefid';

const TEST_TIMEOUT = 30_000;

/**
 * Scheidingsteken tussen naam en avatarpad.
 *
 * ⚠️ Drukbaar en niet een stuurteken, en het komt in geen enkele waarde hier
 *    voor: de namen staan in dit bestand en een avatarpad mag alleen
 *    `[A-Za-z0-9._-]` na de id (`profiles_avatar_url_eigen_pad`).
 */
const SCHEIDING = '|~|';

/** Wat `meldAan()` teruggeeft voor een lege naam (`null`). */
const GEEN = '∅';

const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'handle_new_user'",
  import.meta.url,
);

// ⚠️ Het werpen zit sinds QS8-270 in `stackBeschikbaarOfFaal()` hierboven, en
//    geldt daarmee voor alle vier de bestanden die psql gebruiken. De regel is
//    ongewijzigd: overslaan mag alleen als niemand beweerde te meten.

/**
 * Meldt een gebruiker aan met deze metadata en geeft het profiel terug dat de
 * trigger ervan maakte. Draait in een teruggedraaide transactie.
 *
 * ⚠️ Geeft `null` terug als de aanmelding zélf mislukt — dat is de uitkomst die
 *    ertoe doet, want dan bestaat het account niet.
 */
/**
 * ⚠️⚠️ **Een SQL-fout is geen geweigerde aanmelding.** De eerste versie ving elke
 *    exception op en gaf `null` — dus "psql viel om" en "de constraint weigerde"
 *    kwamen er hetzelfde uit. Gemeten bij de review: een volstrekt gewone
 *    providernaam als `Siobhan O'Brien` brak de string en leverde een rode test
 *    met de melding *"de aanmelding is mislukt"*, terwijl de database die naam
 *    prima accepteert. De volgende die hier een geval met een apostrof, een
 *    backslash of `$$` toevoegt, gaat de trigger verdenken.
 *
 *    Twee dingen daartegen: de waarden gaan als **parameter** de SQL in
 *    (`psql -v` plus `:'naam'`), en een fout die géén constraintschending is,
 *    wordt hier gegooid in plaats van stilletjes `null`.
 */
function meldAan(
  id: string,
  email: string,
  metadata: string,
): { naam: string; avatar: string; onboarded: string } | null {
  const sql =
    `begin; ` +
    // ⚠️ QS8-1074: zet de testhulp uit die de suite voor 0447-gedrag laat
    //    namen geven (`tests/rls/naam-voor-testgebruikers.ts`). Dit bestand
    //    meet de echte trigger.
    `select set_config('testhulp.geen_naam', 'aan', true); ` +
    `insert into auth.users (id, email, raw_user_meta_data) ` +
    `values (:'id', :'email', :'meta'::jsonb); ` +
    `select coalesce(display_name, '${GEEN}') || '${SCHEIDING}' || coalesce(avatar_url, '') ` +
    `|| '${SCHEIDING}' || coalesce(onboarded_at::text, '') ` +
    `from profiles where id = :'id'; ` +
    `rollback;`;

  let uit: string;
  try {
    // ⚠️ **De gedeelde lijst plus drie variabelen, en niet een eigen lijst.**
    //    Een `-v` erbij is een reden om een vlag te variëren; het is geen reden
    //    om `-U`, `-d`, `-q` en `-w` opnieuw te typen. Dat onderscheid is sinds
    //    QS8-414 een grendel in `tests/scripts/psql-verbinding.test.ts`.
    uit = execFileSync(
      'psql',
      [
        ...psqlBasisArgumenten(),
        '-v', `id=${id}`, '-v', `email=${email}`, '-v', `meta=${metadata}`,
      ],
      // ⚠️ **Via stdin en niet via `-c`.** Gemeten: met `-c` laat psql `:'id'`
      //    letterlijk staan en krijg je `syntax error at or near ":"`. Variabelen
      //    worden alleen geïnterpoleerd bij invoer die psql zelf inleest.
      { env: PSQL_OMGEVING, encoding: 'utf8', input: sql },
    ).trim();
  } catch (fout) {
    const tekst = fout instanceof Error ? `${fout.message}` : String(fout);
    // Een constraintschending ís de uitkomst die deze tests meten: de trigger
    // faalt, de insert rolt terug, het account bestaat niet.
    if (/violates check constraint|violates not-null|invalid byte sequence/i.test(tekst)) {
      return null;
    }
    throw new Error(
      `meldAan: psql viel om op iets anders dan een constraint. Dat is geen ` +
        `geweigerde aanmelding maar een kapotte test.\n${tekst.split('\n').slice(0, 4).join('\n')}`,
    );
  }

  const regel = uit.split('\n').find((r) => r.includes(SCHEIDING));
  if (regel === undefined) return null;
  // ⚠️ `split` geeft `string | undefined` per element onder `noUncheckedIndexedAccess`.
  //    Een lege avatar is hier een geldige uitkomst — dat is precies wat de
  //    Google-test verwacht — dus die valt terug op de lege string.
  const [naam = '', avatar = '', onboarded = ''] = regel.split(SCHEIDING);
  return { naam, avatar, onboarded };
}

const ID = (n: number): string => proefId(n);

describe.skipIf(!beschikbaar)('een aanmelding wordt een profiel', () => {
  it(
    'een Google-aanmelding landt, en de avatar van de provider gaat niet mee',
    () => {
      const uit = meldAan(
        ID(1),
        'iemand@gmail.com',
        '{"full_name":"Iemand Google","avatar_url":"https://lh3.googleusercontent.com/a/ACg8ocK"}',
      );

      expect(
        uit,
        'de aanmelding is mislukt — de trigger draait in dezelfde transactie, dus ' +
          'dit betekent dat het account niet bestaat en aanmelden met Google niet kan',
      ).not.toBeNull();
      expect(
        uit?.avatar,
        'de URL van de provider staat in `avatar_url`, en die kolom verwacht een ' +
          'opslagpad — dat is precies wat `profiles_avatar_url_eigen_pad` weigert',
      ).toBe('');
    },
    TEST_TIMEOUT,
  );

  /**
   * ⚠️⚠️ **De metadata zoals GoTrue haar voor Google schrijft — QS8-25.** De test
   *    hierboven stuurt twee sleutels; een echte Google-aanmelding stuurt er tien,
   *    met de foto twee keer (`avatar_url` én `picture`). Dit geval is wat er op
   *    1-1 werkelijk binnenkomt zodra de provider aanstaat, en het pad dat daarna
   *    loopt: een profielrij, zonder naam en zonder avatar, en nog niet onboarded,
   *    zodat de routewacht (`bestemmingVoor`) naar `/onboarding/uitleg` stuurt en
   *    de naamstap de naam vraagt.
   *
   * 📏 Gemeten op 30-12-2026 (alleen SELECT op productie): op `auth.users` staat
   *    alleen `on_auth_user_created`, op `auth.identities` geen trigger, en
   *    `md5(pg_get_functiondef(handle_new_user))` is op productie en op de lokale
   *    stack gelijk (`d1d052fc…`). Deze test meet dus de functie die daar draait.
   *
   * ⚠️ De sleutels komen uit het formaat van GoTrue, niet van een echte login: er
   *    is er nog nooit één geweest (`auth.identities` kent alleen `email`). De
   *    trigger leest alleen `avatar_url`, dus een extra sleutel kan hier geen kwaad;
   *    wat dit geval bewaakt is dat er ook in de toekomst niets uit deze vorm een
   *    CHECK op `profiles` raakt.
   *
   * ⚠️ **Wat dit geval niet voedt** (security-review QS8-25, L1): `raw_app_meta_data`,
   *    `email_confirmed_at` en een rij in `auth.identities`. De shim van de lokale
   *    stack kent in `auth.users` alleen `id`, `email`, `raw_user_meta_data` en
   *    `created_at`. Een trigger die ooit op de provider vertakt of op
   *    `auth.identities` hangt, raakt deze test dus niet.
   */
  it(
    'een volledige Google-aanmelding geeft een profiel zonder naam, avatar of onboarding',
    () => {
      const meta = JSON.stringify({
        iss: 'https://accounts.google.com',
        sub: '104857600000000000001',
        name: 'Iemand Google',
        email: 'iemand.google@gmail.com',
        picture: 'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c',
        full_name: 'Iemand Google',
        avatar_url: 'https://lh3.googleusercontent.com/a/ACg8ocK=s96-c',
        provider_id: '104857600000000000001',
        email_verified: true,
        phone_verified: false,
      });
      const uit = meldAan(ID(9), 'iemand.google@gmail.com', meta);

      expect(uit, 'de aanmelding met Google is mislukt; het account bestaat dan niet').not.toBeNull();
      expect(uit?.naam, 'de naam komt uit de naamstap, niet van Google (0447)').toBe(GEEN);
      expect(uit?.avatar, 'de URL van Google hoort niet in `avatar_url`, die kolom is een opslagpad').toBe('');
      expect(uit?.onboarded, 'een nieuw Google-account slaat de onboarding over').toBe('');
    },
    TEST_TIMEOUT,
  );

  /**
   * ⚠️⚠️ **Geen enkele bron levert nog een naam — QS8-1074, migratie 0447.**
   *    Besluit van Quinten (24-12-2026): de naam blijft leeg tot de naamstap.
   *    Tot 0447 vulde de trigger hem uit `full_name`, `name`, het deel vóór de
   *    `@` of `Naamloos`; de toetsen die die keten bewaakten (QS8-448, QS8-450,
   *    QS8-508, QS8-546) zijn hier samengevallen tot één belofte: wat er ook
   *    binnenkomt, de naam is `null` en de aanmelding lukt.
   *
   * ⚠️ De gevallen zijn met opzet de oude: een provider-naam, een onzichtbare
   *    naam, een bidi-override, een te lange naam, emoji en een lege
   *    metadata. Elk ervan heeft ooit een aanmelding gekost, en dat mag na het
   *    weghalen van de naamlogica ook niet terugkomen.
   */
  it.each([
    [30, 'een Google-naam', 'google@voorbeeld.test', '{"full_name":"Iemand Google"}'],
    [31, 'een Apple-naam via relay', 'abc@privaterelay.appleid.com', '{"name":"Iemand Apple"}'],
    [32, 'twee newlines', 'nl@voorbeeld.test', '{"full_name":"\\n\\n"}'],
    [33, 'een zero-width space', 'zw@voorbeeld.test', '{"full_name":"\\u200b"}'],
    [34, 'een bidi-override', 'bidi@voorbeeld.test', '{"full_name":"gxp\\u202Eeterces"}'],
    [35, 'een te lange naam', 'lang@voorbeeld.test', JSON.stringify({ full_name: 'Naam '.repeat(25) })],
    [36, 'emoji', 'emoji@voorbeeld.test', JSON.stringify({ full_name: `a${'👩'.repeat(100)}` })],
    [37, 'een ruwe naam boven de grens van 1000', 'grens@voorbeeld.test', JSON.stringify({ full_name: `${'\u200b'.repeat(1000)}Jan` })],
    [38, 'geen metadata', 'iemand@voorbeeld.nl', '{}'],
    [39, 'geen metadata en geen e-mail', '', '{}'],
  ] as const)('%i: met %s komt er geen naam, en de aanmelding lukt', (n, _wat, email, meta) => {
    const uit = meldAan(ID(n), email, meta);

    expect(uit, 'de aanmelding is mislukt — een aanmelding mag nooit op de naam stuklopen').not.toBeNull();
    expect(
      uit?.naam,
      'de trigger vulde een naam; sinds 0447 blijft die leeg tot de naamstap',
    ).toBe(GEEN);
  }, TEST_TIMEOUT);

  it(
    'een avatarpad dat wél naar jezelf wijst, komt er nog steeds in',
    () => {
      // ⚠️ **De must-allow.** Zonder deze test is "de avatar gaat niet mee" te
      //    halen door de kolom altijd leeg te laten, en dan bewaakt dit bestand
      //    een reparatie die te ver ging.
      const id = ID(5);
      const uit = meldAan(id, 'x@y.nl', `{"avatar_url":"${id}/foto.png"}`);
      expect(uit?.avatar).toBe(`${id}/foto.png`);
    },
    TEST_TIMEOUT,
  );

  it(
    'een avatarpad dat naar iemand ánders wijst, gaat niet mee',
    () => {
      // ⚠️ **Het spiegelbeeld van de must-allow, en het ontbrak.** Zonder deze
      //    test blijven alle andere groen als iemand de regex verruimt tot
      //    `^[0-9a-f-]+/…` — een `https://`-URL matcht die verruiming immers ook
      //    niet. Maar een aanmelding mét een vreemd pad loopt dan alsnog stuk op
      //    `profiles_avatar_url_eigen_pad`, en dat is precies de dichte deur die
      //    0154 komt repareren.
      const uit = meldAan(ID(7), 'vreemd@y.nl', `{"avatar_url":"${ID(1)}/foto.png"}`);
      expect(uit, 'de aanmelding is mislukt').not.toBeNull();
      expect(uit?.avatar, 'het pad van een ander is overgenomen').toBe('');
    },
    TEST_TIMEOUT,
  );

  it(
    'een avatarpad dat te lang is voor `profiles_avatar_url_len`, gaat niet mee',
    () => {
      // ⚠️ De **derde** CHECK, die in de eerste versie van de migratiekop
      //    ontbrak. De regex is daarom begrensd op 200 tekens na de id: een pad
      //    van 1001 tekens zou anders de hele aanmelding kosten.
      const id = ID(8);
      const uit = meldAan(id, 'lang@y.nl', JSON.stringify({ avatar_url: `${id}/${'a'.repeat(1001)}` }));
      expect(uit, 'de aanmelding is mislukt op profiles_avatar_url_len').not.toBeNull();
      expect(uit?.avatar, 'een pad van 1001 tekens is alsnog overgenomen').toBe('');
    },
    TEST_TIMEOUT,
  );
});
