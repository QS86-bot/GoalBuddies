// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Een knop met symbool en tekst is even hoog als een knop met alleen tekst (QS8-1064).
 *
 * `Tekstknop` haalt zijn hoogte uit de opvulling van `knopmaat.norm`: 6 + 20 + 6, plus de rand, samen 34. `Pictogramknop`
 * met tekst had geen verticale opvulling en leunde op een ondergrens. Die was 30 (`GLYPHGROOTTE + 12`), en sinds K55 is
 * de ondergrens met een muis 24 (`RAAKMAAT_MUIS`). 📏 Gemeten in de build, op `/wachtwoord-vergeten` met een muis:
 * "Stuur de link" was 24 hoog en "Terug naar inloggen" ernaast 34.
 *
 * jsdom rekent geen hoogte uit, dus deze toets vergelijkt wat de hoogte maakt: de verticale opvulling, de rand en de
 * regelhoogte van het label.
 *
 * IJKING — met de hand (24-12-2026), elke mutatie apart en daarna teruggezet:
 *   A  `paddingVertical` weg uit de `metTekst`-tak van `knopStijl` in `Pictogramknop.tsx`
 *        -> 'een hoofdknop met symbool' en 'een gewone knop met symbool en tekst' rood, 'een knop met alleen een
 *           symbool' groen
 *   B  `paddingVertical` ook in de tak zonder tekst              -> alleen 'een knop met alleen een symbool' rood
 */
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { ThemeProvider } = await import('@/shared/theme');
const { STANDAARD_THEMAKEUZE } = await import('@/shared/theme/themes');
const { Button } = await import('@/shared/ui');

async function maat(props: Record<string, unknown>) {
  await renderScherm(() =>
    createElement(ThemeProvider, { keuze: STANDAARD_THEMAKEUZE } as never, createElement(Button, { onPress: () => undefined, ...props } as never, 'Opslaan')),
  );
  const knop = document.querySelector<HTMLElement>('[role=button]')!;
  const s = getComputedStyle(knop);
  const label = [...knop.querySelectorAll<HTMLElement>('div, span')].find((e) => e.textContent === 'Opslaan' && e.children.length === 0);
  const m = { boven: s.paddingTop, onder: s.paddingBottom, rand: s.borderTopWidth, regel: label ? getComputedStyle(label).lineHeight : null };
  ruimAllesOp();
  return m;
}

afterEach(() => ruimAllesOp());

describe('de hoogte van een knop met symbool en tekst', () => {
  it('een hoofdknop met symbool is opgebouwd als een hoofdknop met alleen tekst', async () => {
    expect(await maat({ variant: 'primair', symbool: 'plus' })).toEqual(await maat({ variant: 'primair' }));
  });

  it('een gewone knop met symbool en tekst is opgebouwd als een gewone knop met alleen tekst', async () => {
    const tekst = await maat({ variant: 'secundair' });
    expect(await maat({ variant: 'secundair', symbool: 'plus', metTekst: true })).toEqual(tekst);
    expect(tekst.boven).toBe('6px');
  });

  it('een knop met alleen een symbool krijgt geen verticale opvulling', async () => {
    const m = await maat({ variant: 'secundair', symbool: 'plus', accessibilityLabel: 'Opslaan' });
    expect([m.boven, m.onder]).toEqual(['0px', '0px']);
  });
});
