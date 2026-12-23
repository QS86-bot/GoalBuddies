import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  abonnementNaarToken,
  meldingenstand,
  standMetAbonnement,
  zetMeldingenAan,
  zetMeldingenUit,
  type Pushomgeving,
  type Webabonnement,
} from './webpush-registratie';
import { ABONNEER_TERMIJN_MS, LEES_TERMIJN_MS, REGISTREER_TERMIJN_MS } from './termijn';

/**
 * De vijf standen uit QS8-124, en vooral de volgorde ertussen. Een test die
 * alleen "meldingen kunnen aan" bewijst niets — het risico zit in de gevallen
 * waarin we een knop tonen die gegarandeerd stukloopt, of een configuratiefout
 * voorschotelen aan iemand die toch al geweigerd heeft.
 */

const KAN_ALLES: Pushomgeving = {
  serviceWorker: true,
  pushManager: true,
  notificatie: true,
  toestemming: 'default',
  sleutel: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U',
};

describe('meldingenstand — wanneer mag de knop er staan', () => {
  it('zegt "uit" als alles kan en er nog niets gevraagd is', () => {
    expect(meldingenstand(KAN_ALLES)).toBe('uit');
  });

  it('zegt "aan" zodra toestemming er al is', () => {
    expect(meldingenstand({ ...KAN_ALLES, toestemming: 'granted' })).toBe('aan');
  });
});

describe('meldingenstand — de gevallen waarin er géén knop hoort', () => {
  /**
   * ⚠️ Elk van de drie ontbrekende API's telt apart. Een browser die wel een
   *    service worker heeft maar geen PushManager bestaat echt — dat was Safari
   *    op macOS vóór 16.
   */
  it.each([
    ['zonder service worker', { serviceWorker: false }],
    ['zonder PushManager', { pushManager: false }],
    ['zonder Notification', { notificatie: false }],
  ])('%s is niet-ondersteund', (_naam, verschil) => {
    expect(meldingenstand({ ...KAN_ALLES, ...verschil })).toBe('niet-ondersteund');
  });

  it('zegt "geweigerd" als de gebruiker ooit nee zei', () => {
    expect(meldingenstand({ ...KAN_ALLES, toestemming: 'denied' })).toBe('geweigerd');
  });

  it('zegt "geen-sleutel" als de VAPID-sleutel ontbreekt', () => {
    expect(meldingenstand({ ...KAN_ALLES, sleutel: undefined })).toBe('geen-sleutel');
  });

  /** Een lege string in `.env` is hetzelfde als geen sleutel, en zo hoort hij ook te tellen. */
  it('telt een lege of witruimte-sleutel als geen sleutel', () => {
    expect(meldingenstand({ ...KAN_ALLES, sleutel: '' })).toBe('geen-sleutel');
    expect(meldingenstand({ ...KAN_ALLES, sleutel: '   ' })).toBe('geen-sleutel');
  });
});

describe('meldingenstand — de volgorde tussen de uitzonderingen', () => {
  /**
   * ⚠️ "Niet ondersteund" wint van alles. Zonder deze volgorde zou een browser
   *    zonder PushManager te horen krijgen dat de sleutel ontbreekt, en dan gaat
   *    er iemand een deployprobleem zoeken dat er niet is.
   */
  it('laat niet-ondersteund winnen van een ontbrekende sleutel', () => {
    expect(meldingenstand({ ...KAN_ALLES, pushManager: false, sleutel: undefined })).toBe(
      'niet-ondersteund',
    );
  });

  /**
   * ⚠️ Geweigerd wint van een ontbrekende sleutel: wie geweigerd heeft kan het
   *    toch niet aanzetten, dus een configuratiemelding is voor hem ruis.
   */
  it('laat geweigerd winnen van een ontbrekende sleutel', () => {
    expect(meldingenstand({ ...KAN_ALLES, toestemming: 'denied', sleutel: undefined })).toBe(
      'geweigerd',
    );
  });

  /**
   * ⚠️ En een ontbrekende sleutel wint van "uit". Anders tonen we een knop die
   *    gegarandeerd op `subscribe()` stukloopt, en dan lijkt het de gebruiker
   *    zijn schuld.
   */
  it('laat een ontbrekende sleutel winnen van uit', () => {
    expect(meldingenstand({ ...KAN_ALLES, toestemming: 'default', sleutel: undefined })).toBe(
      'geen-sleutel',
    );
  });
});

function abonnement(p256dh: ArrayBuffer | null, auth: ArrayBuffer | null): Webabonnement {
  return {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
    getKey: (naam) => (naam === 'p256dh' ? p256dh : auth),
  };
}

const P256DH = new Uint8Array([4, 1, 2, 3]).buffer;
const AUTH = new Uint8Array([9, 8, 7, 6]).buffer;

