// @vitest-environment jsdom
/**
 * De aanvragenkaart verdwijnt niet met haar fout — QS8-1023 (besluit Quinten 23-12-2026, vraag 2 = a).
 *
 * Bij een groep die niet vindbaar is, verbergt `VerzoekenKaart` zich als er geen aanvragen zijn. Een mislukte lading
 * gaf ook "geen aanvragen", en dan verdween de foutstaat mee. De lijst kon daardoor stil niet laden (PGRST201).
 *
 * IJKING, met de hand, 23-12-2026:
 *   `aanvragen.error === null &&` uit de verbergregel → 'toont de fout bij een groep die niet vindbaar is' rood
 *   de regel `{aanvragen.error === null ? null : <Blokfout …/>}` weg → beide foutgevallen rood
 */
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

const mocks = vi.hoisted(() => ({ fetch: (): Promise<unknown[]> => Promise.resolve([]) }));

vi.mock('@/modules/auth', () => ({ useProfiel: () => ({ profiel: null }) }));
vi.mock('@/modules/buddies', () => ({
  fetchOpenstaandeVerzoeken: () => mocks.fetch(),
  beslisVerzoek: async () => ({ ok: true, waarde: true }),
}));

const { VerzoekenKaart } = await import('../../src/schermen/groepbeheer/VerzoekenKaart');

function ctx(ontdekbaar: boolean) {
  const meldingen = { melding: null, fout: null, wis: () => {}, meld: () => {}, faal: () => {} };
  return { groep: { id: 'g-1', ontdekbaar }, bijwerken: () => {}, vervang: () => {}, meldingen } as never;
}

const opnieuwKnop = () => document.querySelector(`[aria-label="${t('laden.opnieuw')}"]`);
const toon = (ontdekbaar: boolean) => renderScherm(() => h(VerzoekenKaart, { ctx: ctx(ontdekbaar) }));

beforeEach(() => {
  mocks.fetch = () => Promise.resolve([]);
});
afterEach(() => ruimAllesOp());

describe('de aanvragenkaart bij een mislukte lading', () => {
  it('toont de fout bij een groep die niet vindbaar is', async () => {
    mocks.fetch = () => Promise.reject(new Error(t('ontdek.verzoeken_mislukt')));
    const scherm = await toon(false);
    expect(scherm.tekst()).toContain(t('laden.kop_mislukt'));
    expect(opnieuwKnop()).not.toBeNull();
    expect(scherm.tekst()).not.toContain(t('ontdek.verzoeken_leeg'));
  });

  it('toont de fout bij een vindbare groep', async () => {
    mocks.fetch = () => Promise.reject(new Error(t('ontdek.verzoeken_mislukt')));
    const scherm = await toon(true);
    expect(scherm.tekst()).toContain(t('laden.kop_mislukt'));
  });

  it('blijft weg bij een groep die niet vindbaar is en geen aanvragen heeft', async () => {
    const scherm = await toon(false);
    expect(scherm.tekst()).not.toContain(t('ontdek.verzoeken_titel'));
  });
});
