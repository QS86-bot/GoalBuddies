/**
 * De belofte van QS8-917: **het beheerscherm van een groep is gesplitst zonder dat er een kaart of een bevestiging
 * verdween.** `app/groep/beheer/[id].tsx` was één functie van 511 regels; de kaarten staan nu in
 * `src/schermen/groepbeheer/`. Een verhuizing laat de tests meeverhuizen terwijl wat het bestand beloofde nergens meer
 * staat (CLAUDE.md, regel 18), dus dit toetst de naden: dat het scherm alle kaarten rendert, in deze volgorde, en dat
 * elke handeling die ánderen raakt nog steeds achter een `Bevestiging` zit.
 *
 * IJKING — met de hand, 14-12-2026:
 *   A  `<StatusKaart ctx={ctx} />` uit het scherm halen -> 'rendert alle kaarten in deze volgorde' rood
 *   B  `<Bevestiging` uit `ZichtbaarheidKaart.tsx` halen -> 'zit achter een Bevestiging' rood voor die kaart
 *   D  in `opslaan.ts` `await slaOpMetBevestiging(...)` vervangen door `await bewaar()` -> 'slaOp loopt altijd door die beslissing' rood
 *   E  `key={g.id}` uit het scherm halen -> 'per groep opnieuw opgebouwd' rood
 *   C  `hulpNormaal` van `beheer.archief_uitleg` halen -> `geen-eigen-inspringing.test.ts` rood (de bevestigtekst blijft Body)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { slaOpMetBevestiging } from '../../src/schermen/groepbeheer/bevestigen';

const lees = (pad: string) => zonderCommentaar(readFileSync(join(__dirname, '../..', pad), 'utf8'));
const scherm = lees('app/groep/beheer/[id].tsx');

describe('het beheerscherm van een groep', () => {
  it('rendert alle kaarten in deze volgorde', () => {
    const volgorde = [
      '<BeheerFormulier',
      '<ZichtbaarheidKaart',
      '<KlassementSchakelaar',
      '<OntdekKaart',
      '<VerzoekenKaart',
      '<LinkKaart',
      '<StatusKaart',
    ].map((kaart) => scherm.indexOf(kaart));
    expect(volgorde.every((i) => i > -1)).toBe(true);
    expect([...volgorde].sort((a, b) => a - b)).toEqual(volgorde);
  });

  it('toont een gewoon lid geen formulier', () => {
    expect(scherm).toMatch(/!geladen\.beheerder\s*\?/);
  });
});

describe('elke handeling die anderen raakt zit achter een Bevestiging', () => {
  it.each([
    ['src/schermen/groepbeheer/BeheerFormulier.tsx', 'huddledagVerzetten'],
    ['src/schermen/groepbeheer/ZichtbaarheidKaart.tsx', 'groepOpenzetten'],
    ['src/schermen/groepbeheer/ZichtbaarheidKaart.tsx', 'groepBeschermen'],
    ['src/schermen/groepbeheer/StatusKaart.tsx', 'groepArchiveren'],
    ['src/schermen/groepbeheer/StatusKaart.tsx', 'groepHeropenen'],
  ])('%s: %s', (bestand, sleutel) => {
    const bron = lees(bestand);
    const i = bron.indexOf(`bevestigingen().${sleutel}`);
    expect(i, sleutel).toBeGreaterThan(-1);
    expect(bron.lastIndexOf('<Bevestiging', i), sleutel).toBeGreaterThan(-1);
  });

  it('de server-aanroep krijgt `true` voor de bevestiging, en alleen in een handeling die erachter hangt', () => {
    expect(lees('src/schermen/groepbeheer/ZichtbaarheidKaart.tsx')).toMatch(/zetGroepszichtbaarheid\(groep\.id, naar, true\)/);
    expect(lees('src/schermen/groepbeheer/StatusKaart.tsx')).toMatch(/archiveerGroep\(ctx\.groep\.id, true\)/);
    expect(lees('src/schermen/groepbeheer/StatusKaart.tsx')).toMatch(/heropenGroep\(ctx\.groep\.id, true\)/);
    expect(lees('src/schermen/groepbeheer/opslaan.ts')).toMatch(/zetHuddledag\(groep, w\.huddledag, true\)/);
  });

  // Gedrag en niet tekst: de bevestiging is de rem, en hij moet vóór elke aanroep naar de server staan.
  it('een verschoven huddledag vraagt eerst om een bevestiging en bewaart nog niets', async () => {
    const aanroepen: string[] = [];
    await slaOpMetBevestiging(true, () => aanroepen.push('vraag'), async () => void aanroepen.push('bewaar'));
    expect(aanroepen).toEqual(['vraag']);
  });

  it('zonder verschoven huddledag wordt er meteen bewaard, zonder bevestiging', async () => {
    const aanroepen: string[] = [];
    await slaOpMetBevestiging(false, () => aanroepen.push('vraag'), async () => void aanroepen.push('bewaar'));
    expect(aanroepen).toEqual(['bewaar']);
  });

  it('`slaOp` loopt altijd door die beslissing en bewaart niet rechtstreeks', () => {
    const bron = lees('src/schermen/groepbeheer/opslaan.ts');
    const slaOp = bron.slice(bron.indexOf('async function slaOp()'));
    expect(slaOp.slice(0, slaOp.indexOf('return {'))).toMatch(/slaOpMetBevestiging\(dagVerzet, \(\) => setHuddleVraag\(true\), bewaar\)/);
    expect(slaOp.slice(0, slaOp.indexOf('return {'))).not.toMatch(/await bewaar\(\)/);
  });

  it('de formulierkaart wordt per groep opnieuw opgebouwd, zodat er nooit waarden van een andere groep in staan', () => {
    expect(scherm).toMatch(/<BeheerInhoud key=\{g\.id\}/);
  });

  it('archiveren en heropenen staan nooit allebei op het scherm', () => {
    expect(lees('src/schermen/groepbeheer/StatusKaart.tsx')).toMatch(
      /status === 'archived' \? <HeropenKaart ctx=\{ctx\} \/> : <ArchiefKaart ctx=\{ctx\} \/>/,
    );
  });
});
