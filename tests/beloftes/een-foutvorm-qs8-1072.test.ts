/**
 * De belofte van QS8-1072 (K28): **een fout bij het laden heeft een vorm, en een scherm dat zijn eigen vorm tekent, is
 * een keuze met een reden.** De vorm is `Foutmelding`, voor een blok `Blokfout`, en per scherm `Foutbundel`.
 *
 * De scan leest elke `.tsx` in `app/` en `src/` zonder commentaar en kent vier eigen vormen:
 *   V1 `refresh`  een knop met het symbool `refresh`
 *   V2 `opnieuw`  een eigen "opnieuw"-sleutel (`x.opnieuw`, `x.y_opnieuw`)
 *   V3 `laadkop`  de algemene laadfoutzin buiten `Blokfout`, `Foutmelding` of `Foutbundel`
 *   V4 `laadzin`  een eigen laadfoutzin buiten die drie
 * V3 en V4 mogen binnen die drie; V1 en V2 nergens. `Foutmelding.tsx` en `AsyncView.tsx` zijn de vorm zelf.
 *
 * ⚠️ **De eerlijke grens.** Een nieuwe laadfout met een ongebruikelijke sleutelnaam en zonder knop vindt de scan niet
 *    (`profiel.bijdrage_mislukt` is er zo een). Ook een sleutel die uit een variabele komt, ziet hij niet. En of een
 *    `Blokfout` het juiste blok herlaadt, toetst hij niet: dat doen `tests/render/blokfout-qs8-1072.test.ts` en
 *    `tests/render/groep-een-foutmelding-qs8-1072.test.ts`.
 *
 * IJKING, met de hand, 24-12-2026 (mutatie → de toets die omviel; de andere 22 bleven groen):
 *   A  in `Groepstaken.tsx` een refresh-`Pictogramknop` terug naast de `Blokfout`
 *      → 'elke eigen foutvorm staat in het register', met `Groepstaken.tsx: refresh`
 *   B  in `Todofotostrook.tsx` de `Blokfout` terug naar `<Caption danger>{t('todofoto.laden_mislukt')}</Caption>`
 *      → dezelfde toets, met `laadzin todofoto.laden_mislukt`
 *   C  een registerrij met een bestand dat niet bestaat → 'het register noemt alleen wat bestaat'
 *   D  een refresh-knop en een laadzin in commentaar in `Groepstaken.tsx` → alles groen
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

const WORTEL = fileURLToPath(new URL('../..', import.meta.url));
const DE_VORM_ZELF = new Set(['src/shared/ui/Foutmelding.tsx', 'src/shared/ui/AsyncView.tsx']);

type Vorm = 'refresh' | 'opnieuw' | 'laadkop' | 'laadzin';

interface Vondst {
  readonly plek: string;
  readonly vorm: Vorm;
  /** De sleutel; leeg bij `refresh`. */
  readonly detail: string;
}

interface Rij {
  readonly bestand: string;
  readonly vorm: Vorm;
  readonly sleutel?: string;
  /** Precies zoveel keer: een tweede kopie in hetzelfde bestand is een nieuwe keuze. */
  readonly aantal: number;
  readonly reden: string;
}

const COACH = 'een AI-aanvraag die de gebruiker zelf deed, geen lading (K28 b)';
const MEER = 'meer laden: de knop eronder is de nieuwe poging en wat erboven staat klopt';
const DODE_LEGE = 'lege staat die nooit getoond wordt (`isEmpty` geeft altijd false)';
const HANDELING = 'een handeling opnieuw doen, geen laadfout';

