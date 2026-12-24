// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { focus, renderScherm, router, routeParams, ruimAllesOp } from './scherm';

/**
 * Terug naar Samen na "Nieuwe groep maken" toont nooit een verouderde lege staat — QS8-844.
 *
 * ⚠️⚠️ **Wat er gebeurde.** "Nieuwe groep maken" doet `push('/groep/nieuw')`, en dat scherm
 *    keert terug met `replace('/doel/samen?…')`. Op de stapel van de root-`Stack` staan dan
 *    twee Samens, en de oude bleef gemount met wat hij bij het openen laadde. 📏 Gemeten in
 *    Chromium met expo-router 57.0.13 (06-12-2026, een mini-app met dezelfde `Stack` en
 *    dezelfde push/replace): browser-terug toonde de oude instantie met "Je hebt nog geen
 *    groep", terwijl de groep er al was. Wie dat ziet, maakt een tweede groep.
 *
 * ⚠️ **Wat deze test meet en wat niet.** Hij rendert het echte scherm en laat een terugkeer
 *    vuren via `focus.opnieuw()` (`tests/render/scherm.ts`). Of expo-router bij browser-terug
 *    echt een focus geeft, meet hij níét; dat is de meting hierboven, in een echte browser.
 *    Alleen de netwerkgrens is vervangen.
 *
 * Met de hand gebroken (06-12-2026), één mutatie per grendel:
 *   - `setBezoek(...)` uit het focuseffect → alle drie rood;
 *   - `key={bezoek}` weg → alle drie rood;
 *   - `bezoek` als dep van `useAsync` in plaats van als `key` (een herlaadbeurt die de oude
 *     data vasthoudt) → alleen "ook niet heel even" rood;
 *   - de `eerste`-ref weg (ook de eerste focus laadt) → alleen "laadt niet dubbel" rood.
 */

const DOEL = '00000000-0000-4000-8000-0000000000d1';

const mocks = vi.hoisted(() => ({
  groepen: [] as unknown[],
  wacht: null as Promise<void> | null,
  lezingen: 0,
}));

vi.mock('@/modules/auth', () => ({
  useProfiel: () => ({ profiel: { id: 'ik', tz: 'Europe/Amsterdam', display_name: 'Sam' } }),
}));

vi.mock('@/modules/goals', async () => ({
  ...(await vi.importActual<object>('@/modules/goals')),
  fetchDoel: async () => ({ category: 'gezondheid' }),
}));

vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies')),
  fetchMijnGroepen: async () => {
    mocks.lezingen += 1;
    if (mocks.wacht) await mocks.wacht;
    return mocks.groepen;
  },
  fetchGroepenVanDoel: async () => [],
  fetchBuddyzoekStand: async () => null,
  fetchBuddyzoekopdrachtenOver: async () => 4,
  fetchBuddyzoekAlternatieven: async () => [],
}));

const { default: Samen } = await import('../../app/doel/samen');

const GROEP = {
  id: 'g1',
  name: 'Ochtendlopers',
  zichtbaarheid: 'beschermd',
  invite_code: 'abc',
  organisatie_id: null,
  automatisch: false,
};

beforeEach(() => {
  routeParams.doel = DOEL;
  focus.aan = true;
  mocks.groepen = [];
  mocks.wacht = null;
  mocks.lezingen = 0;
});

afterEach(() => ruimAllesOp());

describe('terug naar Samen na een nieuwe groep', () => {
  it('na een terugkeer staat de groep er, en niet de lege staat', async () => {
    const scherm = await renderScherm(Samen);
    expect(scherm.tekst()).toContain(t('samen.leeg_titel'));

    await scherm.klik(t('samen.nieuwe_groep'));
    expect(router.push).toHaveBeenCalledWith(`/groep/nieuw?doel=${DOEL}`);

    // De groep bestaat nu; de gebruiker tikt terug naar deze (oude) instantie.
    mocks.groepen = [GROEP];
    await focus.opnieuw();
    await scherm.wacht();

    expect(scherm.tekst()).not.toContain(t('samen.leeg_titel'));
    expect(scherm.tekst()).toContain('Ochtendlopers');
  });

  it('ook niet heel even: tijdens het herladen staat de oude lege staat er niet', async () => {
    const scherm = await renderScherm(Samen);
    expect(scherm.tekst()).toContain(t('samen.leeg_titel'));

    let laat: () => void = () => {};
    mocks.wacht = new Promise<void>((klaar) => {
      laat = klaar;
    });
    mocks.groepen = [GROEP];
    await focus.opnieuw();

    expect(scherm.tekst()).not.toContain(t('samen.leeg_titel'));

    laat();
    await scherm.wacht();
    expect(scherm.tekst()).toContain('Ochtendlopers');
  });

  it('de eerste focus laadt niet dubbel; een terugkeer precies één keer opnieuw', async () => {
    const scherm = await renderScherm(Samen);
    await scherm.wacht();
    expect(mocks.lezingen).toBe(1);

    await focus.opnieuw();
    await scherm.wacht();
    expect(mocks.lezingen).toBe(2);
  });
});
