/**
 * De belofte van QS8-920 (besluit Quinten 16-12): **een tekst die een gevolg uitlegt staat nooit achter een i.**
 * Wat zegt wat een handeling kost of wie iets te zien krijgt (straf, belofte, deadline, delen, zichtbaarheid,
 * klassement, account verwijderen, archiveren, Vindbaar, de groep om hulp vragen) blijft altijd in beeld, en elke
 * `hulpNormaal` ook (domeinregel 5 en 7).
 *
 * ⚠️ **Dit toetst de belofte en niet het onderdeel:** niet "`Toelichting` klapt open" maar "welke sleutels staan
 *    erachter". Het register staat in `tests/beloftes/toelichting-register.ts`; een wijziging daar is een besluit.
 *
 * Vier toetsen, elk op een andere naad:
 *   1. wat achter de i staat, staat in `ACHTER_DE_I` (onbekend of nieuw = rood)
 *   2. niets uit `ALTIJD_ZICHTBAAR` of `HULP_NORMAAL` staat achter de i (dezelfde naad, met de reden erbij)
 *   3. een `Sectie` met `hulpNormaal` draagt geen `toelichting`
 *   4. elke sleutel uit `ACHTER_DE_I` staat nergens meer open in beeld: de verhuizing is af (anders blijft de
 *      tekst zichtbaar terwijl iedereen denkt dat hij verstopt is) — én staat ergens echt achter de i
 *
 * IJKING — met de hand, 16-12-2026:
 *   A  `toelichting={t('straf.uitleg')}` in `app/doel/[id].tsx` → toets 1 en 2 rood, met die sleutel in de melding
 *   B  `hulpNormaal` en `toelichting=` samen op de Sectie van `PrivacyPaneel.tsx` → toets 3 rood
 *   C  `hulp={t('beloning.uitleg')}` terug in `app/doel/[id].tsx` → toets 4a rood
 *   D  de `toelichting=` van `beloning.uitleg` weg zonder hem terug te zetten → toets 4a (niet achter de i) rood
 *   F  `hulp={uitlegBij(stand)}` in `MeldingenPaneel.tsx` naar `toelichting={uitlegBij(stand)}` → toets 6 rood
 *
 * Toets 7 (QS8-1020): **een nieuwe uitlegtekst gebruikt de i, tenzij iemand iets anders kiest.** Elke gerenderde
 * sleutel met `uitleg` of `toelichting` in de naam staat in één van de vier lijsten. De i is de standaard. Een
 * open uitleg zonder rij in `ZONDER_I` is rood, en een rij in `ZONDER_I` die niet meer gerenderd wordt ook.
 *
 * IJKING toets 7 — met de hand, 23-12-2026:
 *   G  `<Caption>{t('proefplan.vloer_uitleg')}</Caption>` terug in `Proefplanscherm.tsx` en de sleutel uit
 *      `ACHTER_DE_I` → toets 7a rood met `proefplan.vloer_uitleg` in de melding (en toets 4a groen: die kent hem niet)
 *   H  een nieuwe sleutel `<Caption>{t('sjablonen.nieuw_uitleg')}</Caption>` in `app/doel/sjablonen.tsx` → toets 7a rood
 *   I  de rij `'meldingen.toelichting_kop'` uit `ZONDER_I` → toets 7a rood (sinds QS8-1031; was `'klassementen.uitleg'`); een verzonnen rij `'bestaat.niet_uitleg'`
 *      in `ZONDER_I` → toets 7b rood
 *   J  `'sjablonen.uitleg'` ook in `ZONDER_I` → toets 7c rood
 *   K  een rij `'meldingen.toelichting_kop': 'niet beoordeeld'` terug in `ZONDER_I` → toets 7d rood (QS8-1031, 23-12-2026)
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

import {
  ACHTER_DE_I,
  ACHTER_DE_I_FUNCTIES,
  ALTIJD_ZICHTBAAR,
  HULP_NORMAAL,
  FUNCTIE_UITLEG_ZICHTBAAR,
  ZONDER_I,
} from './toelichting-register';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));

function bestanden(dir: string, uit: string[] = []): string[] {
  for (const naam of readdirSync(dir)) {
    const pad = join(dir, naam);
    if (statSync(pad).isDirectory()) {
      if (naam !== 'node_modules') bestanden(pad, uit);
    } else if (/\.tsx$/.test(naam) && !/\.test\./.test(naam)) uit.push(pad);
  }
  return uit;
}

interface Bron {
  readonly pad: string;
  readonly tekst: string;
}

const BRONNEN: readonly Bron[] = [...bestanden(join(WORTEL, 'app')), ...bestanden(join(WORTEL, 'src'))].map((p) => ({
  pad: relative(WORTEL, p),
  tekst: zonderCommentaar(readFileSync(p, 'utf8')),
}));

/** Het einde van een JSX-opening: de eerste `>` buiten accolades en aanhalingstekens, vanaf `van`. */
function eindeTag(tekst: string, van: number): number {
  let diep = 0;
  let aanhaling: string | null = null;
  for (let i = van; i < tekst.length; i += 1) {
    const c = tekst.charAt(i);
    if (aanhaling !== null) {
      if (c === aanhaling && tekst.charAt(i - 1) !== '\\') aanhaling = null;
    } else if (c === "'" || c === '"' || c === '`') aanhaling = c;
    else if (c === '{') diep += 1;
    else if (c === '}') diep -= 1;
    else if (c === '>' && diep === 0 && tekst.charAt(i - 1) !== '=') return i;
  }
  return tekst.length;
}

