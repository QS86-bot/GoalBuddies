import { z } from 'zod';

import { t, TALEN } from '../../shared/i18n';
import { schoneNaam, telBytes, telTekens } from '../../shared/tekst';
import { isGeldigeTijdzone } from '../../shared/time';

/**
 * De invoer van de authenticatie- en profielschermen.
 *
 * ⚠️ CLAUDE.md, beveiligingsregel 3: alle input gevalideerd met Zod. Deze
 *    schema's draaien in de client vóór het versturen — dat is voor de gebruiker,
 *    niet voor de beveiliging. De echte grens ligt in de database: constraints,
 *    triggers en RLS. Wat hier gecontroleerd wordt, wordt daar nóg een keer
 *    gecontroleerd, en dat is geen dubbel werk maar het verschil tussen een
 *    foutmelding en een gat.
 */

/**
 * Wachtwoordeisen.
 *
 * Acht tekens en geen tekenklassen. Dat is bewust: verplichte hoofdletters en
 * leestekens leveren `Welkom123!` op, en dat is zwakker dan een lange zin. NIST
 * beveelt lengte boven samenstelling aan sinds 2017.
 *
 * ⚠️ Controle tegen bekende gelekte wachtwoorden doet Supabase Auth zelf.
 *    **Die staat op dit project uit** — QS8-141, en `adviseur-controle.mjs`
 *    onderdrukt de bijbehorende lint met precies die reden.
 */
/**
 * De ondergrens, als benoemde constante — QS8-234.
 *
 * ⚠️ **Op 06-09-2026 van twaalf naar acht — QS8-216, een besluit van Quinten.**
 *    Acht is waar NIST op uitkomt en waar Supabase Auth mee overweg kan.
 *
 * ⚠️ **Wat die verlaging kost, en waarom dat hier met zoveel woorden staat.**
 *    Bij twaalf hield de lengte alléén de dichtstbevolkte hoek van elke
 *    gelekte-wachtwoordenlijst buiten de deur: `password`, `12345678` en
 *    `iloveyou` zijn allemaal precies acht. Vanaf acht doet lengte dat werk
 *    niet meer, en het enige dat het overneemt is de leaked-password protection
 *    uit QS8-141 — **en die staat vandaag uit.** Zolang dat zo is draagt niets
 *    deze verlaging; er is een slot vervangen door een slot dat nog in de doos
 *    ligt. Dat is geen reden om het besluit terug te draaien, wel om QS8-216
 *    niet te sluiten voordat QS8-141 om is.
 *
 * ⚠️ **Dit getal staat hier én in het Supabase-dashboard, en die twee moeten
 *    hetzelfde zeggen.** Dit is Zod, in de browser. De server heeft zijn eigen
 *    `password_min_length` (standaard 6), en staat die lager, dan is dit getal
 *    een suggestie: één POST naar `/auth/v1/signup` met de anon-sleutel — die
 *    per definitie in elke bundel zit — omzeilt het volledig.
 *
 *    `npm run wachtwoord:controle` legt die twee naast elkaar. Verander dit
 *    getal dus niet zonder de schakelaar mee te nemen; de controle wordt
 *    daarop rood.
 */
export const WACHTWOORD_MINIMUM = 8;

/**
 * De bovengrens, in **bytes** — QS8-672.
 *
 * bcrypt leest maar 72 bytes van een wachtwoord. GoTrue weigert daarom alles
 * wat langer is met een 400 (`Password cannot be longer than 72 characters`),
 * en het getal dat hij daarvoor neemt is `len(password)` — in Go het aantal
 * bytes, niet het aantal tekens dat de melding noemt. Dit getal staat hier
 * zodat de gebruiker die grens in zijn eigen taal te horen krijgt, met de
 * eenheid erbij, in plaats van als kale serverfout.
 */
export const WACHTWOORD_MAXIMUM = 72;

