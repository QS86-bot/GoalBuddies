import { describe, expect, it } from 'vitest';

import { en } from './en';
import { nl, type Sleutel } from './nl';

/**
 * De tekstpunten van QS8-1069 (expertronde T8, de evidente punten zonder keuze), elk tegen de catalogus.
 *
 * ⚠️ Waar het issue de tekst geeft, staat die hier letterlijk. Een herformulering is daarmee een rode test en geen
 *    stille afwijking. Waar het issue alleen de fout noemt, toetst de test dat de fout weg is (geen "Quinten", geen
 *    "cycli", geen "minus point"), zodat een betere zin later niet rood wordt om een woord dat er niet toe doet.
 */
const sleutels = (cat: Record<Sleutel, string>) => Object.keys(cat) as Sleutel[];

describe('QS8-1069: de catalogus', () => {
  it('de plaatshouder in het naamveld is geen echte naam', () => {
    expect(nl['onboarding.naam_plaatshouder']).toBe('Bijvoorbeeld Sam');
    expect(en['onboarding.naam_plaatshouder']).toBe('For example, Sam');
  });

  it('wie hier nog nooit was, wordt niet "terug" verwelkomd', () => {
    expect(nl['aanmelden.titel_terug']).toBe('Welkom bij GoalBuddies');
    expect(en['aanmelden.titel_terug']).toBe('Welcome to GoalBuddies');
  });

  it('een verstuurde por heet verstuurd', () => {
    expect(nl['porren.klaar']).toBe('Verstuurd.');
    expect(en['porren.klaar']).toBe('Sent.');
  });

  it('de lege weekafsluiting spreekt zichzelf niet tegen', () => {
    // De oude zin vroeg om minstens één vraag en zei in de zin erna dat alle drie overslaan ook mocht.
    for (const cat of [nl, en]) expect(cat['weekafsluiting.leeg']).not.toMatch(/overslaan mag ook|Skipping all three is fine/);
    expect(nl['weekafsluiting.leeg']).toMatch(/^Vul minstens één vraag in om iets op te slaan\./);
    expect(en['weekafsluiting.leeg']).toMatch(/^Fill in at least one question to save something\./);
  });

  it('geen "cycli" of "cycles" in een tekst voor de gebruiker: het zijn weken', () => {
    expect(sleutels(nl).filter((k) => /cycli|cyclus/i.test(nl[k]))).toEqual([]);
    expect(sleutels(en).filter((k) => /\bcycles?\b/i.test(en[k]))).toEqual([]);
    expect(nl['badge.streak_4_uitleg']).toBe('Je hield vier weken achter elkaar vol.');
  });

  it('fitness heet in beide talen Fitness', () => {
    expect(nl['categorie.fitness']).toBe('Fitness');
    expect(en['categorie.fitness']).toBe('Fitness');
  });

  it('een weekdoel is "het", en een persoon geen "hij"', () => {
    expect(nl['vandaag.toevoegen_uitleg']).toBe('Je maakt een weekdoel aan op het doel waar het bij hoort.');
    expect(nl['vandaag.leeg_tekst']).toMatch(/Je maakt het aan op het doel waar het bij hoort\.$/);
    expect(nl['weekdoel.te_oud']).toMatch(/Je kunt het wel afsluiten/);
    for (const k of [
      'leden.leeg_tekst',
      'melden.blokkeer_stil',
      'bevestiging.lid_verwijderen.uitleg',
      'bevestiging.persoon_blokkeren.uitleg',
      'wachten.duurt_langer',
    ] as const) {
      expect(nl[k], k).not.toMatch(/\b(hij|Hij|hem|zijn doelen|Zijn doelen)\b/);
    }
  });

  it('Engels: de punten uit de lijst', () => {
    expect(en['vandaag.stand']).toBe('Your progress');
    expect(en['profiel.reeks_uitleg']).toContain(`“${en['vandaag.stand']}”`);
    expect(en['onboarding.naamloos']).toBe('No name yet');
    expect(en['aanmelden.werk_kop']).toBe('I\u2019m joining through work');
    expect(en['aanmelden.werk_knop']).toBe('Save code');
    expect(sleutels(en).filter((k) => /minus point/i.test(en[k]))).toEqual([]);
  });

  it('na de dubbele punt op /beoordelen staat de tekst van de buddy tussen aanhalingstekens', () => {
    // {gehaald} is de vloer- of plafondtekst die de buddy zelf schreef, meestal met een hoofdletter. Tussen
    // aanhalingstekens is die hoofdletter juist; zonder stond er een hoofdletter na de dubbele punt.
    expect(nl['beoordelen.week_afgerond_met']).toBe('Week afgerond: “{gehaald}”');
    expect(en['beoordelen.week_afgerond_met']).toBe('Week finished: “{gehaald}”');
  });
});
