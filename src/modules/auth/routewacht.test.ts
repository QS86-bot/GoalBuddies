import { describe, expect, it } from 'vitest';

import { bestemmingVoor, echteTak, NA_ONBOARDING_BEREIKBAAR, type Routestand } from './routewacht';

function stand(over: Partial<Routestand> = {}): Routestand {
  return {
    heeftSessie: true,
    sessieLaadt: false,
    profielLaadt: false,
    profielFout: null,
    isOnboarded: true,
    heeftNaam: true,
    wortel: '',
    tak: '',
    naAfronden: null,
    ...over,
  };
}

describe('de routewacht', () => {
  it('stuurt zonder sessie naar het welkomstscherm (QS8-1063)', () => {
    expect(bestemmingVoor(stand({ heeftSessie: false }))).toBe('/welkom');
    expect(bestemmingVoor(stand({ heeftSessie: false, wortel: '(tabs)' }))).toBe('/welkom');
    expect(bestemmingVoor(stand({ heeftSessie: false, wortel: '(tabs)', tak: 'doelen' }))).toBe('/welkom');
    expect(bestemmingVoor(stand({ heeftSessie: false, wortel: 'welkom' }))).toBeNull();
    expect(bestemmingVoor(stand({ heeftSessie: false, wortel: 'aanmelden' }))).toBeNull();
  });

  it('haalt een ingelogde gebruiker weg van het welkomstscherm (QS8-1063)', () => {
    expect(bestemmingVoor(stand({ wortel: 'welkom' }))).toBe('/');
    expect(bestemmingVoor(stand({ wortel: 'welkom', isOnboarded: false }))).toBe('/onboarding/uitleg');
  });

  it('wacht zolang de sessie of het profiel nog laadt', () => {
    expect(bestemmingVoor(stand({ sessieLaadt: true, isOnboarded: false }))).toBeNull();
    expect(bestemmingVoor(stand({ profielLaadt: true, isOnboarded: false }))).toBeNull();
  });

  it('laat de proeftool staan: zonder sessie, ingelogd en niet onboarded', () => {
    expect(bestemmingVoor(stand({ wortel: 'proefplan', heeftSessie: false }))).toBeNull();
    expect(bestemmingVoor(stand({ wortel: 'proefplan', isOnboarded: false }))).toBeNull();
    expect(bestemmingVoor(stand({ wortel: 'proefplan' }))).toBeNull();
  });

  it('laat een route ónder proefplan niet automatisch publiek zijn', () => {
    expect(bestemmingVoor(stand({ wortel: 'proefplan', tak: 'x', heeftSessie: false }))).toBe('/welkom');
  });

  it('stuurt een andere wortel zonder sessie nog steeds naar aanmelden', () => {
    expect(bestemmingVoor(stand({ wortel: 'proefplannen', heeftSessie: false }))).toBe('/welkom');
    expect(bestemmingVoor(stand({ wortel: 'doelen', heeftSessie: false }))).toBe('/welkom');
  });

  it('laat een uitnodigingslink altijd staan, ingelogd of niet', () => {
    expect(bestemmingVoor(stand({ wortel: 'uitnodiging', heeftSessie: false }))).toBeNull();
    expect(bestemmingVoor(stand({ wortel: 'uitnodiging', isOnboarded: false }))).toBeNull();
  });

  it('laat wachtwoord vergeten staan zonder sessie, en stuurt een ingelogde weg (QS8-1059)', () => {
    expect(bestemmingVoor(stand({ wortel: 'wachtwoord-vergeten', heeftSessie: false }))).toBeNull();
    expect(bestemmingVoor(stand({ wortel: 'wachtwoord-vergeten' }))).toBe('/');
  });

  it('laat het herstelscherm staan: met de sessie uit de link, ook niet onboarded, en zonder sessie (QS8-1059)', () => {
    expect(bestemmingVoor(stand({ wortel: 'wachtwoord-nieuw' }))).toBeNull();
    expect(bestemmingVoor(stand({ wortel: 'wachtwoord-nieuw', isOnboarded: false }))).toBeNull();
    expect(bestemmingVoor(stand({ wortel: 'wachtwoord-nieuw', heeftSessie: false }))).toBeNull();
  });

  it('stuurt een echt nieuwe gebruiker naar de onboarding', () => {
    expect(bestemmingVoor(stand({ isOnboarded: false }))).toBe('/onboarding/uitleg');
    expect(bestemmingVoor(stand({ isOnboarded: false, wortel: 'onboarding' }))).toBeNull();
  });

  it('haalt iemand die klaar is weg van aanmelden en onboarding', () => {
    expect(bestemmingVoor(stand({ wortel: 'aanmelden' }))).toBe('/');
    expect(bestemmingVoor(stand({ wortel: 'onboarding' }))).toBe('/');
    expect(bestemmingVoor(stand({ wortel: 'onboarding', tak: 'profiel' }))).toBe('/');
    expect(bestemmingVoor(stand())).toBeNull();
  });

  /**
   * ⚠️ **De uitzondering van QS8-266, en hij is met opzet smal.** De vragenlijst
   *    wordt ná het afronden geopend (kaart op Vandaag) en werd door de wacht
   *    weggestuurd: `wortel` is `onboarding`, `onboarded_at` staat, dus `'/'`.
   *
   * ⚠️ De tweede regel hieronder is de helft die de uitzondering smal houdt.
   *    Zonder die regel zou "laat de hele onboarding met rust zodra je klaar
   *    bent" ook groen zijn, en dat is een ándere belofte.
   */
  it('laat de vragenlijst staan zodra de onboarding afgerond is, en verder niets', () => {
    expect(bestemmingVoor(stand({ wortel: 'onboarding', tak: 'vragenlijst' }))).toBeNull();
    expect(bestemmingVoor(stand({ wortel: 'onboarding', tak: 'uitleg' }))).toBe('/');
  });

  /**
   * ⚠️ **QS8-793: na Klaar stuurt de wacht zelf**, en alleen binnen de onboarding.
   *    `naAfronden` mag nooit een route buiten de onboarding overnemen: wie vanaf
   *    het eerste doel wegtikt, hoort daar te blijven, ook als de waarde nog niet
   *    opgeruimd is. Waarheen: K04 (QS8-1063) vervangt de vragenlijst van A56.
   */
  it.each(['/doel/plan', '/doel/proefplan'] as const)(
    'stuurt een net afgerond profiel naar %s, en alleen binnen de onboarding',
    (na) => {
      const net = { naAfronden: na };
      expect(bestemmingVoor(stand({ ...net, wortel: 'onboarding', tak: 'profiel' }))).toBe(na);
      expect(bestemmingVoor(stand({ ...net, wortel: 'onboarding', tak: 'vragenlijst' }))).toBeNull();
      expect(bestemmingVoor(stand({ ...net, wortel: '(tabs)', tak: 'doelen' }))).toBeNull();
      expect(bestemmingVoor(stand({ ...net, wortel: 'aanmelden' }))).toBe('/');
      expect(bestemmingVoor(stand({ ...net, wortel: 'welkom' }))).toBe('/');
    },
  );

  it('stuurt zonder bestemming een afgerond profiel naar Vandaag, niet naar de vragenlijst', () => {
    expect(bestemmingVoor(stand({ wortel: 'onboarding', tak: 'profiel' }))).toBe('/');
  });

  it('laat de diepe links zonder sessie staan (QS8-1063)', () => {
    for (const wortel of ['proefplan', 'uitnodiging', 'wachtwoord-nieuw', 'aanmelden', 'wachtwoord-vergeten']) {
      expect(bestemmingVoor(stand({ wortel, heeftSessie: false }))).toBeNull();
    }
  });

  it('geldt voor elke route in de lijst, ook als er ooit een tweede bij komt', () => {
    for (const tak of NA_ONBOARDING_BEREIKBAAR) {
      expect(bestemmingVoor(stand({ wortel: 'onboarding', tak }))).toBeNull();
    }
  });

  /**
   * ⚠️ **De belofte, en de reden dat dit bestand bestaat.** Een mislukte
   *    profielophaling geeft `profiel === null`, en `isOnboarded(null)` is
   *    `false` — niet te onderscheiden van een verse gebruiker. Tot 28-08 stuurde
   *    de wacht die persoon naar de onboarding, waar het formulier zich met
   *    standaardwaarden vulde en bij Bewaren zijn week-startdag op maandag zette.
   *
   * ⚠️ Het gaat om `isOnboarded: false` sámen met een fout: dat is precies de
   *    stand die vóór de reparatie doorschoot. Met `isOnboarded: true` zou de
   *    test ook zonder de reparatie groen zijn en dus niets bewaken.
   */
  it('stuurt bij een mislukte profielophaling níét naar de onboarding', () => {
    expect(bestemmingVoor(stand({ isOnboarded: false, profielFout: new Error('netwerk') }))).toBeNull();
  });

  it('maar houdt iemand zonder sessie wél tegen, ook als het profiel faalde', () => {
    // De volgorde telt: geen sessie gaat vóór een profielfout, anders blijft een
    // uitgelogde gebruiker op een scherm hangen dat niets voor hem kan laden.
    expect(
      bestemmingVoor(stand({ heeftSessie: false, isOnboarded: false, profielFout: new Error('netwerk') })),
    ).toBe('/welkom');
  });

  /**
   * ⚠️ `undefined` telt als "geen fout" en niet als "onbekend". Dat mag omdat
   *    `ProfielProvider` zijn `error` op `null` initialiseert en er alleen een
   *    echte fout in zet; zou hij ooit `undefined` gaan leveren voor "nog niets
   *    geprobeerd", dan is deze tak fout en moet die provider dat zeggen.
   */
  it('telt undefined als geen fout, want de provider levert null', () => {
    expect(bestemmingVoor(stand({ isOnboarded: false, profielFout: undefined }))).toBe('/onboarding/uitleg');
  });
});

