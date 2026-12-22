import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { freezeNow, unfreezeNow } from '../../shared/time';

import {
  bewaarOpenstaandeUitnodiging,
  bewaarToegetredenGroep,
  isVanAnder,
  openstaandeUitnodiging,
  padVoorUitnodiging,
  toegetredenGroep,
  UITNODIGING_GELDIG_UREN,
  vergeetOpenstaandeUitnodiging,
  vergeetToegetredenGroep,
} from './pending';

/**
 * Een bewaarde uitnodiging hoort bij een account en leidt alleen naar het scherm — QS8-964.
 * De naad met de wacht staat in `src/schermen/onboarding/instap-naad.test.ts`.
 */

const OPSLAG = new Map<string, string>();
let traag = 0;

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (sleutel: string) => {
      const waarde = OPSLAG.get(sleutel) ?? null;
      if (traag > 0) await new Promise((klaar) => setTimeout(klaar, traag));
      return waarde;
    },
    setItem: (sleutel: string, waarde: string) => {
      OPSLAG.set(sleutel, waarde);
      return Promise.resolve();
    },
    removeItem: (sleutel: string) => {
      OPSLAG.delete(sleutel);
      return Promise.resolve();
    },
  },
}));

// ⚠️ Zonder streepjes: `normaliseerCode()` haalt ze eruit en de opslag bewaart
//    de vorm die de server herkent. De streepjesvorm is alleen voor het scherm.
const CODE = 'VYHC2X9GSRVH';
const SLEUTEL = 'goalbuddies.openstaande-uitnodiging';

beforeEach(() => {
  OPSLAG.clear();
});

afterEach(() => {
  unfreezeNow();
});

const ACC_A = '00000000-0000-4000-8000-00000000000a';
const ACC_B = '00000000-0000-4000-8000-00000000000b';

describe('een bewaarde uitnodiging', () => {
  it('onthoudt bij welk account hij hoort, of dat er nog niemand was ingelogd', async () => {
    await bewaarOpenstaandeUitnodiging(CODE, null);
    expect(await openstaandeUitnodiging()).toEqual({ code: CODE, wie: null });

    await bewaarOpenstaandeUitnodiging(CODE, ACC_A);
    expect(await openstaandeUitnodiging()).toEqual({ code: CODE, wie: ACC_A });
  });

  it('uitgelogd dezelfde link openen wist de eigenaar niet', async () => {
    await bewaarOpenstaandeUitnodiging(CODE, ACC_A);
    await bewaarOpenstaandeUitnodiging(CODE, null);
    expect(await openstaandeUitnodiging()).toEqual({ code: CODE, wie: ACC_A });
  });

  it('dezelfde link gaat bij een wissel niet over op B, en zegt van wie hij is', async () => {
    expect(await bewaarOpenstaandeUitnodiging(CODE, ACC_A)).toBe(ACC_A);
    expect(await bewaarOpenstaandeUitnodiging(CODE, null)).toBe(ACC_A);
    expect(await bewaarOpenstaandeUitnodiging(CODE, ACC_B)).toBe(ACC_A);
    expect(await openstaandeUitnodiging()).toEqual({ code: CODE, wie: ACC_A });
  });

  it('twee keer bewaren tegelijk verliest het account niet', async () => {
    // De eerste leesactie is traag: zonder beurtregeling schrijft "van niemand" als laatste.
    traag = 20;
    const eerst = bewaarOpenstaandeUitnodiging(CODE, null);
    traag = 0;
    await Promise.all([eerst, bewaarOpenstaandeUitnodiging(CODE, ACC_A)]);
    expect(await openstaandeUitnodiging()).toEqual({ code: CODE, wie: ACC_A });
  });

  it('uitgelogd een andere link openen is een nieuwe uitnodiging van niemand', async () => {
    await bewaarOpenstaandeUitnodiging(CODE, ACC_A);
    await bewaarOpenstaandeUitnodiging('ZZZZ22223333', null);
    expect(await openstaandeUitnodiging()).toEqual({ code: 'ZZZZ22223333', wie: null });
  });

  it('leest de twee oudere vormen als "van niemand", en raakt de code niet kwijt', async () => {
    OPSLAG.set(SLEUTEL, CODE);
    expect(await openstaandeUitnodiging()).toEqual({ code: CODE, wie: null });
    OPSLAG.set(SLEUTEL, JSON.stringify({ code: CODE, op: '2026-08-24T12:00:00Z' }));
    expect(await openstaandeUitnodiging()).toEqual({ code: CODE, wie: null });
  });

  it('geeft niets terug als er niets staat, of als het onzin is', async () => {
    expect(await openstaandeUitnodiging()).toBeNull();
    OPSLAG.set(SLEUTEL, JSON.stringify({ code: 'geen-code', wie: ACC_A }));
    expect(await openstaandeUitnodiging()).toBeNull();
  });

  it('is weg na vergeten', async () => {
    await bewaarOpenstaandeUitnodiging(CODE, ACC_A);
    await vergeetOpenstaandeUitnodiging();
    expect(await openstaandeUitnodiging()).toBeNull();
  });

  it('leidt altijd naar het scherm, en zegt het als hij van een ander is', () => {
    expect(padVoorUitnodiging({ code: CODE, wie: ACC_A }, ACC_A)).toBe(`/uitnodiging/${CODE}`);
    expect(padVoorUitnodiging({ code: CODE, wie: null }, ACC_A)).toBe(`/uitnodiging/${CODE}`);
    expect(padVoorUitnodiging({ code: CODE, wie: ACC_A }, ACC_B)).toBe(`/uitnodiging/${CODE}?van=ander`);
    expect(isVanAnder({ code: CODE, wie: null }, ACC_B)).toBe(false);
  });
});

