// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, ruimAllesOp } from './scherm';

/**
 * De knop "Blokkeren" op het profiel en op de zoekkaart — QS8-1075, besluit Quinten 24-12-2026 (optie c).
 *
 * ⚠️ **Op de naad.** Alleen de netwerkgrens is vervangen. Module, parsers, `BlokkeerKnop` en de twee schermen
 *    zijn de echte. De toets eist dat een druk op de knop `blokkeer()` aanroept met precies de id die het
 *    scherm al had, en niet met iets wat het scherm erbij zou moeten halen. Wat de database met die blokkade
 *    doet (zoeken en koppelen) staat in `tests/rls/blokkeren-voor-de-koppeling-qs8-1075.test.ts`.
 *
 * 📏 IJKING (24-12-2026): de `BlokkeerKnop` uit `app/mensen/zoek.tsx` gehaald maakte de zoektoets rood. In
 *    `app/mensen/[id].tsx` `ikZelf ? null :` weggehaald maakte de toets "niet op je eigen profiel" rood.
 *    `userId={persoon.userId}` vervangen door `userId={persoon.naam}` maakte de id-toets rood.
 */
const db = vi.hoisted(() => ({ ik: 'ik', geblokkeerd: [] as string[], profielId: 'anna' }));

vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: db.ik }) }));
vi.mock('@/modules/auth/avatar', () => ({ metGetekendeAvatars: async (rijen: unknown) => rijen }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: Record<string, unknown>) => {
      if (naam === 'blokkeer') {
        db.geblokkeerd.push(String(args.p_user));
        return { data: { ok: true }, error: null };
      }
      if (naam === 'zoek_mensen') {
        return { data: [{ id: 'bram-id', display_name: 'Bram', avatar_url: null }], error: null };
      }
      if (naam === 'profiel_van_lid') {
        return {
          data: [{ id: db.profielId, display_name: 'Anna', avatar_url: null, ben_ik: db.profielId === db.ik }],
          error: null,
        };
      }
      if (naam === 'profiel_doelen_van_lid' || naam === 'profiel_weekdoelen_van_lid') return { data: [], error: null };
      throw new Error(`onverwachte RPC ${naam}`);
    },
  }),
}));

async function typ(tekst: string) {
  const veld = document.querySelector('input');
  if (!veld) throw new Error('Geen veld.');
  const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    zet?.call(veld, tekst);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  db.ik = 'ik';
  db.geblokkeerd = [];
  db.profielId = 'anna';
  routeParams.id = 'anna';
});
afterEach(() => ruimAllesOp());

describe('blokkeren vanuit zoeken (QS8-1075)', () => {
  it('elke zoekkaart heeft de knop, en die blokkeert na bevestigen de id van de kaart', async () => {
    const { default: Scherm } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Scherm);
    await typ('Bra');
    await s.klik(t('mensen.titel'));
    await s.wacht();
    expect(s.tekst()).toContain('Bram');

    await s.klik(t('melden.blokkeer_kort'));
    // Eerst de bevestiging, en er is nog niets geblokkeerd.
    expect(s.tekst()).toContain(t('bevestiging.persoon_blokkeren.titel'));
    expect(db.geblokkeerd).toEqual([]);
    // QS8-1094: de bevestiging zegt dat wie je blokkeert je nog kan vinden zolang je vindbaar aan hebt.
    expect(s.tekst()).toContain(t('bevestiging.persoon_blokkeren.uitleg'));

    await s.klik(t('bevestiging.persoon_blokkeren.knop'));
    await s.wacht();
    expect(db.geblokkeerd).toEqual(['bram-id']);
    expect(s.tekst()).toContain(t('melden.blokkeer_klaar'));
    expect(s.knoppen()).not.toContain(t('melden.blokkeer_kort'));
  });

  it('annuleren blokkeert niemand en zet de knop terug', async () => {
    const { default: Scherm } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Scherm);
    await typ('Bra');
    await s.klik(t('mensen.titel'));
    await s.wacht();
    await s.klik(t('melden.blokkeer_kort'));
    await s.klik(t('bevestiging.annuleren'));
    expect(db.geblokkeerd).toEqual([]);
    expect(s.knoppen()).toContain(t('melden.blokkeer_kort'));
  });
});

describe('blokkeren vanaf het profiel van een groepsgenoot (QS8-1075)', () => {
  it('het profiel van een ander heeft de knop, en die blokkeert die persoon', async () => {
    const { default: Scherm } = await import('../../app/mensen/[id]');
    const s = await renderScherm(Scherm);
    await s.klik(t('melden.blokkeer_kort'));
    await s.klik(t('bevestiging.persoon_blokkeren.knop'));
    await s.wacht();
    expect(db.geblokkeerd).toEqual(['anna']);
  });

  it('niet op je eigen profiel', async () => {
    db.profielId = 'ik';
    routeParams.id = 'ik';
    const { default: Scherm } = await import('../../app/mensen/[id]');
    const s = await renderScherm(Scherm);
    expect(s.tekst()).toContain('Anna');
    expect(s.knoppen()).not.toContain(t('melden.blokkeer_kort'));
  });
});
