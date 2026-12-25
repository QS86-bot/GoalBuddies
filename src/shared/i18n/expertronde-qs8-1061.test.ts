import { describe, expect, it } from 'vitest';

import { en } from './en';
import { nl, type Sleutel } from './nl';

/**
 * De tekstpunten van QS8-1061 (expertronde, evidente fouten zonder keuze), elk tegen de catalogus.
 *
 * ⚠️ Gevraagd is per punt de tekst uit het issue, en die staat hier letterlijk. Een herformulering is daarmee een rode
 *    test en geen stille afwijking: wie hem wil veranderen, verandert het issue eerst.
 */
const waarde = (cat: Record<Sleutel, string>, k: Sleutel) => cat[k];

describe('QS8-1061: de catalogus', () => {
  it('1: een enkelvoud voor het vangnet, naast dat van de reeks', () => {
    expect(nl['tellers.vangnet_uitleg_een']).toBe('weekpas, over al je doelen');
    expect(en['tellers.vangnet_uitleg_een']).toBe('week pass, across all your goals');
    expect(nl['tellers.vangnet_uitleg']).toMatch(/^weekpassen/);
  });

  it('4: de emoji-uitleg belooft niets meer dat "later komt"', () => {
    expect(nl['uiterlijk.emoji_uitleg']).toBe(
      'Geldt alleen voor de emoji op je prestatiekaarten. Emoji die je zelf typt, blijven altijd staan.',
    );
    expect(en['uiterlijk.emoji_uitleg']).toBe(
      'Only affects the emoji on your achievement cards. Emoji you type yourself always stay.',
    );
  });

  it('6: geen "prive" zonder accent in een Nederlandse tekst', () => {
    const fout = (Object.keys(nl) as Sleutel[]).filter((k) => /\bprive\b/i.test(waarde(nl, k)));
    expect(fout).toEqual([]);
    expect(nl['lijst.prive_uitleg']).toMatch(/privé/);
    expect(nl['lijst.deel_uitleg']).toMatch(/privé/);
  });

  it('7: geen "join" en het tabblad heet zoals het tabblad', () => {
    expect(nl['prestaties.deel_geen_groep_uitleg']).toBe(
      'Maak eerst een groep of word lid van een groep via het tabblad Groep. Daarna kun je hier delen.',
    );
    expect(en['prestaties.deel_geen_groep_uitleg']).toBe('Create or join a group in the Group tab first. Then you can share here.');
    expect(nl['prestaties.deel_geen_groep_uitleg']).toContain(`tabblad ${nl['tab.groep']}.`);
    expect(en['prestaties.deel_geen_groep_uitleg']).toContain(`${en['tab.groep']} tab`);
  });

  it('8: een eigen tekst voor een vastgelopen coach, en een zin per weigering', () => {
    expect(nl['aifout.vastgelopen']).toBe('De coach kwam er even niet uit. Probeer het opnieuw, of vul je doel zelf in.');
    expect(en['aifout.vastgelopen']).toBe('The coach got stuck for a moment. Try again, or fill in your goal yourself.');
    for (const k of ['aifout.zonder_toestemming', 'aifout.toestemming_nodig', 'aifout.antwoord_onleesbaar', 'aifout.onbekende_soort'] as const) {
      expect(en[k]).not.toBe(nl[k]);
      expect(en[k]).toMatch(/Nothing was sent to the AI/);
    }
  });

  it('9: de twee nieuwe redenen onder "Maak mijn plan"', () => {
    expect(nl['plan.ontbreekt_datum']).toBe('Kies nog een datum.');
    expect(en['plan.ontbreekt_datum']).toBe('Pick a date first.');
    expect(nl['plan.ontbreekt_zin']).toBe('Schrijf minstens drie tekens.');
    expect(en['plan.ontbreekt_zin']).toBe('Write at least three characters.');
  });

  it('11: op /beoordelen bladert de knop, hij laadt niet bij', () => {
    expect(nl['beoordelen.meer_laden']).toBe('Volgende');
    expect(en['beoordelen.meer_laden']).toBe('Next');
  });

  it('15: de coulancetekst gaat niet uit van maandag tot zondag', () => {
    // QS8-1069 nam de hele tekst van E3 C03 over, met de tweede zin erbij; de letterlijke toets staat daar.
    expect(nl['vandaag.coulance_tekst']).toMatch(
      /^Je nieuwe week is begonnen, maar je kunt de week van \{datum\} nog twaalf uur lang afsluiten\./,
    );
    expect(en['vandaag.coulance_tekst']).toMatch(/^Your new week has started, but .*the week of \{datum\}/);
    for (const zin of [nl['vandaag.coulance_tekst'], en['vandaag.coulance_tekst']]) {
      expect(zin).not.toMatch(/maandag|zondag|monday|sunday/i);
    }
  });

  it('16: tot de deadline ziet ook je getuige niets', () => {
    expect(en['straf.tot_dan']).toContain('not even your witness');
    expect(en['straf.tot_dan']).not.toContain('your group');
  });

  it('17: de knop noemt de Daily Moves bij hun productnaam', () => {
    expect(en['weekafsluiting.v1.uit_dagzetten']).toBe('Copy from my Daily Moves');
    expect(en['dagzet.titel']).toContain('Daily Move');
  });

  it('18: fitness heet in het Engels Fitness', () => {
    expect(en['categorie.fitness']).toBe('Fitness');
  });

  it('19: weekly promise, zoals overal elders', () => {
    expect(en['weekpas.achteraf_weekbelofte']).toMatch(/^A weekly promise of yours/);
    const fout = (Object.keys(en) as Sleutel[]).filter((k) => /\bweek promise/i.test(waarde(en, k)));
    expect(fout).toEqual([]);
  });

  it('20: de drie naar-knoppen beginnen met "Go to"', () => {
    expect(en['groepdetail.naar_groepen']).toBe('Go to my groups');
    expect(en['straf.naar_groepen']).toBe('Go to your groups');
    expect(en['uitnodiging.naar_groep']).toBe('Go to the group');
  });

  it('21: geen generiek "hij" in de uitleg bij de getuige en bij de vraag aan je buddy', () => {
    for (const k of ['straf.persoon_uitleg', 'beoordeling.vraag_nodig'] as const) {
      expect(nl[k]).not.toMatch(/\bhij\b|\bhem\b|\bzijn\b/i);
    }
  });
  it('27: de voorbeeldtekst bij de identiteit past in het veld en wordt niet afgekapt', () => {
    expect(nl['nieuwdoel.identiteit_voorbeeld']).toBe('Iemand die schrijft');
    expect(en['nieuwdoel.identiteit_voorbeeld']).toBe('Someone who writes');
  });
  it('aanvulling: geen "daily notes" meer in het Engels, ook niet in de uitleg onder de knop', () => {
    expect(en['weekafsluiting.v1.uit_dagzetten_uitleg']).toMatch(/^Your Daily Moves for this week/);
    const fout = (Object.keys(en) as Sleutel[]).filter((k) => /\bdaily notes?\b/i.test(waarde(en, k)));
    expect(fout).toEqual([]);
  });
});
