import { describe, expect, it } from 'vitest';

import { ONDERDEEL_IDS } from '../../src/schermen/instellingen/onderdelen';
import { actiefTabblad, kopSleutel, MENU_BESTEMMINGEN, TABBLADEN } from '../../src/shared/ui/tabbladen';

/**
 * Welk menu-item oplicht bij welke route — QS8-899, herzien in QS8-1038.
 *
 * ⚠️ **De belofte sinds QS8-1038 (besluit Quinten 23-12-2026): er is geen menu-item Instellingen meer, en
 *    `/instellingen` en alles eronder laat Profiel oplichten.** De onderdelen staan als rijen op Profiel en houden
 *    hun adres. De naad menu <-> route staat in `tests/render/taakbalk-route.test.ts`; deze toets dekt de pure kant.
 *
 * ⚠️ `TABBLADEN` blijft de vijf routes in `app/(tabs)`, en het menu is precies die vijf.
 *
 * IJKING — met de hand, 23-12-2026, een mutatie per grendel:
 *   a  `'/instellingen': '/profiel'` uit ONDER halen -> rood: 'routetabel', 'licht Profiel op'
 *   b  `{ pad: '/instellingen', sleutel: 'tab.profiel' }` achter TABBLADEN in MENU_BESTEMMINGEN -> rood: 'precies de vijf'
 *   c  `kopSleutel` altijd `tab.navigatie` -> rood: 'de kop van het ingeklapte menu'
 */
const TABEL: readonly (readonly [string, string | null])[] = [
  ['/', '/'],
  ['/doelen', '/doelen'],
  ['/doel/123', '/doelen'],
  ['/doel/bewerk/123', '/doelen'],
  ['/groep', '/groep'],
  ['/groep/chat/7', '/groep'],
  ['/lijst', '/lijst'],
  ['/profiel', '/profiel'],
  ['/instellingen', '/profiel'],
  ['/instellingen/', '/profiel'],
  ['/instellingen?x=1', '/profiel'],
  ['/instellingen/voorkeuren', '/profiel'],
  ['/instellingen/account', '/profiel'],
  ['/instellingen/uiterlijk', '/profiel'],
  ['/instellingenx', null],
  ['/prestaties', null],
  ['/statistiek', null],
  ['/meldingen', null],
  ['/beoordelen', null],
];

describe('welk menu-item oplicht', () => {
  it.each(TABEL)('routetabel: %s -> %s', (route, verwacht) => {
    expect(actiefTabblad(route)).toBe(verwacht);
  });

  it('elk onderdeel van Profiel licht Profiel op', () => {
    for (const id of ONDERDEEL_IDS) {
      expect(actiefTabblad(`/instellingen/${id}`), id).toBe('/profiel');
    }
  });

  it('de kop van het ingeklapte menu noemt Profiel op /instellingen', () => {
    expect(kopSleutel(actiefTabblad('/instellingen/voorkeuren'))).toBe('tab.profiel');
    expect(kopSleutel(actiefTabblad('/profiel'))).toBe('tab.profiel');
    expect(kopSleutel(null)).toBe('tab.navigatie');
  });
});

describe('de lijst van het menu', () => {
  it('precies de vijf tabbladen, in volgorde, zonder Instellingen', () => {
    expect(MENU_BESTEMMINGEN.map((b) => b.pad)).toEqual(TABBLADEN.map((b) => b.pad));
    expect(MENU_BESTEMMINGEN.map((b) => b.pad)).not.toContain('/instellingen');
  });

  it('TABBLADEN blijft de vijf routes in app/(tabs)', () => {
    expect(TABBLADEN).toHaveLength(5);
  });
});