describe('abonnementNaarToken', () => {
  it('levert endpoint, platform en beide sleutels in base64url', () => {
    expect(abonnementNaarToken(abonnement(P256DH, AUTH))).toEqual({
      token: 'https://fcm.googleapis.com/fcm/send/abc123',
      platform: 'web',
      p256dh: 'BAECAw',
      auth: 'CQgHBg',
    });
  });

  /**
   * ⚠️ Dit is de belangrijkste van de drie. Zonder `p256dh` en `auth` kun je een
   *    browser niets sturen (RFC 8291) en weigert de CHECK uit migratie 0062 de
   *    rij. Een verzoek dat gegarandeerd wordt afgewezen sturen we niet.
   */
  it.each([
    ['zonder p256dh', null, AUTH],
    ['zonder auth', P256DH, null],
    ['zonder beide', null, null],
  ])('geeft %s null terug', (_naam, p, a) => {
    expect(abonnementNaarToken(abonnement(p, a))).toBeNull();
  });
});

/**
 * Uitzetten — 26-08-2026.
 *
 * ⚠️ **De volgorde ís de test.** `verwijderPushToken()` vraagt de bron om het
 *    token, en op web is dat het endpoint van het lévende abonnement. Zeg je dat
 *    eerst op, dan is er niets meer om de rij mee te vinden en blijft hij staan —
 *    een apparaat dat meldingen blijft krijgen nadat de gebruiker ze uitzette.
 *    Een test die alleen "beide zijn aangeroepen" toetst, ziet dat niet.
 *
 * ⚠️ Deze functie bestond in de app in het geheel niet. `verwijderPushToken()`
 *    stond er sinds EPIC 11 met "hoort bij uitloggen" in zijn eigen kop en werd
 *    door niets aangeroepen: elk onderdeel af, de keten nergens aangesloten.
 */
describe('zetMeldingenUit', () => {
  /** Een nep-browser die opschrijft in welke volgorde er iets gebeurde. */
  function nepBrowser(): { volgorde: string[]; navigator: unknown } {
    const volgorde: string[] = [];

    return {
      volgorde,
      navigator: {
        serviceWorker: {
          getRegistration: () =>
            Promise.resolve({
              pushManager: {
                getSubscription: () =>
                  Promise.resolve({
                    unsubscribe: () => {
                      volgorde.push('opgezegd');
                      return Promise.resolve(true);
                    },
                  }),
              },
            }),
        },
      },
    };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('verwijdert de rij vóórdat het abonnement opgezegd wordt', async () => {
    const { volgorde, navigator } = nepBrowser();
    vi.stubGlobal('navigator', navigator);

    const uitkomst = await zetMeldingenUit(() => {
      volgorde.push('rij weg');
      return Promise.resolve();
    });

    expect(uitkomst).toEqual({ ok: true });
    expect(volgorde).toEqual(['rij weg', 'opgezegd']);
  });

  it('zegt niet-ondersteund als de browser geen service worker heeft', async () => {
    vi.stubGlobal('navigator', {});

    const uitkomst = await zetMeldingenUit(() => Promise.resolve());

    expect(uitkomst).toEqual({ ok: false, reden: 'niet-ondersteund' });
  });

  /**
   * ⚠️ Gooien mag niet. Een mislukte opzegging is vervelend, maar een profiel-
   *    scherm dat omvalt terwijl je een knop indrukt is erger — en de rij is dan
   *    al weg, dus er komen hoe dan ook geen meldingen meer aan.
   */
  it('gooit niet als het opzeggen mislukt', async () => {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: () => Promise.reject(new Error('geen registratie')),
      },
    });

    const uitkomst = await zetMeldingenUit(() => Promise.resolve());

    expect(uitkomst).toEqual({ ok: false, reden: 'mislukt' });
  });

  /** Geen abonnement meer is geen fout: het doel was dat er geen is. */
  it('is tevreden als er niets meer op te zeggen valt', async () => {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: () =>
          Promise.resolve({ pushManager: { getSubscription: () => Promise.resolve(null) } }),
      },
    });

    expect(await zetMeldingenUit(() => Promise.resolve())).toEqual({ ok: true });
  });
});

/**
 * QS8-117 — de toestemming wordt gevraagd vóórdat er iets anders gewacht wordt.
 *
 * ⚠️ **De belofte: `requestPermission()` is de eerste `await` na de klik.** Safari
 *    op iOS en Firefox vragen dat de aanroep binnen de gebruikersklik valt, en
 *    het registreren van de worker haalt eerst `/sw.js` op. Daarom hangt het
 *    registreren hier eeuwig: als de toestemming toch gevraagd wordt, wachtte
 *    hij er niet op.
 *
 * ⚠️ IJking (06-12-2026): de oude volgorde teruggezet (eerst registreren) →
 *    alle drie de toetsen die over de volgorde gaan rood ("vraagt toestemming
 *    vóór", "registreert niets na een weigering", "abonneert na toestemming").
 */
