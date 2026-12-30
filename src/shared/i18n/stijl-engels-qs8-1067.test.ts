import { describe, expect, it } from 'vitest';

import { en } from './en';
import { nl, type Sleutel } from './nl';

/**
 * De stijlregel voor het Engels — QS8-1067 (K67 A), uitgeschreven in `docs/stijl/engels.md`.
 *
 * ⚠️ Deze toets leest de héle catalogus en geen schermbestand (regel 18, vraag 4): een zin die verhuist, blijft
 *    onder de regel. Elke uitzondering staat hieronder met zijn sleutel en zijn reden; een patroon of voorvoegsel
 *    is geen uitzondering, want dan glijdt de volgende sleutel er stil onder.
 */
const sleutels = Object.keys(en) as Sleutel[];
const zonder = (patroon: RegExp, uitzonderingen: readonly Sleutel[] = []) =>
  sleutels.filter((k) => !uitzonderingen.includes(k) && patroon.test(en[k]));

describe('QS8-1067: de stijlregel voor het Engels', () => {
  it('regel 1: samentrekkingen, geen "do not" of "cannot"', () => {
    expect(zonder(/\b(do|does|did|is|are|was|were|has|have|had|could|would|should|will|can) not\b|\bcannot\b/i)).toEqual([]);
  });

  it('regel 2: geen geldklank, behalve in de zinnen die juist zeggen dat er geen geld is', () => {
    const geenGeld: readonly Sleutel[] = [
      // Deze vier zeggen dat de app niets afrekent (domeinregel 5); `informeel.test.ts` eist "settles nothing" en "no money".
      'commitment.geen_afrekening',
      'straf.geen_geld',
      'straf.team.intrekken',
      'uitdaging.vaste_zin',
      // Een doelsjabloon over je eerste betalende klant: het geld is van de gebruiker, niet van de app.
      'sjablonen.eerste_klant.titel',
      'sjablonen.eerste_klant.omschrijving',
    ];
    expect(zonder(/\b(stakes?|paid|pay|pays|paying|settled?|settles|owe[sd]?|due|penalt(y|ies)|fee|money|euros?)\b/i, geenGeld)).toEqual([]);
  });

  it('regel 3: bevestigen is "confirm", nooit "approve", en "review" alleen bij het melden van een bericht', () => {
    expect(zonder(/\bapprov/i)).toEqual([]);
    const melden: readonly Sleutel[] = [
      'uitdaging.meld_uitleg',
      'uitdaging.meld_toelichting_hint',
      'zin_melden.uitleg',
      'zin_melden.toelichting_hint',
      'melden.wat_gebeurt_er',
      'meldingen.niet_van_jou',
      'meldingen.ingang_tekst',
      'meldingen.escalatie_afspraak',
      'meldingen.escalatie',
      // De weekmelding: een terugblik, geen keuring.
      'meldingsoort.cycle_summary',
    ];
    expect(zonder(/\breview/i, melden)).toEqual([]);
  });

  it('regel 4: de vaste woorden voor vloer, plafond, Dagzet, afspraak, bevestigen en weekafsluiting', () => {
    expect(zonder(/\b(floor|ceiling)s?\b/i)).toEqual([]);
    expect(zonder(/\bThe Daily Move\b(?!s)/)).toEqual([]);
    expect(zonder(/\bweek(ly)? reviews?\b/i)).toEqual([]);
    expect(en['weekdoel.plafond_gehaald']).toBe('Stretch reached');
    expect(en['commitment.penalty.resolved.uitleg']).toBe('You kept this agreement.');
    expect(en['beoordeling.titel']).toBe('Confirm');
  });

  it('regel 5: geen waarde die helemaal uit hoofdletters bestaat, in geen van beide talen', () => {
    const hoofdletters = (s: string) => {
      const zonderParameters = s.replace(/\{[^}]*\}/g, '');
      return /[A-ZÀ-Þ]{3,}/.test(zonderParameters) && zonderParameters === zonderParameters.toUpperCase();
    };
    // Een merknaam en een bestandssoort zijn geen bovenkop in hoofdletters.
    const namen: readonly Sleutel[] = ['chatdoc.soort_pdf'];
    const fout = (Object.keys(nl) as Sleutel[]).filter((k) => !namen.includes(k) && (hoofdletters(nl[k]) || hoofdletters(en[k])));
    expect(fout).toEqual([]);
  });
});
