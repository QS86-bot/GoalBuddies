/**
 * De belofte van QS8-998: een leeg scherm of een lege lijst draagt een groot rondje, en **elke lege staat zonder is een
 * keuze met een reden**. Een nieuw scherm dat het vergeet, is hier rood.
 *
 * ⚠️ De bronscan bewijst dat de plek iets kiest; hoe het eruitziet en wat een schermlezer hoort staat in
 *    `tests/render/lege-staat-qs8-998.test.ts`.
 *
 * IJKING, met de hand, 22-12-2026:
 *   `symbool: 'lijst'` uit `app/(tabs)/lijst.tsx` → 'kiest een symbool of staat in het register' rood met die plek
 *   een rij erbij in `ZONDER` die nergens staat → 'het register noemt alleen wat bestaat' rood
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { LEEGSYMBOLEN } from '../../src/shared/ui/kaartsymbolen';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

/** De titel van elke lege staat zonder groot rondje, met de reden. */
const ZONDER: Readonly<Record<string, string>> = {
  'organisatie.leden_leeg_titel': 'een stuk binnen de kaart met leden',
  'organisatie.teams_leeg_titel': 'een stuk binnen de kaart met teams',
  'organisatie.code_leeg_titel': 'een stuk binnen de kaart met de code',
  'organisatie.ingang_kop': 'de kaart Organisaties heeft al een rondje',
  'commitmentspoor.leeg_titel': 'een stuk binnen de kaart van de straf',
  'deadlineverzoek.leeg_titel': 'de kaart "meer tijd" heeft al een rondje',
  'koppel.geen_doel_titel': 'de kaart "doel delen" heeft al een rondje',
  'koppel.alles_gekoppeld_titel': 'de kaart "doel delen" heeft al een rondje',
  'doelscherm.buddyzoek_geen': 'de kaart Buddy zoeken heeft al een rondje',
  'delen.blok_kop': 'het blok "Gedeeld in deze groep" heeft al een rondje',
  'demping.titel': 'de kaart "Groep dempen" heeft al een rondje',
  'teamdoel.afronden_kop': 'een stuk binnen de kaart Afronden',
  'prestaties.deel_geen_groep': 'een stuk binnen de deelkeuze',
  'buddyzoek.alternatief_geen_titel': 'een tweede lijst onder een lege staat die al een rondje heeft',
  'toestemming.instelling_titel': 'een stuk binnen het paneel Privacy en groepen in Instellingen',
  'belofte.geen_getuige_titel': 'niet leeg maar een stap die eerst moet (besluit Quinten 22-12-2026)',
  'porren.instelling_titel': 'komt niet voor: een antwoord is er altijd (`isEmpty` geeft `false`)',
  'gevoelig.vraag': 'nooit getoond: de AI-poort zet isEmpty op false, geen antwoord is de vraag zelf (QS8-974)',
  'groepsuitnodiging.leeg_titel': 'een stuk binnen de kaart van de groepskeuze op een profiel',
  'groepsuitnodiging.inbox_leeg_titel': 'een stuk binnen de kaart met uitnodigingen',
};

interface Legestaat {
  readonly plek: string;
  readonly titel: string;
  readonly symbool: string | null;
}

