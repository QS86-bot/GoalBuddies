import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from './uitkomsttypen';

/**
 * Een datumkolom gaat nooit kaal een tekst in — QS8-1061, punt 2 en 3.
 *
 * ⚠️ De belofte: wat een gebruiker leest, is een datum in zijn eigen taal (`toonDatum()` en verwanten uit
 *    `src/shared/time`, met `opmaaktaal()`), en geen `2027-01-31`. Het uitstelverzoek op /groep/[id] gaf
 *    `verzoek.old_date` kaal aan `t()`; de Dagzet toonde `zet.local_date` (op `main` al hersteld in QS8-1011).
 *
 * ⚠️ Twee vormen, omdat het allebei gebeurd is: een `*_date` als waarde van een `t()`-parameter, en een `*_date` als
 *    kind van een JSX-element. Een `*_date` die door een functie gaat (`toonDatum(x.old_date, …)`) is geen treffer;
 *    een `*_date` als argument van een AI-aanvraag ook niet, want die staat niet in een `t()`-aanroep.
 */
export function ruweDatums(bron: string): string[] {
  const schoon = zonderCommentaar(bron);
  const treffers: string[] = [];
  // Een parameter in een `t('…', { … })`: `sleutel: iets.iets_date` zonder haakje ervoor.
  for (const aanroep of schoon.matchAll(/\bt\(\s*'[^']+'\s*,\s*\{([^}]*)\}/g)) {
    // Alleen als de kolom de hele waarde is: gevolgd door een komma of het einde van het object.
    for (const p of aanroep[1]!.matchAll(/\b\w+\s*:\s*([\w.?!]*\b\w*_date)(?=\s*(?:,|$))/g)) treffers.push(p[1]!);
  }
  // Een kind in JSX: `>{iets.iets_date}<` of `{iets.iets_date}` als enige inhoud.
  for (const kind of schoon.matchAll(/\{\s*([\w.?!]+\.\w*_date)\s*\}/g)) treffers.push(kind[1]!);
  return treffers;
}

const ROOT = join(__dirname, '..', '..');
function bestanden(map: string): string[] {
  return readdirSync(map).flatMap((naam) => {
    const pad = join(map, naam);
    if (statSync(pad).isDirectory()) return bestanden(pad);
    return /\.tsx$/.test(naam) && !/\.test\.tsx$/.test(naam) ? [pad] : [];
  });
}

describe('ruweDatums: wat hij vindt', () => {
  it.each([
    ["t('deadlineverzoek.van_naar', { oud: verzoek.old_date, nieuw: verzoek.new_date })", ['verzoek.old_date', 'verzoek.new_date']],
    ["t('x', {\n  datum: zet.local_date,\n})", ['zet.local_date']],
    ['<Caption>{zet.local_date}</Caption>', ['zet.local_date']],
    ["t('x', { datum: lid?.goal_target_date })", ['lid?.goal_target_date']],
  ])('%s', (bron, verwacht) => {
    expect(ruweDatums(bron)).toEqual(verwacht);
  });
});

describe('ruweDatums: wat hij met rust laat', () => {
  it.each([
    "t('deadlineverzoek.van_naar', { oud: toonDatum(verzoek.old_date, opmaaktaal()) })",
    '<Caption>{toonDatum(zet.local_date, opmaaktaal())}</Caption>',
    'vraagMijlpalen(doel.id, { doel: doel.title, streefdatum: doel.target_date })',
    "t('x', { datum: m.target_date === null ? '' : toonDatum(m.target_date, opmaaktaal()) })",
    "// t('x', { datum: zet.local_date })",
    "t('x', { aantal: rij.dagen })",
  ])('%s', (bron) => {
    expect(ruweDatums(bron)).toEqual([]);
  });
});

/**
 * Wat er nog kaal staat, met de reden waarom het hier niet gerepareerd is.
 *
 * ⚠️ Smal bedoeld. Dit register mag alleen krimpen: een rij die niet meer gevonden wordt, maakt de test ook rood.
 */
const NOG_KAAL: Readonly<Record<string, string>> = {
  'app/doel/[id].tsx: verzoek.old_date':
    'Je eigen uitstelverzoek op het doelscherm. Zelfde fout als punt 3, maar niet op de lijst van QS8-1061; daar gemeld.',
  'app/doel/[id].tsx: verzoek.new_date': 'Idem.',
};

describe('de schermen tonen geen kale datumkolom', () => {
  it('app/ en src/ zijn schoon, op het register na', () => {
    const gevonden = [...bestanden(join(ROOT, 'app')), ...bestanden(join(ROOT, 'src'))].flatMap((pad) =>
      ruweDatums(readFileSync(pad, 'utf8')).map((d) => `${relative(ROOT, pad)}: ${d}`),
    );
    expect(gevonden.filter((g) => !(g in NOG_KAAL))).toEqual([]);
    expect(Object.keys(NOG_KAAL).filter((k) => !gevonden.includes(k))).toEqual([]);
  });
});
