import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from './roept-aan';

/**
 * De onboarding schrijft alleen wat ze vraagt — QS8-213.
 *
 * ⚠️ **De naad, en het is er een tussen twee onderdelen die allebei kloppen.**
 *    `updateProfiel()` schrijft elk veld dat het meekrijgt, en dat hoort het te
 *    doen; het onboardingscherm stelt een patch samen, en dat hoort het ook te
 *    doen. Het geheel lekt op de plek waar ze aan elkaar knopen: een veld met een
 *    vaste waarde in die patch is een veld dat iemand met een bestaand profiel
 *    kwijtraakt zodra hij hier belandt.
 *
 *    Dat pad is niet exotisch. De kop van `app/onboarding/profiel.tsx` beschrijft
 *    het: `Routewacht` stuurde bij een mislukte profielophaling naar de
 *    onboarding, en op web is elke diepe route rechtstreeks op te vragen. Het is
 *    één keer echt gebeurd, met de week-startdag.
 *
 * ⚠️ **Waarom niet de wacht op het profiel toetsen.** Die dekt de
 *    initialisatoren — velden die de gebruiker ziet en die uit het profiel komen.
 *    Ze dekt niet het geval waar dit over gaat: een constante in de patch die
 *    nooit langs een `useState` komt en dus ook nooit uit het profiel gelezen is.
 *    `share_moves_by_default: false` stond hier als zo'n constante, en dat is
 *    meteen het nuttige geval om erbij te zetten: die kolom bleek op 03-09 geen
 *    enkele lezer te hebben, dus er ging niets verloren. De vórm is wat telt —
 *    dezelfde regel met een kolom die wél gelezen wordt, is een stille wisser.
 *
 * ⚠️ **Waarom een bronscan.** Er is in dit project geen React-testbibliotheek, en
 *    los ronddraaien van `bewaar()` kan niet zonder er een renderer bij te halen.
 *    Wat je zonder renderer wél kunt vastleggen, is welke sleutels er in die
 *    patch mogen staan. Dat is precies de belofte en niet een eigenschap van een
 *    onderdeel: een nieuwe constante moet er letterlijk bij, en dan is dit rood.
 *
 * ⚠️ **Met de hand rood gemaakt per grendel, en de eerste ronde deugde niet.**
 *    Grendel 2 was geijkt door `herinneringStandaard` te vervangen door
 *    `herinneringVelden` — en dat werd rood op de naamlijst, niet op de belofte.
 *    De security-review van 03-09 mat wat er dan doorheen glipte:
 *    `...herinneringStandaard({ onboarded_at: null })` bleef groen, en dát is
 *    precies de breuk waar deze functie voor bestaat. CLAUDE.md waarschuwt er
 *    letterlijk voor: *breek de grendel die de ijking noemt, anders is de ijking
 *    zelf de aanname.* De grendel toetst nu wat er ín de haakjes staat.
 *
 *    De ijking zoals hij nu staat, mutatie voor mutatie:
 *    1. `share_moves_by_default: false` teruggezet          → grendel 1 rood.
 *    2. `'share_moves_by_default': false` (sleutel gequote) → grendel 4 rood.
 *    3. `...{ share_moves_by_default: false }` (inline)     → grendel 4 rood.
 *    4. `herinneringStandaard({ onboarded_at: null })`      → grendel 2 rood.
 *    5. `...herinneringVelden({ aan: true, … })`            → grendel 2 rood.
 *    6. `<TijdzoneKeuze …/>` uit het scherm gehaald         → grendel 5 rood.
 *    7. de knop "Klopt niet" uit het scherm gehaald         → grendel 5 rood.
 *    8. `supabase().from('profiles')` in het scherm         → grendel 3 rood.
 *    9. een import van `verwijderProfiel` uit `@/modules/auth` → grendel 3 rood.
 *
 * ⚠️⚠️ **Tiende mutatie, QS8-579 — en die legde een onjuiste bewering bloot.**
 *    Deze test had een eigen `ontdaanVanCommentaar()` die met één regex knipte
 *    vanaf een `//` tot het regeleinde: de blinde vorm van QS8-412, die alles
 *    opeet ná de `//` van een URL. De kop erbij zéi dat grendel 4 dat opving —
 *    *"een stuk dat deze parser niet leest, is een rode test en geen stilte"*.
 *
 *    📏 Gemeten in plaats van geloofd. Met een ongezien veld op de regel die de
 *    patch sluit — `hulp: 'https://q-projects.tech/hulp' });` — at de knip de
 *    `});` op, en de suite werd rood op **grendel 2**, niet op grendel 4: de
 *    accoladetelling liep dóór de aanroep heen en kwam toevallig op een andere
 *    regel uit. Dicht gefaald, maar niet om de reden die er stond — en een
 *    toevallige grendel is er morgen niet.
 *
 *    Met de gedeelde knip uit `scripts/zonder-commentaar.mjs` valt dezelfde
 *    mutatie op **grendel 1**, *"schrijft geen veld dat de gebruiker niet
 *    ziet"*, en dat ís de belofte. CLAUDE.md: *kijk wélke test omvalt, niet dát
 *    er een omvalt.*
 */
