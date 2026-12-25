import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { nl } from '../../src/shared/i18n/nl';

/**
 * De belofte van QS8-1000: **een knop waar iets van afhangt, zegt met woorden wat hij doet.** Naar
 * `iconButtonExceptions.test.ts` van InfluCoach (V132). De lijst komt uit de 340 knoppen die Quinten op 22-12-2026
 * heeft doorgenomen (`KNOPPEN.md` bij QS8-995, keuze 7 tot en met 11).
 *
 * Twee netten, want elk mist iets. De lijst met sleutels bewaakt de knoppen van vandaag. De woorden bewaken een knop die
 * morgen gemaakt wordt: noemt zijn tekst weggooien, intrekken of goedkeuren, dan is een symbool alleen rood.
 *
 * ⚠️ Wat dit niet ziet: een knop waarvan de tekst uit data of een variabele komt (`{actie.label}`, `{tekst.bevestig}`).
 *    `BEVESTIGING` hieronder dekt de ene plek waar dat ertoe doet.
 *
 * IJKING, met de hand, 22-12-2026: `symbool="check"` op Goedkeuren, `metTekst` weg bij Weggooien, `tekst=` weg bij de
 * prullenbak van een mijlpaal, en `symbool="close"` in `Bevestiging.tsx`: vier keer rood, elk op zijn eigen toets.
 * IJKING, met de hand, 24-12-2026 (QS8-1064, K54): `metTekst` weg bij de wisselende knop in `Meenemen.tsx` -> rood op
 * 'geen knop met alleen een symbool heeft een naam…', met `proefplan.mee_knop`; `variant="primair"` in de uitzondering
 * van `kaleSymboolknoppen` weg -> dezelfde toets en 'rond een straf of belofte…' rood.
 */

/** Deze knoppen houden hun woorden, met de reden als kop. */
const TEKST: Record<string, string> = {
  'afronden (keuze 7)': 'vandaag.afronden afronden.knop teamdoel.afronden_aanvragen',
  'geen herkenbaar symbool (keuze 8)':
    'doelen.zelf_invullen groepen.ontdekken beoordeling.terugdraaien hulpvraag.vraag_knop hulpvraag.niet_nu radar.waarom coach.bewaard wachten.liever_zelf coach.zelf_toevoegen coach.alle_overnemen coach.genereer plan.zelf_invullen plan.maak plan.anders samen.overslaan sjablonen.naar_coach sjablonen.zelf weekcoach.zelf_toevoegen weekcoach.genereer ontdek.zelf_beginnen weekafsluiting.terugnemen weekafsluiting.v1.uit_dagzetten organisatie.code_vernieuwen_knop teamdoel.aandeel_nemen teamdoel.aandeel_bekijk beheer.nieuwe_link installeren.titel vandaag.vragenlijst_kaart_knop vandaag.antwoord_opnieuw vandaag.meenemen_knop profiel.vragenlijst_knop_aanpassen ontdek.aanvragen weekpas.achteraf_knop demping.opheffen',
  'delen: symbool met de groep ernaast (keuze 9)': 'deling.koppel weekafsluiting.delen prestaties.deel_knop prestaties.deel_groep lijst.deel_knop lijst.deel_met_label',
  'ergens aan beginnen met anderen':
    'groepen.heb_code organisatie.ingang_deelnemen deelnemen.knop organisatie.deelnemen_knop uitnodiging.deelnemen ontdek.aannemen buddyzoek.knop buddyzoek.opnieuw_knop',
  stoppen:
    'lijst.deel_terug profiel.uitloggen_kop deadline.verzoek_intrekken koppel.ontkoppel buddyzoek.stop_knop organisatie.code_intrekken_knop beheer.link_openzetten teamdoel.intrekken vandaag.week_afsluiten',
  'verwijderen: prullenbak met het woord ernaast (keuze 11)':
    'lijst.verwijderen_label mijlpalenblok.verwijderen_label weggooien.knop weekafsluiting.weghalen profiel.definitief profiel.verwijder_knop vandaag.weggooien avatar.verwijderen chat.weghalen_label',
  'toestemming of account':
    'aanmelden.titel_nieuw aanmelden.heb_al_account aanmelden.proef_ingang aanmelden.werk_knop uitnodiging.inloggen uitnodiging.profiel_afmaken proefplan.knop_ingelogd',
  'goedkeuren of oordelen':
    'beoordeling.klopt_zo beoordeling.goedkeuren beoordeling.vertel_meer deadlineverzoek.akkoord deadlineverzoek.liever_niet melden.persoon_knop meldingen.actie_knop meldingen.geen_actie_knop ontdek.afwijzen teamdoel.afronden_goedkeuren',
  bevestigen:
    'bevestiging.annuleren beoordeling.toch_niet weekplan.annuleren coach.toch_niet plan.goed_zo samen.klaar weekcoach.klaar deadlineverzoek.toch_niet weekafsluiting.toch_weg weekafsluiting.ja_terugnemen weekafsluiting.toch_niet weekafsluiting.toch_niet_bijwerken onboarding.klaar uitnodiging.rondkijken plan.toestemming_ja plan.toestemming_nee profiel.toch_niet nachtuil.klaar nachtuil.ja_afvinken adempauze.bericht_laat_maar melden.annuleren spraak.uitleg_akkoord spraak.uitleg_annuleren ontdek.annuleren',
  'straf of belofte':
    'stuurloos.ja_afwikkelen stuurloos.terug stuurloos.aanwijzen stuurloos.afwikkelen straf.ja_vastleggen straf.naar_groepen straf.verder straf.terug straf.intrekken straf.intrekken_ja straf.intrekken_nee straf.intrekken_uitslag commitmentspoor.toon commitmentspoor.verberg belofte.ja belofte.knop belofte.bekijk belofte.verwijzing.link belofte.verwijzing.sluit belofte.intrekken_uitslag belofte.intrekken_ja belofte.intrekken_nee',
  'archiveren of zichtbaarheid': 'archief.terughalen organisatie.archiveren_knop klassement.uitnodiging_knop ontdek.beheer_uitzetten beheer.archiveren beheer.naar_beschermd',
  'uit een groep gaan': 'verlaten.knop melden.blokkeer_knop melden.verwijder_knop organisatie.verlaten_knop profiel.meldingen_uitzetten melden.deblokkeer_knop',
};
const HOUDT_TEKST = new Set(Object.values(TEKST).flatMap((s) => s.split(' ')));

