// @vitest-environment jsdom
import { createElement, act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De gedeelde lijstregel en de sectie — QS8-898.
 *
 * ⚠️ **De belofte is de vorm: één vak links, één tekstkolom, en alles wat bij de regel hoort staat in die kolom.**
 *    De maten staan in `regelMaten()` en `sectieInspringing()` omdat jsdom geen layout rekent; de structuur
 *    (precies één vak, precies één kolom, knoppen binnen de kolom) toetst deze suite aan wat er gerenderd wordt.
 *
 * IJKING — met de hand, 14-12-2026:
 *   D  `regel.gap` van 8 naar 6 → 'de ruimte tussen vak en tekst is 8' rood
 *   E  de `acties` buiten `kolom` zetten (naast het vak) → 'meta, acties en children staan in de tekstkolom' rood
 *   F  `aria-checked` weghalen uit `Vinkje` → 'een vinkje is een checkbox' rood
 *   G  `hulp` in `Sectie` zonder `paddingLeft` → 'met rondje dragen hulp en lege staat de 36 van de kop' rood
 *      (sinds QS8-1034; daarvoor 'kop, hulp en lege staat dragen dezelfde inspringing', toen nog 19)
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { regel } = await import('@/shared/theme');
const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Regel, Regellijst, Sectie } = await import('@/shared/ui');
const { regelMaten } = await import('@/shared/ui/Regel');

const toon = (kind: unknown) =>
  renderScherm(() => createElement(UiterlijkProvider, null, kind as never));
const ids = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];

afterEach(() => ruimAllesOp());

describe('regelMaten', () => {
  it('de ruimte tussen vak en tekst is 8, en het vak 13 (de stip-slot van de tracker)', () => {
    expect(regel.gap).toBe(8);
    expect(regel.vak).toBe(13);
    expect(regelMaten('stip', 'web', false)).toEqual({ vak: 13, gap: 8, tekstX: 21 });
    expect(regelMaten('leeg', 'ios', true)).toEqual({ vak: 13, gap: 8, tekstX: 21 });
  });

  it('het vinkvak groeit op aanraak, de tekst springt dan mee op één x', () => {
    expect(regelMaten('vinkje', 'web', false)).toEqual({ vak: 13, gap: 8, tekstX: 21 });
    expect(regelMaten('vinkje', 'android', false)).toEqual({ vak: 23, gap: 8, tekstX: 31 });
  });
});