const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

/**
 * De velden die de onboarding met een vaste waarde mág schrijven, met de reden.
 *
 * ⚠️ **Een lijst met redenen en geen lijst met namen** — zelfde vorm als
 *    `MOET_EEN_SCHERM_HEBBEN` in `bereikbaar.test.ts`. Wie hier iets aan
 *    toevoegt zonder op te schrijven wélke vraag op het scherm die waarde
 *    oplevert, heeft een naam geparkeerd in plaats van een belofte vastgelegd.
 */
const UIT_EEN_VRAAG_OP_HET_SCHERM: Readonly<Record<string, string>> = {
  display_name: 'Het naamveld. De enige vraag die de gebruiker echt invult.',
  tz:
    'De regel "Tijdzone: … van je telefoon", met "Klopt niet" ernaast. De waarde ' +
    'komt uit het apparaat of uit het bestaande profiel, nooit uit een constante.',
};

/**
 * Helpers die een bestaand profiel respecteren en daarom gespreid mogen worden.
 *
 * ⚠️ `herinneringStandaard()` staat hier omdat hij lééés wat er staat: is de
 *    onboarding al gehad, dan geeft hij een leeg object terug. `herinneringVelden()`
 *    staat hier bewust níét — die schrijft altijd, en zou de herinnering van wie
 *    hem uitzette terugzetten op 20:00.
 */
const RESPECTEERT_HET_PROFIEL: Readonly<
  Record<string, { readonly reden: string; readonly leest: RegExp }>
> = {
  herinneringStandaard: {
    reden: 'Geeft {} zodra `onboarded_at` gevuld is, dus schrijft nooit over een keuze heen.',
    // ⚠️ **De naam van de helper is niet de belofte.** Zonder deze eis blijft
    //    `herinneringStandaard({ onboarded_at: null })` groen — één woord korter,
    //    leest als "de onboarding-standaard", en zet vanaf dat moment de
    //    herinnering van iedereen die hem uitzette terug op 20:00. Gemeten in de
    //    security-review van 03-09; het was de enige mutatie die er doorheen kwam.
    leest: /\bprofiel\b/,
  },
  patchUitVragenlijst: {
    reden:
      'Neemt alleen de vier antwoorden op die de gebruiker op de vragenlijst gaf, en ' +
      'laat een onbeantwoorde vraag weg in plaats van hem leeg te schrijven.',
    // De invoer van het formulier, en dus per definitie wat de gebruiker antwoordde.
    leest: /\binvoer\b/,
  },
};

function bestanden(map: string): string[] {
  const pad = join(WORTEL, map);
  const gevonden: string[] = [];

  for (const naam of readdirSync(pad)) {
    const vol = join(pad, naam);
    if (statSync(vol).isDirectory()) {
      gevonden.push(...bestanden(join(map, naam)));
    } else if (/\.tsx?$/.test(naam) && !/\.test\.tsx?$/.test(naam)) {
      gevonden.push(join(map, naam));
    }
  }

  return gevonden;
}