/**
 * ⚠️ **De ondergrens telt codepunten en niet UTF-16-eenheden, en dat is geen
 *    detail.** Hier stond `.min(WACHTWOORD_MINIMUM)`, met de aantekening dat
 *    het verschil "de veilige kant op valt". Dat was omgekeerd. `.length` is
 *    altijd ≥ het aantal codepunten, dus een client die in UTF-16 telt laat
 *    juist dóór wat een server die codepunten telt weigert — precies wat
 *    CLAUDE.md bij QS8-118 over een óndergrens zegt.
 *
 *    Gemeten: `😀😀😀😀` is vier tekens en acht UTF-16-eenheden, en passeerde
 *    `.min(8)` moeiteloos. In codepunten was de verlaging van QS8-216 dus geen
 *    12 → 8 maar 6 → 4. Met `telTekens()` is acht ook echt acht.
 *
 * ⚠️⚠️ **De bovengrens telt een dérde eenheid: bytes — QS8-672.** Hier stond
 *    `.max(WACHTWOORD_MAXIMUM)`, met de aantekening dat dat een bekende
 *    onvolkomenheid was. 📏 Zod's `.max()` telde onder 4.4.3 UTF-16-eenheden
 *    (36 emoji = 144 bytes passeerden) en onder 4.6.7 codepunten (72 emoji =
 *    288 bytes passeren); bcrypt en GoTrue tellen bytes. Welke van die twee
 *    Zod telt doet er niet meer toe: `telBytes()` kijkt niet naar Zod.
 *
 *    Twee grenzen, twee eenheden, en dat is geen slordigheid: de ondergrens
 *    hoort bij wat de gebruiker ziet en typt (codepunten), de bovengrens bij
 *    wat bcrypt leest (bytes). Eén eenheid voor beide zou één van de twee
 *    verkeerd maken.
 *
 * ⚠️ **GoTrue weigert, kapt niet af** — gemeten in QS8-672 aan de bron
 *    (`internal/api/password.go`), niet aan het eigen project. Zonder deze
 *    grens zou de gebruiker een serverfout krijgen (vóór dit issue vertaald als
 *    "gebruik een langere zin", het omgekeerde advies) en geen zwakker wachtwoord;
 *    de grens hier maakt van die serverfout een melding die zegt wat hij moet
 *    doen. Hij verandert niets aan de beveiliging, wel aan de uitleg.
 *    Uitleg in `docs/decisions/2026-11-05-de-bovengrens-telt-bytes.md`.
 */
export const wachtwoordSchema = z
  .string()
  .refine((w) => telBytes(w) <= WACHTWOORD_MAXIMUM, {
    error: () => t('validatie.wachtwoord_lang'),
  })
  .refine((w) => telTekens(w) >= WACHTWOORD_MINIMUM, {
    error: () => t('validatie.wachtwoord_kort'),
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: () => t('validatie.email') }));

export const aanmeldenSchema = z.object({
  email: emailSchema,
  wachtwoord: wachtwoordSchema,
});

export type AanmeldenInvoer = z.infer<typeof aanmeldenSchema>;

/** Inloggen stelt geen eisen aan het wachtwoord: dat is al ooit geaccepteerd. */
export const inloggenSchema = z.object({
  email: emailSchema,
  wachtwoord: z.string().min(1, { error: () => t('validatie.wachtwoord_leeg') }),
});

export type InloggenInvoer = z.infer<typeof inloggenSchema>;

/** 0 = zondag … 6 = zaterdag. Zelfde nummering als Postgres en `shared/time`. */
export const weekdagSchema = z
  .number()
  .int()
  .min(0)
  .max(6, { error: () => t('validatie.weekdag') });

/**
 * Een IANA-tijdzone. Niet tegen een lijst gecontroleerd maar tegen `Intl` zelf —
 * die lijst verandert een paar keer per jaar en een eigen kopie loopt achter.
 */
// ⚠️ Beide kanten van de merge van 24-08: de toets komt uit `shared/time`
//    (QS8-27, correctheidsregel 7) en de melding uit de catalogus (QS8-115).
export const tijdzoneSchema = z
  .string()
  .refine(isGeldigeTijdzone, { error: () => t('validatie.tijdzone') });