/** Het einde van een accolade-expressie die op `open` (de `{`) begint. */
function eindeAccolade(tekst: string, open: number): number {
  let diep = 0;
  for (let i = open; i < tekst.length; i += 1) {
    const c = tekst.charAt(i);
    if (c === '{') diep += 1;
    else if (c === '}') {
      diep -= 1;
      if (diep === 0) return i + 1;
    }
  }
  return tekst.length;
}

interface Bereik {
  readonly pad: string;
  readonly van: number;
  readonly tot: number;
  readonly tekst: string;
}

/** Alles wat een tekst achter de i zet: het `toelichting={…}`-argument van `Sectie` en `tekst={…}` van `<Toelichting`. */
function achterDeI(): Bereik[] {
  const uit: Bereik[] = [];
  for (const b of BRONNEN) {
    for (const m of b.tekst.matchAll(/\btoelichting=\{|<Toelichting\b[^]*?\btekst=\{/g)) {
      const open = m.index + m[0].length - 1;
      const tot = eindeAccolade(b.tekst, open);
      uit.push({ pad: b.pad, van: open, tot, tekst: b.tekst.slice(open, tot) });
    }
  }
  return uit;
}

const SLEUTEL = /\bt\(\s*'([^']+)'/g;
const sleutelsIn = (s: string): string[] => [...s.matchAll(SLEUTEL)].map((m) => m[1] as string);

/** De lichamen van de functie-uitleggen: hun sleutels staan daar open, maar de functie hangt aan `toelichting={…}`. */
function functieLichamen(): Bereik[] {
  const uit: Bereik[] = [];
  for (const b of BRONNEN) {
    for (const { naam, bestand } of [...ACHTER_DE_I_FUNCTIES, ...FUNCTIE_UITLEG_ZICHTBAAR]) {
      if (b.pad !== bestand) continue;
      for (const m of b.tekst.matchAll(new RegExp(`function ${naam}\\(`, 'g'))) {
        const open = b.tekst.indexOf('{', eindeTag(b.tekst, m.index) );
        const accolade = b.tekst.indexOf('{', m.index + m[0].length);
        const van = Math.min(...[open, accolade].filter((n) => n >= 0));
        uit.push({ pad: b.pad, van: m.index, tot: eindeAccolade(b.tekst, accolade >= 0 ? accolade : van), tekst: '' });
      }
    }
  }
  return uit;
}

const DEZE = achterDeI();
const LICHAMEN = functieLichamen();
const DIE_SLEUTELS = DEZE.flatMap((b) => sleutelsIn(b.tekst).map((k) => ({ k, pad: b.pad })));
const TOEGESTAAN = new Set([...ACHTER_DE_I]);

describe('wat achter de i staat is besloten (QS8-920)', () => {
  it('de bronnen zijn echt gelezen en de i wordt gebruikt', () => {
    expect(BRONNEN.length).toBeGreaterThan(100);
    expect(DEZE.length).toBeGreaterThan(40);
  });

  it('1: elke tekst achter de i staat in het register', () => {
    const vreemd = DIE_SLEUTELS.filter(({ k }) => !TOEGESTAAN.has(k));
    expect(vreemd.map(({ k, pad }) => `${k} in ${pad}`)).toEqual([]);
  });

  it('2: geen tekst met een gevolg of hulpNormaal staat achter de i', () => {
    const dicht = new Set([...ALTIJD_ZICHTBAAR, ...HULP_NORMAAL]);
    const fout = DIE_SLEUTELS.filter(({ k }) => dicht.has(k));
    expect(fout.map(({ k, pad }) => `${k} in ${pad}: hoort altijd in beeld`)).toEqual([]);
  });

  it('het register spreekt zichzelf niet tegen', () => {
    const dicht = new Set([...ALTIJD_ZICHTBAAR, ...HULP_NORMAAL]);
    expect(ACHTER_DE_I.filter((k) => dicht.has(k))).toEqual([]);
  });

  it('3: een Sectie met hulpNormaal draagt geen toelichting', () => {
    const samen: string[] = [];
    for (const b of BRONNEN) {
      for (const m of b.tekst.matchAll(/<Sectie\b/g)) {
        const tag = b.tekst.slice(m.index, eindeTag(b.tekst, m.index));
        if (/\bhulpNormaal\b/.test(tag) && /\btoelichting=/.test(tag)) samen.push(b.pad);
      }
    }
    expect(samen).toEqual([]);
  });
});

describe('de verhuizing is af (naad: verstopt én weg uit beeld)', () => {
  const alleBereiken = (pad: string) => DEZE.filter((b) => b.pad === pad);
  const inEenBereik = (pad: string, pos: number) =>
    [...alleBereiken(pad), ...LICHAMEN.filter((b) => b.pad === pad)].some((b) => pos >= b.van && pos < b.tot);

  it('4a: elke sleutel uit het register staat achter de i, en alleen daar', () => {
    const open: string[] = [];
    const achter = new Set<string>();
    for (const b of BRONNEN) {
      for (const m of b.tekst.matchAll(SLEUTEL)) {
        const k = m[1] as string;
        if (!TOEGESTAAN.has(k)) continue;
        if (inEenBereik(b.pad, m.index)) achter.add(k);
        else open.push(`${k} in ${b.pad}`);
      }
    }
    expect(open).toEqual([]);
    expect(ACHTER_DE_I.filter((k) => !achter.has(k))).toEqual([]);
  });

  it('4b: de functie-uitleggen hangen aan toelichting, op hun eigen plek', () => {
    for (const { naam, bestand } of ACHTER_DE_I_FUNCTIES) {
      const gevonden = DEZE.some((b) => b.pad === bestand && new RegExp(`\\b${naam}\\(`).test(b.tekst));
      expect(gevonden, `${naam}( staat in ${bestand} niet in een toelichting`).toBe(true);
    }
  });

  it('6: een functie-uitleg die zichtbaar moet blijven staat niet achter de i', () => {
    for (const { naam, bestand, reden } of FUNCTIE_UITLEG_ZICHTBAAR) {
      const achter = DEZE.some((b) => b.pad === bestand && new RegExp(`\\b${naam}\\(`).test(b.tekst));
      expect(achter, `${naam}( in ${bestand} staat achter de i, maar moet zichtbaar blijven: ${reden}`).toBe(false);
      const bron = BRONNEN.find((b) => b.pad === bestand);
      // Als hulp van een Sectie, of als gewone tekst in de kaart (InstallerenPaneel, QS8-1069).
      expect(bron?.tekst, `${bestand} toont ${naam}( niet meer in beeld`).toMatch(new RegExp(`(?:hulp=\\{|<Body>\\{)${naam}\\(`));
    }
  });
});

describe('een nieuwe uitlegtekst gebruikt de i (QS8-1020)', () => {
  /** Het laatste deel van de sleutel heeft `uitleg` of `toelichting` als woord tussen de lage streepjes. */
  const UITLEGNAAM = /(?:^|\.)(?:[a-z0-9]+_)*(?:uitleg|toelichting)(?:_[a-z0-9]+)*$/;
  const gerenderd = new Map<string, string>();
  for (const b of BRONNEN) {
    for (const m of b.tekst.matchAll(SLEUTEL)) {
      const k = m[1] as string;
      if (UITLEGNAAM.test(k) && !gerenderd.has(k)) gerenderd.set(k, b.pad);
    }
  }
  const zonderI = new Set(Object.keys(ZONDER_I));

  it('de naam wordt herkend en er wordt echt iets gevonden', () => {
    expect(UITLEGNAAM.test('sjablonen.uitleg')).toBe(true);
    expect(UITLEGNAAM.test('profiel.reeks_uitleg')).toBe(true);
    expect(UITLEGNAAM.test('vragenlijst.focus.toelichting')).toBe(true);
    expect(UITLEGNAAM.test('profiel.uitleggen_kop')).toBe(false);
    expect(UITLEGNAAM.test('proefplan.intro')).toBe(false);
    expect(UITLEGNAAM.test('toelichting.label')).toBe(false);
    expect(gerenderd.size).toBeGreaterThan(60);
  });

  it('7a: elke gerenderde uitlegsleutel staat achter de i of heeft een rij met reden', () => {
    const bekend = new Set([...ACHTER_DE_I, ...ALTIJD_ZICHTBAAR, ...HULP_NORMAAL, ...zonderI]);
    const vrij = [...gerenderd].filter(([k]) => !bekend.has(k)).map(([k, pad]) => `${k} in ${pad}: zet hem achter de i, of in ZONDER_I met reden`);
    expect(vrij).toEqual([]);
  });

  it('7b: elke rij in ZONDER_I wordt nog gerenderd', () => {
    expect([...zonderI].filter((k) => !gerenderd.has(k))).toEqual([]);
  });

  it('7c: ZONDER_I spreekt de andere lijsten niet tegen, en elke rij heeft een reden', () => {
    const elders = new Set([...ACHTER_DE_I, ...ALTIJD_ZICHTBAAR, ...HULP_NORMAAL]);
    expect([...zonderI].filter((k) => elders.has(k))).toEqual([]);
    expect(Object.entries(ZONDER_I).filter(([, reden]) => reden.trim().length < 5)).toEqual([]);
  });

  it('7d: geen rij in ZONDER_I zegt "niet beoordeeld": dat is geen reden maar een open vraag (QS8-1031)', () => {
    expect(Object.entries(ZONDER_I).filter(([, reden]) => /niet beoordeeld/i.test(reden))).toEqual([]);
  });
});
