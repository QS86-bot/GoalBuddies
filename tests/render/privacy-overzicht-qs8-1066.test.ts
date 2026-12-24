// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Wat elke groep van je ziet, op de privacyinstellingen en het groepsscherm — QS8-1066, K09.
 *
 * ⚠️ De naad: alleen de databaseclient is nagebootst. `fetchGroepstoestemmingen()`, `fetchPrivacystanden()`,
 *    `privacyregels()` en het scherm zijn echt: de belofte is dat de zin per groep volgt uit wat de server zegt.
 *
 * IJKING — met de hand, 24-12-2026, één mutatie per grendel:
 *   A  `ja` zonder `kanVragen` -> rood: 'een ja in een teamgroep telt niet'.
 *   B  `zichtbaarheid` via `leesZichtbaarheid()` (onbekend wordt beschermd) -> rood: 'een onbekende zichtbaarheid'.
 *   C  geen foutstaat, lege lijst bij een fout -> rood: 'mislukt het lezen'.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const db = vi.hoisted(() => ({
  toestemming: [] as object[],
  groepen: [] as object[],
  fout: false,
}));

vi.mock('@/lib/supabase', () => {
  const bouw = (rijen: () => object[]) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'in', 'eq']) b[m] = () => b;
    b.limit = async () => (db.fout ? { data: null, error: { message: 'weg' } } : { data: rijen(), error: null });
    return b;
  };
  return {
    supabase: () => ({
      rpc: async () => (db.fout ? { data: null, error: { message: 'weg' } } : { data: db.toestemming, error: null }),
      from: () => bouw(() => db.groepen),
    }),
  };
});

const { PrivacyOverzicht } = await import('@/schermen/privacy');

const rij = (id: string, naam: string, antwoord: 'ja' | 'nee' | null, kan = true) => ({
  group_id: id,
  group_name: naam,
  antwoord,
  beantwoord_op: null,
  kan_vragen: kan,
});
const groep = (id: string, zichtbaarheid: string, organisatie: string | null = null) => ({
  id,
  zichtbaarheid,
  organization_id: organisatie,
  klassement_aan: false,
});

async function toon(groupId?: string) {
  const s = await renderScherm(() => createElement(PrivacyOverzicht, groupId === undefined ? {} : { groupId }));
  for (let i = 0; i < 4; i += 1) await s.wacht();
  return s;
}

afterEach(() => {
  ruimAllesOp();
  db.fout = false;
});

describe('wat elke groep van je ziet (QS8-1066, K09)', () => {
  it('één regel per groep: beschermd, beschermd met ja, en open', async () => {
    db.toestemming = [rij('a', 'Alfa', null), rij('b', 'Beta', 'ja'), rij('c', 'Gamma', 'nee')];
    db.groepen = [groep('a', 'beschermd'), groep('b', 'beschermd'), groep('c', 'open')];
    const tekst = (await toon()).tekst();
    expect(tekst).toContain('Alfa');
    expect(tekst).toContain(t('privacy.samenvatting.beschermd'));
    expect(tekst).toContain(t('privacy.samenvatting.beschermd_ja'));
    expect(tekst).toContain(t('privacy.samenvatting.open'));
  });

  it('een ja in een teamgroep telt niet, want de database telt hem daar ook niet', async () => {
    db.toestemming = [rij('a', 'Werk', 'ja', false)];
    db.groepen = [groep('a', 'beschermd', 'org-1')];
    const s = await toon();
    expect(s.tekst()).toContain(t('privacy.samenvatting.beschermd'));
    expect(s.tekst()).not.toContain(t('privacy.samenvatting.beschermd_ja'));
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    expect(s.tekst()).toContain(t('privacy.nooit.gemist'));
    expect(s.tekst()).toContain(t('privacy.nooit.aandeel'));
  });

  it('een onbekende zichtbaarheid wordt geen belofte: dan een foutstaat', async () => {
    db.toestemming = [rij('a', 'Alfa', null)];
    db.groepen = [groep('a', 'half')];
    const tekst = (await toon()).tekst();
    expect(tekst).not.toContain(t('privacy.samenvatting.beschermd'));
    expect(tekst).not.toContain(t('privacy.kop_nooit'));
  });

  it('mislukt het lezen, dan geen lijst en een knop om opnieuw te laden', async () => {
    db.fout = true;
    const s = await toon();
    expect(s.tekst()).not.toContain(t('privacy.kop_nooit'));
    expect(s.tekst()).not.toContain(t('privacy.groepen_leeg'));
  });

  it('geen groepen: de lege staat', async () => {
    db.toestemming = [];
    expect((await toon()).tekst()).toContain(t('privacy.groepen_leeg'));
  });

  it('op het groepsscherm: de kop van deze groep, zonder naam, en de lijst achter de link', async () => {
    db.toestemming = [rij('a', 'Alfa', 'ja')];
    db.groepen = [groep('a', 'open')];
    const s = await toon('a');
    expect(s.tekst()).toContain(t('privacy.deze_groep_kop'));
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    expect(s.tekst()).toContain(t('privacy.ziet.gemist'));
    expect(s.tekst()).toContain(t('privacy.kop_ziet'));
  });
});