/**
 * Wat er als tweede argument aan `updateProfiel()` meegaat, per aanroep.
 *
 * ⚠️ **De haakjes van de aanroep begrenzen de zoektocht, niet de eerste accolade
 *    die je tegenkomt.** Zonder die grens pakte deze functie bij
 *    `updateProfiel(userId, patchUitVragenlijst(invoer))` het blok van de `if`
 *    dat erná staat, en meldde `setFout` als profielveld. Een controle die
 *    onzin meldt, leer je negeren.
 */
type Argument = { literaal: string } | { helper: string; binnen: string };

function argumenten(bron: string): readonly Argument[] {
  const schoon = zonderCommentaar(bron);
  const gevonden: Argument[] = [];

  let vanaf = schoon.indexOf('updateProfiel(');
  while (vanaf !== -1) {
    const open = schoon.indexOf('(', vanaf);
    let diepte = 0;
    let sluit = -1;

    for (let i = open; i < schoon.length; i += 1) {
      if (schoon[i] === '(') diepte += 1;
      else if (schoon[i] === ')') {
        diepte -= 1;
        if (diepte === 0) {
          sluit = i;
          break;
        }
      }
    }

    const binnen = sluit === -1 ? '' : schoon.slice(open + 1, sluit);
    const komma = binnen.indexOf(',');
    const tweede = komma === -1 ? '' : binnen.slice(komma + 1).trim();

    if (tweede.startsWith('{')) {
      gevonden.push({ literaal: tweede.slice(1, tweede.lastIndexOf('}')) });
    } else {
      const helper = /^([A-Za-z_$][\w$]*)\s*\(/.exec(tweede);
      // Geen literaal en geen aanroep: dan is dit een vorm die deze controle niet
      // leest, en dat hoort een uitslag te zijn en geen stilte.
      gevonden.push({ helper: helper?.[1] ?? tweede, binnen: tweede });
    }

    vanaf = schoon.indexOf('updateProfiel(', vanaf + 1);
  }

  return gevonden;
}

/**
 * De sleutels en spreads op het bovenste niveau van zo'n literaal.
 *
 * ⚠️ **`onleesbaar` is geen restcategorie maar de belangrijkste uitvoer.** De
 *    eerste versie liet een stuk dat geen van beide regexes matchte stilletjes
 *    vallen, en dan glipten `'share_moves_by_default': false` (gequote sleutel),
 *    `['share_moves_by_default']: false` (berekend) en
 *    `...{ share_moves_by_default: false }` (inline spread) er alle drie
 *    doorheen — gemeten in de security-review van 03-09. Een controle die zwijgt
 *    waar hij zou moeten melden, is erger dan geen controle.
 */
function onderdelen(lichaam: string): {
  sleutels: string[];
  spreads: { naam: string; binnen: string }[];
  onleesbaar: string[];
} {
  const sleutels: string[] = [];
  const spreads: { naam: string; binnen: string }[] = [];
  const onleesbaar: string[] = [];

  let diepte = 0;
  let stuk = '';
  const stukken: string[] = [];

  for (const teken of lichaam) {
    if (teken === '{' || teken === '(' || teken === '[') diepte += 1;
    if (teken === '}' || teken === ')' || teken === ']') diepte -= 1;
    if (teken === ',' && diepte === 0) {
      stukken.push(stuk);
      stuk = '';
      continue;
    }
    stuk += teken;
  }
  stukken.push(stuk);

  for (const rauw of stukken) {
    const deel = rauw.trim();
    if (deel === '') continue;

    const spread = /^\.\.\.\s*([A-Za-z_$][\w$]*)\s*\(([\s\S]*)\)\s*$/.exec(deel);
    if (spread !== null) {
      spreads.push({ naam: spread[1] ?? '', binnen: spread[2] ?? '' });
      continue;
    }

    // Een spread zonder aanroep — `...VASTE_STANDAARD` of `...{ … }` — is geen
    // helper die het profiel leest, en hoort dus niet stil door te glippen.
    const kaleSpread = /^\.\.\.\s*([A-Za-z_$][\w$]*)\s*$/.exec(deel)?.[1];
    if (kaleSpread !== undefined) {
      spreads.push({ naam: kaleSpread, binnen: '' });
      continue;
    }

    // `display_name: naam` en de verkorte vorm `tz` zijn allebei een sleutel.
    const sleutel = /^([A-Za-z_$][\w$]*)\s*(?::|$)/.exec(deel)?.[1];
    if (sleutel !== undefined) {
      sleutels.push(sleutel);
      continue;
    }

    onleesbaar.push(deel);
  }

  return { sleutels, spreads, onleesbaar };
}

const ONBOARDINGBESTANDEN = bestanden(join('app', 'onboarding'));

const SCHRIJVERS = ONBOARDINGBESTANDEN.map((pad) => ({
  pad,
  bron: readFileSync(join(WORTEL, pad), 'utf8'),
})).filter((b) => b.bron.includes('updateProfiel('));

describe('de onboarding schrijft alleen wat ze vraagt', () => {
  it('vindt het scherm dat het profiel schrijft', () => {
    // ⚠️ Zonder deze regel is de hele suite hieronder groen zodra het scherm
    //    verhuist of hernoemd wordt — de vorm waar CLAUDE.md regel 18 vraag 4
    //    naar vraagt. Een lege lijst is geen uitslag.
    expect(SCHRIJVERS.length).toBeGreaterThan(0);
  });

  for (const { pad, bron } of SCHRIJVERS) {
    it(`${pad} levert een leesbare patch aan updateProfiel`, () => {
      // Geen enkele aanroep gevonden betekent dat de vorm veranderd is en deze
      // controle niets meer leest. Dat is een uitslag, geen stilte.
      expect(argumenten(bron).length).toBeGreaterThan(0);
    });

    // Grendel 1: geen enkel veld met een vaste waarde erbij.
    it(`${pad} schrijft geen veld dat de gebruiker niet ziet`, () => {
      for (const arg of argumenten(bron)) {
        if (!('literaal' in arg)) continue;

        for (const sleutel of onderdelen(arg.literaal).sleutels) {
          expect(
            Object.keys(UIT_EEN_VRAAG_OP_HET_SCHERM),
            `\`${sleutel}\` staat in de patch van ${pad} zonder vraag op het scherm. ` +
              'Wie hier per ongeluk belandt, raakt die waarde kwijt.',
          ).toContain(sleutel);
        }
      }
    });

    // Grendel 2: elke helper die velden aanlevert, kríjgt het bestaande profiel
    // te zien. De naam alleen is de belofte niet.
    it(`${pad} laat alleen helpers schrijven die het bestaande profiel lezen`, () => {
      for (const arg of argumenten(bron)) {
        const aanroepen =
          'literaal' in arg
            ? onderdelen(arg.literaal).spreads
            : [{ naam: arg.helper, binnen: arg.binnen }];

        for (const { naam, binnen } of aanroepen) {
          const afspraak = RESPECTEERT_HET_PROFIEL[naam];

          expect(
            Object.keys(RESPECTEERT_HET_PROFIEL),
            `\`${naam}()\` schrijft ongevraagd velden in ${pad}. Alleen een helper ` +
              'die alleen aanlevert wat de gebruiker antwoordde, mag hier staan.',
          ).toContain(naam);
          if (afspraak === undefined) continue;

          expect(
            binnen,
            `\`${naam}()\` krijgt in ${pad} niet het bestaande profiel mee. Met een ` +
              'vaste waarde als argument schrijft hij over andermans keuze heen, en ' +
              'dan bewaakt zijn naam op de lijst hierboven niets.',
          ).toMatch(afspraak.leest);
        }
      }
    });

    // Grendel 4: wat deze parser niet leest, is rood en niet stil.
    it(`${pad} schrijft in een vorm die deze controle kan lezen`, () => {
      for (const arg of argumenten(bron)) {
        if (!('literaal' in arg)) continue;

        expect(
          onderdelen(arg.literaal).onleesbaar,
          `Een stuk van de patch in ${pad} is geen kale sleutel en geen spread van ` +
            'een helper. Een gequote of berekende sleutel glipt dan langs grendel 1 ' +
            'en een inline spread langs grendel 2, allebei zonder uitslag.',
        ).toEqual([]);
      }
    });
  }
});

/**
 * Wat een onboardingscherm uit `@/modules/auth` mag halen, met de reden.
 *
 * ⚠️ **Waarom een lijst en niet alleen de patch van `updateProfiel()`.** Dat
 *    scherm schrijft langs twee andere wegen ook naar `profiles`:
 *    `zetWeekStartdag()` zet `week_start_day` en `rondOnboardingAf()` zet
 *    `onboarded_at` en `wants_own_goal`. Wie een veld uit de patch naar één van
 *    die twee verplaatst, of er een derde bij haalt, breekt dezelfde belofte
 *    zonder dat grendel 1 iets ziet. Gevonden in de security-review van 03-09.
 */
const MAG_IN_DE_ONBOARDING: Readonly<Record<string, string>> = {
  updateProfiel: 'De patch die grendel 1 en 2 kort houden.',
  zetWeekStartdag: 'Klok 1, met de lopende weekdoelen mee. Komt uit `WeekStartKeuze`.',
  rondOnboardingAf: 'Zet `onboarded_at` en `wants_own_goal` — de vraag "waarvoor kom je".',
  useProfiel: 'Alleen lezen: het profiel waar de initialisatoren mee vullen.',
  useSession: 'Alleen lezen: het id van de ingelogde gebruiker.',
  userClock: 'Puur rekenwerk over de klok, schrijft niets.',
  useLinksignaal: 'Alleen lezen: of de bevestigingslink net gelukt is (QS8-1070). Schrijft niets.',
  // ⚠️ QS8-196. Deze drie horen bij de profielfoto, en die schrijft níét naar
  //    `profiles` langs de patch heen — hij schrijft naar de bucket, en
  //    `uploadAvatar()` zet daarna `avatar_url` via zijn eigen weg met de CHECK
  //    `profiles_avatar_url_eigen_pad` (0127) eronder. Dat is precies waarom deze
  //    lijst een reden vraagt en niet alleen een naam: "raakt dit `profiles`?" is
  //    hier ja, en het antwoord op "mag dat" is ja om een andere reden dan bij de
  //    vijf hierboven.
  useAvatarKeuze: 'Kiezen, uploaden en weghalen van de profielfoto. Schrijft naar de bucket; ' +
    '`avatar_url` gaat mee via `uploadAvatar()`, met de CHECK van 0127 als grendel.',
  AVATAR_MAX_BYTES: 'Alleen een getal voor de tekst onder de knop — dezelfde constante die ' +
    '`tests/beloftes/avatar.test.ts` naast migratie 0126 legt.',
  Profiel: 'Alleen een type. Bij het compileren weg.',
};

/**
 * Grendel 3: er is geen derde weg van dit scherm naar `profiles`.
 */
describe('de onboarding heeft geen schrijfpad buiten de datalaag om', () => {
  for (const pad of ONBOARDINGBESTANDEN) {
    it(`${pad} gaat niet rechtstreeks naar de tabel`, () => {
      // Een scherm dat zelf `from('profiles')` doet, staat buiten `updateProfiel()`
      // en dus buiten `profielPatchSchema` — en buiten elke grendel hierboven.
      expect(readFileSync(join(WORTEL, pad), 'utf8')).not.toContain("from('profiles')");
    });

    it(`${pad} haalt alleen bekende dingen uit @/modules/auth`, () => {
      const bron = zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8'));
      const invoer = /import\s*\{([^}]*)\}\s*from\s*'@\/modules\/auth'/.exec(bron)?.[1];
      if (invoer === undefined) return;

      for (const rauw of invoer.split(',')) {
        const naam = rauw.trim().replace(/^type\s+/, '');
        if (naam === '') continue;

        expect(
          Object.keys(MAG_IN_DE_ONBOARDING),
          `${pad} haalt \`${naam}\` uit de auth-module. Schrijft die naar \`profiles\`? ` +
            'Zet hem dan met een reden op de lijst, of laat hem weg.',
        ).toContain(naam);
      }
    });
  }
});