/** Woorden die in de naam van een knop zonder tekst niet mogen staan. */
const WOORDEN = /afrond|goedkeur|akkoord|verlaat|verlaten|\bstop|verwijder|weggooi|weghalen|intrek|bevestig|\bstraf|belofte|^ja\b|^nee\b|blokkeer|uitloggen|inloggen|account/i;

/** Een symbool alleen mag hier wél, met de reden. */
const MAG: Record<string, string> = {
  'chatfoto.weghalen': 'haalt een bijlage uit het voorbeeld voordat er iets verstuurd is (QS8-912)',
  'chatdoc.weghalen': 'idem',
  'bewijsfoto.weghalen': 'idem, bij het bewijs van een weekdoel',
  'groepen.beoordelen': 'heet sinds QS8-1067 (K66) "Bevestigen", maar opent alleen de wachtrij: de knop zelf bevestigt niets',
};

interface Knop {
  readonly sleutels: readonly string[];
  readonly tag: string;
}

/** Een openingstag tot zijn eigen `>`, met accolades en strings geteld: `disabled={n > 0}` sluit de tag niet. */
function openingstag(bron: string, vanaf: number): string {
  let diep = 0;
  let quote: string | null = null;
  for (let i = vanaf; i < bron.length; i += 1) {
    const c = bron[i]!;
    if (quote !== null) quote = c === quote ? null : quote;
    else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') diep += 1;
    else if (c === '}') diep -= 1;
    else if (c === '>' && diep === 0) return bron.slice(vanaf, i + 1);
  }
  return bron.slice(vanaf);
}

