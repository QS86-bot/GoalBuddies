/**
 * De belofte van QS8-706: **een linkvoorbeeld toont de merkafbeelding en een algemene
 * zin, en nooit iets over een groep of een persoon.**
 *
 * ⚠️ Waarom een eigen belofte. De crawler van WhatsApp of een mailprovider haalt
 *    de pagina op, leest de metatags en cachet het resultaat — publiek, voor
 *    iedereen die de link ooit ontvangt, en niet meer terug te halen. De
 *    uitnodigingslink draagt de code; wat de pagina erbij zegt mag dus niets
 *    over de groep zijn (domeinregel 7 en 4).
 *
 * ⚠️ Wat hier getoetst wordt is de naad: de tags komen uit één functie die alleen
 *    het adres van de app kent, de tekst komt uit de catalogus zonder
 *    invulplek, en `app/+html.tsx` bouwt zelf geen tag erbij. Elk van die zeven grendels
 *    is een eigen grendel met een eigen ijking (zie het commit-bericht).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { metSchuineStrepen } from '../../scripts/paden.mjs';
import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';
import {
  BEELD_PAD,
  linkvoorbeeldBeschrijving,
  linkvoorbeeldTags,
  paginatitel,
} from '../../src/shared/web/linkvoorbeeld';
import { deelbaarBericht, uitnodigingsBericht } from '../../src/modules/buddies/samen';

const APP = 'https://goalbuddies.q-projects.tech';
const WORTEL = fileURLToPath(new URL('../..', import.meta.url));
/**
 * ⚠️ **Een pad met `/`, ook op Windows (QS8-822).** Hier stond
 *    `parentPath.indexOf(`/${map}`)`: op Windows draagt `parentPath` backslashes, dan is die
 *    index `-1` en wordt het pad absoluut — en matcht geen enkele `endsWith('src/…')` hieronder
 *    nog, zodat de bestanden die uitgezonderd horen te zijn tóch gescand worden.
 */
function bronBestanden(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name))
    .map((e) => metSchuineStrepen(relative(WORTEL, join(e.parentPath, e.name))));
}

/** De broncode van app/ en src/ zonder tests en zonder linkvoorbeeld.ts zelf. */
function bronnenZonderTests(): string[] {
  return [...bronBestanden('app'), ...bronBestanden('src')].filter(
    (f) => !f.endsWith('.test.ts') && !f.endsWith('.test.tsx') && !f.endsWith('src/shared/web/linkvoorbeeld.ts'),
  );
}

const lees = (pad: string) => readFileSync(new URL(`../../${pad}`, import.meta.url), 'utf8');

describe('linkvoorbeeldTags', () => {
  const tags = linkvoorbeeldTags(APP);

  it('is een functie van het adres en van niets anders (grendel 1)', () => {
    // Een tweede parameter is de weg waarlangs een groepsgegeven naar binnen kan.
    // `.length` telt een parameter met standaardwaarde niet mee (gemeten bij de
    // ijking), dus de handtekening wordt uit de bron gelezen.
    expect(linkvoorbeeldTags.length).toBe(1);
    expect(lees('src/shared/web/linkvoorbeeld.ts')).toMatch(
      /export function linkvoorbeeldTags\(appUrl: string\)/,
    );
  });

  it('draagt alleen merkbeeld, titel en algemene beschrijving (grendel 2)', () => {
    const toegestaan = new Set<string>([
      'website',
      `${APP}/`,
      nl['linkvoorbeeld.titel'],
      linkvoorbeeldBeschrijving(),
      `${APP}${BEELD_PAD}`,
      '1200',
      '630',
      'summary_large_image',
    ]);
    const vreemd = tags.filter((tag) => !toegestaan.has(tag.inhoud));
    expect(vreemd).toEqual([]);
  });

  /**
   * ⚠️ QS8-1044 (besluit Quinten 23-12-2026, optie B): de beschrijving is kort en
   *    tweetalig, letterlijk deze zin. De lange versie werd in de kaart van WhatsApp
   *    en Outlook afgekapt. Een andere tekst is een nieuw besluit, geen opmaakkeuze.
   */
  it('draagt in alle drie de beschrijvingstags de korte tweetalige zin (QS8-1044)', () => {
    const zin = 'Werk samen aan je doelen. Work on your goals together.';
    for (const sleutel of ['og:description', 'twitter:description', 'description']) {
      expect(tags.filter((tag) => tag.sleutel === sleutel).map((tag) => tag.inhoud)).toEqual([zin]);
    }
  });

  it('heeft og:image als absoluut adres op het adres van de app', () => {
    const beeld = tags.find((tag) => tag.sleutel === 'og:image');
    expect(beeld?.inhoud).toBe(`${APP}/linkvoorbeeld.png`);
    expect(tags.find((tag) => tag.sleutel === 'twitter:image')?.inhoud).toBe(beeld?.inhoud);
    expect(tags.find((tag) => tag.sleutel === 'og:image:width')?.inhoud).toBe('1200');
    expect(tags.find((tag) => tag.sleutel === 'og:image:height')?.inhoud).toBe('630');
  });

  it('volgt het adres uit de omgeving en niet een vaste waarde', () => {
    const test = linkvoorbeeldTags('https://test.example/');
    expect(test.find((tag) => tag.sleutel === 'og:image')?.inhoud).toBe(
      'https://test.example/linkvoorbeeld.png',
    );
  });

  it('heeft in nl en en een tekst zonder invulplek (grendel 3)', () => {
    for (const catalogus of [nl, en] as const) {
      for (const sleutel of ['linkvoorbeeld.titel', 'linkvoorbeeld.beschrijving'] as const) {
        expect(catalogus[sleutel]).not.toMatch(/\{[^}]*\}/);
      }
    }
  });
});

