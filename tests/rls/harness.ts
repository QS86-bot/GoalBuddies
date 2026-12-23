/**
 * Gereedschap voor tests die de RLS-policies écht uitvoeren.
 *
 * ⚠️ Waarom dit bestand bestaat. De rooktest van 15-08-2026 draaide als
 *    `service_role` en die rol heeft BYPASSRLS: elke policy stond erbij en keek
 *    ernaar. Wie wil weten of de 48 policies kloppen, moet praten via de
 *    PostgREST-API, met een echt JWT van een echte gebruiker. Dat is wat hier
 *    gebouwd wordt.
 *
 * ⚠️ **Dit bestand moet laadbaar blijven onder kaal `node
 *    --experimental-strip-types`** (geen `enum`, `namespace`, parameter
 *    properties of pad-aliassen; type-imports als `import type`).
 *    `tests/beloftes/rls-doel-raakt-productie-niet-vanzelf.test.ts` laadt het
 *    zo in een kindproces om te meten waar het heen praat (QS8-702).
 *
 * Bewust níét `src/lib/supabase.ts` hergebruiken: die client trekt React Native
 * en AsyncStorage mee, en draait sessies in opslag die tussen tests blijft hangen.
 */
import { createHmac, randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../../src/lib/database.types.correcties';
import { achtergeblevenMelding, bepaalDoel } from './doel';
import { beoordeelWezen, wezentekst, type VerseGroep } from './wezen';

export type TestDb = SupabaseClient<Database>;

/**
 * Waar draait deze suite tegenaan? — QS8-119.
 *
 * ⚠️ **`lokaal` is de bedoelde stand en `productie` de uitzondering.** Tot
 *    24-08-2026 was er maar één doel: het echte project. Deze suite maakt echte
 *    accounts aan en ruimt ze op met een key die RLS volledig omzeilt, en dat is
 *    één slordige refactor verwijderd van een `delete` zonder filter op
 *    gebruikersgegevens.
 *
 *    Met `RLS_DOEL=lokaal` praat hij tegen een PostgREST op een lege database
 *    die uit `supabase/migrations/` is opgebouwd — aantoonbaar hetzelfde schema
 *    als productie (QS8-122). Er valt daar niets te verliezen, er zijn geen
 *    credentials voor nodig, en het draait offline.
 *
 * ⚠️ **Wat je lokaal niet toetst: het platform.** Geen GoTrue, dus geen bewijs
 *    dat een echte sessie de claims draagt die de policies verwachten. Dat is
 *    dezelfde grens als bij QS8-116, en hij wordt op dezelfde manier bewaakt:
 *    `token.test.ts` draait tegen het échte project en vergelijkt de claims.
 *
 *    Draai vóór een merge die auth, RLS, goedkeuring of commitments raakt dus
 *    beide: lokaal voor het snelle bewijs, productie voor de bevestiging.
 *
 * ⚠️ **Productie is nooit een stille standaard — QS8-702.** Het doel is
 *    uitdrukkelijk, en zonder doel meet de suite niets (`geen`):
 *
 *      lokaal      RLS_DOEL=lokaal                    (npm run rls:lokaal)
 *      productie   npx cross-env RLS_DOEL=productie RLS_TEST_ALLOW_PROD=1 vitest run tests/rls/<bestand>
 *                  (cross-env werkt in cmd, PowerShell en bash; zet de waarden niet in je sessie of in .env)
 *
 *    Staan er Supabase-sleutels in de omgeving en is er geen doel gekozen
 *    (`.env` wordt bij elke `npm test` geladen), dan faalt het laden van dit
 *    bestand luid in plaats van naar productie te vallen. Zonder sleutels en
 *    zonder doel slaan de tests zichzelf over, zoals altijd. De beslissing zelf
 *    staat in `doel.ts`.
 *
 * ⚠️ **Een run tegen productie eindigt rood zolang er accounts achterblijven**
 *    (`removeTestUsers()`), en dat is bedoeld: het is het signaal dat opruimen
 *    daar niet werkt (QS8-692).
 */
export type Doelsoort = 'productie' | 'lokaal' | 'geen';

const doelOordeel = bepaalDoel(process.env);
if (doelOordeel.soort === 'geweigerd') throw new Error(doelOordeel.melding);

export const doelsoort: Doelsoort = doelOordeel.soort;

/**
 * ⚠️ Het secret staat hier als platte tekst en dat mag, want het hoort bij een
 *    database die deze suite zelf net heeft opgebouwd en zo weer weggooit. Zet
 *    `RLS_LOKAAL_JWT_SECRET` als je opstelling een ander secret gebruikt;
 *    `scripts/lokale-stack.sh` gebruikt deze.
 */
const LOKAAL_SECRET = 'super-geheim-lokaal-jwt-secret-voor-de-rls-suite';
const LOKAAL_URL = 'http://127.0.0.1:3010';

const url = doelsoort === 'lokaal'
  ? (process.env.RLS_LOKAAL_URL ?? LOKAAL_URL)
  : doelsoort === 'productie'
    ? process.env.EXPO_PUBLIC_SUPABASE_URL
    : undefined;

const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/**
 * Het JWT-secret — op productie dat van het project (dashboard, Settings → API),
 * lokaal het secret waarmee PostgREST gestart is.
 *
 * ⚠️ Sinds QS8-116 tekent deze harness de gebruikerstokens zelf en logt hij niet
 *    meer in. Zie `tekenGebruikersToken()` voor waarom dat mag en wat het kost.
 *    Net als de service-role-key hoort het projectsecret niet in CI.
 */
const jwtSecret = doelsoort === 'lokaal'
  ? (process.env.RLS_LOKAAL_JWT_SECRET ?? LOKAAL_SECRET)
  : doelsoort === 'productie'
    ? process.env.SUPABASE_JWT_SECRET
    : undefined;

/**
 * Draaien deze tests?
 *
 * ⚠️ **Lokaal is de voorwaarde alleen dat PostgREST er staat**, en dat is de
 *    hele winst van QS8-119: geen credentials, dus draaibaar in CI en op een
 *    machine die het project nooit gezien heeft. De sleutels worden hier zelf
 *    getekend — een anon-key ís niet meer dan een JWT met `role: anon`, en dat
 *    geldt op Supabase net zo goed.
 *
 * ⚠️ Tegen productie blijft de oude voorwaarde staan. Zonder de sleutels slaan
 *    de tests zichzelf over in plaats van om te vallen; een suite die omvalt in
 *    plaats van overslaat is precies het faalbeeld dat QS8-116 kwam opruimen.
 */
export const rlsTestsConfigured =
  doelsoort === 'geen'
    ? false
    : doelsoort === 'lokaal'
      ? Boolean(url && jwtSecret)
      : Boolean(url && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY && serviceRoleKey && jwtSecret);

/**
 * Een sleutel voor een rol, getekend met hetzelfde secret dat PostgREST kent.
 *
 * ⚠️ Alleen lokaal. Op productie zijn de sleutels uitgegeven door Supabase en
 *    hebben ze claims (`ref`, `iss`) die hier niet na te maken zijn — en dat is
 *    maar goed ook.
 */
function tekenRolSleutel(rol: 'anon' | 'service_role'): string {
  const nu = Math.floor(Date.now() / 1000) - 5;
  const kop = { alg: 'HS256', typ: 'JWT' };
  const claims = { role: rol, iss: 'supabase-lokaal', iat: nu, exp: nu + 60 * 60 * 4 };
  const romp = `${base64url(JSON.stringify(kop))}.${base64url(JSON.stringify(claims))}`;

  return `${romp}.${hs256(romp, jwtSecret ?? LOKAAL_SECRET)}`;
}

/**
 * Het enige Supabase-project dat er is, is het echte project. Er is (nog) geen
 * lokale stack — zie docs/Q-TODO.docx C3.
 */
const PRODUCTIE_REF = 'wehgocadxehottiiyvsc';

/**
 * ⚠️ Deze suite maakt echte accounts aan en ruimt ze daarna op met een key die
 *    RLS volledig omzeilt. Zolang dat tegen het echte project gebeurt, hoort er
 *    een slot op — niet omdat het vandaag misgaat, maar omdat het één slordige
 *    refactor verwijderd is van `delete from groups` zonder filter.
 *
 *    Wil je bewust tegen het echte project draaien, geef het slot dan per run mee
 *    (`npx cross-env RLS_DOEL=productie RLS_TEST_ALLOW_PROD=1 vitest run …`) en zet
 *    het niet vast in .env of in je sessie.
 *
 * ⚠️ **Hier stond: "zodra er een lokale stack is, hoort deze regel te
 *    verdwijnen". Die stack is er sinds 24-08 (QS8-119) en de regel blijft
 *    staan.** Dat is geen vergeetachtigheid maar een herziening: er is nog
 *    precies één goede reden om tegen productie te draaien — de controletest die
 *    een echt GoTrue-token vergelijkt met een zelfgetekend token. Zolang die
 *    reden bestaat, bestaat de mogelijkheid om per ongeluk de héle suite tegen
 *    productie te draaien, en dan hoort er een slot op.
 *
 *    Wat wél veranderd is: dit is niet langer de enige weg. `RLS_DOEL=lokaal`
 *    raakt het echte project niet en heeft geen credentials nodig.
 */
function guardProductie(target: string, altijd = false): void {
  // ⚠️ Op de hostnaam in kleine letters en niet op de ruwe string: supabase-js
  //    maakt van `WEHGOCADXEHOTTIIYVSC.supabase.co` gewoon een verzoek naar
  //    productie, dus een hoofdlettergevoelige `includes` liet die vorm door
  //    zonder tweede slot (security-review QS8-702, M2).
  const naarProductie = altijd || hostnaam(target).includes(PRODUCTIE_REF);
  if (!naarProductie) return;
  if (process.env.RLS_TEST_ALLOW_PROD === '1') return;

  throw new Error(
    [
      'De RLS-tests wijzen naar het productieproject en dat is geblokkeerd.',
      '',
      'Ze maken echte accounts aan en verwijderen die daarna met de',
      'service-role-key. Dat gaat vandaag goed, maar het is geen gewoonte om in',
      'te bakken.',
      '',
      'Sinds QS8-119 hoeft dat niet meer. Draai ze lokaal:',
      '  npm run rls:stack   &&   npm run rls:lokaal',
      '',
      'Wil je tóch tegen het echte project — en daar is één goede reden voor,',
      'namelijk de controletest op een echt GoTrue-token — geef het slot dan per run mee',
      '(niet vastzetten in .env of in je sessie):',
      '  npx cross-env RLS_DOEL=productie RLS_TEST_ALLOW_PROD=1 vitest run tests/rls/<bestand>',
    ].join('\n'),
  );
}

/** De hostnaam in kleine letters; een onleesbare URL telt als zichzelf. */
function hostnaam(target: string): string {
  try {
    return new URL(target).hostname.toLowerCase();
  } catch {
    return target.toLowerCase();
  }
}

/**
 * Een lokaal doel is loopback — QS8-715.
 *
 * ⚠️ **Een allowlist en geen blocklist**, zelfde regel als `psqlDoelFout()` in
 *    `tests/rls/psql-stack.ts`. Er is geen vlag die dit opent: wie tegen een
 *    andere host wil meten, kiest `RLS_DOEL=productie` en krijgt daar het
 *    tweede slot. De stack van `scripts/lokale-stack.sh` (`127.0.0.1:3010`) en
 *    die van `supabase start` (`127.0.0.1:54321`) vallen er allebei binnen.
 */
function eisLoopback(target: string): void {
  if (['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostnaam(target))) return;

  throw new Error(
    `RLS_DOEL=lokaal is geblokkeerd voor ${target}: dat is geen loopback-adres. ` +
      'Een lokaal doel draait op deze machine (npm run rls:stack, of supabase start). ' +
      'Wil je bewust tegen een ander project meten, kies dan RLS_DOEL=productie met ' +
      'RLS_TEST_ALLOW_PROD=1 (QS8-715).',
  );
}

function requireEnv(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  jwtSecret: string;
} {
  if (doelsoort === 'geen') {
    throw new Error(
      'Geen RLS-doel gekozen: de harnas maakt niets aan. Zet RLS_DOEL=lokaal ' +
        '(npm run rls:lokaal), of bewust RLS_DOEL=productie met RLS_TEST_ALLOW_PROD=1.',
    );
  }
  if (doelsoort === 'lokaal') {
    // QS8-702 en QS8-715: een 'lokaal' doel wijst naar loopback, en verder
    // nergens heen. Tot QS8-715 stond hier een blocklist op de projectref, en die
    // mist een eigen domein of een IP-adres van het project.
    if (url) eisLoopback(url);
    if (!url || !jwtSecret) {
      throw new Error(
        'RLS_DOEL=lokaal vraagt een draaiende PostgREST. Start hem met ' +
          'scripts/lokale-stack.sh, of zet RLS_LOKAAL_URL.',
      );
    }
    return {
      url,
      anonKey: tekenRolSleutel('anon'),
      serviceRoleKey: tekenRolSleutel('service_role'),
      jwtSecret,
    };
  }

  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey || !serviceRoleKey || !jwtSecret) {
    throw new Error(
      'RLS-tests hebben EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, ' +
        'SUPABASE_SERVICE_ROLE_KEY en SUPABASE_JWT_SECRET nodig. Zie .env.example. ' +
        'Of draai zonder credentials met RLS_DOEL=lokaal.',
    );
  }
  // ⚠️ `RLS_DOEL=productie` vraagt het tweede slot altijd, los van de URL: een
  //    custom domain of proxy draagt de projectref niet, en dan was één
  //    handeling genoeg geweest waar eis (a) van QS8-702 er twee vraagt.
  guardProductie(url, true);
  return { url, anonKey, serviceRoleKey, jwtSecret };
}

const noSession = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

/**
 * Lokaal staat PostgREST op de wortel en supabase-js praat tegen `/rest/v1`.
 *
 * ⚠️ **Dit knipt precies één voorvoegsel weg en verder niets.** Op Supabase zit
 *    er een gateway (Kong) vóór PostgREST die op `/rest/v1` luistert; een kale
 *    PostgREST kent dat pad niet. Zonder deze regel krijgt élk verzoek een 404
 *    die supabase-js als een leeg antwoord doorgeeft — `data: null, error: null`,
 *    en dan zoek je in de policies naar iets wat een pad was. Dat is precies het
 *    faalbeeld dat QS8-116 kwam opruimen, dus het staat hier met naam en toenaam.
 *
 * ⚠️ Een eigen `fetch` en geen reverse proxy ernaast. Een tweede proces is een
 *    tweede ding dat kan blijven hangen, en de hele winst van deze opstelling is
 *    dat er zo weinig mogelijk beweegt.
 */
function lokaleFetch(basis: string): typeof fetch {
  return (invoer, init) => {
    const adres = typeof invoer === 'string' ? invoer : invoer instanceof URL ? invoer.href : invoer.url;
    const gekort = adres.replace(`${basis}/rest/v1`, basis);

    return fetch(gekort, init);
  };
}

/**
 * De systeemclient. Omzeilt RLS en staat daarmee voor alles wat in productie een
 * Edge Function doet: punten boeken, kettingschakels zetten, jobs bijwerken.
 * In tests gebruiken we hem óók om te bouwen wat de client niet mag bouwen.
 */
export function adminDb(): TestDb {
  const env = requireEnv();
  return createClient<Database>(env.url, env.serviceRoleKey, opties(env.url));
}

/** De clientopties, met lokaal de padcorrectie erbij. */
function opties(basis: string): Parameters<typeof createClient>[2] {
  if (doelsoort === 'productie') return noSession;
  return { ...noSession, global: { fetch: lokaleFetch(basis) } };
}

/** Een client zonder sessie: precies wat een uitgelogde bezoeker heeft. */
export function anonDb(): TestDb {
  const env = requireEnv();
  return createClient<Database>(env.url, env.anonKey, opties(env.url));
}

const PORTIE = 100;

/**
 * Zet "nee" op elk doel dat nog geen antwoord heeft, als beheerder (QS8-977).
 *
 * ⚠️ Een bestaand antwoord blijft staan: een test die "ja" zette, wil juist de weigering zien.
 */
export async function beantwoordMetNee(goalIds: readonly string[]): Promise<void> {
  const admin = adminDb();
  // In porties: vijfhonderd id's passen niet in één URL.
  for (let i = 0; i < goalIds.length; i += PORTIE) {
    const { data, error } = await admin.from('goals').select('id, owner_id').in('id', goalIds.slice(i, i + PORTIE));
    if (error) throw new Error(`doelen lezen voor het antwoord mislukt: ${error.message}`);

    const rijen = data.map((g) => ({ goal_id: g.id, user_id: g.owner_id, antwoord: 'nee' }));
    if (rijen.length === 0) continue;
    // `as never`: de tabel staat nog niet in de gegenereerde typen, zie `gevoeligheid.tijdelijk.ts`.
    const { error: fout } = await admin
      .from('doel_gevoeligheid' as never)
      .upsert(rijen as never, { onConflict: 'goal_id', ignoreDuplicates: true });
    if (fout) throw new Error(`antwoord "nee" zetten mislukt: ${fout.message}`);
  }
}

/**
 * De ene weg waarlangs een RLS-test een doel via de client aan een groep hangt (QS8-967).
 *
 * ⚠️ Schrijf geen eigen `insert` op `goal_group_links`: sinds 0368 weigert de database een
 *    koppeling zonder antwoord op de gevoeligheidsvraag, en dat antwoord komt hier op één
 *    plek. `tests/beloftes/koppelen-via-een-helper.test.ts` bewaakt het.
 *
 * ⚠️ Geeft de querybouwer terug, dus `.select()` en een verwachte fout werken gewoon. De
 *    bouwer verstuurt pas bij `await`; het antwoord gaat daar vlak voor.
 */
export function koppelDoel(db: TestDb, rijen: unknown) {
  const bouwer = db.from('goal_group_links').insert(rijen as never);
  const lijst = (Array.isArray(rijen) ? rijen : [rijen]) as { goal_id: string }[];
  const verstuur = bouwer.then.bind(bouwer);
  bouwer.then = ((goed: never, fout: never) =>
    beantwoordMetNee(lijst.map((r) => r.goal_id)).then(() => verstuur(goed, fout), fout)) as typeof bouwer.then;
  return bouwer;
}

export interface TestUser {
  readonly id: string;
  readonly email: string;
  /** Client met het JWT van deze gebruiker. Draait volledig onder RLS. */
  readonly db: TestDb;
  /** Het ruwe token, voor tests die de claims zelf willen bekijken. */
  readonly token: string;
}

interface AangemaakteGebruiker {
  readonly id: string;
  readonly email: string;
}

const createdUsers: AangemaakteGebruiker[] = [];

/**
 * De groepen die deze run zelf heeft aangemaakt — QS8-281.
 *
 * ⚠️ **De wezen-lus in `removeTestUsers()` vindt een groep via de
 *    lidmaatschappen van de gebruikers die hij opruimt, en dat is precies één
 *    weg te weinig.** Verdwijnt een lidmaatschap vóór het opruimen, dan is die
 *    vraag niet meer te stellen. Dat gebeurt echt: `vertrek.test.ts` laat een
 *    gebruiker zijn eigen account verwijderen, en `verwijder_mijn_account()`
 *    archiveert dan zijn solo-groep en verwijdert hem uit `auth.users` — waarna
 *    het lidmaatschap cascadeert en `groups.created_by` op NULL komt te staan.
 *    Beide wegen naar die groep zijn dan dicht.
 *
 * ⚠️ **Waarom een boekhouding en niet "elke lege groep opruimen".** Gemeten op
 *    05-09: de achtergebleven rijen staan op `status = 'archived'` met nul
 *    leden — en dát is in productie de bedoelde uitkomst van een
 *    accountverwijdering (0102 §6b, zodat er geen actieve groep met een
 *    werkende uitnodigingscode achterblijft). "Gearchiveerd en leeg" is dus
 *    geen handtekening van deze suite maar van een echte gebruiker die
 *    vertrokken is. Deze suite draait met een key die RLS omzeilt, desnoods
 *    tegen het echte project; wat er weg mag, moet aantoonbaar van ons zijn.
 */
const createdGroups = new Set<string>();

/**
 * Het moment waarop deze run begon.
 *
 * ⚠️ Alleen om áchteraf te kunnen zien wat er is blijven staan — nooit om iets
 *    te verwijderen. Een tijdstempel is geen eigendomsbewijs.
 */
const RUN_START = new Date().toISOString();

/**
 * Is er tijdens deze run een ándere suite aan deze database geweest? — QS8-329.
 *
 * ⚠️ **Een grendel en geen momentopname.** `removeTestUsers()` draait na élk
 *    testbestand, dus de vraag wordt ruim honderd keer gesteld; de bevolking van
 *    de andere run knippert daartussen naar nul. Eén keer zien is genoeg om te
 *    weten dat een lege groep zónder aanmaker vanaf dat moment niet meer met
 *    zekerheid van ons is.
 */
let andereRunGezien = false;

/**
 * Zet een groep op de oude klassementregel: elk actief lid, met al zijn punten (QS8-959, 0377).
 *
 * ⚠️ Een nieuwe groep telt per lid vanaf zijn ja. Suites die over de poort, de volgorde of het bladeren gaan, toetsen dat op
 *    een groep van vóór 0371, zodat ze niet stil over de toestemming gaan. De nieuwe regel staat in
 *    `klassement-vanaf-ja.test.ts`, met dezelfde vergelijking tussen de twee klassementen.
 */
export async function oudeKlassementregel(groupId: string): Promise<void> {
  const { error } = await adminDb().from('groups').update({ klassement_vanaf_ja: false } as never).eq('id', groupId);
  if (error) throw new Error(`klassement_vanaf_ja: ${error.message}`);
}

/**
 * Meld dat deze run een groep heeft aangemaakt, zodat het opruimen hem terugvindt
 * ook als het lidmaatschap er onderweg uit valt.
 *
 * ⚠️ **Vergeten aan te roepen is geen stille fout.** `removeTestUsers()` kijkt aan
 *    het eind of er groepen van ná `RUN_START` zonder leden zijn blijven staan en
 *    gooit als dat zo is. Dat is de grendel onder deze boekhouding: zonder hem is
 *    dit machinerie zonder bewaker, en dat is precies waar QS8-281 over gaat.
 */
export function registreerGroep(groupId: string): void {
  createdGroups.add(groupId);
}

/**
 * De gebruikers die deze run zelf heeft aangemaakt — de grens voor een globale
 * job (QS8-577).
 *
 * ⚠️⚠️ **Waarom dit naast de opruimboekhouding staat en er niet los van.**
 *    `maak_seizoensrecaps()`, `slaap_stille_groepen()` en
 *    `keur_vastgelopen_goedkeuringen_goed()` draaien zonder hun `uuid[]`-grens
 *    over élke rij in de database, ook die van een suite die hiernaast draait.
 *    De vraag *"wat is van ons"* is precies dezelfde vraag die het opruimen
 *    stelt, en twee antwoorden op één vraag lopen uit elkaar.
 *
 * ⚠️⚠️ **Leeg werpt, en dat is geen voorzichtigheid.** Een lege `uuid[]` is
 *    níet `null`: de job raakt dan niets. Voor een toets die iets moet zién
 *    gebeuren valt dat meteen op — maar de helft van de toetsen die deze grens
 *    gebruikt is een *must-deny*: die verwacht juist dat er níets verandert, en
 *    blijft bij een lege lijst groen **zonder iets te meten**. Dat is regel 18
 *    vraag 3 in zijn zuiverste vorm, dus de lege lijst is hier een harde fout
 *    en geen randgeval.
 */
export function eigenGebruikers(): string[] {
  const ids = createdUsers.map((gebruiker) => gebruiker.id);
  if (ids.length === 0) {
    throw new Error(
      'eigenGebruikers(): deze run heeft nog geen gebruikers aangemaakt. Als grens voor ' +
        'een globale job betekent een lege lijst "raak niets", en dan meet de toets erna ' +
        'niets terwijl hij groen blijft.',
    );
  }
  return ids;
}

/**
 * Het adrespatroon van een testgebruiker — QS8-119.
 *
 * ⚠️ Deze suite verwijdert rijen met een key die RLS volledig omzeilt, tegen het
 *    échte project. Het slot daarop (`guardProductie`) is een herinnering, geen
 *    bescherming: het staat aan het begín van de run en zegt niets over wat er
 *    aan het eind verwijderd wordt.
 *
 *    Deze controle staat op de plek die er wél toe doet — vlak vóór het
 *    verwijderen. Wie ooit een id in de boekhouding stopt dat niet van deze run
 *    is, krijgt een luide fout in plaats van een verwijderde gebruiker.
 */
const TEST_EMAIL = /^rls-[a-z0-9-]+-[0-9a-f-]{36}@example\.com$/;

export function isTestEmail(email: string): boolean {
  return TEST_EMAIL.test(email);
}

function base64url(waarde: string): string {
  return Buffer.from(waarde, 'utf8').toString('base64url');
}

/**
 * De HS256-handtekening over een al gecodeerde `kop.payload`.
 *
 * ⚠️ Apart van `tekenGebruikersToken()` zodat hij te toetsen is aan de
 *    testvector uit RFC 7515 §A.1 — zie `jwt.test.ts`. Dat is het enige stuk van
 *    QS8-116 dat stil fout kan gaan: een verkeerde codering geeft geen
 *    foutmelding maar een token dat PostgREST weigert, en dan zoek je in de
 *    policies. Precies de fout die dit issue kwam repareren.
 *
 * Neemt `Buffer` óók aan, want de RFC-vector levert een sleutel in ruwe bytes.
 * Het JWT-secret van Supabase is gewone tekst en gaat als UTF-8 de HMAC in —
 * hetzelfde als wat GoTrue en PostgREST doen.
 */
export function hs256(romp: string, secret: string | Buffer): string {
  return createHmac('sha256', secret).update(romp).digest('base64url');
}

/**
 * Tekent een gebruikers-JWT met het JWT-secret van het project — QS8-116.
 *
 * ⚠️ **Waarom dit mag en de suite er niets mee verliest.** De anon-key van dit
 *    project is een legacy HS256-JWT, dus PostgREST verifieert symmetrisch met
 *    hetzelfde secret. Een token met deze claims is voor PostgREST niet te
 *    onderscheiden van een token van GoTrue: `auth.uid()` levert identiek op.
 *    Nagemeten bij het besluit: 194 voorkomens van `auth.uid()` in de migraties
 *    en géén van `auth.jwt()`, `auth.role()` of `request.jwt.claims` — de
 *    policies hangen dus uitsluitend aan `sub`.
 *
 *    Gaat een policy ooit `auth.jwt()` lezen, dan moet dit token de claim die
 *    hij leest óók dragen. Dat wordt dan een rode test en geen stille fout, want
 *    de policy krijgt simpelweg niets terug.
 *
 * ⚠️ **Waarom niet meer inloggen.** De suite liep vast op de rate limit van
 *    `/auth/v1/token` — een burst-limiet per IP, niet het aanmeldquotum waar
 *    iedereen naar zocht. Het aantal aanmeldingen was nooit de beperking:
 *    `admin.createUser()` deed 370 accounts in een uur zonder één weigering.
 *    Door zelf te tekenen gaan de auth-verzoeken per run van ~31 naar nul.
 *
 *    Wat we opgeven is het bewijs dat GoTrue zélf correcte claims uitgeeft. Dat
 *    is nooit de vraag van een RLS-suite geweest, en het gat wordt gedicht door
 *    de controletest in `token.test.ts`, die één echte sessie ophaalt en de
 *    claims vergelijkt.
 */
export function tekenGebruikersToken(userId: string, email: string): string {
  const env = requireEnv();

  // ⚠️ Vijf seconden terug. Een `iat` in de toekomst levert "JWT issued at
  //    future" op — het tweede gezicht van de aanmeldlimiet, en net zo goed
  //    géén policyfout. Klokverschil tussen deze machine en Supabase is klein
  //    maar niet nul.
  const nu = Math.floor(Date.now() / 1000) - 5;

  const kop = { alg: 'HS256', typ: 'JWT' };
  const claims = {
    sub: userId,
    role: 'authenticated',
    aud: 'authenticated',
    iss: `${env.url}/auth/v1`,
    email,
    iat: nu,
    exp: nu + 60 * 60,
    session_id: randomUUID(),
    is_anonymous: false,
  };

  const romp = `${base64url(JSON.stringify(kop))}.${base64url(JSON.stringify(claims))}`;

  return `${romp}.${hs256(romp, env.jwtSecret)}`;
}

/**
 * Een client die volledig onder RLS draait met het meegegeven token.
 *
 * ⚠️ `global.headers.Authorization` en niet de `accessToken`-optie. De interne
 *    fallback van supabase-js zet alleen een Authorization-header als er nog
 *    geen staat, dus deze wint. De `accessToken`-optie zou ook werken maar
 *    schakelt de interne auth-client uit — en `echteSessie()` hieronder heeft er
 *    juist één nodig die wél kan inloggen.
 */
export function gebruikerDb(token: string): TestDb {
  const env = requireEnv();
  const basis = opties(env.url);

  return createClient<Database>(env.url, env.anonKey, {
    ...basis,
    global: { ...basis?.global, headers: { Authorization: `Bearer ${token}` } },
  });
}

/**
 * Vertaalt een fout van de Auth-API naar iets waar je niet in de policies op
 * gaat zoeken.
 *
 * ⚠️ Acceptatiecriterium 3 van QS8-116. Met richting C is een 429 onwaarschijnlijk
 *    geworden — er wordt nog maar één keer per run ingelogd — maar een
 *    onwaarschijnlijke fout die er stil uitziet is precies hoe dat issue is
 *    ontstaan. Vier keer op rij is er in de policies gezocht naar iets wat een
 *    limiet was.
 */
function meldAuthFout(
  fout: { status?: number | undefined; message: string } | null,
  wat: string,
): never {
  if (fout?.status === 429) {
    throw new Error(
      [
        `${wat} werd geweigerd met HTTP 429: de rate limit van Supabase Auth is bereikt.`,
        '',
        '⚠️ Dit is GEEN policyfout. Zoek niet in de RLS-policies.',
        '   Wacht een paar minuten en draai opnieuw.',
      ].join('\n'),
    );
  }
  throw new Error(`${wat} mislukte: ${fout?.message ?? 'onbekende fout'}`);
}

/**
 * Maakt een testgebruiker, zodat `user.db` volledig onder RLS draait.
 *
 * ⚠️ Afwijking van de issuetekst (QS8-98), bewust. Daar staat `auth.signUp`.
 *    Dat verstuurt een bevestigingsmail zodra e-mailbevestiging aanstaat, en die
 *    mails bouncen op wegwerpadressen. Op de gedeelde SMTP van de gratis tier
 *    kost dat afzenderreputatie. `admin.createUser` met `email_confirm` slaat de
 *    mail over en levert exact dezelfde gebruiker: dezelfde rij in `auth.users`,
 *    dezelfde `handle_new_user`-trigger. Wat de issue wil bewijzen — dat de
 *    policies kloppen voor een echte gebruiker, via de API — blijft overeind.
 *
 * ⚠️ Tweede afwijking, sinds QS8-116: er wordt niet meer ingelogd. Het token
 *    wordt hier getekend in plaats van bij GoTrue opgehaald. De onderbouwing
 *    staat bij `tekenGebruikersToken()`; de controle dat het token klopt staat
 *    in `token.test.ts`.
 *
 *    Deze functie doet daarmee nog precies één verzoek aan de Auth-API, en dat
 *    is er een die niet gelimiteerd is.
 */
export async function createTestUser(label: string): Promise<TestUser> {
  const email = `rls-${label}-${crypto.randomUUID()}@example.com`;
  const id = await maakAuthGebruiker(email, `Test ${label}`);

  createdUsers.push({ id, email });

  // Geen `signInWithPassword` meer, en dus ook geen wachtwoord nodig — QS8-116.
  const token = tekenGebruikersToken(id, email);

  return { id, email, db: gebruikerDb(token), token };
}

/**
 * Eén rij in `auth.users`, met het profiel dat `handle_new_user` erbij maakt.
 *
 * ⚠️ **Het verschil tussen de twee doelen zit hier en nergens anders**, en dat
 *    is met opzet. Op productie doet GoTrue dit; lokaal is er geen GoTrue en
 *    doet `shim_maak_gebruiker()` precies hetzelfde — dezelfde rij, dezelfde
 *    trigger, hetzelfde profiel. Alles wat daarna gebeurt, gebeurt in beide
 *    gevallen via PostgREST met een echt JWT.
 *
 *    Zou dit verschil verder de suite in lekken, dan zouden de testbestanden
 *    moeten weten waar ze tegenaan praten. Dat is precies wat je niet wilt: dan
 *    toets je twee dingen in plaats van hetzelfde ding op twee plekken.
 */
/**
 * De RPC-kant van de steiger, apart getypeerd.
 *
 * ⚠️ **`shim_maak_gebruiker` en `shim_verwijder_gebruiker` staan bewust niet in
 *    `database.types.ts`.** Dat bestand is een afschrift van het échte schema,
 *    gegenereerd uit productie — en deze twee functies horen daar niet in en
 *    komen er nooit in. Ze in de typing opnemen zou betekenen dat de app ze kan
 *    aanroepen, en dat is precies wat niet mag.
 *
 *    Vandaar deze smalle cast op de plek waar hij nodig is, in plaats van `any`
 *    of een verruiming van `Database`.
 */
interface ShimRpc {
  rpc(
    fn: 'shim_maak_gebruiker' | 'shim_verwijder_gebruiker',
    args: Record<string, string>,
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

function shimVan(db: TestDb): ShimRpc {
  return db as unknown as ShimRpc;
}

async function maakAuthGebruiker(email: string, naam: string): Promise<string> {
  const admin = adminDb();

  if (doelsoort === 'lokaal') {
    const { data, error } = await shimVan(admin).rpc('shim_maak_gebruiker', {
      p_email: email,
      p_naam: naam,
    });

    if (error || typeof data !== 'string') {
      throw new Error(
        `Testgebruiker aanmaken op de lokale stack mislukte: ${error?.message ?? 'geen id'}. ` +
          'Draait scripts/lokale-stack.sh, en is de steiger toegepast?',
      );
    }
    return data;
  }

  const created = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: naam },
  });

  if (created.error || !created.data.user) {
    meldAuthFout(created.error, `Testgebruiker ${naam} aanmaken`);
  }
  return created.data.user.id;
}

/**
 * Eén rij uit `auth.users` weghalen — QS8-119.
 *
 * ⚠️ Bestaat om dezelfde reden als `maakAuthGebruiker()`: het is de énige
 *    handeling in deze suite die op productie door GoTrue gedaan wordt en lokaal
 *    niet. Een test die `admin.auth.admin.deleteUser()` rechtstreeks aanroept,
 *    werkt daarom maar op één van de twee doelen — en dat is precies het soort
 *    verschil dat je niet in de testbestanden wilt hebben.
 */
export async function verwijderAuthGebruiker(id: string): Promise<{ message: string } | null> {
  const admin = adminDb();

  if (doelsoort === 'lokaal') {
    const { error } = await shimVan(admin).rpc('shim_verwijder_gebruiker', { p_id: id });
    return error;
  }

  const { error } = await admin.auth.admin.deleteUser(id);
  return error ? { message: error.message } : null;
}

/**
 * Eén échte sessie via GoTrue, met wachtwoord en al.
 *
 * ⚠️ Bestaat voor precies één test: de controle dat een zelfgetekend token
 *    dezelfde claims draagt als een token dat GoTrue uitgeeft. Dat is het gat
 *    dat richting C openlaat, en dit is hoe het gedicht wordt.
 *
 *    Gebruik hem nergens anders. Elke aanroep is een verzoek aan
 *    `/auth/v1/token`, en dat is exact de limiet waar QS8-116 over ging — één
 *    per run is de bedoeling, niet één per bestand.
 */
export async function echteSessie(
  label: string,
): Promise<{ userId: string; email: string; accessToken: string }> {
  if (doelsoort === 'lokaal') {
    throw new Error(
      'echteSessie() vraagt GoTrue en die draait niet op de lokale stack. Deze ' +
        'test hoort tegen het echte project te draaien — dat is precies waarvoor ' +
        'hij bestaat. Gebruik `echteSessieBeschikbaar` om hem over te slaan.',
    );
  }

  const env = requireEnv();
  const admin = adminDb();

  const email = `rls-${label}-${crypto.randomUUID()}@example.com`;
  const password = crypto.randomUUID();

  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Test ${label}` },
  });

  if (created.error || !created.data.user) {
    meldAuthFout(created.error, `Testgebruiker ${label} aanmaken`);
  }
  createdUsers.push({ id: created.data.user.id, email });

  const db = createClient<Database>(env.url, env.anonKey, noSession);
  const sessie = await db.auth.signInWithPassword({ email, password });

  if (sessie.error || !sessie.data.session) {
    meldAuthFout(sessie.error, `Inloggen als ${label}`);
  }

  return {
    userId: created.data.user.id,
    email,
    accessToken: sessie.data.session.access_token,
  };
}

/**
 * Kan `echteSessie()` hier? Alleen tegen het echte project — QS8-119.
 *
 * ⚠️ Dit is de enige plek waar een testbestand het doel mág kennen, en de reden
 *    is inhoudelijk: die ene test bestáát om te bewijzen dat een zelfgetekend
 *    token dezelfde claims draagt als een token van GoTrue. Lokaal is er geen
 *    GoTrue, dus daar valt niets te vergelijken en is overslaan het eerlijke
 *    antwoord — niet groen worden op een vergelijking die niet gemaakt is.
 */
export const echteSessieBeschikbaar = doelsoort === 'productie';

/** De payload-claims van een JWT, zonder de handtekening te controleren. */
export function claimsVan(jwt: string): Record<string, unknown> {
  const payload = jwt.split('.')[1];
  if (payload === undefined) throw new Error('Geen geldig JWT: payload ontbreekt.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
}

/**
 * Maakt een gebruiker **zonder in te loggen** — alleen een rij in `auth.users`
 * en het profiel dat `handle_new_user` daarbij aanmaakt.
 *
 * ⚠️ Bestaat om aanmeldingen te sparen, en dat is inmiddels geen zuinigheid maar
 *    noodzaak. Supabase weigert na ongeveer dertig aanmeldingen per uur, en de
 *    volledige suite zat op 43 — waarvan elf in één test, die twaalf groepsleden
 *    nodig heeft om een N+1 aan te tonen. Die elf hoeven geen JWT: wat de test
 *    bewíjst is dat het groepsoverzicht twaalf leden in één verzoek levert, niet
 *    hóé ze lid geworden zijn. Toetreden met een code wordt elders getest, mét
 *    echte tokens.
 *
 * ⚠️ Gebruik dit **alleen** voor opvulling. Zodra een test iets wil aantonen
 *    over wat déze gebruiker mag, heb je een echt token nodig en dus
 *    `createTestUser`. Een fixture die RLS omzeilt om RLS te testen, bewijst
 *    niets.
 */
export async function createTestProfile(label: string): Promise<{ id: string; email: string }> {
  const email = `rls-${label}-${crypto.randomUUID()}@example.com`;
  const id = await maakAuthGebruiker(email, `Test ${label}`);

  // ⚠️ Óók in de boekhouding met adres (QS8-119). Deze profielen zijn opvulling
  //    en loggen nooit in, maar ze worden wél opgeruimd — en dan moeten ze door
  //    dezelfde grendel als de rest.
  createdUsers.push({ id, email });
  return { id, email };
}

/**
 * Ruimt elke gebruiker op die deze run heeft aangemaakt.
 *
 * ⚠️ Bevinding van QS8-98: `delete auth.users` alléén werkt niet. `profiles`
 *    hangt met cascade aan `auth.users`, maar een handvol kolommen verwijst naar
 *    `profiles` zónder cascade — `groups.created_by`, `completions.user_id`,
 *    `completion_approvals.approver_id`, `chat_messages.sender_id`,
 *    `goal_events.actor_id`. Zodra een gebruiker één van die rijen heeft
 *    aangemaakt, blokkeert de foreign key de verwijdering en meldt de Auth-API
 *    alleen "Database error deleting user".
 *
 *    Dat raakt niet alleen deze suite: een gebruiker die zijn account wil
 *    opzeggen, loopt tegen exact dezelfde muur. Staat als bevinding in
 *    `docs/ENGINEER-REVIEW.md`. Tot dat opgelost is ruimt deze functie de
 *    verwijzende rijen zelf op, in omgekeerde afhankelijkheidsvolgorde.
 */
export async function removeTestUsers(): Promise<void> {
  const gebruikers = createdUsers.splice(0);
  if (gebruikers.length === 0) return;

  // ⚠️ De grendel uit QS8-119. Alles hieronder verwijdert met een key die RLS
  //    omzeilt; dit is de laatste plek waar nog te controleren valt dát het om
  //    testgebruikers gaat. Gooien en niet waarschuwen: bij twijfel hoort er
  //    niets verwijderd te worden, ook niet de rest van de lijst.
  const vreemd = gebruikers.filter((g) => !isTestEmail(g.email));
  if (vreemd.length > 0) {
    throw new Error(
      [
        `Opruimen afgebroken: ${vreemd.length} van de ${gebruikers.length} gebruikers`,
        'in de boekhouding zijn geen testgebruiker van deze run.',
        '',
        `Eerste afwijking: ${vreemd[0]?.email ?? '(geen adres)'}`,
        '',
        '⚠️ Er is niets verwijderd. Deze suite draait met de service-role-key',
        '   tegen het echte project; bij twijfel gaat er niets weg.',
      ].join('\n'),
    );
  }

  const ids = gebruikers.map((g) => g.id);
  const admin = adminDb();

  const wipe = async (
    table: 'completion_approvals' | 'completions' | 'chat_messages' | 'goal_events' | 'goals' | 'group_members' | 'groups',
    column: string,
  ): Promise<void> => {
    const { error } = await admin.from(table).delete().in(column, ids);
    if (error) console.warn(`Opruimen van ${table}.${column} mislukte: ${error.message}`);
  };

  // ⚠️ Eérst opschrijven in welke groepen deze gebruikers zaten, want zo meteen
  //    zijn hun lidmaatschappen weg en is die vraag niet meer te stellen.
  //
  //    Dit is de reparatie van een lek dat elke run één groep achterliet, en op
  //    22-08 tot zeventig wezen was opgelopen. Het mechanisme: `besluiten.test.ts`
  //    verwijdert `dave` als onderdeel van A3, en dat zet `groups.created_by` via
  //    ON DELETE SET NULL op NULL. Daarna vindt `wipe('groups', 'created_by')`
  //    die groep niet meer terug — er staat immers geen id meer in. De groep
  //    blijft staan, met zijn systeemberichten eraan.
  const { data: lidmaatschappen } = await admin
    .from('group_members')
    .select('group_id')
    .in('user_id', ids);

  // ⚠️ **Twee wegen naar dezelfde vraag, en dat is geen dubbelop (QS8-281).** De
  //    lidmaatschappen dekken alles wat deze run heeft aangeraakt; `createdGroups`
  //    dekt wat deze run heeft áángemaakt. Ze overlappen bijna helemaal — behalve
  //    bij de groep waarvan het lidmaatschap al weg is voordat we hier komen, en
  //    dat is nou juist het geval dat elke run een wees achterliet.
  const groepen = [
    ...new Set([
      ...(lidmaatschappen ?? []).map((r) => r.group_id as string),
      ...createdGroups,
    ]),
  ];
  createdGroups.clear();

  await wipe('completion_approvals', 'approver_id');
  await wipe('completion_approvals', 'subject_id');
  await wipe('completions', 'user_id');
  await wipe('chat_messages', 'sender_id');
  await wipe('goal_events', 'actor_id');
  await wipe('goals', 'owner_id');
  await wipe('group_members', 'user_id');
  await wipe('groups', 'created_by');

  // ⚠️ Alleen groepen waar ná het opruimen niemand meer in zit. Die grens doet
  //    het werk: een groep waar nog een lid in zit is geen wees van deze run,
  //    en dan blijft hij staan. Zonder die controle zou dit een testharnas zijn
  //    die groepen van derden opruimt, en dat is precies de klasse fout waar de
  //    grendel hierboven tegen beschermt.
  for (const groupId of groepen) {
    const { count } = await admin
      .from('group_members')
      .select('group_id', { count: 'exact', head: true })
      .eq('group_id', groupId);

    if ((count ?? 0) > 0) continue;

    const { error } = await admin.from('groups').delete().eq('id', groupId);
    if (error) console.warn(`Wezen-groep ${groupId} opruimen mislukte: ${error.message}`);
  }

  const achtergebleven: string[] = [];

  for (const id of ids) {
    const error = await verwijderAuthGebruiker(id);

    if (error) {
      // Niet meteen gooien: de volgende gebruiker verdient nog een poging. Maar
      // wél tellen en aan het eind rood worden — QS8-702.
      console.warn(`Testgebruiker ${id} opruimen mislukte: ${error.message}`);
      achtergebleven.push(`${id}: ${error.message}`);
    }
  }

  // Beide meldingen verzamelen en één keer gooien, zodat de lezer niet maar de
  // helft van de problemen ziet.
  const meldingen: string[] = [];
  try {
    await meldAchtergeblevenGroepen(new Set(groepen), new Set(ids));
  } catch (fout) {
    meldingen.push(fout instanceof Error ? fout.message : String(fout));
  }
  const accountMelding = achtergeblevenMelding(achtergebleven, ids.length);
  if (accountMelding !== null) meldingen.unshift(accountMelding);
  if (meldingen.length > 0) throw new Error(meldingen.join('\n\n'));
}

/**
 * De bewaker onder het opruimen — QS8-281, verbouwd in QS8-329.
 *
 * ⚠️ **De belofte is "een run laat niets achter", en die stond nergens onder
 *    test.** Er stond machinerie: een wezen-lus met een uitgeschreven kop over
 *    het lek dat hij repareerde. Die kop klopte niet meer, en niets werd er rood
 *    van — 23 gearchiveerde `Solo-groep`-rijen, één per volledige suite-run.
 *    Regel 18 in het klein: de test toetste de ónderdelen, de belofte was van het
 *    geheel.
 *
 * ⚠️ **Deze functie verwijdert niets.** Hij kijkt of er lege groepen van ná
 *    `RUN_START` zijn blijven staan en gooit als die van ons zijn. Dat
 *    onderscheid is het hele punt: een tijdstempel zegt "dit is van vandaag" en
 *    niet "dit is van ons", en op dat verschil hoort geen `delete` te leunen.
 *    Wat weg mag, gaat via de boekhouding hierboven.
 *
 * ⚠️ **De oude vensterkeuze leunde op `fileParallelism: false`, en die aanname
 *    hield binnen één run maar niet tússen twee runs.** De kop hier voorspelde
 *    dat met zoveel woorden — *"Draait deze groep ooit parallel, dan is dit een
 *    valse rode en hoort deze bewaker mee verbouwd te worden"* — en 📏 op
 *    07-09-2026 gebeurde het: twee sessies tegen dezelfde lokale stack gaven
 *    **zes rode bestanden bij nul gefaalde tests**, elk los meteen weer groen.
 *
 * ⚠️ **Het oordeel zelf staat in `wezen.ts` en is importvrij**, zodat het te
 *    voeden is zonder database. De harness doet hier alleen de drie vragen aan
 *    de database en geeft het antwoord door. Dat is dezelfde vorm als de
 *    `*-controle`-scripts: een controle die je niet kunt voeden, kun je niet
 *    ijken.
 */
/**
 * Hoeveel profielen zijn er ná het begin van dit bestand aangemaakt die niet van
 * ons zijn?
 *
 * ⚠️ **Het bewijs dat er een tweede suite bezig is, en niet een vermoeden.**
 *    Achtergebleven rommel van een gecrashte run van gisteren telt hier niet
 *    mee — die is ouder dan `RUN_START`, en dan hoort de bewaker juist wél om te
 *    vallen.
 */
async function verseVreemdeProfielenTellen(onzeGebruikers: ReadonlySet<string>): Promise<number> {
  const { data } = await adminDb().from('profiles').select('id').gte('created_at', RUN_START);

  return (data ?? []).filter((rij) => !onzeGebruikers.has(rij.id as string)).length;
}

/**
 * Draait er aantoonbaar een tweede suite tegen deze database? — QS8-329.
 *
 * ⚠️ **Geëxporteerd omdat één test hem nodig heeft om exact te kunnen zijn.**
 *    `opruiming.test.ts` maakt met opzet een wees die niet toe te wijzen is, en
 *    de uitkomst daarvan verschilt per omstandigheid: alleen op de stack hoort
 *    de run om te vallen, gedeeld hoort er een luide `ONGEMETEN` te komen. Zonder
 *    deze vraag zou die test een `of/of` moeten beweren, en dat is precies de
 *    slappe vorm die dit project elders afkeurt. Eén implementatie, twee
 *    lezers — de bewaker en zijn test kunnen niet uit elkaar lopen.
 */
export async function andereSuiteBezig(onzeGebruikers: ReadonlySet<string>): Promise<boolean> {
  if ((await verseVreemdeProfielenTellen(onzeGebruikers)) > 0) return true;

  const { data } = await adminDb().from('groups').select('created_by').gte('created_at', RUN_START);

  return (data ?? []).some((rij) => {
    const maker = rij.created_by as string | null;
    return maker !== null && !onzeGebruikers.has(maker);
  });
}

async function meldAchtergeblevenGroepen(
  onzeGroepen: ReadonlySet<string>,
  onzeGebruikers: ReadonlySet<string>,
): Promise<void> {
  const admin = adminDb();

  const { data: verse, error } = await admin
    .from('groups')
    .select('id, name, status, created_by')
    .gte('created_at', RUN_START);

  if (error) {
    console.warn(`Achtergebleven groepen opsporen mislukte: ${error.message}`);
    return;
  }

  const metLeden: VerseGroep[] = [];
  for (const groep of verse ?? []) {
    const { count } = await admin
      .from('group_members')
      .select('group_id', { count: 'exact', head: true })
      .eq('group_id', groep.id as string);

    metLeden.push({
      id: groep.id as string,
      naam: groep.name as string,
      status: groep.status as string,
      createdBy: (groep.created_by as string | null) ?? null,
      leden: count ?? 0,
    });
  }

  const verseVreemdeProfielen = await verseVreemdeProfielenTellen(onzeGebruikers);

  const oordeel = beoordeelWezen({
    verse: metLeden,
    onzeGroepen,
    onzeGebruikers,
    verseVreemdeProfielen,
    andereRunGezien,
  });

  andereRunGezien = andereRunGezien || oordeel.andereRunActief;

  if (oordeel.soort === 'schoon') return;

  // ⚠️ Geen stilte bij `ongemeten`: dit project heeft er een eigen issue over
  //    (QS8-268, QS8-270). Wie hier iets afzwakt, hoort het te horen.
  if (oordeel.soort === 'ongemeten') {
    console.warn(wezentekst(oordeel));
    return;
  }

  throw new Error(wezentekst(oordeel));
}

/**
 * Een code die gegarandeerd bij geen enkele groep hoort.
 *
 * ⚠️ Tot migratie 0016 gaf deze functie de code waarmee een testgroep werd
 *    aangemaakt. Dat kan niet meer en dat is de bedoeling: `create_group()`
 *    verzint de code nu zelf, want een code die de aanroeper kiest, is geen code
 *    maar een verzoek. Wat ervan over is, is precies wat een negatieve test
 *    nodig heeft — een code van de juiste vorm die nergens bij hoort.
 */
export function onbekendeCode(): string {
  const alfabet = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => alfabet[b % alfabet.length]).join('');
}

/**
 * Foutcodes waarmee een schrijfpoging correct geweigerd mag worden.
 *
 * ⚠️ `42501` is de RLS- en kolomgrant-weigering, `23514` een CHECK, `P0001` een
 *    `raise exception` uit een trigger. Alles daarbuiten — een onbekende kolom,
 *    een kapotte relatie — geeft óók een fout en géén wijziging, en zou een
 *    naïeve "er is niets veranderd"-toets dus laten slagen op iets dat stuk is.
 */
export const WEIGERCODES = ['42501', '23514', 'P0001'] as const;

interface Schrijfuitkomst {
  readonly error: { readonly code?: string; readonly message?: string } | null;
}

/**
 * "Deze schrijfpoging mag niet landen" — zonder dat de schrijver hoeft te weten
 * op welke helft van de policy hij afketst.
 *
 * ⚠️ **Dit is de bevinding van 21-08-2026, uitgevoerd in plaats van opgeschreven.**
 *    Alleen een schending van de `with check` geeft `42501`. Ketst de rij af op
 *    de `using`, dan filtert RLS hem wég: de UPDATE raakt nul rijen en PostgREST
 *    antwoordt met 204 en zonder fout. **Dezelfde policy weigert dus luid of
 *    stil, afhankelijk van welke helft afgaat** — en een test die op `42501`
 *    let, ziet het tweede geval aan voor succes. De eerste proef op 0057
 *    concludeerde daaruit letterlijk "gelukt (fout!)" waar de policy juist
 *    correct weigerde.
 *
 * ⚠️ **De uitkomst is de enige eigenschap die in béide gevallen klopt**: de rij
 *    is achteraf onveranderd. Daarom leest deze helper vóór en ná, en niet met
 *    de client die de poging deed maar met `adminDb()` — die de rij hoe dan ook
 *    ziet. Een client die de rij door de `using` niet meer mag lezen, zou anders
 *    twee keer `null` teruggeven, en dat is "onveranderd" dat niets bewijst.
 *
 * ⚠️ **Een fout van een andere soort is een rode test en geen groene.** Een typo
 *    in een kolomnaam geeft ook een fout en verandert ook niets; zonder deze
 *    toets zou zo'n test blijven staan als bewijs voor een policy die hij nooit
 *    heeft aangeraakt.
 *
 * @param schrijf de poging, met de client van de gebruiker die hem niet mag doen
 * @param lees de rij zoals `adminDb()` hem ziet — vóór en ná
 */
/**
 * @returns de foutmelding als er een fout kwam, en anders de lege string — voor
 *   de enkele test die wil vastleggen *welk* slot er dichtzat. ⚠️ Een lege
 *   string betekent "stil geweigerd" en niet "gelukt"; de uitkomsttoets
 *   hieronder is wat het slot bewijst. Toegevoegd bij QS8-312, dat hier anders
 *   een tweede kopie van deze helper naast had gezet.
 */
export async function magNietLanden(
  schrijf: () => PromiseLike<Schrijfuitkomst>,
  lees: () => PromiseLike<{ data: unknown }>,
): Promise<string> {
  const voorData = (await lees()).data ?? null;

  // ⚠️ **Eerst bewijzen dat er iets te veranderen vált.** Zonder deze toets is
  //    "onveranderd" gratis: een filter die niets raakt, laat elke schrijfpoging
  //    slagen zonder één policy aan te raken, en de test staat er daarna als
  //    bewijs voor een slot dat hij nooit heeft geprobeerd. Dat is dezelfde val
  //    als een controle die nul meldt omdat hij nergens keek.
  if (voorData === null || (Array.isArray(voorData) && voorData.length === 0)) {
    throw new Error(
      'magNietLanden: `lees()` geeft niets terug, dus er is niets dat kan ' +
        'veranderen. Zo bewijst deze test geen slot maar een lege selectie.',
    );
  }

  const voor = JSON.stringify(voorData);

  const { error } = await schrijf();

  if (error !== null && !WEIGERCODES.includes(error.code as never)) {
    throw new Error(
      `Geweigerd met een onverwachte code ${error.code}: ${error.message}. ` +
        'Dat is geen policy-weigering maar iets dat stuk is.',
    );
  }

  const na = JSON.stringify((await lees()).data ?? null);

  if (na !== voor) {
    throw new Error(
      `De schrijfpoging is wél geland.\n  vóór: ${voor}\n  ná:   ${na}\n` +
        (error === null
          ? 'Er kwam geen fout, dus dit was een stille doorlaat.'
          : `Er kwam ${error.code}, maar de rij veranderde alsnog.`),
    );
  }

  return error?.message ?? '';
}
