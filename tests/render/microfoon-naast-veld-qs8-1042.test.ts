// @vitest-environment jsdom
import { createElement, type ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De microfoon staat rechts naast het veld, niet eronder — QS8-1042, verzoek van Quinten op 23-12-2026: "dan wil ik
 * de button met microfoontje rechts naast de tekstbalk, dus niet eronder."
 *
 * Toetst op wat er in de DOM staat, en niet op de bron: elk veld met een inspreekknop loopt via `Field` → `Microfoon`,
 * dus een microfoon die weer onder het veld belandt (in de `Knoppenrij`, of los eronder) wordt hier rood, ongeacht in
 * welk bestand iemand hem verplaatst.
 *
 * IJKING: met de hand, 23-12-2026:
 *   A  in `Microfoon` de `Pictogramknop` terug in de `Knoppenrij` zetten, vóór `{knoppen}`  → alle drie rood, bij beide velden
 *   B  in `Microfoon` de stijl `rij` op `flexDirection: 'column'` zetten                    → 'die rij is een rij, bovenaan' rood
 *   C  in `Microfoon` de knop vóór `{invoer}` zetten                                         → 'naast het veld' rood
 *   D  in `Field` `groei.stijl` uit de stijl van het veld halen                             → 'houdt zijn volle hoogte' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

afterEach(() => {
  ruimAllesOp();
  delete (window as { SpeechRecognition?: unknown }).SpeechRecognition;
});

async function toonVeld(multiline: boolean) {
  (window as { SpeechRecognition?: unknown }).SpeechRecognition = function SpeechRecognition() {};
  const { Field } = await import('@/shared/ui/Field');
  const { Button } = await import('@/shared/ui/Button');
  const knoppen = createElement(Button, { variant: 'primair', onPress: () => {} } as ComponentProps<typeof Button>, 'Opslaan');
  await renderScherm(() => createElement(Field, { label: 'Naam', value: '', onChangeText: () => {}, multiline, knoppen }));
}

const microfoon = () => document.querySelector<HTMLElement>('[aria-label$=": Naam"]');

describe.each([false, true])('De microfoon naast het veld (QS8-1042), meerdere regels: %s', (multiline) => {
  it('staat naast het veld: in dezelfde rij, na het invoerveld', async () => {
    await toonVeld(multiline);
    const mic = microfoon();
    expect(mic).not.toBeNull();
    const rij = mic!.parentElement!;
    expect(rij.getAttribute('data-testid')).toBe('veld-met-microfoon');
    const kinderen = [...rij.children];
    expect(kinderen).toHaveLength(2);
    expect(kinderen[0]!.querySelector(multiline ? 'textarea' : 'input')).not.toBeNull();
    expect(kinderen[1]).toBe(mic);
  });

  it('die rij is een rij, bovenaan uitgelijnd', async () => {
    await toonVeld(multiline);
    const s = getComputedStyle(microfoon()!.parentElement!);
    expect(s.flexDirection).toBe('row');
    expect(s.alignItems).toBe('flex-start');
  });

  it('staat niet in de Knoppenrij, en Opslaan staat daar alleen', async () => {
    await toonVeld(multiline);
    expect(microfoon()!.closest('[data-testid="knoppenrij"]')).toBeNull();
    const rijen = [...document.querySelectorAll<HTMLElement>('[data-testid="knoppenrij"]')];
    expect(rijen).toHaveLength(1);
    expect(rijen[0]!.textContent).toBe('Opslaan');
  });
});

/**
 * Een veld van meerdere regels naast de microfoon houdt zijn volle hoogte (QS8-1042, bevinding van Orchestrator B op
 * de na-afdruk: de derde regel viel half weg). jsdom meet geen opmaak, dus de hoogte van de inhoud wordt hier
 * opgelegd: wat react-native-web als `scrollHeight` leest, moet de hoogte van het veld worden, plus de rand.
 */
describe('Een veld van meerdere regels naast de microfoon (QS8-1042)', () => {
  it('houdt zijn volle hoogte: de hoogte van de inhoud plus de rand', async () => {
    Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', { configurable: true, get: () => 120 });
    try {
      await toonVeld(true);
      expect(microfoon()).not.toBeNull();
      const veld = document.querySelector('textarea')!;
      expect(getComputedStyle(veld).minHeight).toBe('122px');
    } finally {
      delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight;
    }
  });
});
