// @vitest-environment jsdom
/**
 * Doelen en Groep hebben precies één gevulde hoofdknop — QS8-1081 (besluit Quinten 24-12-2026; K02, K05, K54).
 *
 * ⚠️ **De belofte is "één gevulde knop per scherm", niet "deze knop is gevuld".** Daarom telt de toets elke knop op het
 *    hele scherm die gevuld is, en niet alleen de nieuwe. Een tweede gevulde knop die er later bijkomt (een lege staat,
 *    een foutstaat, een kaart) maakt hem rood, ook als hij in een ander bestand staat.
 *
 * ⚠️ **Gevuld is gemeten en niet afgeleid.** De vulling van een hoofdknop staat in de stijl die react-native-web op de
 *    knop zet. De toets rendert eerst een kale `<Button variant="primair">` en leest die kleur af; daarna telt hij de
 *    knoppen op het scherm met precies die achtergrond. Zo hangt de toets niet aan een kleurwaarde of een uiterlijk, en
 *    meet hij wat er getekend wordt, ook als een scherm een eigen gevulde knop zou bouwen.
 *
 * Echt zijn de schermen Doelen en Groep, `Paginakop`, `Button`, `Pictogramknop`, `EmptyState` en `AsyncView`; alleen
 * de netwerkgrens is vervangen.
 *
 * IJKING (24-12-2026, met de hand, één mutatie per grendel; welke toets omviel staat erbij):
 *   - Doelen: `metNieuw` altijd waar → alleen "Doelen leeg" rood (twee gevulde knoppen);
 *   - Groep: `toonAanmaken` altijd waar → alleen "Groep leeg" rood;
 *   - Doelen: "Nieuw doel" als symboolknop met tekst maar niet `primair` → "gevuld", "laden mislukt", "tijdens laden"
 *     rood, en de symbooltoets in `pictogramknoppen-qs8-912.test.ts`;
 *   - Groep: idem voor "Nieuwe groep" → "gevuld" en "laden mislukt" rood, en de symbooltoets;
 *   - Doelen: `symbool="plus"` weg → de symbooltoets en "gevuld" rood.
 *
 * ⚠️ Het symbool "plus" toetst dit bestand niet: de pictogrammen zijn onder jsdom een lege mock (`tests/render/scherm.ts`).
 *    Dat het "plus" is, staat in `tests/beloftes/pictogramknoppen-qs8-912.test.ts`.
 */
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
import { renderScherm, router, ruimAllesOp } from './scherm';

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const net = vi.hoisted(() => ({
  doelen: [] as unknown[],
  doelenFout: false,
  doelenHangt: false,
  groepen: [] as unknown[],
  groepenFout: false,
}));

const nooit = () => new Promise<never>(() => undefined);

vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<object>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: { week_start_day: 1, tz: 'Europe/Amsterdam' } }),
}));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<object>()),
  fetchDoelen: async () => {
    if (net.doelenHangt) return nooit();
    if (net.doelenFout) throw new Error('stuk');
    return { rijen: net.doelen, totaal: net.doelen.length, meer: false };
  },
  fetchRisicos: async () => new Map(),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<object>()),
  useTeBeoordelen: () => ({ aantal: 0, mislukt: false }),
}));
vi.mock('@/schermen/belofte', () => ({ Belofteverwijzing: () => null, verwijzingsdoel: () => null }));
vi.mock('@/schermen/groep', () => ({
  laadGroepenlijst: async () => {
    if (net.groepenFout) throw new Error('stuk');
    return { groepen: net.groepen, secties: null };
  },
  GroepUitlegKaart: () => null,
}));
vi.mock('@/schermen/klassementen', () => ({ AlleKlassementenKnop: () => null }));

const { default: Doelen } = await import('../../app/(tabs)/doelen');
const { default: GroepTab } = await import('../../app/(tabs)/groep');
const { Button } = await import('../../src/shared/ui/Button');

