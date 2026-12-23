// @vitest-environment jsdom
import { act, createElement, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Op de samenvatting wijzig je een antwoord zonder terug te springen — QS8-1036, besluit Quinten 23-12-2026.
 *
 * ⚠️ **De belofte is "je blijft op de samenvatting", en die toetsen we aan wat er gebeurt en niet aan de bron.**
 *    `onWijzig` is de enige weg van de samenvatting naar een andere stap. De grendel hieronder tikt élke knop aan die
 *    de samenvatting toont, ook die in een open lijst, en eist dat alleen de heldknop `onWijzig` roept (V3 (b)). Een
 *    regel die morgen weer een knop naar zijn vraag wordt, maakt hem rood, ongeacht via welk component.
 *
 * ⚠️ Met de echte `useAntwoorden`: zo is ook getoetst dat een wijziging hier in dezelfde state landt als de vragen.
 *
 * IJKING — met de hand, 23-12-2026: in `Samenvatting.tsx` de `onKies` van de tijdregel vervangen door
 *   `() => onWijzig(TIJD)` (de oude vorm) → 'geen knop behalve de held zet een stap' rood, met de tijd als
 *   tweede aanroep; 'tijd kiezen' rood. Teruggezet → groen.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { UiterlijkProvider } = await import('@/modules/uiterlijk/react');
const { Samenvatting } = await import('@/schermen/vragenlijst/Samenvatting');
const { useAntwoorden } = await import('@/schermen/vragenlijst/antwoorden');
const { EERSTE_HELDVRAAG } = await import('@/schermen/vragenlijst/stappen');
const { categorieLabels, gevoelLabels, minutenLabels, valkuilLabels } = await import('@/modules/goals');
const { t } = await import('@/shared/i18n');
type VragenlijstInvoer = import('@/modules/goals').VragenlijstInvoer;

const PROFIEL = {
  focus_areas: ['fitness', 'study'],
  minutes_per_day: 15,
  when_i_do_it: 'morning',
  what_breaks_it: ['forget'],
  feeling: 'calm',
  feeling_own: null,
};

let laatste: VragenlijstInvoer | null = null;
const onInvoer = (invoer: VragenlijstInvoer) => {
  laatste = invoer;
};
const onWijzig = vi.fn();

function Proef({ profiel }: { readonly profiel: Record<string, unknown> }) {
  const a = useAntwoorden(profiel as never);
  useEffect(() => onInvoer(a.invoer));
  return createElement(Samenvatting, {
    invoer: a.invoer,
    antwoorden: a,
    keuze: { soort: 'quiz', held: 'strix' },
    bestaandeHeld: { soort: 'geen' },
    onKiesHeld: () => {},
    onWijzig,
  });
}

function toon(profiel: Record<string, unknown> = PROFIEL): Promise<GerenderdScherm> {
  return renderScherm(() => createElement(UiterlijkProvider, null, createElement(Proef, { profiel })));
}

/** Opent het uitklapveld van een regel: het veld heeft als label "<vraag>: <antwoord>". */
async function open(scherm: GerenderdScherm, vraag: string): Promise<void> {
  const el = [...document.querySelectorAll<HTMLElement>('[role="button"][aria-expanded]')].find((k) =>
    (k.getAttribute('aria-label') ?? '').startsWith(`${vraag}: `),
  );
  if (el === undefined) throw new Error(`geen veld voor "${vraag}"`);
  await tik(el, scherm);
}
const vinkjes = () => [...document.querySelectorAll<HTMLElement>('[role="checkbox"]')];
const radios = () => [...document.querySelectorAll<HTMLElement>('[role="radio"]')];
async function tik(el: HTMLElement | undefined, scherm: GerenderdScherm) {
  if (el === undefined) throw new Error('niets om aan te tikken');
  await act(async () => el.click());
  await scherm.wacht();
}

afterEach(() => {
  ruimAllesOp();
  onWijzig.mockReset();
  laatste = null;
});

describe('Samenvatting: wijzigen blijft op de samenvatting (QS8-1036)', () => {
  it('focus klapt open als lijst met vinkjes en een vinkje wijzigt de keuze', async () => {
    const scherm = await toon();
    await open(scherm, t('vragenlijst.focus.vraag'));
    expect(vinkjes()).toHaveLength(12);
    await tik(vinkjes().find((v) => v.textContent === categorieLabels().nutrition), scherm);
    expect(laatste?.focus_areas).toEqual(['fitness', 'study', 'nutrition']);
    expect(onWijzig).not.toHaveBeenCalled();
    // De lijst blijft open: meerkeuze is meer dan één tik.
    expect(vinkjes()).toHaveLength(12);
  });

  it('bij drie gebieden weigert een vierde, en de lijst zegt waarom', async () => {
    const scherm = await toon({ ...PROFIEL, focus_areas: ['fitness', 'study', 'business'] });
    await open(scherm, t('vragenlijst.focus.vraag'));
    expect(scherm.tekst()).toContain(t('vragenlijst.focus.vol'));
    await tik(vinkjes().find((v) => v.textContent === categorieLabels().nutrition), scherm);
    expect(laatste?.focus_areas).toEqual(['fitness', 'study', 'business']);
    await tik(vinkjes().find((v) => v.textContent === categorieLabels().study), scherm);
    expect(laatste?.focus_areas).toEqual(['fitness', 'business']);
  });

  it('valkuil: meerdere vinkjes, zonder grens', async () => {
    const scherm = await toon();
    await open(scherm, t('vragenlijst.valkuil.vraag'));
    await tik(vinkjes().find((v) => v.textContent === valkuilLabels().all_or_nothing), scherm);
    expect(laatste?.what_breaks_it).toEqual(['forget', 'all_or_nothing']);
    expect(onWijzig).not.toHaveBeenCalled();
  });

  it('tijd kiezen zet het antwoord en sluit de lijst', async () => {
    const scherm = await toon();
    await open(scherm, t('vragenlijst.tijd.vraag'));
    await tik(radios().find((r) => r.textContent === minutenLabels()[60]), scherm);
    expect(laatste?.minutes_per_day).toBe(60);
    expect(radios()).toHaveLength(0);
    expect(onWijzig).not.toHaveBeenCalled();
  });

  it('gevoel: het eigen veld staat er alleen als de regel open is, en nog eens tikken haalt het voorstel weg', async () => {
    const scherm = await toon();
    expect(document.querySelectorAll('input')).toHaveLength(0);
    await open(scherm, t('vragenlijst.gevoel.regel'));
    expect(document.querySelectorAll('input')).toHaveLength(1);
    expect(scherm.tekst()).toContain(t('vragenlijst.gevoel.eigen_label'));
    await tik(radios().find((r) => r.textContent === gevoelLabels().calm), scherm);
    expect(laatste?.feeling).toBeNull();
    expect(document.querySelectorAll('input')).toHaveLength(0);
  });

  it('een te lange eigen tekst blijft zichtbaar als fout, ook dichtgeklapt', async () => {
    await toon({ ...PROFIEL, feeling_own: 'x'.repeat(200) });
    expect(document.body.textContent).toContain(t('vragenlijst.gevoel.eigen_te_lang', { max: 60 }));
  });

  it('de held blijft een knop naar de heldenvragen (V3 (b))', async () => {
    const scherm = await toon();
    await scherm.klik('Strix');
    expect(onWijzig).toHaveBeenCalledWith(EERSTE_HELDVRAAG);
  });

  it('grendel: geen knop behalve de held zet een stap, ook niet in een open lijst', async () => {
    const scherm = await toon();
    const vragen = ['focus.vraag', 'tijd.vraag', 'moment.vraag', 'valkuil.vraag', 'gevoel.regel'] as const;
    for (const v of vragen) {
      await open(scherm, t(`vragenlijst.${v}`));
      for (const el of [...vinkjes(), ...radios()]) await tik(el, scherm);
      // Een keuzelijst sluit na een keuze; een vinklijst niet. Sluit wat nog open staat.
      const nogOpen = document.querySelector<HTMLElement>('[aria-expanded="true"]');
      if (nogOpen !== null) await tik(nogOpen, scherm);
    }
    for (const el of [...document.querySelectorAll<HTMLElement>('[role="button"]')]) {
      if (el.textContent === 'Strix') continue;
      if (el.closest('[data-testid="toelichting"]') !== null) continue;
      await tik(el, scherm);
    }
    expect(onWijzig).not.toHaveBeenCalled();
    await scherm.klik('Strix');
    expect(onWijzig.mock.calls).toEqual([[EERSTE_HELDVRAAG]]);
  });
});