/**
 * Grendel 5: de tijdzone in de onboarding komt uit het apparaat.
 *
 * ⚠️⚠️ **Deze grendel bewaakte tot 14-09-2026 het tegenovergestelde, en dat is
 *    geen slijtage maar een besluit.** Hij eiste dat het onboardingscherm naast
 *    de regel tekst óók `<TijdzoneKeuze` en de knop `onboarding.tijdzone_klopt_niet`
 *    droeg, met de redenering uit QS8-27: *"telefoon verkeerd, en geen weg
 *    terug"*. Op QS8-472 heeft Quinten besloten dat die weg terug eruit gaat; de
 *    afweging en de twee gevallen die daardoor niet meer opgevangen worden staan
 *    in `docs/decisions/2026-09-14-de-tijdzone-komt-uit-het-apparaat.md` en als
 *    rij in `docs/ENGINEER-REVIEW.md`.
 *
 * ⚠️ **De grendel is omgedraaid en niet weggehaald, en dat is het punt.** Een
 *    belofte die vervalt laat een test achter die rood wordt; wie hem dan
 *    verwijdert, laat niets achter dat de nieuwe belofte bewaakt. Wat hier nu
 *    staat is de andere kant van dezelfde keten: de regel tekst moet er zijn (je
 *    hoort te zien in welke zone je app rekent — domeinregel 2) en er mag geen
 *    invoerpad meer naast staan, want twee schrijvers naast `Tijdzonewacht`
 *    kunnen elkaar overschrijven.
 */
