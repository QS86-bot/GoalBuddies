// @vitest-environment jsdom
import { act, createElement } from 'react';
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
const sessie: { userId: string | null } = { userId: 'ik' };

vi.mock('@/modules/auth/SessionProvider', async (orig) => ({
  ...(await orig<object>()),
  useSession: () => ({ session: sessie.userId === null ? null : {}, userId: sessie.userId, loading: false }),
}));

vi.mock('@/lib/supabase', async (orig) => ({ ...(await orig<object>()), supabase: () => ({ rpc }) }));
vi.mock('@/lib/observability', async (orig) => ({ ...(await orig<object>()), reportError: vi.fn() }));
vi.mock('@/modules/auth/avatar', async (orig) => ({
  ...(await orig<object>()),
  metGetekendeAvatars: async (rijen: unknown) => rijen,
}));
// Eén sessiebron voor beide kaarten: PorKaart leest `userId`, PorAntwoorden `session` (naad uit batch R4b).
vi.mock('@/modules/auth', async (orig) => ({
  ...(await orig<object>()),
  useSession: () => ({
    session: sessie.userId === null ? null : { user: { id: sessie.userId } },
    userId: sessie.userId,
    loading: false,
  }),
}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

const { fetchPorpushAan, geefPor } = await import('@/modules/buddies/porren');
const { PorKaart } = await import('@/schermen/porren/PorKaart');
const { PorKnop } = await import('@/schermen/porren/PorKnop');
const { PorInstelling } = await import('@/schermen/porren/PorInstelling');

beforeEach(() => {
  rpc.mockReset();
  sessie.userId = 'ik';
});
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

describe('fetchPorpushAan (QS8-976)', () => {
  it.each([
    ['true', { data: true, error: null }, true],
    ['false', { data: false, error: null }, false],
    ['een fout', { data: null, error: { code: 'PGRST202' } }, false],
  ])('bij %s', async (_naam, antwoord, uit) => {
    rpc.mockResolvedValue(antwoord);
    expect(await fetchPorpushAan()).toBe(uit);
    expect(rpc).toHaveBeenCalledWith('porpush_aan');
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
  /**
   * ⚠️ QS8-1070: Vandaag wordt heel even getekend vóór de routewacht een uitgelogde bezoeker wegstuurt, en toen ging
   *    `mijn_porren` uit met alleen de anon-sleutel (401). Ijking: de `userId === null`-tak in `PorKaart` weg → rood.
   */
  it('roept zonder sessie niets aan', async () => {
    sessie.userId = null;
    rpc.mockResolvedValue({ data: [], error: null });
    const scherm = await renderScherm(PorKaart);
    expect(rpc).not.toHaveBeenCalled();
    expect(scherm.tekst()).toBe('');
  });

  it('haalt de porren op zodra er een sessie is', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await renderScherm(PorKaart);
    expect(rpc).toHaveBeenCalledWith('mijn_porren');
  });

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

describe('PorKaart: antwoorden (QS8-1066, K40)', () => {
  const por = { id: '1', gever_id: 'u', display_name: 'Sanne', avatar_url: null };

  function db(antwoord: unknown, antwoorden: unknown = []) {
    rpc.mockImplementation(async (naam: string) => {
      if (naam === 'mijn_porren') return { data: [por], error: null };
      if (naam === 'mijn_porantwoorden') return { data: antwoorden, error: null };
      if (naam === 'beantwoord_por') return { data: antwoord, error: null };
      return { data: null, error: null };
    });
  }

  it.each(['ik_ga_ervoor', 'bedankt'] as const)('antwoordt met %s en zegt dat het verstuurd is', async (a) => {
    db('ok');
    const scherm = await renderScherm(PorKaart);
    expect(scherm.tekst()).toContain(t('porren.antwoord_uitleg', { naam: 'Sanne' }));

    // De naam van de knop voor een schermlezer noemt wie je antwoordt; bij twee porren is "Bedankt" anders dubbel.
    const label = t('porren.antwoord_label', { naam: 'Sanne', antwoord: t(`porren.antwoord.${a}`) });
    expect(document.querySelector(`[aria-label="${label}"]`)).not.toBeNull();
    await scherm.klik(t(`porren.antwoord.${a}`));

    expect(rpc).toHaveBeenCalledWith('beantwoord_por', { p_id: '1', p_antwoord: a });
    expect(scherm.tekst()).toContain(t('porren.antwoord_verstuurd'));
    expect(scherm.tekst()).not.toContain(t('porren.antwoord.bedankt'));
  });

  it('een weigering blijft vaag en de knoppen blijven staan', async () => {
    db('nu_niet');
    const scherm = await renderScherm(PorKaart);
    await scherm.klik(t('porren.antwoord.bedankt'));
    expect(scherm.tekst()).toContain(t('porren.nu_niet'));
    expect(scherm.tekst()).not.toContain(t('porren.antwoord_verstuurd'));
  });

  it('de gever ziet het antwoord, met de vaste zin en zonder iets over een week', async () => {
    rpc.mockImplementation(async (naam: string) =>
      naam === 'mijn_porantwoorden'
        ? {
            data: [
              { id: '2', ontvanger_id: 'v', display_name: 'Ruben', avatar_url: null, antwoord: 'ik_ga_ervoor' },
            ],
            error: null,
          }
        : { data: [], error: null },
    );
    const scherm = await renderScherm(PorKaart);
    // Alleen de vaste zin, het initiaal van de avatar en de knop: geen week, geen doel, geen moment.
    expect(scherm.tekst()).toBe('R' + t('porren.antwoord_ontvangen.ik_ga_ervoor', { naam: 'Ruben' }) + t('porren.gezien_knop'));

    await scherm.klik(t('porren.gezien_knop'));
    expect(scherm.tekst()).toBe('');
  });

  it('een onbekend antwoord uit de database wordt geen kaart', async () => {
    rpc.mockImplementation(async (naam: string) =>
      naam === 'mijn_porantwoorden'
        ? { data: [{ id: '2', ontvanger_id: 'v', display_name: 'Ruben', avatar_url: null, antwoord: 'iets' }], error: null }
        : { data: [], error: null },
    );
    const scherm = await renderScherm(PorKaart);
    expect(scherm.tekst()).toBe('');
  });
});

describe('PorInstelling', () => {
  it('zet porren uit, en toont de nieuwe stand pas nadat de database het bevestigt', async () => {
    let uit = false;
    rpc.mockImplementation(async (naam: string, args?: { p_uit: boolean }) => {
      if (naam === 'zet_porren_uit') uit = args?.p_uit ?? uit;
      return { data: uit, error: null };
    });
    const scherm = await renderScherm(PorInstelling);
    expect(scherm.tekst()).toContain(t('porren.instelling_uit'));

    await schakel();

    expect(rpc).toHaveBeenCalledWith('zet_porren_uit', { p_uit: true });
    expect(scherm.tekst()).toContain(t('porren.instelling_aan'));
  });

  it('K41: de schakelaar heet "Porren van groepsgenoten" en staat aan zolang porren mag', async () => {
    // QS8-1066: positief verwoord. Aan = groepsgenoten kunnen je porren = geen rij in `por_uit`.
    let uit = false;
    rpc.mockImplementation(async (naam: string, args?: { p_uit: boolean }) => {
      if (naam === 'zet_porren_uit') uit = args?.p_uit ?? uit;
      return { data: uit, error: null };
    });
    await renderScherm(PorInstelling);
    const schakelaar = () => document.querySelector('[role="switch"]');
    expect(t('porren.instelling_schakel')).toBe('Porren van groepsgenoten');
    expect(schakelaar()?.getAttribute('aria-checked')).toBe('true');

    await schakel();

    expect(rpc).toHaveBeenCalledWith('zet_porren_uit', { p_uit: true });
    expect(schakelaar()?.getAttribute('aria-checked')).toBe('false');
  });

  it('laat de stand staan als opslaan mislukt', async () => {
    rpc.mockImplementation(async (naam: string) =>
      naam === 'porren_uit' ? { data: false, error: null } : { data: null, error: { code: 'x' } },
    );
    const scherm = await renderScherm(PorInstelling);

    await schakel();

    expect(scherm.tekst()).toContain(t('porren.instelling_uit'));
    expect(scherm.tekst()).toContain(t('porren.mislukt'));
  });

  it('toont bij een mislukte lading geen schakelaar', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'x' } });
    await renderScherm(PorInstelling);
    expect(document.querySelector('[role="switch"]')).toBeNull();
  });
});

async function schakel(): Promise<void> {
  const knop = document.querySelector<HTMLElement>('[role="switch"]');
  if (!knop) throw new Error('geen schakelaar');
  await act(async () => knop.click());
}
