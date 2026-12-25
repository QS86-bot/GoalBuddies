// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De getuigenkaart op Vandaag — QS8-1067, K25 A (besluit Quinten 24-12-2026).
 *
 * De kaart leest als een afspraak en niet als een incasso: "{naam} heeft een afspraak met jou als getuige: …", en zolang
 * ze aan de beurt is "Herinner {naam} er vriendelijk aan." Is ze afgehandeld, dan is er niets meer om aan te herinneren.
 *
 * ⚠️ Getoetst op de sleutel én de catalogus (regel 18, vraag 4): de zinnen komen uit `t()`, de woorden zelf legt
 *    `src/shared/i18n/expertronde-qs8-1067.test.ts` vast.
 */
// QS8-1065: de kaart na het indienen leest de meldingenstand, en die trekt expo-notifications mee.
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const { GetuigenisBlok } = await import('@/schermen/vandaag');

const getuigenis = (status: 'due' | 'resolved', eigenaar_naam: string | null) =>
  ({ id: `c-${status}`, body: 'trakteert op taart', status, eigenaar_naam }) as never;

async function toon(lijst: readonly never[]) {
  const scherm = await renderScherm(() => createElement(GetuigenisBlok, { getuigenissen: lijst }));
  await scherm.wacht();
  return scherm.tekst();
}

afterEach(() => ruimAllesOp());

describe('de getuigenkaart (QS8-1067, K25)', () => {
  it('noemt de afspraak met de naam en vraagt om een vriendelijke herinnering', async () => {
    const tekst = await toon([getuigenis('due', 'Sanne')]);
    expect(tekst).toContain(t('getuigenis.van', { naam: 'Sanne', tekst: 'trakteert op taart' }));
    expect(tekst).toContain(t('getuigenis.herinner', { naam: 'Sanne' }));
    expect(tekst).toContain(t('getuigenis.verschuldigd'));
  });

  // QS8-1074 (0447): een eigenaar zonder naam heet "Nog geen naam", ook in de herinnering.
  it('zonder naam staat er "Nog geen naam", ook in de herinnering', async () => {
    const naamloos = t('naam.nog_geen');
    const tekst = await toon([getuigenis('due', null)]);
    expect(tekst).toContain(t('getuigenis.herinner', { naam: naamloos }));
  });

  it('een afgehandelde afspraak vraagt geen herinnering meer', async () => {
    const tekst = await toon([getuigenis('resolved', 'Sanne')]);
    expect(tekst).toContain(t('getuigenis.afgehandeld'));
    expect(tekst).not.toContain(t('getuigenis.herinner', { naam: 'Sanne' }));
  });

  it('zonder getuigenissen is er geen kaart', async () => {
    expect(await toon([])).not.toContain(t('getuigenis.titel'));
  });
});
