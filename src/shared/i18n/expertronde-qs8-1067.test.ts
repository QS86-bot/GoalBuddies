import { describe, expect, it } from 'vitest';

import { en } from './en';
import { nl, type Sleutel } from './nl';

/**
 * De woorden en de toon van QS8-1067 (expertronde T6), elk tegen de catalogus en de sleutel (regel 18, vraag 4).
 *
 * ⚠️ De teksten zijn besluiten van Quinten (24-12-2026, K24 tot en met K68). Een herformulering is daarmee een
 *    rode test en geen stille afwijking: wie hem wil veranderen, verandert eerst het besluit.
 *
 * ⚠️ De sleutelnamen veranderen níet mee (`straf.*`, `goedkeuring.*`, `beoordeling.*`): bestaande systeemberichten
 *    worden bij het tonen uit de catalogus gelezen, dus alleen de weergave verandert, nooit het bewaarde bericht.
 */
const alle = Object.keys(nl) as Sleutel[];
const metNl = (re: RegExp, behalve: readonly Sleutel[] = []) => alle.filter((k) => !behalve.includes(k) && re.test(nl[k]));

describe('QS8-1067: de catalogus', () => {
  it('K24: plafond gehaald zonder buddy wijst naar een groep, met één knop', () => {
    expect(nl['weekdoel.niemand_kan_goedkeuren']).toBe('{wat}. Deel het met een groep, dan kan een buddy het bevestigen.');
    expect(en['weekdoel.niemand_kan_goedkeuren']).toBe('{wat}. Share it with a group so a buddy can confirm it.');
    expect(nl['weekdoel.delen_met_groep']).toBe('Delen met een groep');
    expect(en['weekdoel.delen_met_groep']).toBe('Share with a group');
  });

  it('K25: de getuigenkaart noemt de afspraak en vraagt om een vriendelijke herinnering', () => {
    expect(nl['getuigenis.van']).toBe('{naam} heeft een afspraak met jou als getuige: {tekst}');
    expect(en['getuigenis.van']).toBe('{naam} has an agreement with you as witness: {tekst}');
    expect(nl['getuigenis.herinner']).toBe('Herinner {naam} er vriendelijk aan.');
    expect(en['getuigenis.herinner']).toBe('Give {naam} a friendly reminder.');
  });

  it('K33: samen een doel', () => {
    expect(nl['samen.leeg_tekst']).toBe(
      'Maak er een aan en stuur de link naar één of twee mensen die je vertrouwt. Met een buddy haal je je doel vaker.',
    );
    expect(en['samen.leeg_tekst']).toBe(
      'Create one and send the link to one or two people you trust. With a buddy, you reach your goal more often.',
    );
  });

  it('K43: wat gemeld is heet "Gemeld", niet een tweede "Meldingen"', () => {
    expect(nl['meldingen.titel']).toBe('Gemeld');
    expect(en['meldingen.titel']).toBe('Reports');
    expect(nl['meldingen.leeg_titel']).toBe('Niets gemeld');
    expect(nl['meldingen.titel']).not.toBe(nl['instellingen.meldingen_titel']);
    expect(en['tab.melding_wacht']).toBe('a notification is waiting');
  });

  it('K47: dichtheid is verborgen en geen tekst belooft nog iets dat "later" komt', () => {
    expect(alle.filter((k) => k.startsWith('uiterlijk.dichtheid'))).toEqual([]);
    expect(nl['instellingen.uiterlijk_uitleg']).toBe('Stijl, kleur, weergave en emoji.');
    expect(en['instellingen.uiterlijk_uitleg']).toBe('Style, colour, mode and emoji.');
    // ⚠️ De toestemmingstekst (tekstversie 1) houdt "stap voor stap": QS8-929 is nog niet gebouwd, dus die zin is
    //    vandaag waar, en een andere tekst onder dezelfde versie is een tweede belofte onder één nummer.
    expect(nl['toestemming.lijst_inleiding']).toContain('stap voor stap');
    expect(alle).not.toContain('meldingsrust.nog_niet');
    expect(metNl(/komt later/i)).toEqual([]);
  });

  it('K63: het Engels zegt "agreement" en "Done"', () => {
    expect(en['commitment.penalty.resolved.uitleg']).toBe('You kept this agreement.');
    expect(en['commitment.penalty.resolved.titel']).toBe('Done');
    expect(alle.filter((k) => /\bSettled\b/.test(en[k]))).toEqual([]);
  });

  it('K64: afspraak en getuige; "straf" alleen in de kop, "verschuldigd" is "nu aan de beurt"', () => {
    expect(nl['straf.kop']).toBe('Straf');
    expect(metNl(/\bstraf(fen)?\b/i, ['straf.kop'])).toEqual([]);
    // V1 en V2 (besluit Quinten 24-12-2026): de kop is in het Engels "Agreement"; de weekbelofte houdt haar naam, en
    // alleen de losse woorden straf, inzet en gevolg werden "afspraak".
    expect(en['straf.kop']).toBe('Agreement');
    expect(metNl(/\b(inzet|gevolg)\b/i)).toEqual([]);
    expect(nl['belofte.titel']).toBe('Weekbelofte');
    expect(en['belofte.titel']).toBe('Weekly promise');
    expect(metNl(/verschuldigd/i)).toEqual([]);
    expect(nl['commitment.penalty.due.titel']).toBe('Nu aan de beurt');
    expect(en['commitment.penalty.due.titel']).toBe('Up now');
    expect(nl['straf.wie_getuige']).toBe('Wie is je getuige?');
    expect(en['straf.wie_getuige']).toBe('Who is your witness?');
    expect(nl['systeembericht.commitment_due']).toBe('De afspraak die {naam} zelf heeft vastgelegd, is nu aan de beurt.');
  });

  it('K65: de bevestigingsvraag bij het vastleggen', () => {
    expect(nl['straf.zeker']).toBe('Leg je deze afspraak vast?');
    expect(en['straf.zeker']).toBe('Set this agreement?');
    expect(nl['straf.ja_vastleggen']).toBe('Ja, afspraak vastleggen');
    expect(en['straf.ja_vastleggen']).toBe('Yes, set agreement');
  });

  it('K66: bevestigen, en het tabblad heet "Bevestigen"', () => {
    expect(nl['beoordeling.titel']).toBe('Bevestigen');
    expect(nl['groepen.beoordelen']).toBe('Bevestigen');
    expect(en['groepen.beoordelen']).toBe('Confirm');
    // Moderatie ("zonder dat iemand zich beoordeeld voelt") en "een vraag, geen oordeel" gaan niet over een week.
    expect(metNl(/goedkeur|goedgekeurd|keurt .*goed/i)).toEqual([]);
    expect(nl['koppel.uitleg_beschermd']).toContain('je ingediende en bevestigde weken');
    // Zelf bevestigen bestaat niet: een week zonder buddy-bevestiging "telt meteen" (review QS8-1067, M1).
    expect(nl['goedkeuring.zelf_bevestigd']).toBe('{wat}: telt meteen');
    expect(alle.filter((k) => /\bzelf bevestigd|confirmed by yourself/i.test(nl[k] + en[k]))).toEqual([]);
  });

  it('K67: minimum en stretch in het Engels, Daily Move zonder "The"', () => {
    expect(en['weekdoel.plafond_gehaald']).toBe('Stretch reached');
    expect(alle.filter((k) => /\bThe Daily Move\b(?!s)/.test(en[k]))).toEqual([]);
  });

  it('K68: een bovenkop staat in gewone zinsvorm in de catalogus', () => {
    expect(nl['onboarding.stap_van']).toBe('Stap {nu} van {totaal}');
    expect(en['onboarding.stap_van']).toBe('Step {nu} of {totaal}');
    expect(nl['vandaag.eyebrow_deze']).toBe('Deze week');
    expect(nl['groepdetail.eyebrow']).toBe('Huddledag {dag}');
  });
});
