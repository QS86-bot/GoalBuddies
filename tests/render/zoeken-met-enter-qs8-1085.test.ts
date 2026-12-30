// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Enter start het zoeken op /mensen/zoek — QS8-1085.
 *
 * ⚠️ **Op de naad.** Alleen de netwerkgrens is vervangen; het scherm, `zoekMensen()` en het echte `Field` met
 *    react-native-web zijn de echte. De belofte is niet "er is een `onSubmitEditing`", maar: Enter kost precies
 *    zoveel aanroepen van `zoek_mensen()` als een druk op de knop (één), typen kost er nul, en een te korte term
 *    kost er ook met Enter nul en toont geen "niets gevonden". De nul aanroepen bewaakt ook
 *    `zoekMensen()` zelf (de rem van de dagteller, QS8-476); de schermtoets bewaakt dat het scherm niet liegt.
 *
 * 📏 IJKING (30-12-2026), tegen de commit: `onSubmitEditing={opZoek}` weggehaald maakte "Enter start het zoeken" rood. De regel
 *    `if (!termIsLangGenoeg(term)) return;` weggehaald maakte "een te korte term" rood: het scherm toonde
 *    "niets gevonden" voor "B". (Zonder de tekst-toets bleef hij groen, want `zoekMensen()` doet bij "B" zelf al
 *    geen aanroep; daarom staat die toets erbij.) `setGezocht()` in `onChangeText` gezet maakte "typen alleen" en "een te korte term" rood.
 *    Een echte browser (de webexport, Chromium) toont na Enter de gevonden persoon; zie `docs/afdrukken/qs8-1085/`.
 */
const db = vi.hoisted(() => ({ zoekopdrachten: [] as string[] }));

vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: 'ik' }) }));
vi.mock('@/modules/auth/avatar', () => ({ metGetekendeAvatars: async (rijen: unknown) => rijen }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: Record<string, unknown>) => {
      if (naam === 'zoek_mensen') {
        db.zoekopdrachten.push(String(args.p_term));
        return { data: [{ id: 'bram-id', display_name: 'Bram', avatar_url: null }], error: null };
      }
      throw new Error(`onverwachte RPC ${naam}`);
    },
  }),
}));

function veld(): HTMLInputElement {
  const v = document.querySelector('input');
  if (!v) throw new Error('Geen veld.');
  return v;
}

async function typ(tekst: string) {
  const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    zet?.call(veld(), tekst);
    veld().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function enter() {
  await act(async () => {
    veld().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
  });
}

beforeEach(() => {
  db.zoekopdrachten = [];
});
afterEach(() => ruimAllesOp());

describe('zoeken met Enter (QS8-1085)', () => {
  it('Enter start het zoeken, met één aanroep', async () => {
    const { default: Scherm } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Scherm);
    await typ('Bra');
    await enter();
    await s.wacht();
    expect(s.tekst()).toContain('Bram');
    expect(db.zoekopdrachten).toEqual(['Bra']);
  });

  it('typen alleen zoekt niet', async () => {
    const { default: Scherm } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Scherm);
    await typ('Bra');
    await s.wacht();
    expect(db.zoekopdrachten).toEqual([]);
    expect(s.tekst()).not.toContain('Bram');
  });

  it('een te korte term zoekt ook met Enter niet', async () => {
    const { default: Scherm } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Scherm);
    await typ('B');
    await enter();
    await s.wacht();
    expect(db.zoekopdrachten).toEqual([]);
    // De lege staat "niets gevonden" zou liegen: er is niet gezocht. De term-te-kort-zin blijft staan.
    expect(s.tekst()).not.toContain(t('mensen.niets_gevonden'));
    expect(s.tekst()).toContain(t('mensen.te_kort', { aantal: 2 }));
  });

  it('de knop werkt nog zoals voorheen', async () => {
    const { default: Scherm } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Scherm);
    await typ('Bra');
    await s.klik(t('mensen.titel'));
    await s.wacht();
    expect(db.zoekopdrachten).toEqual(['Bra']);
  });
});
