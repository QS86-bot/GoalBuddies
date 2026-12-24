// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De stip op de tab Profiel — QS8-777 (besluit Quinten 20-11-2026, optie A).
 *
 * ⚠️ **De belofte is dat de stip alleen verschijnt als er een melding wacht, en alleen op Profiel.** Een stip op
 *    een ander tabblad wijst de beheerder de verkeerde kant op; een stip zonder melding is een valse alarmmelding
 *    voor iedereen. Gemeten aan wat een schermlezer te horen krijgt (het label van de link), want de stip zelf is
 *    verborgen voor hulpmiddelen.
 *
 * IJKING — met de hand, 20-11-2026:
 *   A  `stip={meldingWacht && tab.sleutel === 'tab.profiel'}` -> `stip={meldingWacht}` -> rood: 'alleen op Profiel'
 *   B  `zetMeldingWacht(false)` laten staan op `true` in de store -> rood: 'zonder melding'
 *
 * K01 (QS8-1062): het inklapmenu is weg, dus de tabs staan zonder tik in de boom en de toets 'dicht menu' is vervallen.
 *   C  het label zonder `tab.melding_wacht` -> rood: 'met een melding'
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Taakbalk, zetMeldingWacht } = await import('@/shared/ui');

const toon = () =>
  renderScherm(() => createElement(UiterlijkProvider, null, createElement(Taakbalk)));
const links = () => [...document.querySelectorAll<HTMLElement>('a, [role="link"]')];
const labelsMetMelding = () =>
  links().filter((e) => (e.getAttribute('aria-label') ?? '').includes(t('tab.melding_wacht')));

afterEach(() => {
  act(() => zetMeldingWacht(false));
  ruimAllesOp();
});

describe('Taakbalk: de stip op Profiel', () => {
  it('zonder melding heeft geen enkel tabblad hem', async () => {
    await toon();
    expect(links().length).toBeGreaterThanOrEqual(5);
    expect(labelsMetMelding()).toHaveLength(0);
  });

  it('met een melding heeft alleen Profiel hem, en het label zegt het', async () => {
    await toon();
    await act(async () => zetMeldingWacht(true));
    const metStip = labelsMetMelding();
    expect(metStip).toHaveLength(1);
    expect(metStip[0]?.getAttribute('aria-label')).toBe(`${t('tab.profiel')}, ${t('tab.melding_wacht')}`);
  });

  it('en hij gaat weer uit als de melding is afgehandeld', async () => {
    await toon();
    await act(async () => zetMeldingWacht(true));
    expect(labelsMetMelding()).toHaveLength(1);
    await act(async () => zetMeldingWacht(false));
    expect(labelsMetMelding()).toHaveLength(0);
  });
});