const EIGEN_VORM: readonly Rij[] = [
  { bestand: 'app/beoordelen.tsx', vorm: 'refresh', aantal: 1, reden: 'geen fout: de lijst is verouderd, verversen is een keuze' },
  { bestand: 'app/doel/coach/[id].tsx', vorm: 'refresh', aantal: 2, reden: COACH },
  { bestand: 'app/doel/coach/[id].tsx', vorm: 'opnieuw', sleutel: 'coach.opnieuw', aantal: 2, reden: COACH },
  { bestand: 'app/doel/weekdoelen/[id].tsx', vorm: 'refresh', aantal: 2, reden: COACH },
  { bestand: 'app/doel/weekdoelen/[id].tsx', vorm: 'opnieuw', sleutel: 'weekcoach.opnieuw', aantal: 2, reden: COACH },
  { bestand: 'app/groep/ontdek.tsx', vorm: 'laadzin', sleutel: 'ontdek.laden_mislukt', aantal: 1, reden: MEER },
  { bestand: 'app/groep/taken/[id].tsx', vorm: 'laadzin', sleutel: 'groepstaken.laden_mislukt', aantal: 1, reden: MEER },
  { bestand: 'src/schermen/feedback/BeheerderFeedback.tsx', vorm: 'laadkop', sleutel: 'laden.mislukt', aantal: 1, reden: `${MEER} (QS8-1065, kwam in batch R4b naast QS8-1072)` },
  { bestand: 'src/schermen/groep/DempGroep.tsx', vorm: 'laadzin', sleutel: 'demping.laden_mislukt', aantal: 1, reden: DODE_LEGE },
  { bestand: 'src/schermen/groep/GroepsDagzetten.tsx', vorm: 'laadzin', sleutel: 'dagzet.groep_laden', aantal: 1, reden: MEER },
  { bestand: 'src/schermen/instellingen/AccountPaneel.tsx', vorm: 'laadzin', sleutel: 'organisatie.verwijder_waarschuwing_storing', aantal: 1, reden: 'zegt wat waar is, in de waarschuwing bij account verwijderen (K28 c)' },
  { bestand: 'src/schermen/porren/PorInstelling.tsx', vorm: 'laadzin', sleutel: 'porren.instelling_laden_mislukt', aantal: 1, reden: DODE_LEGE },
  { bestand: 'src/schermen/teamdoel/AfrondKaart.tsx', vorm: 'laadzin', sleutel: 'teamdoel.laden_mislukt', aantal: 1, reden: DODE_LEGE },
  { bestand: 'src/schermen/todofoto/Prikkaart.tsx', vorm: 'laadzin', sleutel: 'lijst.laden_mislukt', aantal: 1, reden: MEER },
  { bestand: 'src/schermen/vandaag/Dagzet.tsx', vorm: 'laadzin', sleutel: 'dagzet.keuze_laden', aantal: 1, reden: 'zegt wat waar is (een nieuwe Dagzet is privé), bij de keuze zelf (K28 c)' },
  { bestand: 'src/schermen/vandaag/Dagzet.tsx', vorm: 'opnieuw', sleutel: 'dagzet.keuze_opnieuw', aantal: 1, reden: 'hoort bij die zin (K28 c)' },
  { bestand: 'src/schermen/vandaag/Dagzet.tsx', vorm: 'refresh', aantal: 1, reden: 'hoort bij die zin (K28 c)' },
  { bestand: 'src/schermen/vandaag/WeekdoelKaart.tsx', vorm: 'opnieuw', sleutel: 'vandaag.antwoord_opnieuw', aantal: 1, reden: HANDELING },
  { bestand: 'src/shared/ui/AdempauzeBericht.tsx', vorm: 'opnieuw', sleutel: 'adempauze.bericht_opnieuw', aantal: 1, reden: HANDELING },
  { bestand: 'src/shared/ui/Groepskaart.tsx', vorm: 'laadzin', sleutel: 'klassement.teller_mislukt', aantal: 1, reden: 'zegt wat in de kaart ontbreekt; het groepsscherm meldt de fout met een `Blokfout` (K28 c)' },
  { bestand: 'src/shared/ui/RootVangnet.tsx', vorm: 'opnieuw', sleutel: 'vangnet.opnieuw', aantal: 1, reden: 'de laatste vanger van een renderfout: mag niets gebruiken wat zelf kan breken (QS8-710)' },
  { bestand: 'src/shared/ui/Verbindingsbalk.tsx', vorm: 'refresh', aantal: 1, reden: 'geen fout: er staat een nieuwe versie klaar' },
];

