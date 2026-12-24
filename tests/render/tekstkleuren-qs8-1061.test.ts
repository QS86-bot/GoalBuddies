// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De schermen gebruiken de kleur die `tekstkleuren.test.ts` toetst — QS8-1061, punten 22 tot en met 25 en 28.
 *
 * ⚠️ `tekstkleuren.test.ts` toetst het contrast van de functie, deze test toetst dat het component die functie ook
 *    gebruikt. Allebei zijn nodig: een component dat terugvalt op `grey`, `accent` of `border` laat de contrasttest
 *    groen, want die meet de functie en niet het scherm. `exports:controle` vangt dat niet, gemeten: met `c.grey`
 *    terug in `Field.tsx` bleef hij groen.
 *
 * Gemeten in het palet waarin de app hier rendert. Dat is B licht, precies het palet waarin `accent` als tekst onder
 * 4,5 zakt (punt 23).
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

afterEach(ruimAllesOp);

const theme = await import('@/shared/theme');
const ui = await import('@/shared/ui');
const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { WeekstrookBlok } = await import('@/schermen/vandaag/Weekstrook');

type Palet = ReturnType<typeof theme.useTheme>['colors'];
let palet: Palet | null = null;
function Peiler() {
  palet = theme.useTheme().colors;
  return null;
}
const p = (): Palet => {
  if (palet === null) throw new Error('geen palet gepeild');
  return palet;
};

/** Een hexkleur zoals de DOM hem in een `style` schrijft. In B licht zijn alle kleuren hier hex. */
function alsRgb(kleur: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(kleur);
  if (m === null) throw new Error(`geen hex: ${kleur}`);
  return `rgb(${parseInt(m[1] ?? '', 16)}, ${parseInt(m[2] ?? '', 16)}, ${parseInt(m[3] ?? '', 16)})`;
}
const tekstMet = (inhoud: string) =>
  [...document.querySelectorAll<HTMLElement>('div[dir="auto"]')].find((e) => e.textContent === inhoud);

describe('de kleur die het scherm werkelijk gebruikt', () => {
  it('punt 22: het invoerveld zet zijn voorbeeldtekst in voorbeeldtekstKleur', async () => {
    await renderScherm(() =>
      createElement('div', null, createElement(Peiler), createElement(ui.Field, { label: 'L', value: '', onChangeText: () => undefined, placeholder: 'voorbeeld' })),
    );
    const veld = document.querySelector<HTMLInputElement>('input[placeholder="voorbeeld"]');
    expect(veld?.style.getPropertyValue('--placeholderTextColor')).toBe(theme.voorbeeldtekstKleur(p()));
  });

  it('punt 23: de eyebrow staat in accentTekstKleur', async () => {
    await renderScherm(() => createElement('div', null, createElement(Peiler), createElement(ui.Eyebrow, null, 'Kop')));
    expect(tekstMet('Kop')?.style.color).toBe(alsRgb(theme.accentTekstKleur(p())));
    expect(theme.accentTekstKleur(p())).not.toBe(p().accent);
  });

  it('punt 23: het menulabel staat in accentTekstKleur', async () => {
    // ⚠️ De Taakbalk vraagt de UiterlijkProvider, en die geeft hier B donker, waar `knop` en `accent` gelijk zijn: een
    //    terugval op `accent` was daar onzichtbaar (gemeten). B licht is het palet waarin het verschil telt.
    const licht = { ...theme.STANDAARD_THEMAKEUZE, weergave: 'licht' as const };
    await renderScherm(() =>
      createElement(UiterlijkProvider, null, createElement(theme.ThemeProvider, { keuze: licht } as Parameters<typeof theme.ThemeProvider>[0], createElement(Peiler), createElement(ui.Taakbalk))),
    );
    expect(theme.accentTekstKleur(p())).not.toBe(p().accent);
    // K01 (QS8-1062): het menulabel is nu het label van de actieve tab; de ingeklapte kop is weg.
    const tab = document.querySelector<HTMLElement>('[aria-current="page"]');
    const label = [...(tab?.querySelectorAll<HTMLElement>('div[dir="auto"]') ?? [])].find((e) => (e.textContent ?? '') !== '');
    expect(label?.style.color).toBe(alsRgb(theme.accentTekstKleur(p())));
  });

  it('punt 24: de gevaarknop staat op de vulling uit knopkleuren', async () => {
    await renderScherm(() =>
      createElement('div', null, createElement(Peiler), createElement(ui.Button, { variant: 'gevaar', onPress: () => undefined } as Parameters<typeof ui.Button>[0], 'Weghalen')),
    );
    const knop = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find((e) => e.textContent === 'Weghalen');
    expect(knop?.style.backgroundColor).toBe(alsRgb(p().panelDark));
  });

  it('punt 25: het label van de risicobadge staat in risicolabelKleur, het teken in de toonkleur', async () => {
    await renderScherm(() => createElement('div', null, createElement(Peiler), createElement(ui.RisicoBadge, { stand: 'at_risk' })));
    const badge = document.querySelector<HTMLElement>('[aria-label^="Status"]');
    const [teken, label] = [...(badge?.querySelectorAll<HTMLElement>('div[dir="auto"]') ?? [])];
    expect(label?.style.color).toBe(alsRgb(theme.risicolabelKleur(p())));
    expect(teken?.style.color).not.toBe(label?.style.color);
  });

  it('punt 28: een lege dag in de weekstrook heeft de rand uit legeDagRand', async () => {
    const v = {
      cyclus: { startDate: '2026-12-21' },
      vandaagLokaal: '2026-12-23',
      weekAfvinkingen: [],
      dagzetten: [],
      error: null,
      loading: false,
    } as unknown as Parameters<typeof WeekstrookBlok>[0]['v'];
    await renderScherm(() => createElement('div', null, createElement(Peiler), createElement(WeekstrookBlok, { v })));
    const dag = document.querySelector<HTMLElement>('[role="list"] > div');
    const cirkel = [...(dag?.querySelectorAll<HTMLElement>('div') ?? [])].find((e) => e.style.borderColor !== '');
    expect(cirkel?.style.borderColor).toBe(alsRgb(theme.legeDagRand(p())));
  });
});
