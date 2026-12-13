// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De stand van het meldingenpaneel tegen de server en tegen een snelle klik — QS8-857.
 *
 * ⚠️ **Punt 2 van het issue: de eerste lezing overschrijft geen klik.** Bij het openen leest het paneel de stand
 *    uit de browser en de server (`standMetAbonnement()`). Drukt de gebruiker op "uitzetten" voordat die lezing
 *    terug is, dan is wat de klik zette nieuwer. Zonder de ref zag hij daarna weer "aan", terwijl rij en abonnement
 *    weg waren.
 *
 * ⚠️ **Punt 1 op de naad: het paneel geeft de serverlezing ook echt door.** `standMetAbonnement()` toetst zelf dat
 *    een abonnement zonder rij `uit` is; hier staat dat het paneel `pushTokenOpServer` meegeeft.
 *
 * IJKING — met de hand, 06-12-2026, één mutatie per grendel:
 *    - `&& !gehandeld.current` weg in `useStandMetAbonnement` → alleen "een klik op uitzetten wint…" rood;
 *    - `pushTokenOpServer` vervangen door `() => Promise.resolve(true)` in het paneel → alleen "toont uit als het
 *      abonnement er is maar de rij op de server niet" rood.
 */

const SLEUTEL = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';

const mocks = vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  return {
    opServer: vi.fn<(endpoint: string) => Promise<boolean | null>>(),
    verwijderd: vi.fn<() => Promise<void>>(),
  };
});

vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<object>()),
  clientEnv: () => ({ vapidPublicKey: SLEUTEL }),
}));
// ⚠️ Alleen de netwerkgrens: de rij op de server en het weghalen ervan. De beslislogica blijft echt.
vi.mock('@/modules/notifications', async (orig) => ({
  ...(await orig<object>()),
  pushTokenOpServer: mocks.opServer,
  verwijderPushToken: mocks.verwijderd,
}));

/** Een browser met toestemming en een abonnement. De eerste `getRegistration()` wacht tot `laatLezingDoor()`. */
function browserMetAbonnement() {
  const abonnement = { endpoint: 'https://push.example.test/a', unsubscribe: () => Promise.resolve(true) };
  const registratie = { pushManager: { getSubscription: () => Promise.resolve(abonnement) } };
  let laatDoor: (r: typeof registratie) => void = () => undefined;
  const eersteLezing = new Promise<typeof registratie>((klaar) => {
    laatDoor = klaar;
  });
  let aanroepen = 0;

  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: () => {
        aanroepen += 1;
        return aanroepen === 1 ? eersteLezing : Promise.resolve(registratie);
      },
    },
  });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: () => Promise.resolve('granted') });

  return { laatLezingDoor: () => laatDoor(registratie) };
}

async function renderPaneel() {
  const { Meldingen } = await import('@/schermen/instellingen/MeldingenPaneel');
  return renderScherm(() => createElement(Meldingen, { userId: 'u1' }));
}

describe('de stand van het meldingenpaneel — QS8-857', () => {
  beforeEach(() => {
    mocks.opServer.mockReset();
    mocks.verwijderd.mockReset();
    mocks.verwijderd.mockResolvedValue(undefined);
  });

  afterEach(() => {
    ruimAllesOp();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('een klik op uitzetten wint van de eerste lezing die daarna pas binnenkomt', async () => {
    mocks.opServer.mockResolvedValue(true);
    const browser = browserMetAbonnement();
    const s = await renderPaneel();

    // Toestemming staat op granted, dus vóór de lezing toont het paneel "aan".
    await s.klik(t('profiel.meldingen_uitzetten'));
    expect(s.tekst()).toContain(t('profiel.meldingen_uit_gelukt'));
    expect(mocks.verwijderd).toHaveBeenCalledTimes(1);

    // Nu komt de lezing van het openen binnen, en die zag nog een abonnement en een rij.
    browser.laatLezingDoor();
    await s.wacht();
    await s.wacht();

    expect(s.knoppen()).toContain(t('profiel.meldingen_aanzetten'));
    expect(s.knoppen()).not.toContain(t('profiel.meldingen_uitzetten'));
  });

  it('toont uit als het abonnement er is maar de rij op de server niet', async () => {
    mocks.opServer.mockResolvedValue(false);
    const browser = browserMetAbonnement();
    const s = await renderPaneel();

    browser.laatLezingDoor();
    await s.wacht();
    await s.wacht();

    expect(mocks.opServer).toHaveBeenCalledWith('https://push.example.test/a');
    expect(s.tekst()).toContain(t('profiel.meldingen_uit'));
    expect(s.knoppen()).toContain(t('profiel.meldingen_aanzetten'));
    expect(s.knoppen()).not.toContain(t('profiel.meldingen_uitzetten'));
  });
});
