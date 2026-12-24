// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, router, routeParams, ruimAllesOp } from './scherm';

/**
 * `/doel/samen` zonder bestaand doel toont een lege staat met een weg terug — QS8-1055.
 *
 * ⚠️ **De belofte is dat je nooit op een spinner blijft staan en nooit iets kunt delen dat niet bestaat.**
 *    Zonder `?doel=` bleef het scherm laden (`useAsync(null)` blijft op "laden"); met een onbekend id stonden
 *    je groepen er met een koppelknop. 📏 Allebei gemeten tegen de lokale stack op 23-12-2026.
 *
 * Alleen de netwerkgrens is vervangen; het scherm is het echte.
 *
 * Met de hand gebroken (23-12-2026), één mutatie per grendel:
 *   - `doelId === '' ||` uit de vroege `return` → "zonder parameter" rood;
 *   - `|| data?.doelBestaat === false` weg → "onbekend" en "geen uuid" rood;
 *   - de `z.guid()`-toets weg → alleen "geen uuid" rood;
 *   - `!eersteLading &&` bij `Buddyzoek` weg → alleen "tijdens het laden" rood.
 */

const DOEL = '00000000-0000-4000-8000-0000000000d1';

const mocks = vi.hoisted(() => ({
  doel: null as unknown,
  wacht: null as Promise<void> | null,
  gelezen: [] as string[],
}));

vi.mock('@/modules/auth', () => ({
  useProfiel: () => ({ profiel: { id: 'ik', tz: 'Europe/Amsterdam', display_name: 'Sam' } }),
}));

vi.mock('@/modules/goals', async () => ({
  ...(await vi.importActual<object>('@/modules/goals')),
  fetchDoel: async (id: string) => {
    mocks.gelezen.push(id);
    if (mocks.wacht) await mocks.wacht;
    return mocks.doel;
  },
}));

vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies')),
  fetchMijnGroepen: async () => [{ id: 'g1', name: 'Ochtendlopers', zichtbaarheid: 'beschermd' }],
  fetchGroepenVanDoel: async () => [],
  fetchBuddyzoekStand: async () => null,
  fetchBuddyzoekopdrachtenOver: async () => 4,
  fetchBuddyzoekAlternatieven: async () => [],
}));

const { default: Samen } = await import('../../app/doel/samen');

function zonderDoelStaatEr(tekst: string): void {
  expect(tekst).toContain(t('samen.geen_doel_titel'));
  expect(tekst).toContain(t('samen.naar_doelen'));
  expect(tekst).not.toContain('Ochtendlopers');
}

beforeEach(() => {
  delete routeParams.doel;
  mocks.doel = null;
  mocks.wacht = null;
  mocks.gelezen = [];
});

afterEach(() => ruimAllesOp());

describe('/doel/samen zonder bestaand doel', () => {
  it('zonder parameter: een lege staat met een weg terug, en geen spinner', async () => {
    const scherm = await renderScherm(Samen);

    zonderDoelStaatEr(scherm.tekst());
    expect(document.body.querySelector('[role="progressbar"]')).toBeNull();
    await scherm.klik(t('samen.naar_doelen'));
    expect(router.replace).toHaveBeenCalledWith('/doelen');
  });

  it('een onbekend doel: dezelfde lege staat, geen groepen om aan te koppelen', async () => {
    routeParams.doel = DOEL;
    const scherm = await renderScherm(Samen);
    await scherm.wacht();

    expect(mocks.gelezen).toContain(DOEL);
    zonderDoelStaatEr(scherm.tekst());
  });

  it('geen uuid: dezelfde lege staat, zonder de database te vragen', async () => {
    routeParams.doel = 'abc';
    const scherm = await renderScherm(Samen);
    await scherm.wacht();

    zonderDoelStaatEr(scherm.tekst());
    expect(mocks.gelezen).toEqual([]);
  });

  it('tijdens het laden staat er nog geen buddyzoek-kaart', async () => {
    routeParams.doel = DOEL;
    mocks.wacht = new Promise<void>(() => undefined);
    const scherm = await renderScherm(Samen);

    expect(scherm.tekst()).not.toContain(t('buddyzoek.titel'));
  });

  it('een bestaand doel toont gewoon de groepen', async () => {
    routeParams.doel = DOEL;
    mocks.doel = { category: 'gezondheid' };
    const scherm = await renderScherm(Samen);
    await scherm.wacht();

    expect(scherm.tekst()).toContain('Ochtendlopers');
    expect(scherm.tekst()).not.toContain(t('samen.geen_doel_titel'));
  });
});
