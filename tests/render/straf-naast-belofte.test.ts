// @vitest-environment jsdom
import { createElement, useEffect, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Naast een lopende of verschuldigde weekbelofte staat er geen strafformulier — QS8-1060.
 *
 * ⚠️ **De naad: `fetchCommitments()` → het blok Straf**, met dezelfde bron als "Je weekbelofte"
 *    (`strafNaastBelofte()` met `lopendeWeekbelofte()`). De nagebootste client geeft alleen de kolommen terug die de query vraagt.
 *
 * Met de hand gebroken (24-12-2026), één mutatie per grendel:
 *   - de tak `naastBelofte !== null` uit `Straf` → de twee "lopend", "verschuldigd" en "allebei" rood;
 *   - de `due`-regel uit `strafNaastBelofte` → "verschuldigd" en "allebei" rood;
 *   - `lopendeWeekbelofte` kijkt niet meer naar `set` → "niet meer lopend" rood;
 *   - `isWeekbelofte` uit de `due`-regel → "een verschuldigde doelstraf" rood.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const mocks = vi.hoisted(() => ({ vanMij: true, rijen: [] as Record<string, unknown>[] }));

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
vi.mock('@/modules/commitments', async (orig) => ({
  ...(await orig<object>()),
  fetchStrafKeuzes: async () => ({ groepen: [{ id: 'gr-1', name: 'Ochtendlopers' }], personen: [], aandeel: null }),
}));

const { fetchCommitments, strafNaastBelofte } = await import('@/modules/commitments');
const { Straf } = await import('../../app/doel/[id]');

const rij = (over: Record<string, unknown>) => ({
  id: 'b1', goal_id: 'd1', type: 'penalty', body: 'Ik trakteer op koffie', status: 'set',
  periode_start: '2026-12-21', periode_einde: '2026-12-28', created_at: '2026-12-21T08:00:00Z', ...over,
});

function Blok() {
  const [commitments, setCommitments] = useState<Awaited<ReturnType<typeof fetchCommitments>>>();
  useEffect(() => void fetchCommitments('d1').then(setCommitments), []);
  if (commitments === undefined) return null;
  return createElement(Straf, {
    goalId: 'd1', commitments, streefdatumVoorbij: false, vanMij: mocks.vanMij, metUitstelverzoek: false, onKlaar: () => {},
  });
}

async function toon(rijen: Record<string, unknown>[]) {
  mocks.rijen = rijen;
  const scherm = await renderScherm(() => createElement(Blok));
  await scherm.wacht();
  return scherm;
}

/** Het formulier is er als zijn invoerveld er is. */
const formulier = () => document.body.querySelector('input, textarea') !== null;

afterEach(() => ruimAllesOp());

describe('het blok Straf naast een weekbelofte', () => {
  it.each(['2026-12-21', '2026-12-14'])('lopend (week van %s): de uitleg en geen formulier', async (periode_start) => {
    const scherm = await toon([rij({ periode_start })]);

    expect(scherm.tekst()).toContain(t('straf.na_de_belofte'));
    expect(formulier()).toBe(false);
  });

  it.each(['cancelled', 'resolved'])('niet meer lopend (%s): het formulier', async (status) => {
    const scherm = await toon([rij({ status })]);

    expect(formulier()).toBe(true);
    expect(scherm.tekst()).not.toContain(t('straf.na_de_belofte'));
  });

  it('verschuldigd: de eigen zin en geen formulier', async () => {
    const scherm = await toon([rij({ status: 'due', periode_start: '2026-12-14' })]);

    expect(scherm.tekst()).toContain(t('straf.belofte_nog_open'));
    expect(scherm.tekst()).not.toContain(t('straf.na_de_belofte'));
    expect(formulier()).toBe(false);
  });

  it('allebei, verschuldigd en lopend: de zin van de verschuldigde', async () => {
    const scherm = await toon([rij({ id: 'b0', status: 'due', periode_start: '2026-12-14' }), rij({})]);

    expect(scherm.tekst()).toContain(t('straf.belofte_nog_open'));
    expect(scherm.tekst()).not.toContain(t('straf.na_de_belofte'));
  });

  it('andermans doel: een getuige leest geen van beide zinnen', async () => {
    mocks.vanMij = false;
    const scherm = await toon([rij({ status: 'due', periode_start: '2026-12-14' })]);
    mocks.vanMij = true;

    expect(scherm.tekst()).not.toContain(t('straf.belofte_nog_open'));
    expect(scherm.tekst()).not.toContain(t('straf.na_de_belofte'));
  });

  // ⚠️ Op de functie en niet op het blok: een doelstraf toont `Straf` al eerder, dus daar is het niet te zien.
  it('een verschuldigde doelstraf is geen weekbelofte', () => {
    expect(strafNaastBelofte([{ type: 'penalty', status: 'due', periode_start: null }])).toBeNull();
  });

  it('een beloning die openstaat is geen weekbelofte: het formulier', async () => {
    await toon([rij({ type: 'reward', periode_start: null, periode_einde: null })]);

    expect(formulier()).toBe(true);
  });
});