describe('de tijdzone in de onboarding komt uit het apparaat', () => {
  it('het onboardingscherm toont de zone en biedt geen invoerpad', () => {
    const schermen = ONBOARDINGBESTANDEN.filter((pad) =>
      readFileSync(join(WORTEL, pad), 'utf8').includes("t('onboarding.tijdzone_van_telefoon'"),
    );

    expect(
      schermen.length,
      'Geen scherm toont de tijdzone van de telefoon. Verhuisd, of weggevallen?',
    ).toBeGreaterThan(0);

    for (const pad of schermen) {
      const bron = readFileSync(join(WORTEL, pad), 'utf8');

      expect(
        bron,
        `${pad} rendert weer een \`TijdzoneKeuze\`. Sinds QS8-472 is \`Tijdzonewacht\` ` +
          'de enige schrijver van `profiles.tz`; een tweede pad kan hem overschrijven.',
      ).not.toContain('<TijdzoneKeuze');

      // ⚠️ De knop was de vlag waarachter de component stond. Staat hij er weer,
      //    dan is er een uitklappad — ook als de component zelf anders heet.
      expect(
        bron,
        `${pad} heeft weer een knop om de tijdzone open te klappen.`,
      ).not.toContain("t('onboarding.tijdzone_klopt_niet')");
    }
  });
});