const sleutelsIn = (s: string): string[] => [...s.matchAll(/\bt(?:Aantal)?\('([\w.]+)'/g)].map((m) => m[1]!);

/** De teksten achter een sleutel. `tAantal` noemt de stam, de catalogus draagt `_een` en `_meer` (QS8-985). */
const tekstenVan = (s: string): string[] => {
  const teksten = nl as Record<string, string>;
  return [s, `${s}_een`, `${s}_meer`].flatMap((k) => (teksten[k] === undefined ? [] : [teksten[k]]));
};

/** Elke knop die alleen een symbool toont, met de sleutels die zijn naam vormen. */
export function kaleSymboolknoppen(bron: string): Knop[] {
  const uit: Knop[] = [];
  for (const m of bron.matchAll(/<(Button|Pictogramknop)\b/g)) {
    const tag = openingstag(bron, m.index);
    const label = /accessibilityLabel=\{([\s\S]*?)\}\s*(?=[\w/>{])/.exec(tag)?.[1] ?? '';
    if (m[1] === 'Pictogramknop') {
      if (!/\btekst[=:]/.test(tag)) uit.push({ sleutels: sleutelsIn(label), tag });
      continue;
    }
    // Een hoofdknop toont zijn tekst altijd (QS8-1064, K54 A): alleen een letterlijke `variant="primair"` telt, want
    // een variant die wisselt kan ook een gewone knop zijn.
    if (!/\bsymbool=/.test(tag) || /\bmetTekst\b/.test(tag) || /\bvariant="primair"/.test(tag)) continue;
    const na = m.index + tag.length;
    uit.push({ sleutels: [...sleutelsIn(label), ...sleutelsIn(bron.slice(na, bron.indexOf('</Button>', na)))], tag });
  }
  return uit;
}

export function fouteKnoppen(bron: string): string[] {
  return kaleSymboolknoppen(bron).flatMap((k) =>
    k.sleutels.filter((s) => HOUDT_TEKST.has(s) || (tekstenVan(s).some((t) => WOORDEN.test(t)) && MAG[s] === undefined)),
  );
}

function schermen(map: string): string[] {
  return readdirSync(map, { withFileTypes: true }).flatMap((e) => {
    const pad = join(map, e.name);
    if (e.isDirectory()) return schermen(pad);
    return pad.endsWith('.tsx') && !pad.endsWith('.test.tsx') ? [pad] : [];
  });
}
const BRONNEN = [...schermen('app'), ...schermen('src')].map((pad) => ({ pad, bron: zonderCommentaar(readFileSync(pad, 'utf8')) }));

describe('welke knoppen hun woorden houden (QS8-1000)', () => {
  it('geen knop met alleen een symbool heeft een naam die met woorden gezegd moet worden', () => {
    const fout = BRONNEN.flatMap(({ pad, bron }) => fouteKnoppen(bron).map((s) => `${pad}: ${s}`));
    expect(fout).toEqual([]);
  });

  it('leest de schermen echt: er zijn veel symboolknoppen en elke sleutel op de lijst bestaat', () => {
    expect(BRONNEN.flatMap(({ bron }) => kaleSymboolknoppen(bron)).length).toBeGreaterThan(120);
    for (const s of [...HOUDT_TEKST, ...Object.keys(MAG)]) expect(tekstenVan(s), s).not.toEqual([]);
  });

  it('rond een straf of belofte staat geen enkele knop met alleen een symbool', () => {
    const rond = BRONNEN.filter(({ pad }) => /schermen\/(belofte|straf)\//.test(pad));
    expect(rond.length).toBeGreaterThan(4);
    for (const { pad, bron } of rond) expect(kaleSymboolknoppen(bron), pad).toEqual([]);
  });

  it('BEVESTIGING: beide knoppen van de gedeelde bevestigingsvraag zijn woorden', () => {
    const { bron } = BRONNEN.find(({ pad }) => pad.endsWith('ui/Bevestiging.tsx'))!;
    expect(bron.match(/<Button\b/g)).toHaveLength(2);
    expect(kaleSymboolknoppen(bron)).toEqual([]);
  });
});

describe('verwijderen en delen dragen een symbool én een woord (keuze 9 en 11)', () => {
  const tags = BRONNEN.flatMap(({ pad, bron }) => [...bron.matchAll(/<(?:Button|Pictogramknop)\b/g)].map((m) => ({ pad, tag: openingstag(bron, m.index) })));

  it('de prullenbak is altijd rood omlijnd en heeft altijd een woord ernaast', () => {
    const bak = tags.filter(({ tag }) => tag.includes('trash-can-outline'));
    expect(bak.length).toBeGreaterThanOrEqual(8);
    for (const { pad, tag } of bak) {
      expect(tag, pad).toMatch(/\bmetTekst\b|\btekst=/);
      expect(tag, pad).toContain('variant="gevaar"');
    }
  });

  it('het deelsymbool heeft altijd de tekst ernaast', () => {
    const deel = tags.filter(({ tag }) => tag.includes('share-variant-outline'));
    expect(deel.length).toBeGreaterThanOrEqual(8);
    for (const { pad, tag } of deel) expect(tag, pad).toMatch(/\bmetTekst\b|\btekst=/);
  });
});

describe('de zoeker zelf (ijking)', () => {
  it.each([
    ['een knop met een symbool', `<Button symbool="check" onPress={x}>{t('beoordeling.goedkeuren')}</Button>`],
    ['achter een vergelijking', `<Button symbool="check" disabled={n > 0} onPress={() => y()}>{t('beoordeling.goedkeuren')}</Button>`],
    ['in één tak van een keuze', `<Button symbool={a ? 'send' : undefined} onPress={x}>{a ? t('lijst.toevoegen') : t('beoordeling.goedkeuren')}</Button>`],
    ['via het label', `<Pictogramknop glyph="check" accessibilityLabel={t('beoordeling.goedkeuren')} onPress={x} />`],
    ['met een telzin', `<Button symbool="check" onPress={x}>{tAantal('coach.alle_overnemen', n)}</Button>`],
    ['alleen op zijn woord', `<Button symbool="close" onPress={x}>{t('bevestiging.weekdoel_verwijderen.knop')}</Button>`],
  ])('vindt %s', (_, bron) => {
    expect(fouteKnoppen(bron)).toHaveLength(1);
  });

  it.each([
    ['een knop met woorden', `<Button onPress={x}>{t('beoordeling.goedkeuren')}</Button>`],
    ['een prullenbak met het woord', `<Button symbool="trash-can-outline" metTekst variant="gevaar" onPress={x}>{t('vandaag.weggooien')}</Button>`],
    ['opslaan als symbool', `<Button symbool="content-save-outline" onPress={x}>{t('beheer.opslaan')}</Button>`],
    ['een symbool met tekst ernaast', `<Pictogramknop glyph="chevron-up" tekst={t('commitmentspoor.verberg')} accessibilityLabel={t('commitmentspoor.verberg')} onPress={x} />`],
  ])('laat %s met rust', (_, bron) => {
    expect(fouteKnoppen(bron)).toEqual([]);
  });
});
