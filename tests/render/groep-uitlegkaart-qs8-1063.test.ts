// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, router, ruimAllesOp } from './scherm';

/**
 * De groepskaart op het tabblad Groep — QS8-1063, K12 en V1: alleen bij een geladen, lege groepenlijst.
 *
 * IJKING — met de hand, 24-12-2026: in `app/(tabs)/groep.tsx` de voorwaarde op `false` → 'staat er bij een geladen lege lijst'
 * rood; de lengtetoets weg → 'staat er niet als je in een groep zit' rood; op `true` → ook 'tijdens het laden' en 'als
 * laden mislukt' rood.
 */
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

const stand = vi.hoisted(() => ({ laad: (): Promise<unknown> => Promise.resolve() }));

vi.mock('@/schermen/groep', async () => ({
  laadGroepenlijst: () => stand.laad(),
  GroepUitlegKaart: (await import('../../src/schermen/groep/GroepUitlegKaart')).GroepUitlegKaart,
}));
vi.mock('@/schermen/klassementen', () => ({ AlleKlassementenKnop: () => null }));
vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: 'u-1' }) }));
vi.mock('@/modules/buddies', () => ({ huddledagLabel: () => 'zondag', isHuddledagVandaag: () => false }));
vi.mock('@/modules/completions', () => ({ useTeBeoordelen: () => ({ staat: 'laadt' }) }));
vi.mock('@/shared/ui', async (echt) => ({
  ...(await echt<typeof import('@/shared/ui')>()),
  TeBeoordelenKaart: () => null,
}));

async function scherm() {
  const { default: Groep } = await import('../../app/(tabs)/groep');
  return renderScherm(Groep);
}

const GROEP = { id: 'g-1', name: 'Lopers', status: 'active', huddle_day: 0 };

beforeEach(() => {
  stand.laad = async () => ({ groepen: [], secties: null });
});
afterEach(ruimAllesOp);

describe('de groepskaart', () => {
  it('staat er bij een geladen lege lijst, met de link naar de privacy-uitleg', async () => {
    const s = await scherm();
    expect(s.tekst()).toContain(t('groepen.uitleg_missen'));
    expect(s.tekst()).toContain(t('groepen.uitleg_goedkeuren'));
    await s.klik(t('groepen.uitleg_link'));
    expect(router.push).toHaveBeenCalledWith('/instellingen/privacy');
  });

  it('staat er niet als je in een groep zit', async () => {
    stand.laad = async () => ({ groepen: [GROEP], secties: null });
    const s = await scherm();
    expect(s.tekst()).toContain('Lopers');
    expect(s.tekst()).not.toContain(t('groepen.uitleg_kop'));
  });

  it('staat er niet tijdens het laden', async () => {
    stand.laad = () => new Promise(() => {});
    const s = await scherm();
    expect(s.tekst()).not.toContain(t('groepen.uitleg_kop'));
  });

  it('staat er niet als laden mislukt', async () => {
    stand.laad = async () => {
      throw new Error('stuk');
    };
    const s = await scherm();
    expect(s.tekst()).toContain(t('laden.kop_mislukt'));
    expect(s.tekst()).not.toContain(t('groepen.uitleg_kop'));
  });
});
