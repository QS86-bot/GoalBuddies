// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { router, renderScherm, ruimAllesOp } from './scherm';

/**
 * De kaarten "buddy vragen" en "eerste week" op Vandaag, en het label op de ledenrij — QS8-1065.
 *
 * De meldingenkaart en zijn belofte over de klik staan in `meldingenpaneel.test.ts`.
 */

vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
});

const db = vi.hoisted(() => ({
  groepen: [] as { id: string }[],
  gedeeld: [] as { tekst: string }[],
  vanDoel: [{ group_id: 'g1', organization_id: null }] as { group_id: string; organization_id: string | null }[],
}));

vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.mock('@/lib/env', async (echt) => ({
  ...(await echt<object>()),
  clientEnv: () => ({ vapidPublicKey: undefined, appUrl: 'https://app.voorbeeld' }),
}));
vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<object>()),
  useProfiel: () => ({ profiel: { display_name: 'Bram' } }),
}));
vi.mock('@/modules/buddies', async (echt) => ({
  ...(await echt<object>()),
  fetchMijnGroepen: () => Promise.resolve(db.groepen),
  fetchGroepenVanDoel: () => Promise.resolve(db.vanDoel),
  fetchGroep: () =>
    Promise.resolve({ id: 'g1', name: 'Lopers', status: 'active', invite_code: 'mock-code-1', invite_revoked: false }),
}));

interface Feiten {
  readonly status: 'pending' | 'approved';
  readonly zonderBuddy?: boolean;
}

async function renderKaart({ status, zonderBuddy = false }: Feiten) {
  const { NaIndienenKaart } = await import('@/schermen/vandaag/NaIndienenKaart');
  const v = {
    userId: 'u1',
    loading: false,
    error: null,
    weekdoelen: [{ id: 'w1', goal_id: 'd1', status }],
    zonderBeoordelaar: new Set(zonderBuddy ? ['d1'] : []),
    wachtend: { weken: [], zonderBeoordelaar: new Set<string>() },
    standen: new Map(),
    standenStatus: 'klaar',
  };
  const s = await renderScherm(() => createElement(NaIndienenKaart, { v: v as never }));
  await s.wacht();
  await s.wacht();
  return s;
}

function klik(label: string) {
  const knop = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
    (e) => e.textContent === label || e.getAttribute('aria-label') === label,
  );
  expect(knop, label).toBeDefined();
  return act(async () => knop?.click());
}

beforeEach(() => {
  window.localStorage.clear();
  db.groepen = [];
  db.vanDoel = [{ group_id: 'g1', organization_id: null }];
  router.push.mockClear();
});

afterEach(() => {
  ruimAllesOp();
});

describe('indienen zonder buddy', () => {
  it('gaat zonder groep naar een nieuwe groep voor dat doel, en komt daarna niet terug', async () => {
    const s = await renderKaart({ status: 'pending', zonderBuddy: true });
    expect(s.tekst()).toContain(t('naindienen.geen_buddy_tekst'));

    await klik(t('naindienen.uitnodigen'));
    expect(router.push).toHaveBeenCalledWith('/groep/nieuw?doel=d1');

    ruimAllesOp();
    const opnieuw = await renderKaart({ status: 'pending', zonderBuddy: true });
    expect(opnieuw.tekst()).not.toContain(t('naindienen.geen_buddy_tekst'));
  });

  it('gaat met een groep naar "samen" voor dat doel', async () => {
    db.groepen = [{ id: 'g1' }];
    await renderKaart({ status: 'pending', zonderBuddy: true });

    await klik(t('naindienen.uitnodigen'));
    expect(router.push).toHaveBeenCalledWith('/doel/samen?doel=d1');
  });
});

describe('na de eerste goedgekeurde week', () => {
  it('biedt de uitnodiging van de groep aan, zonder week of weekstatus in het bericht', async () => {
    const delen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: delen });

    const s = await renderKaart({ status: 'approved' });
    expect(s.tekst()).toContain(t('naindienen.eerste_week_tekst'));
    await klik(t('naindienen.uitnodigen'));

    const bericht = delen.mock.calls[0]?.[0] as { text: string } | undefined;
    expect(bericht?.text).toContain('Lopers');
    expect(bericht?.text.toLowerCase()).not.toContain('week');
    Reflect.deleteProperty(navigator, 'share');
  });

  it('deelt nooit de link van een teamgroep, en valt dan terug op "samen"', async () => {
    const delen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: delen });
    db.vanDoel = [{ group_id: 'g1', organization_id: 'org1' }];
    db.groepen = [{ id: 'g1' }];

    await renderKaart({ status: 'approved' });
    await klik(t('naindienen.uitnodigen'));

    expect(delen).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/doel/samen?doel=d1');
    Reflect.deleteProperty(navigator, 'share');
  });
});

describe('de ledenrij — alleen iets bij een afgesloten week', () => {
  async function rij(closedThisPeriod: boolean | null) {
    const { MemberRow } = await import('@/shared/ui/MemberRow');
    const s = await renderScherm(() => createElement(MemberRow, { name: 'Jamie', streak: 3, closedThisPeriod }));
    const html = document.body.innerHTML;
    const tekst = s.tekst();
    ruimAllesOp();
    return { html, tekst };
  }

  it('toont het label bij true, en bij false en null precies hetzelfde niets', async () => {
    expect((await rij(true)).tekst).toContain(t('leden.week_rond'));

    const nogNiet = await rij(false);
    expect(nogNiet.tekst).not.toContain(t('leden.week_rond'));
    expect((await rij(null)).html).toBe(nogNiet.html);
  });
});
