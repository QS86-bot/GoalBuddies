// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * K37 (QS8-1066, besluit Quinten 24-12-2026): op /groep/nieuw staat de huddledag standaard op je eigen week-start,
 * ingeklapt achter "Wijzigen". Domeinregel 1: getoetst met drie verschillende week-starts.
 *
 * ⚠️ De belofte is wat er naar de server gaat (`huddle_day` in `maakGroep`), niet wat er op het scherm staat: een
 *    samenvatting die "maandag" zegt terwijl er zondag opgeslagen wordt, is precies de naad die deze test bewaakt.
 *
 * IJKING — met de hand, 24-12-2026: `useHuddledag()` negeert het profiel (blijft op 0) → de gevallen maandag en
 * woensdag rood (en de eigen keuze); de `gekozen ??` weg → alleen "een eigen keuze blijft staan" rood.
 */

const mocks = vi.hoisted(() => ({ weekStart: 1, gemaakt: [] as unknown[] }));

vi.mock('@/modules/auth', async () => ({
  ...(await vi.importActual<object>('@/modules/auth')),
  useProfiel: () => ({ profiel: { id: 'ik', tz: 'Europe/Amsterdam', week_start_day: mocks.weekStart } }),
}));

vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies')),
  maakGroep: async (invoer: unknown) => {
    mocks.gemaakt.push(invoer);
    return { ok: true, waarde: { id: 'g1' } };
  },
  legStandaardVast: async () => undefined,
}));

afterEach(() => {
  ruimAllesOp();
  mocks.gemaakt = [];
});

async function open() {
  const { default: NieuweGroep } = await import('../../app/groep/nieuw');
  return renderScherm(NieuweGroep);
}

const huddledagKeuze = () => document.querySelector(`[role="radiogroup"][aria-label="${t('groepnieuw.huddledag')}"]`);

describe('/groep/nieuw — de huddledag', () => {
  it.each([
    [1, 'maandag'],
    [3, 'woensdag'],
    [0, 'zondag'],
  ])('week-start %i: de huddledag is %s, ingeklapt, en zo gaat hij naar de server', async (dag, naam) => {
    mocks.weekStart = dag;
    const scherm = await open();

    expect(scherm.tekst().toLowerCase()).toContain(naam);
    expect(huddledagKeuze()).toBeNull();

    await scherm.klik(t('groepnieuw.aanmaken'));
    expect(mocks.gemaakt).toEqual([expect.objectContaining({ huddle_day: dag })]);
  });

  it('Wijzigen klapt de keuze open', async () => {
    const scherm = await open();
    expect(scherm.tekst()).not.toContain(t('groepnieuw.huddledag_hint'));
    await scherm.klik(t('groepnieuw.wijzigen'));
    expect(scherm.tekst()).toContain(t('groepnieuw.huddledag_hint'));
  });

  it('een eigen keuze blijft staan als het profiel daarna nog verandert', async () => {
    const { useHuddledag } = await import('@/schermen/groepnieuw');
    const { createElement } = await import('react');
    mocks.weekStart = 1;
    let kies: (d: 0 | 1 | 2 | 3 | 4 | 5 | 6) => void = () => undefined;
    const Proef = () => {
      const [dag, zet] = useHuddledag();
      kies = zet;
      return createElement('span', null, `dag=${dag}`);
    };
    const scherm = await renderScherm(Proef);
    expect(scherm.tekst()).toBe('dag=1');
    const { act } = await import('react');
    await act(async () => kies(5));
    mocks.weekStart = 3;
    await scherm.herrender();
    expect(scherm.tekst()).toBe('dag=5');
  });

  it('de bovenkop is "Nieuwe groep" (op het scherm in hoofdletters, K68), en de toestemmingsuitleg staat open boven de knop', async () => {
    const scherm = await open();
    expect(scherm.tekst()).toContain(t('groepnieuw.eyebrow'));
    expect(t('groepnieuw.eyebrow')).toBe('Nieuwe groep');
    expect(scherm.tekst()).toContain(t('toestemming.standaard_uitleg'));
  });
});