const KNOP = /\b(?:glyph|symbool)\s*[=:]\s*\{?\s*["']refresh["']/g;
const SLEUTELS: readonly (readonly [Vorm, RegExp])[] = [
  ['opnieuw', /\bt\(\s*'([a-z_]+\.(?:[a-z_]+_)?opnieuw)'/g],
  ['laadkop', /\bt\(\s*'(laden\.(?:kop_)?mislukt)'/g],
  [
    'laadzin',
    /\bt\(\s*'([a-z_.]*(?:laden_mislukt|_storing|_niet_beschikbaar|teller_mislukt|ketting_mislukt|deze_week_mislukt)|tellers\.fout|tellers\.punten_laden|weekstrook\.fout|melden\.geblokkeerd_fout|dagzet\.groep_laden|dagzet\.keuze_laden)'/g,
  ],
];
const GEDEELD = [/<(?:Blokfout|Foutmelding)\b[\s\S]*?\/>/g, /<Foutbundel\b[^>]*>/g];

/** Elke eigen foutvorm in een bron. Te voeden per stuk tekst, zodat de scan zelf te ijken is. */
export function eigenFoutvormen(bron: string, plek: string): readonly Vondst[] {
  const schoon = zonderCommentaar(bron);
  const gedeeld = GEDEELD.flatMap((re) => [...schoon.matchAll(re)]).map((m) => [m.index, m.index + m[0].length] as const);
  const binnen = (i: number) => gedeeld.some(([van, tot]) => i >= van && i < tot);
  const knoppen = [...schoon.matchAll(KNOP)].map((): Vondst => ({ plek, vorm: 'refresh', detail: '' }));
  const zinnen = SLEUTELS.flatMap(([vorm, re]) =>
    [...schoon.matchAll(re)]
      .filter((m) => vorm === 'opnieuw' || !binnen(m.index))
      .map((m): Vondst => ({ plek, vorm, detail: m[1] ?? '' })),
  );
  return [...knoppen, ...zinnen];
}

const bronnen = ['app', 'src'].flatMap((map) =>
  readdirSync(join(WORTEL, map), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
    .map((f) => `${map}/${f}`)
    .filter((plek) => !DE_VORM_ZELF.has(plek))
    .map((plek) => ({ plek, bron: readFileSync(join(WORTEL, plek), 'utf8') })),
);
const vondsten = bronnen.flatMap((b) => eigenFoutvormen(b.bron, b.plek));

const naam = (plek: string, vorm: Vorm, detail: string) => `${plek}: ${vorm}${detail === '' ? '' : ` ${detail}`}`;
const geteld = new Map<string, number>();
for (const v of vondsten) geteld.set(naam(v.plek, v.vorm, v.detail), (geteld.get(naam(v.plek, v.vorm, v.detail)) ?? 0) + 1);
const register = new Map(EIGEN_VORM.map((r) => [naam(r.bestand, r.vorm, r.sleutel ?? ''), r.aantal]));

describe('Een foutvorm (QS8-1072)', () => {
  it('elke eigen foutvorm staat in het register, niet vaker dan het register zegt', () => {
    const teveel = [...geteld].filter(([k, n]) => n > (register.get(k) ?? 0)).map(([k, n]) => `${k} (${n}x)`);
    expect(teveel).toEqual([]);
  });

  it('het register noemt alleen wat bestaat', () => {
    const teWeinig = [...register].filter(([k, n]) => (geteld.get(k) ?? 0) < n).map(([k]) => k);
    expect(teWeinig).toEqual([]);
  });

  it('elke rij heeft een reden', () => {
    for (const rij of EIGEN_VORM) expect(rij.reden.length, rij.bestand).toBeGreaterThan(10);
  });

  // Ziet hij ze allemaal: een `refresh` in een vorm die V1 niet kent (een ternair symbool) valt hier op.
  it('elke letterlijke refresh in een scherm is als knop herkend', () => {
    for (const { plek, bron } of bronnen) {
      if (plek === 'src/shared/ui/Pictogramknop.tsx') continue; // de lijst van toegestane symbolen
      const letterlijk = zonderCommentaar(bron).match(/["']refresh["']/g)?.length ?? 0;
      expect(eigenFoutvormen(bron, plek).filter((v) => v.vorm === 'refresh').length, plek).toBe(letterlijk);
    }
  });
});

describe('De scan zelf', () => {
  it.each<[string, Vorm, string]>([
    ['een refresh-knop', 'refresh', `<Pictogramknop\n  glyph="refresh"\n  onPress={herlaad}\n/>`],
    ['een tekstknop met symbool', 'refresh', `<Button symbool={'refresh'} onPress={herlaad}>x</Button>`],
    ['een eigen opnieuw-sleutel', 'opnieuw', `<Button onPress={herlaad}>{t('klassement.opnieuw')}</Button>`],
    ['de gedeelde opnieuw-sleutel op een eigen knop', 'opnieuw', `<Button>{t(\n  'laden.opnieuw',\n)}</Button>`],
    ['ook binnen Blokfout is opnieuw een eigen vorm', 'opnieuw', `<Blokfout kop={t('x.y_opnieuw')} />`],
    ['de algemene kop los', 'laadkop', `<Caption danger>{t('laden.kop_mislukt')}</Caption>`],
    ['een laadzin los', 'laadzin', `<Caption danger>{t('todofoto.laden_mislukt')}</Caption>`],
    ['een laadzin in een Sectie', 'laadzin', `<Sectie fout={t('weekplan.laden_mislukt')} />`],
    ['een storing los', 'laadzin', `<Body muted>{t('meldingen.ingang_storing')}</Body>`],
    ['een laadzin in de children van een bundel', 'laadzin', `<Foutbundel zin="x"><Body>{t('a.laden_mislukt')}</Body></Foutbundel>`],
    ['een laadzin na een Blokfout', 'laadzin', `<Blokfout kop="x" />\n<Body>{t('a.laden_mislukt')}</Body>`],
  ])('vindt %s', (_naam, vorm, bron) => {
    expect(eigenFoutvormen(bron, 'x.tsx').map((v) => v.vorm)).toContain(vorm);
  });

  it.each([
    ['een handelingsfout uit een variabele', `<Caption danger>{fout}</Caption>`],
    ['een mislukte opslag', `<Caption danger>{t('delen.opslaan_mislukt')}</Caption>`],
    ['meer laden en laden', `<Button>{t('lijst.meer_laden')}</Button><Caption>{t('algemeen.laden')}</Caption>`],
    ['een andere knop', `<Pictogramknop glyph="plus" />`],
    ['alles in commentaar', `// <Pictogramknop glyph="refresh" />\n{/* {t('a.laden_mislukt')} {t('a.opnieuw')} */}`],
    ['een laadzin in een Blokfout', `<Blokfout\n  inKaart\n  kop={t('a.laden_mislukt')}\n  onOpnieuw={() => herlaad()}\n/>`],
    ['de algemene kop in een Foutmelding', `<Foutmelding kop={t('laden.kop_mislukt')} uitleg={t('laden.mislukt')} />`],
    ['de zin van een bundel', `<Foutbundel zin={t('a.laden_mislukt')}>`],
  ])('laat %s met rust', (_naam, bron) => {
    expect(eigenFoutvormen(bron, 'x.tsx')).toEqual([]);
  });
});