/**
 * De groep waar iemand al in kwam vóór zijn onboarding af was — QS8-805.
 * De naad met de wacht staat in `src/schermen/onboarding/instap-naad.test.ts`.
 */
describe('een toegetreden groep', () => {
  const A = '00000000-0000-4000-8000-00000000000a';
  const B = '00000000-0000-4000-8000-00000000000b';

  it('komt terug voor wie hem bewaarde', async () => {
    await bewaarToegetredenGroep(A, '6f1c2a9e-0000-4000-8000-000000000001');
    expect(await toegetredenGroep(A)).toBe('6f1c2a9e-0000-4000-8000-000000000001');
  });

  it('is niet van een ander account op hetzelfde apparaat', async () => {
    await bewaarToegetredenGroep(A, '6f1c2a9e-0000-4000-8000-000000000001');
    expect(await toegetredenGroep(B)).toBeNull();
  });

  it('telt niet als de waarde onder een sleutel van een ander account staat', async () => {
    OPSLAG.set(`goalbuddies.toegetreden-groep.${B}`, JSON.stringify({ userId: A, groupId: '6f1c2a9e-0000-4000-8000-000000000001', op: new Date().toISOString() }));
    expect(await toegetredenGroep(B)).toBeNull();
  });

  it(`verloopt na ${UITNODIGING_GELDIG_UREN} uur, net als de uitnodiging`, async () => {
    freezeNow(new Date('2026-11-23T08:00:00Z'));
    await bewaarToegetredenGroep(A, '6f1c2a9e-0000-4000-8000-000000000001');

    freezeNow(new Date('2026-11-24T07:59:00Z'));
    expect(await toegetredenGroep(A)).toBe('6f1c2a9e-0000-4000-8000-000000000001');

    freezeNow(new Date('2026-11-24T08:01:00Z'));
    expect(await toegetredenGroep(A)).toBeNull();
  });

  it('is weg na vergeten', async () => {
    await bewaarToegetredenGroep(A, '6f1c2a9e-0000-4000-8000-000000000001');
    await vergeetToegetredenGroep(A);
    expect(await toegetredenGroep(A)).toBeNull();
  });

  it('laat alleen een uuid door: de waarde wordt een padsegment', async () => {
    OPSLAG.set(`goalbuddies.toegetreden-groep.${A}`, JSON.stringify({ userId: A, groupId: 'x/../../uitnodiging/ABC', op: new Date().toISOString() }));
    expect(await toegetredenGroep(A)).toBeNull();
  });

  it('geeft null bij een onleesbare waarde en werpt niet', async () => {
    OPSLAG.set(`goalbuddies.toegetreden-groep.${A}`, '{kapot');
    expect(await toegetredenGroep(A)).toBeNull();
  });
});