export const profielSchema = z.object({
  /**
   * ⚠️⚠️ **Geen `.trim()` en geen `.max()`, en dat is geen smaak** — QS8-448.
   *    Allebei tellen ze iets anders dan de database:
   *
   *    - `.trim()` strijkt de hele WhiteSpace-klasse, Postgres' `trim()` alleen
   *      de spatie. 📏 Gemeten: `E'\n\n'`, `E'\t\t'` en U+00A0 kwamen door de
   *      aanmeldtrigger en werden hier gewéigerd — een profiel dat zijn eigen
   *      schema afwijst. En U+200B kwam door **allebei**.
   *    - `.max(80)` telde onder zod 4.4.3 UTF-16-eenheden (sinds 4.6 codepunten,
   *      QS8-673), `char_length` telt codepunten. 📏 Een
   *      naam van 80 emoji is 160 eenheden: de trigger maakt hem aan en dit
   *      schema weigerde hem, waarna de gebruiker vastliep op een veld dat hij
   *      niet had aangeraakt.
   *
   * ⚠️ `schoneNaam()` en `schone_naam()` in migratie 0256 zijn dezelfde
   *    definitie in twee talen. `tests/rls/naamnormalisatie.test.ts` loopt het
   *    hele codepuntbereik af en legt beide oordelen naast elkaar — dat is de
   *    naad, en de toets hoort daar en niet op één van de twee kanten.
   *
   * ⚠️⚠️ **Dit schema is geen grens.** Het draait in de browser van de gebruiker
   *    en zit in de bundel; wie het wil overslaan, praat rechtstreeks met
   *    PostgREST. De grens is `profiles_display_name_zichtbaar` uit 0256, en
   *    `tests/rls/profielschrijven.test.ts` toetst hém. Wat dit schema toevoegt
   *    is een nette melding vóórdat je die grens raakt — niet de grens zelf.
   *
   * ⚠️ Eerst schoonmaken, dán oordelen — net als de trigger, die `schone_naam()`
   *    binnen `nullif(…, '')` aanroept en pas daarna `left(…, 80)` doet.
   */
  display_name: z
    .string()
    .transform(schoneNaam)
    .refine((naam) => naam !== '', { error: () => t('validatie.naam_leeg') })
    .refine((naam) => telTekens(naam) <= 80, { error: () => t('validatie.naam_lang') }),
  week_start_day: weekdagSchema,
  tz: tijdzoneSchema,
  // `HH:MM` of `HH:MM:SS`; Postgres `time` slikt allebei.
  reminder_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, { error: () => t('validatie.tijd') })
    .nullable(),
  reminder_enabled: z.boolean(),
  reminder_tone: z.enum(['gentle', 'firm']),

  // ⚠️ De schakelaars per meldingsoort (QS8-92). `nudge` staat hier niet bij:
  //    dat ís `reminder_enabled` hierboven. De vertaling van soort naar veld
  //    staat op één plek — `VOORKEUR_PER_SOORT` in de module notifications.
  notify_approval_request: z.boolean(),
  notify_approval_received: z.boolean(),
  notify_cycle_summary: z.boolean(),
  notify_commitment_witness: z.boolean(),

  // ⚠️ Het stille venster in hele uren (QS8-406). De échte grens staat in de
  //    database — `profiles_stilte_is_heel_of_niet` en `profiles_stilte_is_geen_punt`
  //    — en dit is de foutmelding vóór het verzoek de deur uit gaat.
  quiet_from: z.number().int().min(0).max(23).nullable(),
  quiet_to: z.number().int().min(0).max(23).nullable(),
  share_moves_by_default: z.boolean(),

  /**
   * Of je buiten je eigen groepen vindbaar bent op naam en profielfoto —
   * QS8-476.
   *
   * ⚠️ Standaard uit, en dat is een besluit en geen erfenis: CLAUDE.md zegt dat
   *    voor élk nieuw oppervlak beschermd het antwoord is tot iemand het
   *    tegendeel besluit. De kolom draagt dezelfde `default false`.
   */
  vindbaar: z.boolean(),
  /**
   * De taalkeuze — QS8-115, criterium 4.
   *
   * ⚠️ **NULL betekent "nog niet gekozen" en niet "Nederlands".** Dat verschil
   *    staat in migratie 0061 en het is er een met gevolgen: bij NULL volgt de
   *    app het apparaat, en zodra er een waarde staat overstemt die keuze het
   *    apparaat. Zou hier `.default('nl')` staan, dan krijgt iemand met een
   *    Engelse telefoon bij zijn eerste start Nederlands.
   *
   * ⚠️ `TALEN` is hier de bron en de CHECK `profiles_locale_bekend` is een
   *    kopie ervan. Een taal erbij is dus altijd een migratie erbij — net als bij
   *    een nieuw type systeembericht. De comment op de kolom zegt dat ook.
   */
  locale: z.enum(TALEN, { error: () => t('validatie.taal') }).nullable(),

  /**
   * De vier antwoorden uit de korte vragenlijst — QS8-257, migratie 0143.
   *
   * ⚠️ **De vorm staat hier, de betekenis in `vragenlijst-schemas.ts`.** Dit
   *    schema bewaakt wat er in de kolom past; welke gebieden er bestaan en wat
   *    een valkuil betekent, hoort bij de doelenmodule. Zou de lijst hier ook
   *    staan, dan zijn er twee.
   *
   * ⚠️ Losse `z.string()` en geen `z.enum()`: de allowlists zijn CHECKs in 0143
   *    en 0142, en die worden aan de doelenkant getoetst. Een tweede kopie hier
   *    zou een derde plek zijn die uit de pas kan lopen.
   */
  focus_areas: z.array(z.string()).max(3, { error: () => t('validatie.focus_te_veel') }),
  minutes_per_day: z.number().int().positive().nullable(),
  when_i_do_it: z.string().nullable(),
  what_breaks_it: z.array(z.string()),
  /**
   * Hoe iemand zich wil voelen — QS8-733, migratie 0311. Alleen voor de eigenaar
   * leesbaar (`mijn_profiel`), nooit voor de groep.
   *
   * ⚠️ Zelfde vorm als de vier hierboven: de allowlist is de CHECK
   *    `profiles_feeling_bekend` en de grens van `feeling_own` is
   *    `profiles_feeling_own_len`; beide worden aan de doelenkant getoetst
   *    (`GEVOELENS` en `MAX_EIGEN_GEVOEL` in `vragenlijst-schemas.ts`). Alleen de
   *    lengte staat hier óók, in codepunten, want een lege of te lange tekst hoort
   *    niet eerst naar de server om daar te falen.
   */
  feeling: z.string().nullable(),
  /**
   * Hoe groepsnieuws binnenkomt — QS8-933, migratie 0379. Alleen voor de eigenaar
   * leesbaar. ⚠️ De allowlist is de CHECK `profiles_meldingsrust_bekend` en
   * `MELDINGSRUST` in `notifications/regels.ts` is de kopie ervan; hier staat
   * alleen een tekst, zodat `auth` niet van `notifications` afhangt.
   */
  meldingsrust: z.enum(['direct', 'samenvatting']),
  /** Pushmelding bij een por — QS8-976, migratie 0380. Opt-in; alleen voor de eigenaar leesbaar. */
  notify_por: z.boolean(),
  feeling_own: z
    .string()
    .refine((tekst) => telTekens(tekst) >= 1 && telTekens(tekst) <= 60, {
      error: () => t('vragenlijst.gevoel.eigen_te_lang', { max: 60 }),
    })
    .nullable(),
});

export type ProfielInvoer = z.infer<typeof profielSchema>;

/** Alleen de velden die je meestuurt worden bijgewerkt. */
export const profielPatchSchema = profielSchema.partial();

export type ProfielPatch = z.infer<typeof profielPatchSchema>;
