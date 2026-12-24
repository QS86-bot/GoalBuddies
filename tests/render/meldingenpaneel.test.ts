// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Het meldingenpaneel zelf, en niet alleen de datalaag eronder — QS8-858.
 *
 * ⚠️⚠️ **De belofte van QS8-117 is een eigenschap van de klik, en de klik begint in het paneel.**
 *    `webpush-registratie.test.ts` bewijst dat `zetMeldingenAan()` `requestPermission()` als eerste aanroept,
 *    zonder `await` ervoor. Maar wat de browser ziet, is de `onPress` van de knop: `zetAan()` in
 *    `MeldingenPaneel.tsx`. Komt daar ooit iets vóór dat wacht (een sessiecheck, een analytics-aanroep), dan valt
 *    de vraag buiten de gebruikersklik. iOS zegt dan nee zonder prompt, en dat is daar alleen te herstellen door
 *    de app opnieuw te installeren. De test van de datalaag blijft dan groen; deze niet.
 *
 * ⚠️ **"Binnen de klik" wordt gemeten als: tijdens de synchrone `click()`.** De nep-`requestPermission` noteert
 *    of hij aangeroepen werd terwijl `click()` nog liep. Een `await` op een al opgeloste waarde ervoor verschuift
 *    de aanroep naar een microtaak ná de klik, en dat is precies wat Safari niet meer als klik telt.
 *
 * ⚠️ **De tweede belofte: toestemming zonder abonnement is `uit`.** Dat beslist `standMetAbonnement()`, en die
 *    heeft zijn eigen tests. Wat hier getoetst wordt, is dat het paneel hem ook gebruikt
 *    (`useStandMetAbonnement`). Zonder die aanroep toont het scherm "aan" en alleen de knop "uitzetten", en dan
 *    komt er nooit een melding: de leugen van QS8-377.
 *
 * IJKING — met de hand, 06-12-2026, één mutatie per grendel:
 *    - `await Promise.resolve();` als eerste regel van `zetAan()` → alleen "vraagt toestemming binnen de klik" rood;
 *    - de regel `useStandMetAbonnement(sleutel, setStand, gehandeld);` weg → alleen "toont uit bij toestemming zonder
 *      abonnement" rood.
 *
 * ⚠️ Sinds QS8-1065 staat de klik in een gedeelde hook (`useMeldingenstand.ts`) en heeft hij twee aanroepers: het paneel
 *    en de kaart "Hoor het meteen" op Vandaag. Beide worden hier in de klik gemeten.
 */

const SLEUTEL = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';

vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
});

vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<object>()),
  clientEnv: () => ({ vapidPublicKey: SLEUTEL }),
}));

interface Nepbrowser {
  /** Elke aanroep van `requestPermission`, met of hij binnen de synchrone klik viel. */
  readonly vragen: boolean[];
  inKlik: boolean;
}

/**
 * Een browser die push kan, met toestemming `toestemming` en zonder abonnement. De worker registreert nooit
 * (de belofte blijft openstaan), zodat de klik na de toestemming nergens heen loopt en de test alleen de vraag ziet.
 */
function nepBrowser(toestemming: NotificationPermission): Nepbrowser {
  const browser: Nepbrowser = { vragen: [], inKlik: false };
  const registratie = { pushManager: { getSubscription: () => Promise.resolve(null) } };

  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register: () => new Promise(() => undefined),
      getRegistration: () => Promise.resolve(registratie),
    },
  });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', {
    permission: toestemming,
    requestPermission: () => {
      browser.vragen.push(browser.inKlik);
      return Promise.resolve('denied');
    },
  });
  return browser;
}

async function renderPaneel() {
  const { Meldingen } = await import('@/schermen/instellingen/MeldingenPaneel');
  return renderScherm(() => createElement(Meldingen, { userId: 'u1' }));
}

describe('het meldingenpaneel — QS8-858', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    ruimAllesOp();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('vraagt toestemming binnen de klik op "aanzetten", zonder iets ervoor dat wacht', async () => {
    const browser = nepBrowser('default');
    await renderPaneel();

    const knop = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
      (e) => e.getAttribute('aria-label') === t('profiel.meldingen_aanzetten'),
    );
    expect(knop).toBeDefined();

    await act(async () => {
      browser.inKlik = true;
      knop?.click();
      browser.inKlik = false;
    });

    // Precies één vraag, en die viel tijdens de synchrone klik.
    expect(browser.vragen).toEqual([true]);
  });

  it('toont uit, met de knop "aanzetten", bij toestemming zonder abonnement', async () => {
    nepBrowser('granted');
    const s = await renderPaneel();
    await s.wacht();

    expect(s.tekst()).toContain(t('profiel.meldingen_uit'));
    expect(s.tekst()).not.toContain(t('profiel.meldingen_aan'));
    expect(s.knoppen()).toContain(t('profiel.meldingen_aanzetten'));
    expect(s.knoppen()).not.toContain(t('profiel.meldingen_uitzetten'));
  });
});

/** Vandaag met één ingediende week en een buddy: de stand waarin de meldingenkaart verschijnt. */
async function renderKaart() {
  const { NaIndienenKaart } = await import('@/schermen/vandaag/NaIndienenKaart');
  const v = {
    userId: 'u1',
    loading: false,
    error: null,
    weekdoelen: [{ id: 'w1', goal_id: 'd1', status: 'pending' }],
    zonderBeoordelaar: new Set<string>(),
    wachtend: { weken: [], zonderBeoordelaar: new Set<string>() },
    standen: new Map(),
    standenStatus: 'klaar',
  };
  return renderScherm(() => createElement(NaIndienenKaart, { v: v as never }));
}

describe('de kaart "Hoor het meteen" op Vandaag — QS8-1065', () => {
  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
  });

  afterEach(() => {
    ruimAllesOp();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('vraagt toestemming binnen de klik, zonder iets ervoor dat wacht', async () => {
    const browser = nepBrowser('default');
    const s = await renderKaart();
    await s.wacht();

    const knop = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
      (e) => e.textContent === t('naindienen.meldingen_aanzetten'),
    );
    expect(knop).toBeDefined();

    await act(async () => {
      browser.inKlik = true;
      knop?.click();
      browser.inKlik = false;
    });

    expect(browser.vragen).toEqual([true]);
  });

  it('komt na "niet nu" niet terug', async () => {
    nepBrowser('default');
    const s = await renderKaart();
    await s.wacht();
    const nietNu = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find(
      (e) => e.textContent === t('naindienen.niet_nu'),
    );
    await act(async () => nietNu?.click());
    expect(s.tekst()).not.toContain(t('naindienen.meldingen_kop'));
    ruimAllesOp();

    const opnieuw = await renderKaart();
    await opnieuw.wacht();
    expect(opnieuw.tekst()).not.toContain(t('naindienen.meldingen_kop'));
  });

  it('toont niets als de toestemming geweigerd is', async () => {
    nepBrowser('denied');
    const s = await renderKaart();
    await s.wacht();
    expect(s.tekst()).not.toContain(t('naindienen.meldingen_kop'));
  });
});
