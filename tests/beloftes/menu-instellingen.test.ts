import { describe, expect, it } from 'vitest';

import { ONDERDEEL_IDS } from '../../src/schermen/instellingen/onderdelen';
import {
  actiefTabblad,
  INSTELLINGEN_ITEM,
  kopSleutel,
  MENU_BESTEMMINGEN,
  MENUGROEPEN,
  TABBLADEN,
} from '../../src/shared/ui/tabbladen';

/**
 * Welk menu-item oplicht bij welke route, en dat Instellingen een eigen item is — QS8-899.
 *
 * ⚠️ **De belofte is dat `/instellingen` en alles eronder Instellingen laat oplichten en nooit Profiel.**
 *    Voor die belofte is `schermingang:controle` geen grendel: `/instellingen` heeft al een ingang via
 *    `app/instellingen/[onderdeel].tsx` (die verwijst naar zijn eigen indexpagina). Het menu-item mag dus
 *    verdwijnen en die controle blijft groen. De naad menu <-> route staat in
 *    `tests/render/taakbalk-route.test.ts`; deze toets dekt de pure kant.
 *
 * ⚠️ `TABBLADEN` blijft de vijf routes in `app/(tabs)`. Instellingen staat er met opzet niet in
 *    (paginakop-overal, tabblad-foutstaat en taakbalk-overal leunen daarop).
 *
 * IJKING — met de hand, 14-12-2026, een mutatie per grendel:
 *   a  INSTELLINGEN_ITEM uit MENUGROEPEN halen -> rood: 'staat direct na Profiel', 'routetabel'
 *   b  `actiefTabblad` weer over TABBLADEN laten zoeken -> rood: 'routetabel'
 *   c  `'/instellingen': '/profiel'` terug in ONDER -> rood: 'routetabel' (dan licht Profiel op)
 *   d  `kopSleutel` weer over TABBLADEN -> rood: 'de kop van het ingeklapte menu'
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
  ['/instellingen', '/instellingen'],
  ['/instellingen/', '/instellingen'],
  ['/instellingen?x=1', '/instellingen'],
  ['/instellingen/taal', '/instellingen'],
  ['/instellingen/account', '/instellingen'],
  ['/instellingen/uiterlijk', '/instellingen'],
  ['/instellingenx', null],
  ['/prestaties', null],
  ['/statistiek', null],
  ['/meldingen', null],
  ['/beoordelen', null],
];

describe('welk menu-item oplicht', () => {
  it.each(TABEL)('%s -> %s', (route, verwacht) => {
    expect(actiefTabblad(route)).toBe(verwacht);
  });

  it('elk onderdeel van Instellingen licht Instellingen op en nooit Profiel', () => {
    for (const id of ONDERDEEL_IDS) {
      expect(actiefTabblad(`/instellingen/${id}`), id).toBe('/instellingen');
    }
  });

  it('de kop van het ingeklapte menu noemt Instellingen op /instellingen', () => {
    expect(kopSleutel(actiefTabblad('/instellingen/taal'))).toBe('tab.instellingen');
    expect(kopSleutel(actiefTabblad('/profiel'))).toBe('tab.profiel');
    expect(kopSleutel(null)).toBe('tab.navigatie');
  });
});

describe('de lijst van het menu', () => {
  it('bevat elk tabblad precies één keer en Instellingen er direct na Profiel in', () => {
    const paden = MENU_BESTEMMINGEN.map((b) => b.pad);
    for (const tab of TABBLADEN) expect(paden.filter((p) => p === tab.pad), tab.pad).toHaveLength(1);
    expect(paden.filter((p) => p === '/instellingen')).toHaveLength(1);
    expect(paden.indexOf('/instellingen')).toBe(paden.indexOf('/profiel') + 1);
  });

  it('Instellingen is het laatste item van de gedeelde lijst (breed en smal lezen dezelfde)', () => {
    expect(MENU_BESTEMMINGEN.at(-1)).toBe(INSTELLINGEN_ITEM);
  });

  it('TABBLADEN blijft de vijf routes in app/(tabs)', () => {
    expect(TABBLADEN).toHaveLength(5);
    expect(TABBLADEN.map((t) => t.pad)).not.toContain('/instellingen');
  });

  it('elke groep heeft een kop en minstens één item', () => {
    for (const groep of MENUGROEPEN) {
      expect(groep.kop).toBeTruthy();
      expect(groep.items.length).toBeGreaterThan(0);
    }
  });
});
