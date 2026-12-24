// @vitest-environment jsdom
import { createElement, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import { userCycle, type UserClock, type Weekday } from '@/shared/time';

import { renderScherm, router, ruimAllesOp } from './scherm';

/**
 * Staat er al een weekbelofte op een doel, dan toont het doelscherm die en geen aanbod — QS8-1056.
 *
 * ⚠️⚠️ **De naad: `fetchCommitments()` → `BelofteIngang`.** De rijen komen uit de echte query van het
 *    doelscherm; de nagebootste client geeft alleen de kolommen terug die de query vraagt. Valt
 *    `periode_start` uit de kolomlijst, dan is er voor het scherm geen weekbelofte meer en staat het
 *    aanbod er weer.
 *
 * Met de hand gebroken (23-12-2026), één mutatie per grendel:
 *   - de tak `loopt`/`deze_week_al` geeft weer de knop "Een weekbelofte doen" → 1 tot en met 4 rood;
 *   - `periode_start` uit `COMMITMENT_KOLOMMEN` → 1, 2 en 3 rood (beide startdagen en "vorige week");
 *   - `.reverse()` weg → alleen "de nieuwste van twee" rood;
 *   - `wachtOpBeslissing` altijd onwaar → alleen "vorige week" rood.
 */

const mocks = vi.hoisted(() => ({ rijen: [] as Record<string, unknown>[] }));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: () => ({
      select: (kolommen: string) => {
        const gevraagd = kolommen.split(',').map((k) => k.trim());
        const data = mocks.rijen.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => gevraagd.includes(k))));
        return { eq: () => ({ order: async () => ({ data, error: null }) }) };
      },
    }),
  }),
}));

const { fetchCommitments } = await import('@/modules/commitments');
const { BelofteIngang } = await import('@/schermen/belofte');

// Woensdag 23-12-2026, 10:00 in Amsterdam. Startdag maandag: de week begon op 21-12; zondag: op 20-12.
const NU = new Date('2026-12-23T09:00:00Z');
const klokVan = (weekStartDay: Weekday): UserClock => ({ weekStartDay, tz: 'Europe/Amsterdam' });

const belofte = (over: Record<string, unknown>) => ({
  id: 'b1',
  goal_id: 'd1',
  type: 'penalty',
  body: 'Ik trakteer op koffie',
  status: 'set',
  periode_start: '2026-12-21',
  periode_einde: '2026-12-28',
  created_at: '2026-12-21T08:00:00Z',
  ...over,
});

function Ingang({ startdag }: { readonly startdag: Weekday }) {
  const [commitments, setCommitments] = useState<Awaited<ReturnType<typeof fetchCommitments>>>();
  useEffect(() => void fetchCommitments('d1').then(setCommitments), []);
  if (commitments === undefined) return null;
  return createElement(BelofteIngang, {
    goalId: 'd1',
    doelStatus: 'active',
    streefdatum: '2027-03-31',
    vandaag: '2026-12-23',
    klok: klokVan(startdag),
    commitments,
    heeftGroep: true,
    vanMij: true,
  });
}

const toon = async (startdag: Weekday = 1) => {
  const scherm = await renderScherm(() => createElement(Ingang, { startdag }));
  await scherm.wacht();
  return scherm;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NU);
  mocks.rijen = [];
});

afterEach(() => {
  vi.useRealTimers();
  ruimAllesOp();
});

describe('de weekbelofte op het doelscherm', () => {
  it.each([
    [1 as Weekday, '2026-12-21'],
    [0 as Weekday, '2026-12-20'],
  ])('lopend, startdag %i: de belofte met haar week, en geen aanbod', async (startdag, periode_start) => {
    expect(userCycle(klokVan(startdag), NU).startDate).toBe(periode_start);
    mocks.rijen = [belofte({ periode_start })];
    const scherm = await toon(startdag);

    expect(scherm.tekst()).toContain(t('belofte.jouw'));
    expect(scherm.tekst()).toContain('Ik trakteer op koffie');
    expect(scherm.tekst()).not.toContain(t('belofte.week_voorbij_wacht'));
    expect(scherm.knoppen()).toEqual([t('belofte.bekijk')]);

    await scherm.klik(t('belofte.bekijk'));
    expect(router.push).toHaveBeenCalledWith('/doel/belofte/d1');
  });

  it('vorige week en nog niet beslist: zegt dat ze wacht, en geen aanbod', async () => {
    mocks.rijen = [belofte({ periode_start: '2026-12-14' })];
    const scherm = await toon();

    expect(scherm.tekst()).toContain(t('belofte.vorige_kop'));
    expect(scherm.tekst()).toContain(t('belofte.week_voorbij_wacht'));
    expect(scherm.knoppen()).toEqual([t('belofte.bekijk')]);
  });

  it('de nieuwste van twee lopende: de query geeft de oudste eerst, de kaart toont de nieuwste', async () => {
    mocks.rijen = [belofte({ id: 'b0', periode_start: '2026-12-14', body: 'De oude belofte' }), belofte({})];
    const scherm = await toon();

    expect(scherm.tekst()).toContain('Ik trakteer op koffie');
    expect(scherm.tekst()).not.toContain('De oude belofte');
  });

  it.each(['cancelled', 'resolved'])('niets meer lopend en niets van deze week (%s vorige week): het aanbod', async (status) => {
    mocks.rijen = [belofte({ status, periode_start: '2026-12-14' })];
    const scherm = await toon();

    expect(scherm.knoppen()).toEqual([t('belofte.knop')]);
    expect(scherm.tekst()).not.toContain('Ik trakteer op koffie');
  });
});
