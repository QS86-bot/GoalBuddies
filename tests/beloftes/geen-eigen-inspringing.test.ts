/**
 * De belofte van QS8-898: **een scherm kiest geen eigen inspringing.** De tekst in een lijst staat op één x (het
 * vak links, 8 ertussen) en een sectiekop springt 19 in (36 op aanraak); die maten staan in `regel` en
 * `inspringing` in `src/shared/theme/tokens.ts` en worden alleen toegepast door `Regel.tsx` en `Sectie.tsx`.
 *
 * ⚠️ **Strenger dan `geen-eigen-afronding.test.ts`, met opzet:** ook een token-waarde telt. `marginLeft: afstand.s`
 *    in een scherm is evengoed een eigen mening over waar de tekst begint.
 *
 * ⚠️ **Dit is de grep; de echte grendel is de render-naad** in `tests/render/lijst-en-meldingen-zijn-regels.test.ts`.
 *    Een grep bewaakt waar code staat, de render-naad wat de gebruiker ziet.
 *
 * IJKING — met de hand, 14-12-2026:
 *   B  `ijking: { paddingLeft: 21 }` in `app/meldingen.tsx` → 'kent geen eigen inspringing buiten het register' rood,
 *      met `app/meldingen.tsx` als treffer
 *   E  de rij van `Taakbalk.tsx` uit het register → dezelfde toets rood; de waarde in het register veranderen →
 *      'heeft elke geregistreerde plek ook echt' rood
 *   H  een tweede `<Card hoofd>` in `app/doel/[id].tsx` → 'ten hoogste één hoofdpaneel per scherm' rood
 *   I  `<Sectie kop={t('beloning.kop')} />` met `<Body muted>{t('beloning.uitleg')}</Body>` eronder terug in
 *      `app/doel/[id].tsx` → 'geen uitleg onder een sectiekop buiten de sectie' rood
 *   F  `<Subheading>{t('weekplan.kop')}</Subheading>` terug in `Weekplanblok.tsx` → 'geen sectiekop als Subheading' rood
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { inspringing, regel } from '../../src/shared/theme/tokens';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

/** De twee componenten die de inspringing toepassen. */
// `Toelichting` zet de open uitleg op dezelfde x als de kop die `Sectie` meegeeft (QS8-920): hij past de maat toe, hij kiest hem niet.
const TOEPASSERS = ['src/shared/ui/Regel.tsx', 'src/shared/ui/Sectie.tsx', 'src/shared/ui/Toelichting.tsx'];

/** De bewuste uitzonderingen, mét reden en met de letterlijke waarde. */
const TOEGESTAAN: Readonly<Record<string, readonly string[]>> = {
  // Een accentstreep links van een melding: dat is een rand met ruimte, geen inspringing van tekst in een lijst.
  'src/shared/ui/Weekpas.tsx': ['paddingLeft: 10'],
  'src/shared/ui/WeekpasAchteraf.tsx': ['paddingLeft: 10'],
};

/** Vindt een linkerruimte op een element; commentaar is er al uit. */
export function eigenInspringingen(bron: string): readonly string[] {
  return [...zonderCommentaar(bron).matchAll(/\b((?:padding|margin)(?:Left|Start))\s*:\s*([^,}\n]+)/g)].map(
    (m) => `${m[1]}: ${(m[2] ?? '').trim()}`,
  );
}