describe('de naamstap voor wie de onboarding al had (QS8-1074)', () => {
  it('stuurt een onboard profiel zonder naam naar /onboarding/naam, waar hij ook vandaan komt', () => {
    expect(bestemmingVoor(stand({ heeftNaam: false }))).toBe('/onboarding/naam');
    expect(bestemmingVoor(stand({ heeftNaam: false, wortel: '(tabs)', tak: 'groep' }))).toBe('/onboarding/naam');
    expect(bestemmingVoor(stand({ heeftNaam: false, wortel: 'groep', tak: 'abc' }))).toBe('/onboarding/naam');
  });

  it('laat hem op de naamstap staan zolang er geen naam is', () => {
    expect(bestemmingVoor(stand({ heeftNaam: false, wortel: 'onboarding', tak: 'naam' }))).toBeNull();
  });

  it('en stuurt hem naar / zodra de naam er staat', () => {
    expect(bestemmingVoor(stand({ heeftNaam: true, wortel: 'onboarding', tak: 'naam' }))).toBe('/');
  });

  it('een nieuw account zonder naam gaat eerst door de gewone onboarding, niet door de naamstap', () => {
    expect(bestemmingVoor(stand({ isOnboarded: false, heeftNaam: false }))).toBe('/onboarding/uitleg');
  });

  it('een uitnodigingslink blijft ook zonder naam bereikbaar', () => {
    expect(bestemmingVoor(stand({ heeftNaam: false, wortel: 'uitnodiging', tak: 'abc' }))).toBeNull();
  });
});

