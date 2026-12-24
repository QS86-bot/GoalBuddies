// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Een uitgeschakelde gevulde knop in licht tekent geen verloop en staat op 0,75; in donker verandert er niets — QS8-1064.
 *
 * Besluit Quinten 24-12-2026: een uitgeschakelde gevulde knop in licht was te bleek. De kleurmeting staat in
 * `src/shared/theme/knop.test.ts`; die meet de effen `knop`, en deze toets legt vast dat er dan ook echt geen verloop
 * getekend wordt.
 *
 * ⚠️ Twee componenten tekenen een gevulde knop: `Button` met tekst, en `Pictogramknop` voor een hoofdknop met symbool (via
 *    `Symboolknop`). De eerste versie van deze toets las alleen de tekstknop, en de afdruk vond dat de tweede nog op 0,55
 *    stond. Daarom draait elke toets voor allebei.
 *
 * IJKING — met de hand (24-12-2026), elke mutatie apart en daarna teruggezet:
 *   A  `Button.tsx` tekent het verloop altijd                -> 'licht, uitgeschakeld' rood in de vijf C-rijen (tekst)
 *   B  `Pictogramknop.tsx` tekent het verloop altijd         -> 'licht, uitgeschakeld' rood in de vijf C-rijen (symbool)
 *   C  `Pictogramknop.tsx` weer vast op 0,55                 -> 'licht, uitgeschakeld' rood in alle zeven rijen (symbool)
 *   D  `Button.tsx` ook in donker zonder verloop             -> 'donker, uitgeschakeld' rood in de vijf C-rijen (tekst)
 *   E  `uitgeschakeldeDekking` geeft altijd 0,55             -> 'licht, uitgeschakeld' rood in alle veertien rijen
 */
vi.mock('expo-linear-gradient', async () => {
  const { createElement: h } = await import('react');
  return { LinearGradient: ({ colors }: { colors: readonly string[] }) => h('div', { 'data-verloop': colors.join(',') }) };
});
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const { ThemeProvider } = await import('@/shared/theme');
const { UITERLIJK_IDS, uiterlijk } = await import('@/shared/theme/uiterlijken');
const { STANDAARD_THEMAKEUZE } = await import('@/shared/theme/themes');
const { Button } = await import('@/shared/ui');

type Themakeuze = typeof STANDAARD_THEMAKEUZE;

function keuzeVoor(id: string, modus: 'donker' | 'licht'): Themakeuze {
  const [stijl, variant] = id.split('-') as [string, string | undefined];
  return { ...STANDAARD_THEMAKEUZE, stijl: stijl.toLowerCase() as Themakeuze['stijl'], kleurvariant: (variant ?? 'geen') as Themakeuze['kleurvariant'], weergave: modus };
}

type Vorm = 'tekst' | 'symbool';

async function toon(id: string, modus: 'donker' | 'licht', disabled: boolean, vorm: Vorm) {
  const props = { variant: 'primair', disabled, onPress: () => undefined, ...(vorm === 'symbool' ? { symbool: 'plus' } : {}) };
  await renderScherm(() =>
    createElement(ThemeProvider, { keuze: keuzeVoor(id, modus) } as never, createElement(Button, props as never, 'Opslaan')),
  );
  const knop = document.querySelector<HTMLElement>('[role=button]')!;
  return { verloop: knop.querySelector('[data-verloop]') !== null, dekking: getComputedStyle(knop).opacity };
}

afterEach(() => ruimAllesOp());

describe.each(UITERLIJK_IDS.flatMap((id) => (['tekst', 'symbool'] as const).map((v) => [id, v] as const)))('%s (%s)', (id, vorm) => {
  const heeftVerloop = (modus: 'donker' | 'licht') => uiterlijk(id, modus).verloop !== null;

  it('licht, uitgeschakeld: geen verloop en 0,75', async () => {
    expect(await toon(id, 'licht', true, vorm)).toEqual({ verloop: false, dekking: '0.75' });
  });

  it('licht, ingeschakeld: het verloop zoals het was', async () => {
    expect((await toon(id, 'licht', false, vorm)).verloop).toBe(heeftVerloop('licht'));
  });

  it('donker, uitgeschakeld: ongewijzigd, met verloop en 0,55', async () => {
    expect(await toon(id, 'donker', true, vorm)).toEqual({ verloop: heeftVerloop('donker'), dekking: '0.55' });
  });
});