describe('zetMeldingenAan — de volgorde binnen de klik (QS8-117)', () => {
  const SLEUTEL = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';

  function nepBrowser(antwoord: NotificationPermission, registratie: Promise<unknown>) {
    const volgorde: string[] = [];
    vi.stubGlobal('navigator', {
      serviceWorker: {
        register: () => {
          volgorde.push('registreren');
          return registratie;
        },
      },
    });
    vi.stubGlobal('window', { PushManager: {}, Notification: {} });
    vi.stubGlobal('Notification', {
      permission: 'default',
      requestPermission: () => {
        volgorde.push('toestemming');
        return Promise.resolve(antwoord);
      },
    });
    return volgorde;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('vraagt toestemming vóór het registreren van de worker', async () => {
    const volgorde = nepBrowser('denied', new Promise(() => undefined));
    // Geen `await` ertussen: de vraag hoort synchroon in de klik te vallen, en
    // ook een `await` op een al opgeloste waarde ervoor moet hier rood worden.
    void zetMeldingenAan(SLEUTEL);

    expect(volgorde).toEqual(['toestemming']);
  });

  it('registreert niets na een weigering', async () => {
    const volgorde = nepBrowser('denied', new Promise(() => undefined));

    expect(await zetMeldingenAan(SLEUTEL)).toEqual({ ok: false, reden: 'geweigerd' });
    expect(volgorde).toEqual(['toestemming']);
  });

  it('abonneert na toestemming, met de sleutel als applicationServerKey', async () => {
    const abonneer = vi.fn((opties: PushSubscriptionOptionsInit) => Promise.resolve(opties));
    const volgorde = nepBrowser('granted', Promise.resolve({ pushManager: { subscribe: abonneer } }));

    expect(await zetMeldingenAan(SLEUTEL)).toEqual({ ok: true });
    expect(volgorde).toEqual(['toestemming', 'registreren']);
    const opties = abonneer.mock.calls[0]?.[0];
    expect(opties?.userVisibleOnly).toBe(true);
    expect(Buffer.from(opties?.applicationServerKey as Uint8Array).toString('base64url')).toBe(SLEUTEL);
  });

  it('zegt mislukt als de toestemmingsvraag zelf werpt, in plaats van te blijven laden', async () => {
    nepBrowser('granted', Promise.resolve({}));
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: () => Promise.reject(new Error('stuk')) });

    expect(await zetMeldingenAan(SLEUTEL)).toEqual({ ok: false, reden: 'mislukt' });
  });

  it('zegt mislukt als de worker niet te registreren is, ook na toestemming', async () => {
    nepBrowser('granted', Promise.reject(new Error('sw.js als HTML')));

    expect(await zetMeldingenAan(SLEUTEL)).toEqual({ ok: false, reden: 'mislukt' });
  });
});

/**
 * QS8-117, security-review — toestemming zonder abonnement is niet "aan".
 *
 * ⚠️ **De belofte: het scherm zegt alleen "aan" als er een abonnement is.** Sinds
 *    de toestemming vóór het registreren komt, kan ze `granted` zijn terwijl
 *    `/sw.js` nooit registreerde. Na een herlaad toonde het scherm dan "aan" en
 *    geen knop om het opnieuw te proberen.
 *
 * ⚠️ IJking (06-12-2026): `standMetAbonnement()` geeft `stand` ongewijzigd terug →
 *    "valt terug op uit…" en "valt terug op uit als het niet te lezen is" rood.
 */