/**
 * Wat er tussen de haakjes van elke `useState(...)` staat.
 *
 * ⚠️ Dezelfde haakjestelling als `argumenten()`, en om dezelfde reden: de eerste
 *    `)` die je tegenkomt is niet de sluitende. `useState(profiel?.x ?? apparaat())`
 *    zou anders halverwege afgekapt worden.
 */
export function useStateArgumenten(bron: string): readonly string[] {
  const schoon = zonderCommentaar(bron);
  const gevonden: string[] = [];

  let vanaf = schoon.indexOf('useState');
  while (vanaf !== -1) {
    const open = schoon.indexOf('(', vanaf);
    let diepte = 0;
    let sluit = -1;

    for (let i = open; i < schoon.length; i += 1) {
      if (schoon[i] === '(') diepte += 1;
      else if (schoon[i] === ')') {
        diepte -= 1;
        if (diepte === 0) {
          sluit = i;
          break;
        }
      }
    }

    if (sluit !== -1) gevonden.push(schoon.slice(open + 1, sluit));
    vanaf = schoon.indexOf('useState', vanaf + 1);
  }

  return gevonden;
}

/**
 * Grendel 6: een scherm dat zijn formulier uit het profiel vult, wacht op het profiel.
 *
 * ⚠️ **De vorm van de week-startdag-bug, en hij stond er nog een tweede keer.**
 *    Een `useState`-initialisator draait één keer, bij de eerste render, en er is
 *    geen effect dat hem bijstelt. Monteert het formulier terwijl `profiel` nog
 *    `null` is — `ProfielProvider` begint op `loading: true, profiel: null`, en
 *    op web is elke diepe route rechtstreeks op te vragen — dan staat het veld op
 *    zijn standaardwaarde, ziet de gebruiker dat hij niets ingevuld heeft, en
 *    vervangt "Bewaren" wat er stond.
 *
 * ⚠️ **`app/onboarding/profiel.tsx` had die wacht sinds 28-08 en
 *    `vragenlijst.tsx` niet.** Dat kon niemand zien, want de vragenlijst was
 *    onbereikbaar (QS8-266); de reparatie die haar bereikbaar maakte, maakte ook
 *    deze fout bereikbaar. Gevonden in de security-review van 03-09. Dit is de
 *    kopieerfout waar onwrikbare regel 19 voor waarschuwt: de oplossing stond
 *    ernaast en is niet meegenomen — precies waarom een register beter is dan een
 *    goed voorbeeld.
 *
 * ⚠️ **Waarom niet op `useProfiel()` alleen toetsen.** Een scherm mag het profiel
 *    best lézen zonder wacht; dat is niet de fout. De fout is het profiel in een
 *    `useState` gieten, want alleen dán is een lege waarde een schrijfactie
 *    geworden.
 *
 * ⚠️ Met de hand rood gemaakt: de `AsyncView` uit `vragenlijst.tsx` gehaald.
 *
 * ⚠️ **Sinds QS8-1078 telt ook `MetOnboardingProfiel`** (`src/schermen/onboarding`): die rendert zijn kinderen alleen
 *    als het profiel er is, en toont anders de gedeelde foutvorm. Dat hij het formulier zonder profiel niet monteert,
 *    toetst `tests/render/k28-nazorg-qs8-1078.test.ts` ('toont bij geen profiel de gedeelde foutvorm …').
 *    Met de hand rood gemaakt (30-12-2026): `<MetOnboardingProfiel>` uit `app/onboarding/profiel.tsx` gehaald.
 */
