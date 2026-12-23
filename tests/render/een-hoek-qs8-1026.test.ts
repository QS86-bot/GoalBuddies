// @vitest-environment jsdom
import { createElement, act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Knoppen, uitklaplijsten en velden hebben de hoek van het blok, in elk uiterlijk en elke modus — QS8-1026.
 *
 * Besluit Quinten 23-12-2026 (MC (a)1 t/m (d)1): alles wat je aantikt of invult krijgt de hoek van het blok, ook een
 * knop in een kaart; wat rond is blijft rond; de kaart in een kaart gaat mee.
 *
 * ⚠️ **De belofte is wat er in de DOM staat, niet wat er in `tokens.ts` staat.** `vormtaal.test.ts` legt vast dat er
 *    één token is; deze toets legt vast dat de gedeelde componenten het ook lezen. Een component dat weer `radius.sm`
 *    pakt, laat de eerste groen en maakt deze rood. Daarom wordt de hoek van elk onderdeel vergeleken met de gemeten
 *    hoek van het paneel waarin het staat, en niet met een getal.
 * ⚠️ **Elke hoek apart.** `ChatRegel` laat zien dat een onderdeel één hoek anders kan zetten; de toets leest alle vier.
 * ⚠️ **Het element zelf, nooit een voorouder.** Wie de hoek bij een voorouder zoekt, vindt het paneel (4) en is altijd
 *    groen. Elk onderdeel wordt daarom op zijn eigen rol of label gevonden, en de open lijst op zijn eigen rand.
 *
 * IJKING — met de hand, per grendel (23-12-2026; elke mutatie apart, daarna teruggezet). Elke mutatie maakte precies de
 * genoemde toets rood, in alle 14 rijen (7 uiterlijken x 2 modi), en verder niets: 14 rood, 28 groen.
 *   A  `borderRadius: 2` in `Button.tsx`                       -> 'knop, pictogramknop, …' rood
 *   B  `borderRadius: 2` in `Pictogramknop.tsx`                -> idem
 *   C  `borderRadius: 2` in `Choice.tsx` (de keuzeknop)        -> idem
 *   D  `borderRadius: 3` op het dichte veld in `Keuzelijst.tsx` -> idem
 *   E  `lijst: { borderRadius: 3` in `Keuzelijst.tsx`          -> 'uitklaplijst open' rood
 *   F  `borderRadius: 3` in `Field.tsx`                        -> 'knop, pictogramknop, …' rood
 *   G  `borderRadius: 3` op `kaart` in `Card.tsx`              -> idem
 *   H  `borderRadius: 2` in `MeerKnop.tsx`                     -> idem
 *   I  `borderRadius: 4` op `CategorieMerk` (de pil weg)       -> 'wat rond is, blijft rond' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { ThemeProvider } = await import('@/shared/theme');
const { MODI, UITERLIJK_IDS } = await import('@/shared/theme/uiterlijken');
const { STANDAARD_THEMAKEUZE } = await import('@/shared/theme/themes');
const { Button, Card, CategorieMerk, Choice, Field, MeerKnop, Pictogramknop } = await import('@/shared/ui');

type Themakeuze = typeof STANDAARD_THEMAKEUZE;

function keuzeVoor(id: string, modus: 'donker' | 'licht'): Themakeuze {
  const [stijl, variant] = id.split('-') as [string, string | undefined];
  return {
    ...STANDAARD_THEMAKEUZE,
    stijl: stijl.toLowerCase() as Themakeuze['stijl'],
    kleurvariant: (variant ?? 'geen') as Themakeuze['kleurvariant'],
    weergave: modus,
  };
}

const noop = () => undefined;
const DAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map((label, waarde) => ({ waarde, label }));

function Proef() {
  const knop = (variant: 'primair' | 'secundair', children: string) => createElement(Button, { key: children, variant, onPress: noop } as never, children);
  // `as never` zoals in `instellingenpanelen.test.ts`: de kinderen gaan als argument, en dan kent TypeScript ze niet.
  return createElement(
    Card,
    { testID: 'paneel' } as never,
    ...[
      createElement(Field, { key: 'f', label: 'Titel', value: 'x', onChangeText: noop, zonderSpraak: true }),
      createElement(Choice<number>, { key: 's', label: 'Soort', opties: DAGEN.slice(0, 3), waarde: 0, onKies: noop }),
      createElement(Choice<number>, { key: 'd', label: 'Startdag', opties: DAGEN, waarde: 0, onKies: noop }),
      knop('primair', 'Opslaan'),
      createElement(Pictogramknop, { key: 'p', glyph: 'pencil-outline', accessibilityLabel: 'Bewerken', onPress: noop }),
      createElement(MeerKnop, { key: 'm', onPress: noop, accessibilityLabel: 'Meer', open: false }),
      createElement(CategorieMerk, { key: 'c', categorie: 'fitness', label: 'Fitness' }),
      createElement(Card, { key: 'n', nested: true, testID: 'kaart' } as never, knop('secundair', 'Bekijk')),
    ],
  );
}

/** De vier hoeken van het element zelf, in px. */
function hoeken(el: Element | null | undefined): readonly number[] {
  expect(el, 'onderdeel niet gevonden').toBeTruthy();
  const s = getComputedStyle(el!);
  return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map((w) => parseFloat(w || '0'));
}

const opLabel = (label: string) => document.querySelector(`[aria-label="${label}"]`);
const opTest = (id: string) => document.querySelector(`[data-testid="${id}"]`);
const knopMetTekst = (tekst: string) => [...document.querySelectorAll('[role=button], button')].find((e) => e.textContent === tekst);

/** De open lijst: de dichtstbijzijnde voorouder van een optie (`zo`, alleen in de lijst) met een rand rondom, nooit het paneel. */
function openLijst(): Element | null {
  let el = [...document.querySelectorAll('[role=radio]')].find((r) => r.textContent === 'zo')?.parentElement ?? null;
  while (el !== null && el !== opTest('paneel')) {
    if (getComputedStyle(el).borderLeftWidth === '1px') return el;
    el = el.parentElement;
  }
  return null;
}

afterEach(() => ruimAllesOp());

describe.each(UITERLIJK_IDS.flatMap((id) => MODI.map((m) => [id, m] as const)))('%s (%s)', (id, modus) => {
  async function toon() {
    await renderScherm(() => createElement(ThemeProvider, { keuze: keuzeVoor(id, modus) } as never, createElement(Proef)));
    const blok = hoeken(opTest('paneel'));
    expect(new Set(blok).size).toBe(1);
    expect(blok[0]).toBeGreaterThan(0);
    return blok;
  }

  it('knop, pictogramknop, keuzeknop, meerknop, invoerveld, uitklaplijst en kaart in een kaart hebben de hoek van het blok', async () => {
    const blok = await toon();
    const onderdelen = {
      knop: knopMetTekst('Opslaan'),
      'knop in een kaart': knopMetTekst('Bekijk'),
      pictogramknop: opLabel('Bewerken'),
      meerknop: opLabel('Meer'),
      keuzeknop: document.querySelector('[role=radio]'),
      invoerveld: document.querySelector('input[aria-label="Titel"]'),
      'uitklaplijst dicht': document.querySelector('[aria-expanded]'),
      'kaart in een kaart': opTest('kaart'),
    };
    const gemeten = Object.fromEntries(Object.entries(onderdelen).map(([naam, el]) => [naam, hoeken(el)]));
    expect(gemeten).toStrictEqual(Object.fromEntries(Object.keys(onderdelen).map((naam) => [naam, blok])));
  });

  it('uitklaplijst open heeft de hoek van het blok', async () => {
    const blok = await toon();
    await act(async () => (document.querySelector('[aria-expanded]') as HTMLElement).click());
    expect(document.querySelectorAll('[role=radio]')).toHaveLength(3 + 7);
    expect(hoeken(openLijst())).toStrictEqual(blok);
  });

  it('wat rond is, blijft rond: de badge', async () => {
    await toon();
    const merk = [...document.querySelectorAll('div')].find((e) => e.textContent === 'Fitness' && e.children.length <= 1 && getComputedStyle(e).borderLeftWidth !== '0px');
    expect(hoeken(merk).every((h) => h >= 999)).toBe(true);
  });
});
