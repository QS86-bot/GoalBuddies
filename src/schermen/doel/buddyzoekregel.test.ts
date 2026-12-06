import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Welke zin de buddyzoekregel op het doeldetail draagt — QS8-233.
 *
 * ⚠️ **De belofte: wie zocht, ziet op zijn doel hoe het ervoor staat, ook als de
 *    koppelpas nooit draaide.** Een rij die `wachtend` bleef na zijn `expires_at`
 *    hoort hier "verlopen" te zeggen, net als op `/doel/samen` (0306). Leest deze
 *    regel alleen `stand.status`, dan zegt hij op dag 15 "we zoeken" terwijl het
 *    scherm erachter "we hebben gezocht" zegt.
 *
 * Met de hand gebroken (06-12-2026): `isVerlopen(stand)` vervangen door
 * `stand.status === 'verlopen'` → "een wachtende rij voorbij zijn verloopmoment"
 * rood, en verder niets.
 */

vi.mock('@/lib/supabase', () => ({ supabase: () => ({ rpc: vi.fn() }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

const { buddyzoekregelSleutel } = await import('./buddyzoekregel');
const { freezeNow, unfreezeNow } = await import('@/shared/time');

const NU = new Date('2026-12-06T12:00:00Z');

function stand(status: 'wachtend' | 'gekoppeld' | 'verlopen', verloopt: string, groupId: string | null = null) {
  return { status, nogNodig: status === 'wachtend' ? 1 : 0, sinds: '2026-11-25T12:00:00Z', verloopt, groupId };
}

beforeEach(() => freezeNow(NU));
afterEach(() => unfreezeNow());

describe('buddyzoekregelSleutel', () => {
  it('zonder zoekopdracht: de uitnodiging om te zoeken', () => {
    expect(buddyzoekregelSleutel(null)).toBe('doelscherm.buddyzoek_geen');
  });

  it('een wachtende rij binnen zijn termijn: we zoeken', () => {
    expect(buddyzoekregelSleutel(stand('wachtend', '2026-12-09T12:00:00Z'))).toBe('doelscherm.buddyzoek_wachtend');
  });

  it('een verlopen rij: gestopt met zoeken', () => {
    expect(buddyzoekregelSleutel(stand('verlopen', '2026-12-01T12:00:00Z'))).toBe('doelscherm.buddyzoek_verlopen');
  });

  it('een wachtende rij voorbij zijn verloopmoment: ook gestopt, zonder dat de koppelpas draaide', () => {
    expect(buddyzoekregelSleutel(stand('wachtend', '2026-12-06T11:59:00Z'))).toBe('doelscherm.buddyzoek_verlopen');
  });

  it('gekoppeld: geen regel, want "Gedeeld met" toont de groep al', () => {
    expect(buddyzoekregelSleutel(stand('gekoppeld', '2026-12-09T12:00:00Z', 'g'))).toBeNull();
  });
});