describe('een onboardingscherm dat het profiel invult, wacht erop', () => {
  const uitHetProfiel = ONBOARDINGBESTANDEN.filter((pad) =>
    useStateArgumenten(readFileSync(join(WORTEL, pad), 'utf8')).some((a) => a.includes('profiel')),
  );

  it('vindt de schermen die dat doen, anders toetst de rest niets', () => {
    expect(
      uitHetProfiel.length,
      'Geen enkel onboardingscherm vult een useState uit het profiel. Verhuisd, of ' +
        'gaat deze lezer de vorm niet meer aan?',
    ).toBeGreaterThan(0);
  });

  it.each(uitHetProfiel)('%s wacht op het profiel (AsyncView of MetOnboardingProfiel)', (pad) => {
    const bron = zonderCommentaar(readFileSync(join(WORTEL, pad), 'utf8'));
    expect(
      bron.includes('<AsyncView') || bron.includes('<MetOnboardingProfiel'),
      `${pad} vult een useState uit het profiel zonder op het profiel te wachten. ` +
        'Monteert het formulier voordat het profiel er is, dan schrijft Bewaren ' +
        'standaardwaarden over wat er stond — de week-startdag-bug van 28-08.',
    ).toBe(true);
  });
});

describe('useStateArgumenten leest wat er staat', () => {
  it('telt haakjes en kapt niet af op de eerste sluiter', () => {
    expect(useStateArgumenten('useState(profiel?.x ?? apparaat())')).toEqual([
      'profiel?.x ?? apparaat()',
    ]);
  });

  it('vindt elke aanroep, ook met een typeargument', () => {
    expect(useStateArgumenten('useState<Stap>(0); useState(profiel?.y)')).toEqual([
      '0',
      'profiel?.y',
    ]);
  });

  it('laat commentaar buiten beschouwing', () => {
    expect(useStateArgumenten('// useState(profiel)\nuseState(1)')).toEqual(['1']);
  });
});
