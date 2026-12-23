// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, routeParams, router, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Doel bewerken stelt de gezondheidsvraag opnieuw als de titel verandert — QS8-980.
 *
 * ⚠️ Het echte scherm met de echte datalaag; alleen de client is nagebootst. Zo is te zien wat er in welke volgorde naar de
 *    database gaat, en dat is de belofte: eerst de titel (die wist het oude antwoord, 0370), dan pas het nieuwe antwoord.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-23-een-andere-titel-vraagt-opnieuw.md`.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const net = vi.hoisted(() => ({
  antwoord: null as string | null,
  groepen: [] as string[],
  antwoordFout: null as object | null,
  leesFout: null as object | null,
  geschreven: [] as string[],
}));

const DOEL = '98000000-0000-4000-8000-000000000001';

vi.mock('@/lib/supabase', () => {
  const doel = {
    id: '98000000-0000-4000-8000-000000000001', owner_id: 'u-1', title: 'Vaker afspreken', description: null, category: 'other',
    target_date: '2099-01-01', status: 'active', identity_statement: null, available_hours_per_week: null,
  };
  const lees = (tabel: string) => {
    if (tabel === 'doel_gevoeligheid') return net.antwoord === null ? null : { antwoord: net.antwoord };
    if (tabel === 'mijn_doelvelden') return [];
    if (tabel === 'goal_group_links') {
      return net.groepen.map((name, i) => ({ group_id: `g-${i}`, linked_at: '', groups: { name, zichtbaarheid: 'beschermd', organization_id: null } }));
    }
    return doel;
  };
  const from = (tabel: string) => {
    let fout: object | null = tabel === 'doel_gevoeligheid' ? net.leesFout : null;
    const uit = async () => ({ data: fout === null ? lees(tabel) : null, error: fout });
    const keten: Record<string, unknown> = {
      update: (w: { title: string }) => (net.geschreven.push(`titel=${w.title}`), keten),
      upsert: (w: { antwoord: string }) => {
        net.geschreven.push(`antwoord=${w.antwoord}`);
        fout = net.antwoordFout;
        return keten;
      },
      single: uit,
      maybeSingle: uit,
      then: (goed: (v: unknown) => unknown, mis: (e: unknown) => unknown) => uit().then(goed, mis),
    };
    for (const stap of ['select', 'eq', 'order', 'limit', 'in']) keten[stap] = () => keten;
    return keten;
  };
  return { supabase: () => ({ from }) };
});

const { t } = await import('@/shared/i18n');
const BEWAREN = 'Wijzigingen bewaren';

async function open(): Promise<GerenderdScherm> {
  Object.assign(routeParams, { id: DOEL });
  const { default: Bewerken } = await import('../../app/doel/bewerk/[id]');
  const scherm = await renderScherm(Bewerken);
  for (let i = 0; i < 4; i += 1) await scherm.wacht();
  return scherm;
}

async function typTitel(waarde: string) {
  const veld = document.querySelector<HTMLInputElement>(`[aria-label="${t('nieuwdoel.wat')}"]`)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(veld, waarde);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function kies(label: string) {
  const optie = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === label);
  if (!optie) throw new Error(`Geen keuze "${label}".`);
  await act(async () => optie.click());
}

beforeEach(async () => {
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  Object.assign(net, { antwoord: 'nee', groepen: [], antwoordFout: null, leesFout: null, geschreven: [] });
  router.replace.mockReset();
});
afterEach(() => {
  ruimAllesOp();
  vi.restoreAllMocks();
});

describe('een andere titel op Doel bewerken (QS8-980)', () => {
  it.each(['nee', 'liever_niet'] as const)('na "%s" komt de vraag terug, met niets gekozen, en bewaren wacht op een keuze', async (oud) => {
    net.antwoord = oud;
    const scherm = await open();
    expect(scherm.tekst()).not.toContain(t('gevoelig.vraag'));

    await typTitel('Stoppen met drinken');
    expect(scherm.tekst()).toContain(t('gevoelig.vraag'));
    expect(scherm.tekst()).toContain(t(`titelvraag.uitleg_${oud}`));
    for (const keuze of ['gevoelig.ja', 'gevoelig.nee', 'gevoelig.liever_niet'] as const) {
      const optie = [...document.querySelectorAll('[role="radio"]')].find((r) => r.textContent === t(keuze))!;
      expect(optie.getAttribute('aria-checked')).toBe('false');
    }

    await scherm.klik(BEWAREN);
    expect(scherm.tekst()).toContain(t('gevoelig.kies_eerst'));
    expect(net.geschreven).toEqual([]);
  });

  it('bewaart eerst de titel en dan het nieuwe antwoord', async () => {
    const scherm = await open();
    await typTitel('Stoppen met drinken');
    await kies(t('gevoelig.ja'));
    await scherm.klik(BEWAREN);
    await scherm.wacht();
    expect(net.geschreven).toEqual(['titel=Stoppen met drinken', 'antwoord=ja']);
    expect(router.replace).toHaveBeenCalledWith(`/doel/${DOEL}`);
  });

  it('zegt bij "ja" vóór het bewaren welke groepen de nieuwe titel zien, en alleen dan', async () => {
    net.groepen = ['Vrienden', 'Dinsdagclub'];
    const zin = t('titelvraag.groepen', { groepen: 'Vrienden, Dinsdagclub' });
    const scherm = await open();
    await typTitel('Stoppen met drinken');
    expect(scherm.tekst()).not.toContain(zin);
    await kies(t('gevoelig.ja'));
    expect(scherm.tekst()).toContain(zin);
    await kies(t('gevoelig.nee'));
    expect(scherm.tekst()).not.toContain(zin);
  });

  it('zegt dat ook bij een "ja" dat blijft staan, zonder de vraag, en alleen bij een andere titel (V1)', async () => {
    Object.assign(net, { antwoord: 'ja', groepen: ['Vrienden'] });
    const zin = t('titelvraag.groepen', { groepen: 'Vrienden' });
    const scherm = await open();
    expect(scherm.tekst()).not.toContain(zin);
    await typTitel('VAKER afspreken');
    expect(scherm.tekst()).not.toContain(zin);
    await typTitel('Stoppen met drinken');
    expect(scherm.tekst()).toContain(zin);
    expect(scherm.tekst()).not.toContain(t('gevoelig.vraag'));
  });

  it('mislukt het antwoord, dan gaat het scherm door naar het doel, waar de vraag openstaat', async () => {
    net.antwoordFout = { message: 'weg' };
    const scherm = await open();
    await typTitel('Stoppen met drinken');
    await kies(t('gevoelig.nee'));
    await scherm.klik(BEWAREN);
    await scherm.wacht();
    expect(router.replace).toHaveBeenCalledWith(`/doel/${DOEL}`);
  });

  it('is het antwoord niet te lezen, dan blijft het doel te bewerken', async () => {
    net.leesFout = { message: 'weg' };
    const scherm = await open();
    await typTitel('Stoppen met drinken');
    await scherm.klik(BEWAREN);
    await scherm.wacht();
    expect(net.geschreven).toEqual(['titel=Stoppen met drinken']);
  });

  it.each([
    ['ja', 'Iets heel anders'],
    [null, 'Iets heel anders'],
    ['nee', 'VAKER  afspreken'],
  ])('vraagt niets bij antwoord %s en titel "%s"', async (oud, titel) => {
    net.antwoord = oud;
    const scherm = await open();
    await typTitel(titel);
    expect(scherm.tekst()).not.toContain(t('gevoelig.vraag'));
    await scherm.klik(BEWAREN);
    await scherm.wacht();
    expect(net.geschreven.filter((s) => s.startsWith('antwoord'))).toEqual([]);
    expect(net.geschreven).toHaveLength(1);
  });
});
