// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t, zetTaal } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Zonder naam staat er een symbool in de fotocirkel en geen letters — QS8-1086.
 *
 * ⚠️ **Op de naad.** De naam komt binnen zoals op elke echte plek: uit de database als `null`, door `toonNaam()` in
 *    `zoekMensen()` heen, en pas dan in `Avatar`. Een toets op `Avatar` met `name=""` alleen bleef groen terwijl
 *    het scherm "NN" toonde: de avatar krijgt de getoonde naam ("Nog geen naam"), niet de lege kolom.
 *
 * ⚠️ De symbooltekening zelf is in jsdom leeg (`react-native-svg` is gestubd in `scherm.ts`). Wat hier getoetst wordt
 *    is de belofte uit het issue: in de cirkel staan geen letters, en wie wél een naam heeft houdt zijn initialen.
 *
 * 📏 IJKING (30-12-2026), één mutatie per grendel, tegen de commit:
 *   A  `heeftNaam(name)` in `Avatar.tsx` vervangen door `true`            -> alle drie rood
 *   B  `&& !PLAATSVERVANGERS.has(naam)` uit `heeftNaam()` gehaald          -> de zoektoets en de Engelse rood; de lege
 *      naam blijft terecht groen. Dat is de naad: alleen een lege naam afvangen ziet "Nog geen naam" niet.
 *   C  `en['naam.nog_geen']` uit `PLAATSVERVANGERS` gehaald                -> alleen de Engelse rood
 */
vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: 'ik' }) }));
vi.mock('@/modules/auth/avatar', () => ({ metGetekendeAvatars: async (rijen: unknown) => rijen }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string) => {
      if (naam === 'zoek_mensen') {
        return {
          data: [
            { id: 'naamloos-id', display_name: null, avatar_url: null },
            { id: 'bram-id', display_name: 'Bram de Vries', avatar_url: null },
          ],
          error: null,
        };
      }
      throw new Error(`onverwachte RPC ${naam}`);
    },
  }),
}));

// `Avatar` wordt in de toetsen geïmporteerd en niet hierboven: de mocks van `./scherm` moeten eerst staan.

/** De cirkel: het element met precies deze naam als label en zonder knoprol. */
function cirkel(naam: string): HTMLElement {
  const el = [...document.querySelectorAll<HTMLElement>(`[aria-label="${naam}"]`)].find(
    (e) => e.getAttribute('role') !== 'button',
  );
  if (!el) throw new Error(`Geen avatar met label ${naam}.`);
  return el;
}

async function typ(tekst: string) {
  const veld = document.querySelector('input');
  if (!veld) throw new Error('Geen veld.');
  const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    zet?.call(veld, tekst);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

afterEach(() => {
  ruimAllesOp();
  zetTaal('nl');
});

describe('avatar zonder naam (QS8-1086)', () => {
  it('een gevonden persoon zonder naam krijgt geen "NN", een met naam houdt zijn initialen', async () => {
    const { default: Scherm } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Scherm);
    await typ('Bra');
    await s.klik(t('mensen.titel'));
    await s.wacht();

    expect(s.tekst()).toContain(t('naam.nog_geen'));
    expect(cirkel(t('naam.nog_geen')).textContent).toBe('');
    expect(s.tekst()).not.toContain('NN');
    expect(cirkel('Bram de Vries').textContent).toBe('BV');
  });

  it('ook in het Engels: geen "NY" voor "No name yet"', async () => {
    zetTaal('en');
    const naam = t('naam.nog_geen');
    expect(naam).toBe('No name yet');
    const { Avatar } = await import('@/shared/ui');
    await renderScherm(() => createElement(Avatar, { name: naam }));
    expect(cirkel(naam).textContent).toBe('');
  });

  it('een lege naam geeft ook geen teken, en geen vraagteken', async () => {
    const { Avatar } = await import('@/shared/ui');
    const s = await renderScherm(() => createElement(Avatar, { name: '' }));
    expect(s.tekst()).toBe('');
  });
});
