import { describe, expect, it } from 'vitest';

import { sessieGeheugen, teSchrijvenZone, type SyncGeheugen } from '../../src/modules/auth/tijdzonesync-regel';

/**
 * De belofte: **een lading met een gelijke tijdzone schrijft niets, en een andere zone wordt
 * hooguit één keer per sessie geschreven** — QS8-1080.
 *
 * ⚠️ **Niet "de vergelijking klopt".** Die klopte ook vóór dit issue, en toch gaf een webexport
 *    drie keer `PATCH /rest/v1/profiles` voor drie ladingen: het geheugen dat de lus afremt was een
 *    `useRef`, en die is bij elke volle paginalading leeg. Wat hier getoetst wordt is de naad
 *    tussen de ladingen: meerdere ladingen die één opslag delen, tegen een server die de zone
 *    overneemt én tegen een die dat niet doet.
 *
 * Elke "lading" is een nieuw geheugen op dezelfde opslag, zoals `useTijdzoneSync.ts` het bij elke
 * evaluatie van de module opnieuw opbouwt.
 */

const IK = '11111111-1111-4111-8111-111111111111';
const ANDER = '33333333-3333-4333-8333-333333333333';

function nepopslag(): Pick<Storage, 'getItem' | 'setItem'> {
  const kaart = new Map<string, string>();
  return { getItem: (s) => kaart.get(s) ?? null, setItem: (s, w) => void kaart.set(s, w) };
}

/** Een server met één profiel; `neemtOver` zegt of een schrijfactie blijft staan. */
function nepserver(tz: string, neemtOver: boolean) {
  const rij = { id: IK, tz };
  const schrijfacties: string[] = [];
  return {
    schrijfacties,
    lees: () => ({ ...rij }),
    schrijf: (zone: string) => {
      schrijfacties.push(zone);
      if (neemtOver) rij.tz = zone;
    },
  };
}

/** Een lading van de app: het effect draait, en draait opnieuw na een geslaagde schrijfactie. */
function lading(server: ReturnType<typeof nepserver>, apparaat: string, geheugen: SyncGeheugen): void {
  for (let render = 0; render < 3; render += 1) {
    const zone = teSchrijvenZone({ userId: IK, profiel: server.lees(), apparaat, geheugen });
    if (zone !== null) server.schrijf(zone);
  }
}

function ladingen(aantal: number, server: ReturnType<typeof nepserver>, apparaat: string): void {
  const opslag = nepopslag();
  for (let i = 0; i < aantal; i += 1) lading(server, apparaat, sessieGeheugen(opslag));
}

describe('de tijdzonesync over meerdere ladingen van één sessie', () => {
  it('schrijft niets als de opgeslagen zone gelijk is aan die van het apparaat', () => {
    const server = nepserver('Europe/Amsterdam', true);
    ladingen(3, server, 'Europe/Amsterdam');
    expect(server.schrijfacties).toEqual([]);
  });

  it('schrijft niets als de opgeslagen zone alleen in spelling verschilt', () => {
    const server = nepserver('europe/amsterdam', false);
    ladingen(3, server, 'Europe/Amsterdam');
    expect(server.schrijfacties).toEqual([]);
  });

  it('schrijft een andere zone precies één keer, als de server haar overneemt', () => {
    const server = nepserver('America/New_York', true);
    ladingen(3, server, 'Europe/Amsterdam');
    expect(server.schrijfacties).toEqual(['Europe/Amsterdam']);
  });

  /** De vorm van de meting op QS8-1080: zonder sessiegeheugen werden dit er drie. */
  it('schrijft een andere zone precies één keer, ook als de server haar niet overneemt', () => {
    const server = nepserver('America/New_York', false);
    ladingen(3, server, 'Europe/Amsterdam');
    expect(server.schrijfacties).toEqual(['Europe/Amsterdam']);
  });

  it('schrijft opnieuw als het apparaat van zone wisselt', () => {
    const server = nepserver('America/New_York', true);
    const opslag = nepopslag();
    lading(server, 'Europe/Amsterdam', sessieGeheugen(opslag));
    lading(server, 'Asia/Tokyo', sessieGeheugen(opslag));
    expect(server.schrijfacties).toEqual(['Europe/Amsterdam', 'Asia/Tokyo']);
  });

  it('slaat de poging van een ander account op hetzelfde toestel niet over', () => {
    const geheugen = sessieGeheugen(nepopslag());
    geheugen.onthoud(ANDER, 'Europe/Amsterdam');
    expect(
      teSchrijvenZone({ userId: IK, profiel: { id: IK, tz: 'America/New_York' }, apparaat: 'Europe/Amsterdam', geheugen }),
    ).toBe('Europe/Amsterdam');
  });

  it('besluit niets op het profiel van een vorig account', () => {
    const geheugen = sessieGeheugen(nepopslag());
    expect(
      teSchrijvenZone({ userId: IK, profiel: { id: ANDER, tz: 'America/New_York' }, apparaat: 'Europe/Amsterdam', geheugen }),
    ).toBeNull();
    expect(geheugen.lees(IK)).toBeNull();
  });

  it('valt terug op het werkgeheugen als de opslag weigert, en schrijft dan één keer per lading', () => {
    const weigert: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: () => {
        throw new Error('privémodus');
      },
      setItem: () => {
        throw new Error('privémodus');
      },
    };
    const server = nepserver('America/New_York', false);
    lading(server, 'Europe/Amsterdam', sessieGeheugen(weigert));
    expect(server.schrijfacties).toEqual(['Europe/Amsterdam']);
  });
});