describe('standMetAbonnement — QS8-117 en QS8-857', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const OP_SERVER = () => Promise.resolve(true);

  function metAbonnement(abonnement: unknown) {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: () => Promise.resolve({ pushManager: { getSubscription: () => Promise.resolve(abonnement) } }),
      },
    });
  }

  it('laat aan staan als er een abonnement is en een rij op de server', async () => {
    metAbonnement({ endpoint: 'https://fcm.googleapis.com/x' });
    const opServer = vi.fn(OP_SERVER);
    expect(await standMetAbonnement('aan', opServer)).toBe('aan');
    // De server wordt gevraagd naar dít endpoint, niet naar iets anders.
    expect(opServer).toHaveBeenCalledWith('https://fcm.googleapis.com/x');
  });

  it('valt terug op uit bij toestemming zonder abonnement', async () => {
    metAbonnement(null);
    expect(await standMetAbonnement('aan', OP_SERVER)).toBe('uit');
  });

  it('valt terug op uit als het niet te lezen is', async () => {
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: () => Promise.reject(new Error('stuk')) } });
    expect(await standMetAbonnement('aan', OP_SERVER)).toBe('uit');
  });

  it('laat elke andere stand ongemoeid', async () => {
    metAbonnement(null);
    expect(await standMetAbonnement('geweigerd', OP_SERVER)).toBe('geweigerd');
    expect(await standMetAbonnement('geen-sleutel', OP_SERVER)).toBe('geen-sleutel');
  });

  // QS8-857, punt 1: een abonnement zonder rij op de server krijgt nooit een melding.
  it('valt terug op uit als het abonnement er is maar de rij op de server niet', async () => {
    metAbonnement({ endpoint: 'https://fcm.googleapis.com/x' });
    expect(await standMetAbonnement('aan', () => Promise.resolve(false))).toBe('uit');
  });

  it('valt terug op uit als de server niet te lezen is', async () => {
    metAbonnement({ endpoint: 'https://fcm.googleapis.com/x' });
    expect(await standMetAbonnement('aan', () => Promise.resolve(null))).toBe('uit');
  });

  // QS8-857, punt 3: een hangende `getRegistration()` is na de termijn `uit`, niet eeuwig open.
  it('geeft uit na de termijn als getRegistration nooit antwoordt', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: () => new Promise(() => undefined) } });
    const stand = standMetAbonnement('aan', OP_SERVER);
    await vi.advanceTimersByTimeAsync(LEES_TERMIJN_MS);
    expect(await stand).toBe('uit');
  });
});

/**
 * QS8-857, punt 3 — de knop draait niet eeuwig.
 *
 * ⚠️ IJking (06-12-2026): de `binnenTermijn()` rond `register()` weg → "zegt mislukt na de termijn als register
 *    nooit antwoordt" rood (de test loopt dan op de termijn van vitest vast).
 */
describe('zetMeldingenAan — een termijn op register en subscribe (QS8-857)', () => {
  const SLEUTEL = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';

  function browser(registratie: Promise<unknown>) {
    vi.stubGlobal('navigator', { serviceWorker: { register: () => registratie } });
    vi.stubGlobal('window', { PushManager: {}, Notification: {} });
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: () => Promise.resolve('granted') });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('zegt mislukt na de termijn als register nooit antwoordt', async () => {
    vi.useFakeTimers();
    browser(new Promise(() => undefined));
    const uitkomst = zetMeldingenAan(SLEUTEL);
    await vi.advanceTimersByTimeAsync(REGISTREER_TERMIJN_MS);
    expect(await uitkomst).toEqual({ ok: false, reden: 'mislukt' });
  });

  // QS8-916, M1: een worker die nog installeert (de app-schil) is nog niet actief.
  //   IJking (14-12-2026): `wachtOpActieveWorker()` weggehaald → "abonneert pas als de worker actief is" rood.
  it('abonneert pas als de worker actief is', async () => {
    const volgorde: string[] = [];
    let actiefMaken: () => void = () => undefined;
    const ready = new Promise<void>((klaar) => (actiefMaken = klaar)).then(() => volgorde.push('actief'));
    vi.stubGlobal('navigator', {
      serviceWorker: {
        ready,
        register: () =>
          Promise.resolve({
            installing: {},
            active: null,
            pushManager: {
              subscribe: () => {
                volgorde.push('abonneren');
                return Promise.resolve(null);
              },
            },
          }),
      },
    });
    vi.stubGlobal('window', { PushManager: {}, Notification: {} });
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: () => Promise.resolve('granted') });
    const uitkomst = zetMeldingenAan(SLEUTEL);
    await new Promise((r) => setTimeout(r, 0));
    expect(volgorde).toEqual([]);
    actiefMaken();
    await uitkomst;
    expect(volgorde).toEqual(['actief', 'abonneren']);
  });

  it('zegt mislukt na de termijn als de worker nooit actief wordt', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', {
      serviceWorker: {
        ready: new Promise(() => undefined),
        register: () => Promise.resolve({ installing: {}, active: null, pushManager: { subscribe: vi.fn() } }),
      },
    });
    vi.stubGlobal('window', { PushManager: {}, Notification: {} });
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: () => Promise.resolve('granted') });
    const uitkomst = zetMeldingenAan(SLEUTEL);
    await vi.advanceTimersByTimeAsync(REGISTREER_TERMIJN_MS);
    expect(await uitkomst).toEqual({ ok: false, reden: 'mislukt' });
  });

  it('zegt mislukt na de termijn als subscribe nooit antwoordt', async () => {
    vi.useFakeTimers();
    browser(Promise.resolve({ pushManager: { subscribe: () => new Promise(() => undefined) } }));
    const uitkomst = zetMeldingenAan(SLEUTEL);
    await vi.advanceTimersByTimeAsync(ABONNEER_TERMIJN_MS);
    expect(await uitkomst).toEqual({ ok: false, reden: 'mislukt' });
  });
});

