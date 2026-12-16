// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De i naast een kop doet wat Quinten besloot — QS8-920: tikken toont de tekst, nog eens tikken sluit hem, Esc sluit hem
 * op web, de knop noemt waarover de uitleg gaat, en een schermlezer bereikt de tekst.
 *
 * ⚠️ **De belofte is wat er in de DOM staat**, via de echte `Sectie` (de plek waar de schermen hem gebruiken) en niet
 *    via een losse `Toelichting`: de naad tussen `Sectie` en de i is de belofte.
 *
 * IJKING — met de hand, 16-12-2026:
 *   A  de tekst altijd renderen (zonder `open ?`)            -> 'dicht: de tekst staat niet in beeld' rood
 *   B  `setOpen((was) => !was)` -> `setOpen(true)`           -> 'nog eens tikken sluit hem' rood
 *   C  `useEscSluit` uit `Toelichting` halen                 -> 'Esc sluit hem' rood
 *   D  `uitgeklapt={open}` weg uit de knop                   -> 'aria-expanded' rood
 *   E  `{ onderwerp }` weg uit het label                     -> 'het label noemt waarover' rood
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Sectie } = await import('@/shared/ui');
const { t } = await import('@/shared/i18n');

const UITLEG = 'Dit is de uitleg bij deze kop.';
const label = t('toelichting.label', { onderwerp: 'Mijn kop' });

const toon = () =>
  renderScherm(() =>
    createElement(UiterlijkProvider, null, createElement(Sectie, { kop: 'Mijn kop', toelichting: UITLEG })),
  );
const knop = () => document.querySelector<HTMLElement>(`[aria-label="${label}"]`);

afterEach(ruimAllesOp);

describe('de i naast een kop (QS8-920)', () => {
  it('het label noemt waarover de uitleg gaat', async () => {
    await toon();
    expect(knop(), `geen knop met label "${label}"`).not.toBeNull();
    expect(label).toContain('Mijn kop');
  });

  it('dicht: de tekst staat niet in beeld', async () => {
    const s = await toon();
    expect(s.tekst()).toContain('Mijn kop');
    expect(s.tekst()).not.toContain(UITLEG);
    expect(knop()?.getAttribute('aria-expanded')).toBe('false');
  });

  it('tikken toont de tekst, en een schermlezer bereikt hem', async () => {
    const s = await toon();
    await s.klik(label);
    expect(s.tekst()).toContain(UITLEG);
    expect(knop()?.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toContain(UITLEG);
  });

  it('nog eens tikken sluit hem', async () => {
    const s = await toon();
    await s.klik(label);
    await s.klik(label);
    expect(s.tekst()).not.toContain(UITLEG);
  });

  it('Esc sluit hem op web', async () => {
    const s = await toon();
    await s.klik(label);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(s.tekst()).not.toContain(UITLEG);
    expect(knop()?.getAttribute('aria-expanded')).toBe('false');
  });
});