/**
 * ⚠️ **QS8-1083, het wisrecht.** Opzeggen en uitloggen hangen niet aan een naam of een afgeronde
 *    onboarding. De naad met `useSegments()` staat in `opzeggen-qs8-1083.test.ts`.
 */
describe('Account blijft bereikbaar zonder naam (QS8-1083)', () => {
  const account = { wortel: 'instellingen', tak: 'account' };

  it('laat /instellingen/account staan zonder onboarding, zonder naam, of zonder allebei', () => {
    expect(bestemmingVoor(stand({ ...account, isOnboarded: false, heeftNaam: false }))).toBeNull();
    expect(bestemmingVoor(stand({ ...account, isOnboarded: true, heeftNaam: false }))).toBeNull();
    expect(bestemmingVoor(stand({ ...account, isOnboarded: false, heeftNaam: true }))).toBeNull();
  });

  it('en verder niets van Instellingen', () => {
    expect(bestemmingVoor(stand({ wortel: 'instellingen', tak: 'privacy', isOnboarded: false }))).toBe('/onboarding/uitleg');
    expect(bestemmingVoor(stand({ wortel: 'instellingen', tak: '', heeftNaam: false }))).toBe('/onboarding/naam');
    expect(bestemmingVoor(stand({ wortel: 'account', tak: '', isOnboarded: false }))).toBe('/onboarding/uitleg');
  });

  it('zonder sessie blijft het /welkom', () => {
    expect(bestemmingVoor(stand({ ...account, heeftSessie: false }))).toBe('/welkom');
  });
});

describe('echteTak: het dynamische segment uit het pad (QS8-1083)', () => {
  it('leest een dynamisch segment uit het pad', () => {
    expect(echteTak('instellingen', '[onderdeel]', '/instellingen/account')).toBe('account');
    expect(echteTak('instellingen', '[onderdeel]', '/instellingen/account/')).toBe('account');
  });

  it('laat een gewoon segment en een groep met rust', () => {
    expect(echteTak('onboarding', 'naam', '/iets/anders')).toBe('naam');
    expect(echteTak('(tabs)', 'doelen', '/doelen')).toBe('doelen');
    expect(echteTak('instellingen', '[onderdeel]', undefined)).toBe('[onderdeel]');
  });

  it('valt terug op de bestandsnaam als de wortel niet in het pad staat', () => {
    expect(echteTak('(tabs)', '[id]', '/groep/abc')).toBe('[id]');
  });
});