describe('de naad tussen de tags en de webexport', () => {
  it('bouwt nergens in app/ of src/ een eigen og- of twitter-tag (grendel 4)', () => {
    const schuldig = bronnenZonderTests().filter((f) => {
      const bron = zonderCommentaar(lees(f));
      return /(?<![a-z])og:[a-z]|(?<![a-z])twitter:[a-z]/.test(bron);
    });
    expect(schuldig).toEqual([]);
    expect(zonderCommentaar(lees('app/+html.tsx'))).toContain('linkvoorbeeldTags(');
  });

  /**
   * ⚠️ **QS8-829 verruimt grendel 4 op één plek, en zo smal mogelijk.** Tot dan
   *    mocht `expo-router/head` nergens: een `<Head>` op een scherm is de weg
   *    waarlangs een groepsnaam in de head belandt, en dus in de cache van een
   *    crawler. Maar de prerender zet de titel van react-helmet altijd vóór de rest
   *    van de head, ook leeg, en alleen `Head` vult hem. Daarom mag hij in precies
   *    één bestand (`app/_layout.tsx`), één keer, met precies één kind:
   *    `<title>{paginatitel()}</title>`, een functie zonder parameter.
   *
   * IJKING — met de hand, 06-12-2026, opnieuw gedraaid na de aanscherping uit de
   * security-review (diepe import, kale <title>, document.title, alias, iOS):
   *   G4a `import Head from 'expo-router/head'` in `app/groep/[id].tsx` -> rood: 'ook niet via een omweg'
   *   G4b iets anders dan `paginatitel()` in de `<title>` van `_layout` -> rood: 'precies de vaste titel'
   *   G4c een `<meta property="og:url" …/>` in die `Head`               -> rood: grendel 4 (og-tag) én 'precies de vaste titel'
   *   G4d een tweede `<Head>`-blok in `_layout`                         -> rood: 'zet nergens zelf een <title>' én 'precies de vaste titel'
   *   G4e `paginatitel(_naam = '')` met een parameter                   -> rood: 'paginatitel kent niets'
   *   G4f `import { Head } from 'expo-router/build/head'` op een scherm  -> rood: 'ook niet via een omweg'
   *   G4g `<title>{x}</title>` los in een scherm                         -> rood: 'zet nergens zelf een <title>'
   *   G4h `document.title = x` in een scherm                            -> rood: idem
   *   G4i `import Kop from 'expo-router/head'` erbij in `_layout`        -> rood: 'onder één naam' (en na de tweede review ook 'omweg')
   *   G4j de `Platform.OS === 'web'`-poort weg                          -> rood: 'alleen op web'
   *   Na de tweede security-review (06-12-2026), elk op een scherm tenzij anders vermeld:
   *   G4k `createElement('title', null, x)` in een `.ts`-hook            -> rood: 'zet nergens zelf een <title>'
   *   G4l `const T = 'title'` plus `<T>`                                 -> rood: idem
   *   G4m `document['title'] = x`                                       -> rood: idem
   *   G4n `document.querySelector('title')`                             -> rood: idem
   *   G4o `import { Helmet } from 'react-helmet-async'` in `_layout`     -> rood: 'ook niet via een omweg'
   *   OG  `og:url` op `${basis}/uitnodiging`                              -> rood: grendel 2 en 'og:url is het algemene adres'
   *   Elke mutatie liet precies de genoemde test(s) omvallen en verder niets.
   */
  it('gebruikt expo-router/head alleen in app/_layout.tsx, ook niet via een omweg (grendel 4, QS8-829)', () => {
    // ⚠️ Ook de diepe import (`expo-router/build/head`, er is geen `exports`-map die hem
    //    tegenhoudt) en react-helmet zelf: allebei vullen dezelfde head (security-reviewer).
    // ⚠️ Ook `_layout` zelf (tweede security-review): daar mag precies de ene import van
    //    `Head` staan, en die wordt eerst weggeknipt. Een `Helmet` of een `require()` erbij
    //    valt anders buiten elke toets.
    const omweg = /expo-router\/(build\/|vendor\/)?(head|react-helmet)|react-helmet|\bHelmet\b/;
    const schuldig = bronnenZonderTests().filter((f) => {
      let bron = zonderCommentaar(lees(f));
      if (f === 'app/_layout.tsx') bron = bron.replace("import Head from 'expo-router/head';", '');
      return omweg.test(bron);
    });
    expect(schuldig).toEqual([]);
  });

  /**
   * Elke vorm waarin code een `<title>`, `<meta>` of `<link>` maakt of de head aanraakt.
   * ⚠️ Niet alleen JSX (tweede security-review): `createElement('title')` is de enige vorm
   *    in een `.ts`-bestand, en `const T = 'title'` maakt van `<T>` een title. Een kale
   *    string `'title'` staat er níet in: die is ook een kolomnaam in een type-union.
   */
  const HEADTAG = new RegExp(
    [
      String.raw`<(title|meta|link)[\s>/]`,
      String.raw`\b(createElement|jsxs?|jsxDEV)\(\s*['"](title|meta|link)['"]`,
      // Een variabele die een tagnaam draagt; niet elk `="link"`, want `accessibilityRole="link"` is geen tag.
      String.raw`\b(const|let|var)\s+\w+\s*(:[^=]*)?=\s*['"](title|meta|link)['"]`,
      String.raw`\bdocument\s*(\.\s*(title|head)\b|\[)`,
      String.raw`\b(querySelector(All)?|getElementsByTagName)\(\s*['"](title|meta|link|head)`,
    ].join('|'),
  );

  it('zet nergens zelf een <title>, <meta> of <link>, en raakt document.title niet (grendel 4, QS8-829)', () => {
    // ⚠️ React 19 tilt een kale `<title>`, `<meta>` of `<link>` uit elk component naar de
    //    head. Een `<title>{groep.naam}</title>` op een scherm zet de groepsnaam dus na de
    //    hydratie in de head, zonder `Head` en zonder dat de export het ziet. Alleen de
    //    schil (`app/+html.tsx`) en het ene `Head`-blok in `_layout` mogen het.
    const schuldig = bronnenZonderTests()
      .filter((f) => f !== 'app/+html.tsx')
      .filter((f) => {
        let bron = zonderCommentaar(lees(f));
        if (f === 'app/_layout.tsx') bron = bron.replace(/<Head>[\s\S]*?<\/Head>/, '');
        return HEADTAG.test(bron);
      });
    expect(schuldig).toEqual([]);
  });

  it('en daar met precies de vaste titel, alleen op web, onder één naam (grendel 4, QS8-829)', () => {
    const bron = zonderCommentaar(lees('app/_layout.tsx'));
    const blokken = [...bron.matchAll(/<Head>([\s\S]*?)<\/Head>/g)].map((m) => (m[1] ?? '').replace(/\s+/g, ''));
    expect(blokken).toEqual(['<title>{paginatitel()}</title>']);
    expect(bron.match(/<Head\b/g)).toHaveLength(1);
    // Eén import, als `Head`: een alias (`import Kop from 'expo-router/head'`) ontsnapt
    // anders aan de twee regels hierboven.
    expect([...bron.matchAll(/^import[^;]*?from '[^']*head[^']*';/gm)].map((m) => m[0])).toEqual([
      "import Head from 'expo-router/head';",
    ]);
    // Alleen op web: zie het commentaar in `_layout` over iOS.
    expect(bron.replace(/\s+/g, ' ')).toContain("{Platform.OS === 'web' ? ( <Head>");
  });

  it('paginatitel kent niets: geen parameter, en de merknaam uit de catalogus (QS8-829)', () => {
    expect(paginatitel.length).toBe(0);
    expect(lees('src/shared/web/linkvoorbeeld.ts')).toMatch(/export function paginatitel\(\): string/);
    expect(paginatitel()).toBe(nl['linkvoorbeeld.titel']);
    expect(paginatitel().trim()).not.toBe('');
  });

  it('og:url is het algemene adres, ook met een schuine streep achter het adres (QS8-829)', () => {
    expect(linkvoorbeeldTags(APP).filter((t) => t.sleutel === 'og:url').map((t) => t.inhoud)).toEqual([`${APP}/`]);
    expect(linkvoorbeeldTags(`${APP}/`).find((t) => t.sleutel === 'og:url')?.inhoud).toBe(`${APP}/`);
  });

  it('importeert linkvoorbeeld.ts niets dat een groep kan kennen (grendel 5)', () => {
    const bron = lees('src/shared/web/linkvoorbeeld.ts');
    const imports = [...bron.matchAll(/^import[\s\S]*?from '([^']+)'/gm)].map((m) => m[1]);
    expect(imports).toEqual(['../i18n/en', '../i18n/nl']);
  });
});