/** Elke lege staat in een bron: `{ symbool: …, title: t('…') }` in een `empty`, of een los `<EmptyState>`. */
export function legeStaten(bron: string, plek: string): readonly Legestaat[] {
  const schoon = zonderCommentaar(bron);
  const inEmpty = [...schoon.matchAll(/\bempty=\{/g)].flatMap((m) => titels(totSluithaak(schoon, (m.index ?? 0) + m[0].length)));
  const los = [...schoon.matchAll(/<EmptyState\b([\s\S]*?)\/>/g)].flatMap((m) => titels(m[1] ?? ''));
  return [...inEmpty, ...los].map((s) => ({ plek, ...s }));
}

/** Het stuk tot de accolade die de al geopende sluit. */
function totSluithaak(bron: string, begin: number): string {
  let diep = 1;
  for (let i = begin; i < bron.length; i += 1) {
    if (bron[i] === '{') diep += 1;
    if (bron[i] === '}') diep -= 1;
    if (diep === 0) return bron.slice(begin, i);
  }
  throw new Error('geen sluitende accolade');
}

function titels(stuk: string): readonly Omit<Legestaat, 'plek'>[] {
  return [...stuk.matchAll(/(?:symbool(?:: '|=")(\w+)['"],?\s*)?\btitle(?::|=\{)\s*t\(\s*'([^']+)'/g)].map((m) => ({
    symbool: m[1] ?? null,
    titel: m[2] ?? '',
  }));
}

const staten = ['app', 'src/schermen'].flatMap((map) =>
  readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx'))
    .flatMap((f) => legeStaten(readFileSync(join(WORTEL, map, f), 'utf8'), `${map}/${f}`)),
);

describe('elke lege staat in de app', () => {
  it('ziet ze allemaal: evenveel als er `empty=` en `<EmptyState>` in de bron staan', () => {
    const bronnen = ['app', 'src/schermen'].flatMap((map) =>
      readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.tsx'))
        .map((f) => zonderCommentaar(readFileSync(join(WORTEL, map, f), 'utf8'))),
    );
    const plekken = bronnen.reduce((n, b) => n + (b.match(/\bempty=\{|<EmptyState\b/g) ?? []).length, 0);
    // Vijf plekken kiezen uit twee lege staten: het Beloftescherm, de groepstaken van een teamgroep (QS8-1013), en het
    // herstelscherm, dat er sinds QS8-1099 uit drie kiest: een verlopen link, een link uit een andere browser of geen
    // link (QS8-1059), en daarom twee telt. Een vierde: de weekdoelen op Vandaag, zonder een enkel
    // doel of zonder weekdoel (QS8-1068, K05). Een vijfde: de kaart "doel delen" op de groepspagina, zonder een enkel
    // doel of met al je doelen al in deze groep (QS8-1058).
    expect(staten.length).toBe(plekken + 6);
  });

  it('kiest een symbool of staat in het register', () => {
    expect(staten.filter((s) => s.symbool === null && !(s.titel in ZONDER))).toEqual([]);
  });

  it('kiest niet allebei', () => {
    expect(staten.filter((s) => s.symbool !== null && s.titel in ZONDER)).toEqual([]);
  });

  it('het register noemt alleen wat bestaat', () => {
    const titels = new Set(staten.map((s) => s.titel));
    expect(Object.keys(ZONDER).filter((titel) => !titels.has(titel))).toEqual([]);
  });

  it('gebruikt elke rij van de tabel', () => {
    const gebruikt = new Set(staten.map((s) => s.symbool));
    expect(Object.keys(LEEGSYMBOLEN).filter((naam) => !gebruikt.has(naam))).toEqual([]);
  });
});

describe('de scan zelf', () => {
  it.each([
    [`<A empty={{ title: t('x.y'), body: t('x.z') }} />`, null],
    [`<A empty={{ symbool: 'lijst', title: t('x.y'), body: t('x.z') }} />`, 'lijst'],
    [`<A\n  empty={{\n    symbool: 'lijst', title: t('x.y'),\n    body: b,\n  }}\n>`, 'lijst'],
    [`<EmptyState\n symbool="lijst"\n title={t('x.y')}\n body={b}\n/>`, 'lijst'],
    [`<EmptyState title={t('x.y')} body={b} />`, null],
  ])('leest %s', (bron, symbool) => {
    expect(legeStaten(bron, 'p')).toEqual([{ plek: 'p', titel: 'x.y', symbool }]);
  });

  it('laat commentaar met rust', () => {
    expect(legeStaten(`// <A empty={{ title: t('x.y') }} />`, 'p')).toEqual([]);
  });
});
