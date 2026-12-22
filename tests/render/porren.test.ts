// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De knop en de kaart van het porren — QS8-928.
 *
 * ⚠️ **De beloftes:** een weigering blijft vaag (blokkade, geen toestemming en volle ontvanger zijn één tekst), er staat
 *    nooit dat er iets verstuurd is, en zonder porren is er geen kaart.
 */

const rpc = vi.fn();

vi.mock('@/lib/supabase', async (orig) => ({ ...(await orig<object>()), supabase: () => ({ rpc }) }));
vi.mock('@/lib/observability', async (orig) => ({ ...(await orig<object>()), reportError: vi.fn() }));
vi.mock('@/modules/auth/avatar', async (orig) => ({
  ...(await orig<object>()),
  metGetekendeAvatars: async (rijen: unknown) => rijen,
}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

const { geefPor } = await import('@/modules/buddies/porren');
const { PorKaart } = await import('@/schermen/porren/PorKaart');
const { PorKnop } = await import('@/schermen/porren/PorKnop');

beforeEach(() => rpc.mockReset());
afterEach(() => ruimAllesOp());

describe('geefPor', () => {
  it.each(['nu_niet', 'not_signed_in', 'iets_nieuws'])('geeft bij %s alleen de vage weigering', async (antwoord) => {
    rpc.mockResolvedValue({ data: antwoord, error: null });
    expect(await geefPor('g', 'u')).toEqual({ gepord: false, melding: t('porren.nu_niet') });
  });

  it.each(['ok', 'al_gepord'])('telt %s als gepord', async (antwoord) => {
    rpc.mockResolvedValue({ data: antwoord, error: null });
    expect(await geefPor('g', 'u')).toEqual({ gepord: true });
  });
});

describe('PorKnop', () => {
  const props = { groupId: 'g', userId: 'u', naam: 'Sanne', alGepord: false };

  it('port met de groep en het lid, en zegt daarna dat de por klaarstaat', async () => {
    rpc.mockResolvedValue({ data: 'ok', error: null });
    const scherm = await renderScherm(() => createElement(PorKnop, props));

    await scherm.klik(t('porren.knop'));

    expect(rpc).toHaveBeenCalledWith('por', { p_group_id: 'g', p_ontvanger: 'u' });
    expect(scherm.tekst()).toContain(t('porren.klaar'));
  });

  it('heeft geen knop meer als er vandaag al gepord is', async () => {
    const scherm = await renderScherm(() => createElement(PorKnop, { ...props, alGepord: true }));
    expect(scherm.tekst()).toContain(t('porren.gepord_vandaag'));
    expect(scherm.tekst()).not.toContain(t('porren.knop'));
  });
});

describe('PorKaart', () => {
  it('toont niets zonder porren', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const scherm = await renderScherm(PorKaart);
    expect(scherm.tekst()).toBe('');
  });

  it('toont een laadfout en geen leeg vlak', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'x' } });
    const scherm = await renderScherm(PorKaart);
    expect(scherm.tekst()).toContain(t('porren.laden_mislukt'));
  });

  it('verdwijnt na Gezien', async () => {
    rpc.mockImplementation(async (naam: string) =>
      naam === 'mijn_porren'
        ? { data: [{ id: '1', gever_id: 'u', display_name: 'Sanne', avatar_url: null }], error: null }
        : { data: null, error: null },
    );
    const scherm = await renderScherm(PorKaart);
    expect(scherm.tekst()).toContain(t('porren.ontvangen', { naam: 'Sanne' }));

    await scherm.klik(t('porren.gezien_knop'));

    expect(rpc).toHaveBeenCalledWith('porren_gezien', { p_ids: ['1'] });
    expect(scherm.tekst()).toBe('');
  });
});
