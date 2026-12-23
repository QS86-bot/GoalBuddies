// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De samenvatting na de vragenlijst noemt elk focusgebied één keer — QS8-828.
 *
 * ⚠️ **De belofte is wat de gebruiker leest, dus deze test telt in `document`**, via het
 *    echte `Samenvatting`-component en de echte catalogus. Een test op de broncode
 *    ("staat er geen `CategorieMerk` meer in") bleef groen als dezelfde chip morgen via
 *    een ander component terugkwam. Er staan twee gebieden in, zodat een samengevoegde
 *    regel ("A · B") en een losse chip allebei geteld worden.
 *
 * ⚠️ De telling is op tekstknopen en niet op `textContent` van de hele pagina: één knop
 *    met "A · B" is één vermelding per gebied, een chip met alleen "A" is
 *    een tweede.
 *
 * IJKING — met de hand, 06-12-2026: de `CategorieMerk`-rij teruggezet in `Samenvatting.tsx`
 *   (zoals main 1ee695a hem had) → 'elk gebied één keer' rood (2 in plaats van 1);
 *   'de regel blijft een knop' en 'niets gekozen' groen. De focusregel weggehaald →
 *   'elk gebied één keer' en 'de regel blijft een knop' rood.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Samenvatting } = await import('@/schermen/vragenlijst/Samenvatting');
const { LEGE_VRAGENLIJST, categorieLabels } = await import('@/modules/goals');
type Categorie = import('@/modules/goals').Categorie;
const { t } = await import('@/shared/i18n');

const GEBIEDEN: readonly Categorie[] = ['fitness', 'study'];
const noop = () => {};

function toon(focus: readonly Categorie[]) {
  const invoer = { ...LEGE_VRAGENLIJST, focus_areas: [...focus] };
  return renderScherm(() =>
    createElement(
      UiterlijkProvider,
      null,
      createElement(Samenvatting, {
        invoer,
        antwoorden: { zet: noop, wisselFocus: noop, wisselValkuil: noop },
        keuze: { soort: 'geen' },
        bestaandeHeld: { soort: 'geen' },
        onKiesHeld: noop,
        onWijzig: noop,
      }),
    ),
  );
}

/** Hoe vaak een label als los woord voorkomt in de zichtbare tekstknopen. */
function vermeldingen(label: string): number {
  const looper = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n = 0;
  for (let knoop = looper.nextNode(); knoop !== null; knoop = looper.nextNode()) {
    const delen = (knoop.textContent ?? '').split(' · ').map((d) => d.trim());
    n += delen.filter((d) => d === label).length;
  }
  return n;
}

afterEach(() => ruimAllesOp());

describe('Samenvatting: het focusgebied staat er één keer', () => {
  it('elk gekozen gebied komt precies één keer voor', async () => {
    await toon(GEBIEDEN);
    for (const g of GEBIEDEN) expect(vermeldingen(categorieLabels()[g])).toBe(1);
  });

  it('de regel is een uitklapveld dat de gebieden noemt (QS8-1036)', async () => {
    await toon(GEBIEDEN);
    const tekst = GEBIEDEN.map((g) => categorieLabels()[g]).join(' · ');
    const knoppen = [...document.querySelectorAll('button, [role="button"]')];
    expect(knoppen.some((k) => k.textContent === tekst && k.getAttribute('aria-expanded') === 'false')).toBe(true);
  });

  it('niets gekozen: de regel zegt dat, en geen gebied verschijnt', async () => {
    await toon([]);
    for (const g of GEBIEDEN) expect(vermeldingen(categorieLabels()[g])).toBe(0);
    expect(vermeldingen(t('vragenlijst.samenvatting.niets'))).toBeGreaterThan(0);
  });
});
