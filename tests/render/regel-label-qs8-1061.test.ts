// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Een tikbare lijstregel noemt meer dan zijn titel — QS8-1061, punt 26.
 *
 * ⚠️ Een `accessibilityLabel` vervangt de inhoud voor een schermlezer. Met alleen de titel hoorde wie de doelenlijst
 *    doorloopt niet de omschrijving, de streefdatum of de stand van de Risico-radar, terwijl die op het scherm staan.
 *    De belofte: het label van de link draagt titel, omschrijving, meta en stand, in die volgorde.
 */
afterEach(ruimAllesOp);

const { Regel, regelLabel } = await import('@/shared/ui/Regel');

describe('regelLabel', () => {
  it('voegt titel, omschrijving en meta samen, in de volgorde van het scherm', () => {
    expect(regelLabel('Marathon', 'Iemand die loopt', 'Sport, Op koers')).toBe('Marathon, Iemand die loopt, Sport, Op koers');
  });

  it('laat een lege of witte omschrijving en een ontbrekende meta weg', () => {
    expect(regelLabel('Marathon', '  ', undefined)).toBe('Marathon');
    expect(regelLabel('Marathon', null, '')).toBe('Marathon');
  });
});

describe('een tikbare regel', () => {
  it('draagt in zijn label ook de omschrijving, de meta en de stand', async () => {
    await renderScherm(() =>
      createElement(Regel, {
        markering: { soort: 'stip', toon: 'atRisk', vorm: 'driehoek' },
        titel: 'Marathon',
        omschrijving: 'Iemand die loopt',
        metaLabel: 'Sport, Deadline in gevaar',
        meta: null,
        onPress: () => undefined,
      }),
    );
    const link = document.querySelector('[role="link"]');
    expect(link?.getAttribute('aria-label')).toBe('Marathon, Iemand die loopt, Sport, Deadline in gevaar');
  });
});
