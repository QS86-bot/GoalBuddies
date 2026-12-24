// @vitest-environment jsdom
import { createElement, type ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De naad van QS8-1024 (besluit van Quinten, MC 1a): **de knoppen van een veld staan in één rij**. Tot QS8-1042
 * stond de microfoon daar vooraan; nu staat hij naast het veld. `Field` geeft `knoppen` door aan `Microfoon`, en `Microfoon` zet ze in de `Knoppenrij`
 * onder het veld. Elk onderdeel kan apart kloppen terwijl de knoppen toch in een tweede rij belanden; dat
 * toetst deze test, op wat er in de DOM staat.
 *
 * IJKING: met de hand, 23-12-2026:
 *   A  in `Microfoon` `{knoppen}` buiten de `Knoppenrij` zetten                → 'staan in één rij' rood
 *   B  in `Microfoon` de terugval zonder microfoon `return null` laten geven   → 'zonder microfoon staat de rij er nog' rood
 *   C  in `Field` `knoppen` niet doorgeven aan `Microfoon`                      → beide rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

afterEach(() => {
  ruimAllesOp();
  delete (window as { SpeechRecognition?: unknown }).SpeechRecognition;
});

async function toonVeld() {
  const { Field } = await import('@/shared/ui/Field');
  const { Button } = await import('@/shared/ui/Button');
  const knoppen = createElement(Button, { variant: 'primair', onPress: () => {} } as ComponentProps<typeof Button>, 'Opslaan');
  await renderScherm(() => createElement(Field, { label: 'Naam', value: '', onChangeText: () => {}, knoppen }));
}

const rijen = () => [...document.querySelectorAll<HTMLElement>('[data-testid="knoppenrij"]')];

describe('Een veld met knoppen (QS8-1024)', () => {
  // ⚠️ Sinds QS8-1042 staat de microfoon niet meer vooraan in deze rij maar rechts naast het veld; dat toetst
  //    `microfoon-naast-veld-qs8-1042.test.ts`. Wat hier blijft: de knoppen van het veld staan in één rij.
  it('met een microfoon staan de knoppen van het veld in één rij, zonder de microfoon', async () => {
    (window as { SpeechRecognition?: unknown }).SpeechRecognition = function SpeechRecognition() {};
    await toonVeld();
    const alle = rijen();
    expect(alle).toHaveLength(1);
    const knoppen = [...alle[0]!.querySelectorAll<HTMLElement>('[role="button"]')];
    expect(knoppen.map((k) => k.getAttribute('aria-label') ?? k.textContent)).toEqual(['Opslaan']);
  });

  it('zonder microfoon staat de rij er nog, met alleen de knoppen', async () => {
    await toonVeld();
    const alle = rijen();
    expect(alle).toHaveLength(1);
    expect(alle[0]!.textContent).toBe('Opslaan');
  });
});