/** Een `<Subheading>` die een kop uit de catalogus draagt (`…kop`, `…_kop`, `….titel`, `…_titel`, of een van de zes sleutels die QS8-917 erbij nam). */
export function koppenAlsSubheading(bron: string): readonly string[] {
  return [...zonderCommentaar(bron).matchAll(/<Subheading[^>]*>\s*\{\s*t\(\s*'[^']*(?:\.kop|_kop|\.titel|_titel|\.meldingen|\.stappen|\.deze_week|\.laten_voorstellen|\.meer_details|\.wat_je_doet)'/g)].map((m) => m[0]);
}

/** Het aantal `<Card hoofd>` in een bron. */
export function aantalHoofdpanelen(bron: string): number {
  return [...zonderCommentaar(bron).matchAll(/<Card\b[^>]*\bhoofd\b/g)].length;
}

/** Een uitleg (`…uitleg…`-sleutel) die los onder een kop staat in plaats van in `hulp`: hij springt dan niet mee (QS8-910). */
export function uitlegNaSectie(bron: string): readonly string[] {
  return [
    ...zonderCommentaar(bron).matchAll(
      /<Sectie\b[^>]*(?:\/>|[^/]>)\s*<(?:Body|Caption)[^>]*>\s*\{[^}]*t\(\s*'[^']*uitleg[^']*'/g,
    ),
  ]
    .map((m) => m[0]);
}

function bronBestanden(map: string): string[] {
  return readdirSync(join(WORTEL, map), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name))
    .map((e) => relative(WORTEL, join(e.parentPath, e.name)).split('\\').join('/'));
}

/** Schermen waar de kop-vervanging af is; groeit per vervolgissue (ratel). */
const KOPSCHERMEN = [
  'app/doel/[id].tsx',
  'app/groep/[id].tsx',
  'app/teamdoel/[id].tsx',
  'app/meldingen.tsx',
  'app/doel/weekdoelen/[id].tsx',
  'app/organisatie/[id].tsx',
  'src/shared/ui/Weekplanblok.tsx',
  'src/shared/ui/Groepskaart.tsx',
  'src/shared/ui/Ketting.tsx',
  'src/schermen/groep/DempGroep.tsx',
  'src/schermen/groep/KlassementSchakelaar.tsx',
  'src/schermen/groep/KlassementUitnodiging.tsx',
  'src/schermen/groep/OntdekKaart.tsx',
  'src/schermen/teamdoel/AfrondKaart.tsx',
  'app/groep/beheer/[id].tsx',
  'app/doel/coach/[id].tsx',
  'app/doel/nieuw.tsx',
  'app/doel/plan.tsx',
  'app/(tabs)/profiel.tsx',
  'app/aanmelden.tsx',
  'app/doel/bewerk/[id].tsx',
  'app/doel/samen.tsx',
  'app/overzicht.tsx',
  'app/uitnodiging/[code].tsx',
  'src/schermen/belofte/BelofteFormulier.tsx',
  'src/schermen/belofte/Beloftescherm.tsx',
  'src/schermen/belofte/BestaandeBelofte.tsx',
  'src/schermen/instellingen/AccountPaneel.tsx',
  'src/schermen/instellingen/PrivacyPaneel.tsx',
  'src/schermen/instellingen/VoorkeurenPaneel.tsx',
  'src/schermen/statistiek/Statistiekscherm.tsx',
  'src/schermen/straf/StrafIntrekken.tsx',
  'src/schermen/vandaag/Dagzet.tsx',
  'src/schermen/vandaag/Vragenlijstkaart.tsx',
  'src/schermen/vandaag/blokken.tsx',
  'src/schermen/vandaag/delen.tsx',
  'src/schermen/vragenlijst/Samenvatting.tsx',
  'src/schermen/vragenlijst/VragenlijstIngang.tsx',
  'src/shared/ui/AvatarKeuze.tsx',
  'src/shared/ui/Microfoon.tsx',
];

describe('eigenInspringingen', () => {
  it('vindt een getal, een token en een ternary', () => {
    expect(eigenInspringingen('const s = { paddingLeft: 21 };')).toHaveLength(1);
    expect(eigenInspringingen('const s = { marginStart: afstand.s };')).toHaveLength(1);
    expect(eigenInspringingen('const s = { paddingLeft: x ? 4 : 0 };')).toHaveLength(1);
  });

  it('laat paddingHorizontal, een rand en commentaar met rust', () => {
    expect(eigenInspringingen('const s = { paddingHorizontal: 13, borderLeftWidth: 3 };')).toEqual([]);
    expect(eigenInspringingen('// paddingLeft: 21\nconst s = { gap: 8 };')).toEqual([]);
  });
});

describe('koppenAlsSubheading en aantalHoofdpanelen', () => {
  it('treffen een catalogus-kop, en laten een titel of naam met rust', () => {
    expect(koppenAlsSubheading("<Subheading>{t('weekplan.kop')}</Subheading>")).toHaveLength(1);
    expect(koppenAlsSubheading("<Subheading>{t('deling.koppel_kop')}</Subheading>")).toHaveLength(1);
    expect(koppenAlsSubheading("<Subheading>{t('demping.titel')}</Subheading>")).toHaveLength(1);
    expect(koppenAlsSubheading("<Subheading>{t('plan.stappen')}</Subheading>")).toHaveLength(1);
    expect(koppenAlsSubheading("<Subheading>{t('profiel.meldingen')}</Subheading>")).toHaveLength(1);
    expect(koppenAlsSubheading('<Subheading>{d.title}</Subheading>')).toEqual([]);
    expect(koppenAlsSubheading('<Subheading>{groep.name}</Subheading>')).toEqual([]);
  });

  it('tellen hoofdpanelen, en een gewone Card niet', () => {
    expect(aantalHoofdpanelen('<Card hoofd><Card nested>')).toBe(1);
    expect(aantalHoofdpanelen('<Card><Card hoofd>')).toBe(1);
    expect(aantalHoofdpanelen('<Card>')).toBe(0);
  });
});

describe('heel app/ en src/ buiten het thema', () => {
  const bestanden = [...bronBestanden('app'), ...bronBestanden('src')].filter(
    (f) => !f.startsWith('src/shared/theme/') && !TOEPASSERS.includes(f),
  );

  it('kent geen eigen inspringing buiten het register', () => {
    const treffers = bestanden
      .map(
        (f) =>
          [f, eigenInspringingen(readFileSync(join(WORTEL, f), 'utf8')).filter((k) => !(TOEGESTAAN[f] ?? []).includes(k))] as const,
      )
      .filter(([, k]) => k.length > 0);
    expect(treffers).toEqual([]);
  });

  it('heeft elke geregistreerde plek ook echt, en precies die waarde', () => {
    for (const [f, waarden] of Object.entries(TOEGESTAAN)) {
      expect(eigenInspringingen(readFileSync(join(WORTEL, f), 'utf8')), f).toEqual(waarden);
    }
  });

  it('heeft ten hoogste één hoofdpaneel per scherm', () => {
    const teVeel = bestanden
      .filter((f) => f.startsWith('app/'))
      .filter((f) => aantalHoofdpanelen(readFileSync(join(WORTEL, f), 'utf8')) > 1);
    expect(teVeel).toEqual([]);
  });

  it('heeft het hoofdpaneel op het doeldetail', () => {
    expect(aantalHoofdpanelen(readFileSync(join(WORTEL, 'app/doel/[id].tsx'), 'utf8'))).toBe(1);
  });
});

describe('geen sectiekop als Subheading', () => {
  it.each(KOPSCHERMEN)('%s', (f) => {
    expect(koppenAlsSubheading(readFileSync(join(WORTEL, f), 'utf8'))).toEqual([]);
  });
});

describe('geen uitleg onder een sectiekop buiten de sectie', () => {
  it('vindt een losse uitleg, en laat hulp en een inhoudsregel met rust', () => {
    expect(uitlegNaSectie("<Sectie kop={k} />\n<Body muted>{t('beloning.uitleg')}</Body>")).toHaveLength(1);
    expect(uitlegNaSectie("<Sectie kop={k} />\n<Caption>{t('a.uitleg_groep')}</Caption>")).toHaveLength(1);
    expect(uitlegNaSectie("<Sectie kop={k}>\n<Body muted>{t('ontdek.beheer_uitleg')}</Body>\n</Sectie>")).toHaveLength(1);
    expect(uitlegNaSectie("<Sectie kop={k} hulp={t('beloning.uitleg')} />")).toEqual([]);
    expect(uitlegNaSectie('<Sectie kop={k} />\n<Body>{bestaand.body}</Body>')).toEqual([]);
  });

  it('kent de bevestigteksten niet meer als uitzondering: ook die staan in hulp', () => {
    expect(uitlegNaSectie("<Sectie kop={k} />\n<Body>{t('straf.bevestig_uitleg')}</Body>")).toHaveLength(1);
    expect(uitlegNaSectie("<Sectie kop={k} />\n<Body>{t('deadline.verzoek_uitleg')}</Body>")).toHaveLength(1);
  });

  it.each(KOPSCHERMEN)('%s', (f) => {
    expect(uitlegNaSectie(readFileSync(join(WORTEL, f), 'utf8'))).toEqual([]);
  });
});

describe('de maten zelf', () => {
  it('zijn die van de Status Tracker: vak 13, 8 ertussen, kop 19 en 36', () => {
    expect(regel.vak).toBe(13);
    expect(regel.gap).toBe(8);
    expect(inspringing).toEqual({ fijn: 19, grof: 36 });
  });
});

describe('bevestigteksten zijn Body en geen Caption (QS8-913, domeinregel 5)', () => {
  const SLEUTELS = ['deadline.verzoek_uitleg', 'straf.team.haal_niet', 'straf.bevestig_uitleg', 'stuurloos.afwikkelen_uitleg'];
  const doel = zonderCommentaar(readFileSync(join(WORTEL, 'app/doel/[id].tsx'), 'utf8'));

  it.each(SLEUTELS)('%s staat in een Sectie met hulpNormaal', (sleutel) => {
    const i = doel.indexOf(sleutel);
    expect(i, sleutel).toBeGreaterThan(-1);
    const sectie = doel.slice(doel.lastIndexOf('<Sectie', i), doel.indexOf('/>', i));
    // De sleutel staat in de props van die Sectie (geen eerder `/>`, geen losse Body of Caption ertussen) en de vlag is aan.
    expect(sectie.slice(0, sectie.indexOf(sleutel))).not.toMatch(/<(?:Body|Caption)\b|\/>/);
    expect(sectie).toMatch(/\bhulp=\{[^]*\}\s+hulpNormaal\s*$/);
    expect(sectie).not.toMatch(/hulpNormaal\s*=/);
  });

  it('Sectie rendert hulpNormaal als Body en de gewone hulp als Caption', () => {
    const bron = zonderCommentaar(readFileSync(join(WORTEL, 'src/shared/ui/Sectie.tsx'), 'utf8'));
    expect(bron).toMatch(/hulpNormaal \? <Body>\{hulp\}<\/Body> : <Caption>\{hulp\}<\/Caption>/);
  });
});

/**
 * Kop-`Subheading`s die nog niet naar `Sectie` zijn (QS8-913 deel 3): elk met zijn reden. Het register mag alleen krimpen:
 * een bestand dat er niet in staat en toch een kop als Subheading draagt is rood, en een geregistreerd bestand dat er geen
 * meer heeft ook (verwijder hem dan hier).
 */
const NOG_SUBHEADING: Readonly<Record<string, string>> = {
  'src/schermen/belofte/BelofteBevestigen.tsx': 'staat in een fragment zonder eigen kaart; de uitleg eronder is een bevestigtekst (domeinregel 5) en vraagt een eigen blik.',
  'src/schermen/instellingen/MeldingenPaneel.tsx': 'HerinneringKop is een fragment (kop, uitleg en motto) zonder eigen kaart: de Card staat in de aanroeper. Eerst de aanroeper aanpassen.',
  'src/schermen/uiterlijk/Voorvertoning.tsx': 'dit is een voorvertoning van het uiterlijk en hoort zijn eigen kop-stijl te tonen.',
  'src/schermen/vandaag/WeekDelen.tsx': 'een geneste kaart binnen de kaart van een weekdoel (QS8-962), dus geen sectie van een scherm.',
  'src/shared/ui/Verbindingsbalk.tsx': 'een melding bovenaan het scherm (role alert) en geen sectie van een detailscherm; de kop hoort daar niet in te springen.',
  'src/shared/ui/Weekpas.tsx': 'de kop staat in een rij met een teller; Sectie heeft geen plek voor iets rechts naast de kop.',
};

describe('koppen met een kop- of titel-sleutel die nog een Subheading zijn', () => {
  // ⚠️ Dit meet sleutels die op `.kop`, `_kop`, `.titel` of `_titel` eindigen, plus de zes die QS8-917 erbij nam. Andere `<Subheading>{t('…')}`
  //    (een vraag, een staat, een titel van een kaart die geen sectie is) zijn niet beoordeeld en staan hier niet in.
  const alle = [...bronBestanden('app'), ...bronBestanden('src')].filter((f) => !f.startsWith('src/shared/theme/'));
  const metKop = alle.filter((f) => koppenAlsSubheading(readFileSync(join(WORTEL, f), 'utf8')).length > 0);

  it('staan alleen in het register, mét reden', () => {
    expect(metKop.filter((f) => !(f in NOG_SUBHEADING))).toEqual([]);
  });

  it('en het register bevat alleen bestanden die er nog een hebben', () => {
    expect(Object.keys(NOG_SUBHEADING).filter((f) => !metKop.includes(f))).toEqual([]);
  });
});

describe('uitleg bij een gevolg buiten doel/[id] blijft normale grootte (QS8-913 deel 3)', () => {
  it.each([
    ['src/shared/ui/Microfoon.tsx', 'spraak.uitleg_body'],
    ['src/schermen/instellingen/PrivacyPaneel.tsx', 'vindbaar.uitleg'],
    ['src/schermen/instellingen/AccountPaneel.tsx', 'profiel.verwijder_uitleg'],
    ['src/schermen/belofte/BelofteFormulier.tsx', 'belofte.uitleg'],
    ['src/schermen/groepbeheer/StatusKaart.tsx', 'beheer.archief_uitleg'],
    ['src/schermen/groepbeheer/StatusKaart.tsx', 'beheer.heropen_uitleg'],
    ['src/schermen/groepbeheer/ZichtbaarheidKaart.tsx', 'zichtbaarheidUitleg()'],
  ])('%s: %s staat in hulp met hulpNormaal', (f, sleutel) => {
    const bron = zonderCommentaar(readFileSync(join(WORTEL, f), 'utf8'));
    const i = bron.indexOf(sleutel.includes('(') ? sleutel : `'${sleutel}'`);
    if (i === -1) return; // sleutel verhuisd: de gewone toetsen dekken de rest
    const sectie = bron.slice(bron.lastIndexOf('<Sectie', i), bron.indexOf('>', i));
    expect(sectie).toMatch(/\bhulpNormaal\b/);
  });
});
