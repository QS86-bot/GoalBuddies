// @vitest-environment jsdom
/**
 * Vandaag zonder database: een melding bovenaan en een knop, geen rij kaarten — QS8-1068, K28.
 *
 * Het echte scherm met al zijn blokken; elk verzoek aan de database mislukt.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

// QS8-1065: de kaart na het indienen leest de meldingenstand, en die trekt expo-notifications mee.
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const net = vi.hoisted(() => ({ lezingen: 0 }));
vi.mock('@/lib/supabase', () => {
  const uit = { data: null, error: { message: 'stuk', code: '500' }, count: null };
  const keten: unknown = new Proxy(() => undefined, {
    get: (_d, naam) =>
      naam === 'then'
        ? (klaar: (v: unknown) => void) => ((net.lezingen += 1), klaar(uit))
        : () => keten,
  });
  return {
    supabase: () => ({
      from: () => keten,
      rpc: () => keten,
      storage: { from: () => keten },
      auth: { getUser: async () => uit, getSession: async () => uit },
      channel: () => keten,
      removeChannel: () => undefined,
    }),
  };
});
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<object>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({
    profiel: { id: 'ik', week_start_day: 1, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' },
    loading: false,
    error: null,
    herlaad: () => undefined,
  }),
}));

const { default: Vandaag } = await import('../../app/(tabs)/index');

afterEach(() => ruimAllesOp());

async function open() {
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
  const scherm = await renderScherm(Vandaag);
  for (let i = 0; i < 5; i += 1) await scherm.wacht();
  return scherm;
}

const ZIN = 'Een deel van je dag kon niet geladen worden.';

describe('Vandaag zonder database', () => {
  it('toont de ene melding een keer, zonder rij algemene foutkoppen, en haar knop probeert opnieuw', async () => {
    const scherm = await open();

    expect(scherm.tekst().split(ZIN).length - 1).toBe(1);
    expect(scherm.tekst()).not.toContain(t('laden.kop_mislukt'));

    const voor = net.lezingen;
    await scherm.klik('Opnieuw proberen');
    await scherm.wacht();
    expect(net.lezingen).toBeGreaterThan(voor);
  });

  /**
   * ⚠️ **K28: één melding en één knop.** `PorKaart`, de weekstrook en de tellers melden zich bij de bundel en tekenen
   *    binnen Vandaag geen eigen foutstaat meer. Tot QS8-1068 stond hier een `it.fails` voor `PorKaart`.
   */
  it('heeft precies een knop "Opnieuw proberen" en geen losse foutzinnen ernaast', async () => {
    const scherm = await open();
    expect(scherm.knoppen().filter((k) => k === 'Opnieuw proberen')).toHaveLength(1);
    expect(scherm.tekst()).not.toContain('Je week kon niet volledig geladen worden.');
    expect(scherm.tekst()).not.toContain('Je tellers konden niet geladen worden.');
    expect(scherm.tekst()).not.toContain('De porren');
  });
});