/** De achtergrond van een gevulde hoofdknop, gemeten aan een kale `<Button variant="primair">`. */
async function vulkleur(): Promise<string> {
  await renderScherm(() => h(Button, { variant: 'primair', onPress: () => undefined, children: 'IJk' }));
  const knop = document.querySelector<HTMLElement>('[role="button"]');
  const kleur = knop ? getComputedStyle(knop).backgroundColor : '';
  ruimAllesOp();
  expect(kleur, 'de ijkknop heeft een vulling').not.toBe('');
  return kleur;
}

/** De namen van alle gevulde knoppen op het scherm. */
function gevuld(kleur: string): string[] {
  return [...document.querySelectorAll<HTMLElement>('[role="button"]')]
    .filter((el) => getComputedStyle(el).backgroundColor === kleur)
    .map((el) => el.getAttribute('aria-label') ?? el.textContent ?? '');
}

let KLEUR = '';
beforeEach(async () => {
  net.doelen = [];
  net.doelenFout = false;
  net.doelenHangt = false;
  net.groepen = [];
  net.groepenFout = false;
  KLEUR = await vulkleur();
});
afterEach(() => ruimAllesOp());

const DOEL = { id: 'd1', title: 'Halve marathon', status: 'active', category: 'other', target_date: null };
const GROEP = { id: 'g1', name: 'Lopers', huddle_day: 1, tz: 'Europe/Amsterdam', zichtbaarheid: 'beschermd', status: 'active' };

describe('Doelen: precies één gevulde hoofdknop', () => {
  it('gevuld: "Nieuw doel" met plus, naar de Doelcoach', async () => {
    net.doelen = [DOEL];
    const scherm = await renderScherm(Doelen);
    expect(scherm.tekst()).toContain('Halve marathon');
    expect(gevuld(KLEUR)).toEqual([t('doelen.nieuw')]);
    const knop = document.querySelector<HTMLElement>(`[role="button"][aria-label="${t('doelen.nieuw')}"]`);
    expect(knop?.textContent, 'de tekst staat naast het symbool (K54)').toContain(t('doelen.nieuw'));
    await scherm.klik(t('doelen.nieuw'));
    expect(router.push).toHaveBeenLastCalledWith('/doel/plan');
  });

  it('leeg: alleen de Doelcoach van de lege staat is gevuld (K05)', async () => {
    const scherm = await renderScherm(Doelen);
    expect(scherm.tekst()).toContain(t('doelen.leeg_titel'));
    expect(gevuld(KLEUR)).toEqual([t('doelen.leeg_coach')]);
  });

  it('laden mislukt: nog steeds één', async () => {
    net.doelenFout = true;
    const scherm = await renderScherm(Doelen);
    expect(scherm.tekst()).toContain(t('laden.kop_mislukt'));
    expect(gevuld(KLEUR)).toHaveLength(1);
  });

  it('tijdens laden: "Nieuw doel" staat er al', async () => {
    net.doelenHangt = true;
    await renderScherm(Doelen);
    expect(gevuld(KLEUR)).toEqual([t('doelen.nieuw')]);
  });
});

describe('Groep: precies één gevulde hoofdknop', () => {
  it('gevuld: "Nieuwe groep" met plus, naar het aanmaken', async () => {
    net.groepen = [GROEP];
    const scherm = await renderScherm(GroepTab);
    expect(scherm.tekst()).toContain('Lopers');
    expect(gevuld(KLEUR)).toEqual([t('groepen.nieuw')]);
    await scherm.klik(t('groepen.nieuw'));
    expect(router.push).toHaveBeenLastCalledWith('/groep/nieuw');
  });

  it('leeg: alleen "Groep aanmaken" van de lege staat is gevuld (K05)', async () => {
    const scherm = await renderScherm(GroepTab);
    expect(scherm.tekst()).toContain(t('groepen.leeg_titel'));
    expect(gevuld(KLEUR)).toEqual([t('groepen.aanmaken')]);
  });

  it('laden mislukt: nog steeds één', async () => {
    net.groepenFout = true;
    const scherm = await renderScherm(GroepTab);
    expect(scherm.tekst()).toContain(t('laden.kop_mislukt'));
    expect(gevuld(KLEUR)).toHaveLength(1);
  });
});