describe('uitnodigingsBericht (optie A, besluit Quinten 19-11)', () => {
  const LINK = `${APP}/uitnodiging/ABC`;

  it('kent link, groepsnaam en afzender, en de catalogus alleen die drie invulplekken (grendel 6)', () => {
    expect(uitnodigingsBericht.length).toBe(3);
    for (const catalogus of [nl, en] as const) {
      for (const [sleutel, tekst] of Object.entries(catalogus)) {
        if (!sleutel.startsWith('delen.uitnodiging_')) continue;
        // ⚠️ Een onderwerpregel staat in lijsten en meldingen: daar hoort de groep niet.
        const toegestaan = sleutel.includes('onderwerp') ? ['naam'] : ['naam', 'groep', 'link'];
        for (const m of tekst.matchAll(/\{(\w+)\}/g)) expect(toegestaan).toContain(m[1]);
      }
    }
  });

  it('noemt afzender, groep, app en link in de berichttekst', () => {
    const b = uitnodigingsBericht(LINK, 'Woensdagclub', 'Sanne');
    for (const stuk of ['Sanne', 'Woensdagclub', 'GoalBuddies', LINK]) expect(b.tekst).toContain(stuk);
  });

  it('zet de groepsnaam nooit in het onderwerp en nooit in het linkvoorbeeld', () => {
    expect(uitnodigingsBericht(LINK, 'Woensdagclub', 'Sanne').onderwerp).not.toContain('Woensdagclub');
    expect(uitnodigingsBericht(LINK, 'Woensdagclub', null).onderwerp).not.toContain('Woensdagclub');
    const tags = JSON.stringify(linkvoorbeeldTags(APP));
    expect(tags).not.toContain('Woensdagclub');
    expect(tags).not.toContain('Sanne');
  });

  it('valt netjes terug zonder weergavenaam, met de groep erin', () => {
    for (const naam of [null, undefined, '', '   ']) {
      const b = uitnodigingsBericht(LINK, 'Woensdagclub', naam);
      expect(b.tekst).not.toMatch(/\{|undefined|null/);
      expect(b.tekst).toContain('Woensdagclub');
      expect(b.tekst).toContain(LINK);
      expect(b.onderwerp).toBe(nl['delen.uitnodiging_onderwerp_zonder_naam']);
    }
  });

  it('geeft via deelbaarBericht nooit een bericht voor een ingetrokken of lege link', () => {
    const basis = { name: 'Woensdagclub', invite_code: 'vyhc-2x9g-srvh' };
    expect(deelbaarBericht({ ...basis, invite_revoked: true }, APP, 'Sanne')).toBeNull();
    expect(deelbaarBericht({ name: 'x', invite_code: '  ' }, APP, 'Sanne')).toBeNull();
    expect(deelbaarBericht({ name: 'x' }, APP, 'Sanne')).toBeNull();
    expect(deelbaarBericht(basis, APP, 'Sanne')?.tekst).toContain(`${APP}/uitnodiging/VYHC2X9GSRVH`);
  });

  it('wordt buiten samen.ts nergens rechtstreeks aangeroepen: elke deelknop gaat via deelbaarBericht (grendel 7)', () => {
    // Een gesloten link geeft daar `null`. Wie `uitnodigingsBericht()` zelf aanroept, deelt
    // de groepsnaam ook bij een ingetrokken link (gevonden door de security-review van QS8-706).
    const bronnen = [...bronBestanden('app'), ...bronBestanden('src')].filter(
      (f) => !/\.test\.tsx?$/.test(f) && !f.endsWith('src/modules/buddies/samen.ts') && !f.endsWith('src/modules/buddies/index.ts'),
    );
    const schuldig = bronnen.filter((f) => /\buitnodigingsBericht\(/.test(zonderCommentaar(lees(f))));
    expect(schuldig).toEqual([]);
  });

  it('heeft in beide talen dezelfde invulplekken en geen verweesde deel_titel-sleutel', () => {
    const plekken = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const sleutel of [
      'delen.uitnodiging_onderwerp',
      'delen.uitnodiging_onderwerp_zonder_naam',
      'delen.uitnodiging_tekst',
      'delen.uitnodiging_tekst_zonder_naam',
    ] as const) {
      expect(plekken(en[sleutel])).toEqual(plekken(nl[sleutel]));
    }
    for (const sleutel of ['beheer.deel_titel', 'groepdetail.deel_titel', 'samen.deel_titel']) {
      expect(sleutel in nl).toBe(false);
    }
  });
});