describe('Regel', () => {
  const stip = { soort: 'stip', toon: 'neutral', vorm: 'ring' } as const;

  it('heeft precies één vak en één tekstkolom', async () => {
    await toon(createElement(Regel, { markering: stip, titel: 'Titel' }));
    expect(ids('regel-rij')).toHaveLength(1);
    expect(ids('regel-vak')).toHaveLength(1);
    expect(ids('regel-tekst')).toHaveLength(1);
  });

  it('meta, acties en children staan in de tekstkolom', async () => {
    await toon(
      createElement(
        Regel,
        {
          markering: stip,
          titel: 'Titel',
          omschrijving: 'Omschrijving',
          meta: createElement('span', null, 'META'),
          acties: createElement('span', null, 'ACTIES'),
        },
        createElement('span', null, 'KIND'),
      ),
    );
    const kolom = ids('regel-tekst')[0]!;
    for (const tekst of ['Titel', 'Omschrijving', 'META', 'ACTIES', 'KIND']) {
      expect(kolom.textContent, tekst).toContain(tekst);
    }
    expect(ids('regel-vak')[0]!.textContent).toBe('');
  });

  it('toont geen omschrijving bij null of witte tekst', async () => {
    await toon(createElement(Regel, { markering: stip, titel: 'Titel', omschrijving: '  ' }));
    expect(ids('regel-tekst')[0]!.textContent).toBe('Titel');
  });

  it('een vinkje is een checkbox, met de staat in aria-checked en de titel in het label', async () => {
    const onWissel = vi.fn();
    await toon(createElement(Regel, { markering: { soort: 'vinkje', aan: true, onWissel }, titel: 'Brood halen' }));
    const vink = document.querySelector<HTMLElement>('[role="checkbox"]')!;
    expect(vink.getAttribute('aria-checked')).toBe('true');
    expect(vink.getAttribute('aria-label')).toContain('Brood halen');
    await act(async () => vink.click());
    expect(onWissel).toHaveBeenCalledTimes(1);
  });

  it('het vinkje meet op een aanraakscherm 44 bij 44, met een muis 24 bij 24 (K55; hitSlop bestaat niet op web)', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }));
    await toon(createElement(Regel, { markering: { soort: 'vinkje', aan: false, onWissel: vi.fn() }, titel: 'Brood' }));
    const vink = document.querySelector<HTMLElement>('[role="checkbox"]')!;
    expect(vink.style.minHeight).toBe('44px');
    expect(vink.style.width).toBe('44px');
    vi.unstubAllGlobals();
    ruimAllesOp();
    await toon(createElement(Regel, { markering: { soort: 'vinkje', aan: false, onWissel: vi.fn() }, titel: 'Brood' }));
    const muis = document.querySelector<HTMLElement>('[role="checkbox"]')!;
    expect(muis.style.minHeight).toBe('24px');
    expect(muis.style.width).toBe('24px');
  });

  it('een bezig of uitgeschakeld vinkje doet niets bij een tik', async () => {
    const onWissel = vi.fn();
    await toon(
      createElement(Regel, { markering: { soort: 'vinkje', aan: false, onWissel, bezig: true }, titel: 'Brood' }),
    );
    await act(async () => document.querySelector<HTMLElement>('[role="checkbox"]')!.click());
    expect(onWissel).not.toHaveBeenCalled();
  });

  it('een stip is verborgen voor hulpmiddelen: de betekenis staat in tekst', async () => {
    await toon(createElement(Regel, { markering: stip, titel: 'Titel', meta: createElement('span', null, 'Wacht op actie') }));
    expect(ids('regel-vak')[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(ids('regel-tekst')[0]!.textContent).toContain('Wacht op actie');
  });

  it('een lijst zet een rand tussen de regels en niet na de laatste', async () => {
    await toon(
      createElement(
        Regellijst,
        null,
        createElement(Regel, { key: 'a', markering: stip, titel: 'Een' }),
        createElement(Regel, { key: 'b', markering: stip, titel: 'Twee' }),
        createElement(Regel, { key: 'c', markering: stip, titel: 'Drie' }),
      ),
    );
    const rijen = ids('regel-rij');
    expect(rijen).toHaveLength(3);
    const rand = (e: HTMLElement) => e.parentElement!.style.borderBottomWidth;
    expect(rand(rijen[0]!)).toBe('1px');
    expect(rand(rijen[1]!)).toBe('1px');
    expect(rand(rijen[2]!)).not.toBe('1px');
  });
});

describe('Sectie', () => {
  // QS8-1034 (besluit Quinten 23-12-2026, optie (a)): zonder rondje springt niets in, ook niet op een aanraakscherm.
  // De x zelf, naast de tekst eronder, meet `tests/browser/kaartkop.test.ts`; hier staat de stijl.
  const geenInspringing = ['', '0px'];

  it('zonder rondje dragen kop, hulp en lege staat geen inspringing', async () => {
    await toon(
      createElement(
        Sectie,
        { kop: 'Mijlpalen', hulp: 'Uitleg', leeg: { title: 'Niets.', body: 'Nog niets.' } },
        createElement('span', null, 'NIET GETOOND'),
      ),
    );
    for (const id of ['sectie-kop', 'sectie-hulp', 'sectie-leeg']) {
      expect(geenInspringing, id).toContain(ids(id)[0]!.style.paddingLeft);
    }
    expect(document.body.textContent).not.toContain('NIET GETOOND');
  });

  it('met rondje dragen hulp en lege staat de 36 van de kop', async () => {
    await toon(
      createElement(Sectie, { kop: 'Mijlpalen', symbool: 'mijlpalen', hulp: 'Uitleg', leeg: { title: 'Niets.', body: 'Nog niets.' } }),
    );
    for (const id of ['sectie-hulp', 'sectie-leeg']) {
      expect(ids(id)[0]!.style.paddingLeft, id).toBe('36px');
    }
  });

  it('zonder leeg staan de children er wel', async () => {
    await toon(createElement(Sectie, { kop: 'Kop' }, createElement('span', null, 'INHOUD')));
    expect(document.body.textContent).toContain('INHOUD');
  });

  it('ook op een aanraakscherm springt een kop zonder rondje niet in', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }));
    await toon(createElement(Sectie, { kop: 'Kop', hulp: 'Hulp' }));
    expect(geenInspringing).toContain(ids('sectie-kop')[0]!.style.paddingLeft);
    expect(geenInspringing).toContain(ids('sectie-hulp')[0]!.style.paddingLeft);
    vi.unstubAllGlobals();
  });
});
