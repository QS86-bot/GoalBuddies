// @vitest-environment jsdom
/**
 * K28-nazorg — QS8-1078. Drie plekken waar een fout iets anders zei dan wat er waar is.
 *
 *   1  Ontdek, "meer laden": een `Error` droeg zijn technische `message` naar het scherm.
 *   2  De Groepskaart: bij een tellerfout zei het schermlezerlabel nog dat er "nog niets" was.
 *   3  De onboarding: geen profiel toonde een lege staat met "je doelen en je groepen staan er nog".
 *
 * IJKING, met de hand, 30-12-2026 (mutatie → de toets die omviel):
 *   A  in `app/groep/ontdek.tsx` `setMeerFout(true)` terug naar het tonen van `f.message`
 *      → 'toont bij een mislukte volgende pagina de catalogustekst en nooit de technische'
 *   B  in `groepskaartTeksten.ts` de tak op `tellerMislukt` weg
 *      → 'zegt bij een tellerfout dat de teller niet geladen kon worden'
 *   D  in `app/groep/ontdek.tsx` de beginsleutel van `vervolg` terug naar `sleutel`
 *      → 'staat er als de eerste pagina meer belooft', en toets 1 ook: de knop is er niet
 *   C  in `MetOnboardingProfiel.tsx` de uitleg terug naar `onboarding.profiel_leeg_tekst`
 *      → 'toont bij geen profiel de gedeelde foutvorm met een eigen zin'
 */
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

const TECHNISCH = 'PGRST301: JWT expired at relation "groups" (42501)';

const mocks = vi.hoisted(() => ({
  pagina: (_: number): Promise<unknown> => Promise.resolve({ rijen: [], totaal: 0, meer: false }),
  profiel: { profiel: null as unknown, loading: false, herlaad: (): void => undefined },
  gemeld: [] as unknown[],
}));

vi.mock('@/lib/observability', () => ({ reportError: (f: unknown) => void mocks.gemeld.push(f) }));
vi.mock('../../src/lib/observability', () => ({ reportError: (f: unknown) => void mocks.gemeld.push(f) }));
vi.mock('@/modules/auth', () => ({ useProfiel: () => mocks.profiel }));
vi.mock('@/modules/buddies', async (importOriginal) => {
  const echt = await importOriginal<Record<string, unknown>>();
  return {
    ...echt,
    fetchOntdekteGroepen: (_c: unknown, _t: unknown, opties: { pagina?: number } = {}) => mocks.pagina(opties.pagina ?? 0),
    fetchVerzoekenOver: () => Promise.resolve(null),
    fetchMijnOpenAanvragen: () => Promise.resolve([]),
  };
});

const { default: GroepenOntdekken } = await import('../../app/groep/ontdek');
const { Groepskaart } = await import('../../src/shared/ui/Groepskaart');
const { MetOnboardingProfiel } = await import('../../src/schermen/onboarding/MetOnboardingProfiel');

const groep = {
  groupId: 'g-1', naam: 'Hardlopers', omschrijving: 'Samen rennen', categorie: 'beweging', voertaal: 'nl',
  leden: 3, maxLeden: 8, beschermd: true,
};

beforeEach(() => {
  mocks.gemeld = [];
  mocks.profiel = { profiel: null, loading: false, herlaad: () => undefined };
});
afterEach(() => ruimAllesOp());

describe('1. Ontdek: meer laden', () => {
  it('toont bij een mislukte volgende pagina de catalogustekst en nooit de technische', async () => {
    mocks.pagina = (p) =>
      p === 0 ? Promise.resolve({ rijen: [groep], totaal: 30, meer: true }) : Promise.reject(new Error(TECHNISCH));
    const s = await renderScherm(() => h(GroepenOntdekken));
    await s.klik(t('ontdek.meer'));
    await s.wacht();

    expect(s.tekst()).toContain(t('ontdek.laden_mislukt'));
    expect(s.tekst()).not.toContain(TECHNISCH);
    expect(s.tekst()).not.toContain('PGRST301');
    // De technische melding gaat naar het logboek.
    expect(mocks.gemeld.some((f) => f instanceof Error && f.message === TECHNISCH)).toBe(true);
  });
});

describe('1b. Ontdek: de knop "Meer groepen" bij het standaardfilter', () => {
  it('staat er als de eerste pagina meer belooft, en laadt de volgende', async () => {
    const tweede = { ...groep, groupId: 'g-2', naam: 'Zwemmers' };
    mocks.pagina = (p) =>
      Promise.resolve(p === 0 ? { rijen: [groep], totaal: 2, meer: true } : { rijen: [tweede], totaal: 2, meer: false });
    const s = await renderScherm(() => h(GroepenOntdekken));
    expect(s.knoppen()).toContain(t('ontdek.meer'));
    await s.klik(t('ontdek.meer'));
    await s.wacht();
    expect(s.tekst()).toContain('Zwemmers');
    expect(s.knoppen()).not.toContain(t('ontdek.meer'));
  });
});

describe('2. De Groepskaart: het schermlezerlabel', () => {
  const label = () => document.querySelector('[data-testid="groepskaart"]')?.getAttribute('aria-label') ?? '';

  it('zegt bij een tellerfout dat de teller niet geladen kon worden, en nooit dat er niets is', async () => {
    await renderScherm(() => h(Groepskaart, { teller: 'fout', leden: 3, uitnodiging: null }));
    expect(label()).toBe(t('groepskaart.a11y_teller_weg', { leden: t('groepskaart.leden_meer', { n: 3 }) }));
    expect(label()).not.toContain(t('groepskaart.nog_niets'));
  });

  it('zegt bij een geladen teller op nul wel dat er nog niets is', async () => {
    await renderScherm(() => h(Groepskaart, { teller: { weken: 0, mijlpalen: 0 }, leden: 3, uitnodiging: null }));
    expect(label()).toContain(t('groepskaart.nog_niets'));
    expect(label()).not.toBe(t('groepskaart.a11y_teller_weg', { leden: t('groepskaart.leden_meer', { n: 3 }) }));
  });
});

describe('3. De onboarding zonder profiel', () => {
  const formulier = () => h('span', null, 'het formulier');

  it('toont bij geen profiel de gedeelde foutvorm met een eigen zin en "Opnieuw proberen"', async () => {
    const herlaad = vi.fn();
    mocks.profiel = { profiel: null, loading: false, herlaad };
    const s = await renderScherm(() => h(MetOnboardingProfiel, { children: formulier() }));

    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(s.tekst()).toContain(t('onboarding.profiel_leeg_titel'));
    expect(s.tekst()).toContain(t('onboarding.profiel_fout_tekst'));
    expect(s.tekst()).not.toContain(t('onboarding.profiel_leeg_tekst'));
    expect(s.tekst()).not.toContain('het formulier');
    await s.klik(t('laden.opnieuw'));
    expect(herlaad).toHaveBeenCalledTimes(1);
  });

  it('laat het formulier staan zodra er een profiel is', async () => {
    mocks.profiel = { profiel: { id: 'u-1' }, loading: false, herlaad: () => undefined };
    const s = await renderScherm(() => h(MetOnboardingProfiel, { children: formulier() }));
    expect(s.tekst()).toContain('het formulier');
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(0);
  });

  it('toont tijdens het laden geen fout', async () => {
    mocks.profiel = { profiel: null, loading: true, herlaad: () => undefined };
    const s = await renderScherm(() => h(MetOnboardingProfiel, { children: formulier() }));
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(0);
    expect(s.tekst()).not.toContain(t('onboarding.profiel_leeg_titel'));
  });
});
