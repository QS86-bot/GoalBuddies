// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, router, routeParams, ruimAllesOp, type GerenderdScherm } from './scherm';

/**
 * Het uitnodigingsscherm, gerenderd zoals een gebruiker het ziet — QS8-739.
 *
 * ⚠️ Dit is de belofte van QS8-708 en QS8-716, en niet een eigenschap van een onderdeel:
 *    `uitnodiging-stand.test.ts` toetst de beslissing los, dit toetst dat het scherm hem ook aanroept. Een mutatie in de
 *    bedrading (een knop die niet naar `actieVoor()` kijkt, een slot dat niet gedeeld
 *    wordt) is daar onzichtbaar.
 *
 * ⚠️ Alleen de netwerkgrens en de opslag zijn vervangen (`fetchUitnodiging`,
 *    `fetchMijnLidmaatschap`, `neemDeel` en de bewaarde code). De beslislogica, het slot, de
 *    hook en de labels zijn de echte; `maakToetredenSlot` is de echte met een teller. Teksten worden gelezen uit de catalogus (`t(sleutel)`), niet
 *    letterlijk, zodat een andere formulering de test niet breekt maar een ander gedrag
 *    wel.
 */

const mocks = vi.hoisted(() => ({
  sessie: null as { user: { id: string; email: string } } | null,
  sessieLaadt: false,
  profiel: { display_name: 'Jan', onboarded_at: '2026-01-01' } as {
    display_name: string | null;
    onboarded_at: string | null;
  } | null,
  uitnodiging: undefined as unknown,
  /** Gezet: het scherm krijgt dit databaseantwoord via de échte `fetchUitnodiging()`. */
  rpcAntwoord: undefined as unknown,
  uitnodigingFout: false,
  lidmaatschap: null as { status: string; user_id: string } | null,
  lidmaatschapFout: false,
  neemDeel: undefined as unknown as Mock<(...a: unknown[]) => unknown>,
  vergeet: undefined as unknown as Mock<(...a: unknown[]) => unknown>,
  bewaar: undefined as unknown as Mock<(...a: unknown[]) => unknown>,
  slotAanroepen: 0,
  zet: undefined as unknown as Mock<(...a: unknown[]) => unknown>,
}));

vi.mock('@/modules/auth', () => ({
  ROUTE_AANMELDEN: '/aanmelden',
  useSession: () => ({ session: mocks.sessie, loading: mocks.sessieLaadt }),
  useProfiel: () => ({ profiel: mocks.profiel }),
}));

// QS8-1074: de naamkaart is van het instellingenscherm en trekt de hele map mee; hier telt alleen dát hij er staat.
vi.mock('@/schermen/instellingen', async () => {
  const { Text } = await vi.importActual<typeof import('react-native')>('react-native-web');
  const { createElement } = await vi.importActual<typeof import('react')>('react');
  return { Naamkaart: () => createElement(Text, null, 'NAAMKAART') };
});

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({ rpc: async () => ({ data: mocks.rpcAntwoord, error: null }) }),
}));

vi.mock('@/modules/buddies', async () => {
  const stand = await vi.importActual<object>('@/modules/buddies/uitnodiging-stand');
  const toetreden = await vi.importActual<typeof import('@/modules/buddies/uitnodiging-toetreden')>(
    '@/modules/buddies/uitnodiging-toetreden',
  );
  const schemas = await vi.importActual<{
    huddledagLabel: unknown;
    zichtbaarheidLabels: unknown;
    zichtbaarheidUitleg: unknown;
    uitnodigingKlassementTekst: unknown;
  }>('@/modules/buddies/schemas');
  const api = await vi.importActual<{ fetchUitnodiging: (c: string) => Promise<unknown> }>(
    '@/modules/buddies/api',
  );
  // QS8-1066, K09: het echte register, want de lijst achter de link is een bewering over de database.
  const regels = await vi.importActual<typeof import('@/modules/buddies/privacyregels')>('@/modules/buddies/privacyregels');
  return {
    ...stand,
    ...toetreden,
    privacyregels: regels.privacyregels,
    PRIVACY_ZICHTBAAR: regels.ZICHTBAAR,
    // ⚠️ De labels en uitleg zijn de echte: het zijn pure functies, en de waarschuwing voor
    //    een open groep leunt op `zichtbaarheidUitleg()`.
    huddledagLabel: schemas.huddledagLabel,
    zichtbaarheidLabels: schemas.zichtbaarheidLabels,
    zichtbaarheidUitleg: schemas.zichtbaarheidUitleg,
    uitnodigingKlassementTekst: schemas.uitnodigingKlassementTekst,
    // De echte functie, met een teller: het scherm hoort er één per mount te maken.
    maakToetredenSlot: (...a: Parameters<typeof toetreden.maakToetredenSlot>) => {
      mocks.slotAanroepen += 1;
      return toetreden.maakToetredenSlot(...a);
    },
    bewaarOpenstaandeUitnodiging: async (...a: unknown[]) => mocks.bewaar(...a),
    bewaarToegetredenGroep: async () => {},
    vergeetOpenstaandeUitnodiging: async (...a: unknown[]) => mocks.vergeet(...a),
    fetchUitnodiging: async (code: string) => {
      if (mocks.uitnodigingFout) throw new Error('netwerk');
      if (mocks.rpcAntwoord === undefined) return mocks.uitnodiging;
      return api.fetchUitnodiging(code);
    },
    fetchMijnLidmaatschap: async () => {
      if (mocks.lidmaatschapFout) throw new Error('netwerk');
      return mocks.lidmaatschap;
    },
    neemDeel: (...a: unknown[]) => mocks.neemDeel(...a),
    legStandaardVast: (...a: unknown[]) => mocks.zet(...a),
  };
});

const GROEP = {
  group_id: 'g-1',
  group_name: 'Woensdagclub',
  member_count: 2,
  huddle_day: 3,
  zichtbaarheid: 'beschermd',
  detailed: true,
  members: [],
};
const JAN = { user: { id: 'u-1', email: 'jan@example.nl' } };

async function open(): Promise<GerenderdScherm> {
  const { default: Uitnodiging } = await import('../../app/uitnodiging/[code]');
  return renderScherm(Uitnodiging);
}

function uitgesteld() {
  let los!: (u: { ok: true; waarde: string } | { ok: false; melding: string }) => void;
  const belofte = new Promise<{ ok: true; waarde: string } | { ok: false; melding: string }>(
    (a) => {
      los = a;
    },
  );
  return { belofte, los };
}

beforeEach(() => {
  mocks.sessie = null;
  mocks.sessieLaadt = false;
  mocks.profiel = { display_name: 'Jan', onboarded_at: '2026-01-01' };
  mocks.uitnodiging = GROEP;
  mocks.rpcAntwoord = undefined;
  mocks.uitnodigingFout = false;
  mocks.lidmaatschap = null;
  mocks.lidmaatschapFout = false;
  mocks.neemDeel = vi.fn().mockResolvedValue({ ok: true, waarde: 'g-1' });
  mocks.vergeet = vi.fn().mockResolvedValue(undefined);
  mocks.bewaar = vi.fn((_code: unknown, wie: unknown) => wie);
  mocks.slotAanroepen = 0;
  mocks.zet = vi.fn().mockResolvedValue(undefined);
  routeParams.code = 'ABC123456789';
  delete routeParams.van;
});

afterEach(() => {
  ruimAllesOp();
});

describe('de uitnodigingspagina — de vier gevallen van QS8-708', () => {
  it('een bestaand lid ziet "Je zit al in deze groep" en geen "Deelnemen"', async () => {
    mocks.sessie = JAN;
    mocks.lidmaatschap = { status: 'active', user_id: 'u-1' };

    const s = await open();

    expect(s.tekst()).toContain(t('uitnodiging.al_lid_titel'));
    expect(s.knoppen()).toContain(t('uitnodiging.naar_groep'));
    expect(s.knoppen()).not.toContain(t('uitnodiging.deelnemen'));
    expect(mocks.neemDeel).not.toHaveBeenCalled();
  });

  it('de knop van een bestaand lid gaat naar de groep en wist de bewaarde code', async () => {
    mocks.sessie = JAN;
    mocks.lidmaatschap = { status: 'active', user_id: 'u-1' };

    const s = await open();
    expect(mocks.vergeet).toHaveBeenCalled();
    await s.klik(t('uitnodiging.naar_groep'));

    expect(router.replace).toHaveBeenCalledWith('/groep/g-1');
  });

  it('een ingelogd niet-lid ziet "Deelnemen" en kan toetreden', async () => {
    mocks.sessie = JAN;

    const s = await open();
    expect(s.knoppen()).toContain(t('uitnodiging.deelnemen'));
    expect(s.tekst()).not.toContain(t('uitnodiging.al_lid_titel'));

    await s.klik(t('uitnodiging.deelnemen'));

    expect(mocks.neemDeel).toHaveBeenCalledTimes(1);
    expect(mocks.neemDeel).toHaveBeenCalledWith('ABC123456789');
    expect(router.replace).toHaveBeenCalledWith('/groep/g-1');
  });

  // QS8-1074: wie via een link binnenkomt vóór de onboarding, heeft nog geen naam. De database weigert dan het
  // lidmaatschap; het scherm vraagt eerst de naam en laat "Deelnemen" pas daarna toe.
  it('een ingelogd niet-lid zonder naam ziet eerst de naamkaart, en kan nog niet deelnemen', async () => {
    mocks.sessie = JAN;
    mocks.profiel = { display_name: null, onboarded_at: null };

    const s = await open();
    expect(s.tekst()).toContain('NAAMKAART');
    expect(s.isUitgeschakeld(t('uitnodiging.deelnemen'))).toBe(true);
    expect(mocks.neemDeel).not.toHaveBeenCalled();
  });

  it('wie niet is ingelogd krijgt inloggen aangeboden en geen "Deelnemen"', async () => {
    const s = await open();

    expect(s.knoppen()).toContain(t('uitnodiging.inloggen'));
    expect(s.knoppen()).not.toContain(t('uitnodiging.deelnemen'));
    expect(s.tekst()).toContain(t('account.niet_ingelogd'));
    expect(mocks.neemDeel).not.toHaveBeenCalled();
  });

  it('een ingetrokken of vervangen code geeft een foutstaat en geen knop om mee te doen', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = null;

    const s = await open();

    expect(s.tekst()).toContain(t('uitnodiging.titel_verlopen'));
    expect(s.tekst()).toContain(t('uitnodiging.leeg_titel'));
    expect(s.knoppen()).not.toContain(t('uitnodiging.deelnemen'));
    expect(mocks.neemDeel).not.toHaveBeenCalled();
  });
});

describe('de uitnodigingspagina — een vaak geopende link (QS8-975, 0417)', () => {
  // ⚠️ De naad tussen databaseantwoord en scherm. De RLS-suite bewijst dat er een kaart zonder
  //    ledental komt; hier staat dat de bezoeker daar ook echt iets mee kan.
  const ZUINIG = {
    group_id: 'g-1',
    group_name: 'Woensdagclub',
    icon: null,
    huddle_day: 3,
    zichtbaarheid: 'open',
    klassement_aan: true,
    teamgroep: false,
    detailed: false,
    members: [],
  };

  it('toont zonder ledental de groep, de waarschuwing en de knop om een account te maken', async () => {
    mocks.rpcAntwoord = ZUINIG;

    const s = await open();

    expect(s.tekst()).toContain(t('uitnodiging.doe_mee', { groep: 'Woensdagclub' }));
    expect(s.tekst()).toContain(t('uitnodiging.kern_open'));
    expect(s.tekst()).toContain(t('uitnodiging.leden_onbekend', { dag: 'woensdag' }));
    expect(s.tekst()).not.toMatch(/null|undefined|NaN|\{n\}/);
    expect(s.knoppen()).toContain(t('uitnodiging.inloggen'));
  });

  it('toont het ledental zodra de server het wel meestuurt', async () => {
    mocks.rpcAntwoord = { ...ZUINIG, member_count: 4 };

    expect((await open()).tekst()).toContain(t('uitnodiging.leden_meer', { n: 4, dag: 'woensdag' }));
  });
});

describe('de uitnodigingspagina — het ingelogde account is zichtbaar', () => {
  it('toont naam en adres bij een niet-lid, vóór de knop waarmee je meedoet', async () => {
    mocks.sessie = JAN;

    const s = await open();
    const tekst = s.tekst();

    expect(tekst).toContain(t('account.ingelogd_als', { naam: 'Jan' }));
    expect(tekst).toContain(t('account.ingelogd_adres', { adres: 'jan@example.nl' }));
    expect(tekst.indexOf('jan@example.nl')).toBeLessThan(
      tekst.lastIndexOf(t('uitnodiging.deelnemen')),
    );
  });

  it('toont het ook bij een bestaand lid', async () => {
    mocks.sessie = JAN;
    mocks.lidmaatschap = { status: 'active', user_id: 'u-1' };

    expect((await open()).tekst()).toContain('jan@example.nl');
  });

  it('zegt niets over inloggen zolang de sessie nog laadt', async () => {
    mocks.sessieLaadt = true;

    const s = await open();

    expect(s.tekst()).not.toContain(t('account.niet_ingelogd'));
    expect(s.knoppen()).not.toContain(t('uitnodiging.inloggen'));
  });
});

describe('de uitnodigingspagina — QS8-716: één toetreding tegelijk', () => {
  // ⚠️ Twee dingen die elk hun eigen toets nodig hebben. De knop is na een tik
  //    uitgeschakeld: dat is wat de gebruiker ziet, en `klik()` weigert daarna nog een
  //    tik. Het gedeelde slot is wat achter die grijze knop zit en het venster dekt
  //    waarin de knop er nog niet grijs uitziet; dat is hier niet te bereiken (onder
  //    `act()` loopt de effectronde vóór een tik), dus het wordt bewaakt op wat het
  //    wél laat zien: er is per scherm precies één slot gemaakt.

  it('na een tik op "Deelnemen" is de knop uitgeschakeld en is er één toetreding', async () => {
    mocks.sessie = JAN;
    const wacht = uitgesteld();
    mocks.neemDeel = vi.fn().mockReturnValue(wacht.belofte);

    const s = await open();
    await s.klik(t('uitnodiging.deelnemen'));

    expect(s.isUitgeschakeld(t('uitnodiging.deelnemen'))).toBe(true);
    await expect(s.klik(t('uitnodiging.deelnemen'))).rejects.toThrow(/uitgeschakeld/);
    expect(mocks.neemDeel).toHaveBeenCalledTimes(1);
  });

  // ⚠️ QS8-964. Wie er inlogt terwijl dit scherm openstaat, hoeft niet te zijn wie de
  //    link opende. Lid word je door te tikken, ook op dit pad.
  it('wie inlogt terwijl het scherm openstaat, wordt pas lid na een eigen tik', async () => {
    const s = await open();
    mocks.sessie = JAN;
    await s.herrender();
    await s.wacht();
    expect(mocks.neemDeel).not.toHaveBeenCalled();

    await s.klik(t('uitnodiging.deelnemen'));
    expect(mocks.neemDeel).toHaveBeenCalledTimes(1);
  });

  it('er wordt per scherm maar één slot gemaakt', async () => {
    mocks.sessie = JAN;
    const wacht = uitgesteld();
    mocks.neemDeel = vi.fn().mockReturnValue(wacht.belofte);

    const s = await open();
    await s.klik(t('uitnodiging.deelnemen'));
    await s.herrender(); // een tweede render maakt geen nieuw slot

    expect(mocks.slotAanroepen).toBe(1);
  });

  it('wie al ingelogd binnenkomt treedt niet vanzelf toe (een koude start)', async () => {
    mocks.sessie = JAN;

    await open();

    expect(mocks.neemDeel).not.toHaveBeenCalled();
  });
});

describe('de uitnodigingspagina — QS8-712: de afhandeling leest het profiel van nu', () => {
  // `onboarded()` leest het profiel op het moment van afhandelen, niet dat van renderen.
  it('een profiel dat binnenkomt terwijl neemDeel loopt, telt bij het doorsturen', async () => {
    mocks.profiel = null; // het profiel is nog niet binnen
    const wacht = uitgesteld();
    mocks.neemDeel = vi.fn().mockReturnValue(wacht.belofte);

    mocks.sessie = JAN;
    const s = await open();
    await s.klik(t('uitnodiging.deelnemen'));
    mocks.profiel = { display_name: 'Jan', onboarded_at: '2026-01-01' };
    await s.herrender(); // het profiel komt binnen terwijl neemDeel loopt
    wacht.los({ ok: true, waarde: 'g-1' });
    await s.wacht();

    expect(router.replace).toHaveBeenCalledWith('/groep/g-1');
    expect(s.tekst()).toContain(t('uitnodiging.al_lid')); // "Je zit in de groep"
  });
});

describe('de uitnodigingspagina — van wie is de link (QS8-964)', () => {
  it('bewaart hem als "van niemand" vóór het inloggen, en daarna op naam van het account', async () => {
    const s = await open();
    expect(mocks.bewaar.mock.calls).toEqual([['ABC123456789', null]]);

    mocks.sessie = JAN;
    await s.herrender();
    expect(mocks.bewaar).toHaveBeenLastCalledWith('ABC123456789', 'u-1');
  });

  it('bewaart niets zolang de sessie laadt: dan staat niet vast wie er kijkt', async () => {
    mocks.sessieLaadt = true;
    await open();
    expect(mocks.bewaar).not.toHaveBeenCalled();
  });

  it('een link van een ander account zegt dat, en komt niet op naam van wie nu kijkt', async () => {
    mocks.sessie = JAN;
    routeParams.van = 'ander';

    expect((await open()).tekst()).toContain(t('uitnodiging.van_ander'));
    expect(mocks.bewaar).not.toHaveBeenCalled();
    expect(mocks.neemDeel).not.toHaveBeenCalled();
  });

  it('noemt de opslag een ander account, dan zegt het scherm dat ook zonder `van`', async () => {
    mocks.sessie = JAN;
    mocks.bewaar = vi.fn(() => 'u-ander');
    expect((await open()).tekst()).toContain(t('uitnodiging.van_ander'));
  });

  it('een vergeten link van een ander wordt ook na uitloggen niet opnieuw bewaard', async () => {
    mocks.sessie = JAN;
    routeParams.van = 'ander';
    const s = await open();
    mocks.sessie = null;
    await s.herrender();
    expect(mocks.bewaar).not.toHaveBeenCalled();
  });

  it('een code die niet meer werkt wordt vergeten, een netwerkfout niet', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = null;
    await open();
    expect(mocks.vergeet).toHaveBeenCalled();
    ruimAllesOp();

    mocks.vergeet.mockClear();
    mocks.uitnodigingFout = true;
    await open();
    expect(mocks.vergeet).not.toHaveBeenCalled();
  });

  it('een eigen link zegt niets over een ander account', async () => {
    mocks.sessie = JAN;
    expect((await open()).tekst()).not.toContain(t('uitnodiging.van_ander'));
  });

  it('"Niet nu" vergeet de link en gaat weg, zonder toe te treden', async () => {
    mocks.sessie = JAN;
    const s = await open();
    await s.klik(t('uitnodiging.niet_nu'));

    expect(mocks.vergeet).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith('/');
    expect(mocks.neemDeel).not.toHaveBeenCalled();
  });
});

describe('de uitnodigingspagina — een open groep (A41)', () => {
  it('de waarschuwing dat de groep je gemiste weken ziet staat vóór de knop waarmee je meedoet', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = { ...GROEP, zichtbaarheid: 'open' };

    const s = await open();
    const tekst = s.tekst();

    // QS8-1066, K10: de zin staat in de kern bovenaan, niet achter de link.
    expect(tekst).toContain(t('uitnodiging.kern_open'));
    expect(tekst.indexOf(t('uitnodiging.kern_open'))).toBeLessThan(tekst.lastIndexOf(t('uitnodiging.deelnemen')));
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    expect(s.tekst()).toContain(t('uitnodiging.open_waarschuwing'));
  });

  it('een beschermde groep draagt die waarschuwing niet, ook niet achter de link', async () => {
    mocks.sessie = JAN;

    const s = await open();
    expect(s.tekst()).toContain(t('uitnodiging.kern_beschermd'));
    expect(s.tekst()).not.toContain(t('uitnodiging.kern_open'));
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    expect(s.tekst()).not.toContain(t('uitnodiging.open_waarschuwing'));
    // K09: de lijst zegt het ook, en noemt een gemiste week onder "ziet nooit".
    expect(s.tekst()).toContain(t('privacy.kop_nooit'));
    expect(s.tekst()).toContain(t('privacy.nooit.gemist'));
    expect(s.tekst()).not.toContain(t('privacy.ziet.gemist'));
  });
});

describe('de uitnodigingspagina — de stand van het klassement (QS8-801, 0341)', () => {
  // De naad tussen `fetchUitnodiging()` en het scherm: de stand die de server noemt, staat er.
  it('staat het aan, dan zegt het scherm aan', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = { ...GROEP, klassement_aan: true };

    const s = await open();
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    const tekst = s.tekst();
    expect(tekst).toContain(t('uitnodiging.klassement_aan'));
    expect(tekst).not.toContain(t('uitnodiging.klassement_standaard'));
  });

  it('staat het uit, dan zegt het scherm uit', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = { ...GROEP, klassement_aan: false };

    const s = await open();
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    const tekst = s.tekst();
    expect(tekst).toContain(t('uitnodiging.klassement_uit'));
    expect(tekst).not.toContain(t('uitnodiging.klassement_aan'));
  });

  it('een teamgroep zegt dat er geen klassement is, niet "gaat het later aan"', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = { ...GROEP, klassement_aan: false, teamgroep: true };

    const s = await open();
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    const tekst = s.tekst();
    expect(tekst).toContain(t('uitnodiging.klassement_team'));
    expect(tekst).not.toContain(t('uitnodiging.klassement_uit'));
  });

  it('noemt de server geen stand, dan de standaardtekst van QS8-798', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = { ...GROEP, klassement_aan: null };

    const s = await open();
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    expect(s.tekst()).toContain(t('uitnodiging.klassement_standaard'));
  });
});

describe('de uitnodigingspagina — fouten', () => {
  it('een neemDeel die werpt toont "Deelnemen lukte niet" en laat de knop terugkomen', async () => {
    mocks.sessie = JAN;
    mocks.neemDeel = vi.fn().mockRejectedValue(new Error('netwerk'));

    const s = await open();
    await s.klik(t('uitnodiging.deelnemen'));

    expect(s.tekst()).toContain(t('uitnodiging.deelnemen_mislukt'));
    expect(s.knoppen()).toContain(t('uitnodiging.deelnemen'));
  });

  it('een mislukte doorverwijzing na een geslaagde toetreding is geen "Deelnemen lukte niet"', async () => {
    mocks.sessie = JAN;
    router.replace.mockImplementation(() => {
      throw new Error('router');
    });

    const s = await open();
    await s.klik(t('uitnodiging.deelnemen'));

    expect(s.tekst()).not.toContain(t('uitnodiging.deelnemen_mislukt'));
    expect(s.tekst()).toContain(t('uitnodiging.al_lid')); // "Je zit in de groep"
  });

  it('een lidmaatschap dat niet te lezen was, zegt niet dat je lid bent maar biedt wel meedoen aan', async () => {
    mocks.sessie = JAN;
    mocks.lidmaatschapFout = true;

    const s = await open();

    expect(s.tekst()).toContain(t('uitnodiging.lid_onbekend'));
    expect(s.tekst()).not.toContain(t('uitnodiging.al_lid_titel'));
    expect(s.knoppen()).toContain(t('uitnodiging.deelnemen'));
  });
});

// QS8-925: het ja van de standaard hoort bij de knop onder de uitleg, en nergens anders.
describe('de uitnodigingspagina — de ruimere standaard van een nieuwe groep', () => {
  it('toont de uitleg en legt na de knop een ja vast', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = { ...GROEP, ruim_standaard: true };

    const s = await open();
    expect(s.tekst()).toContain(t('toestemming.punt_reeks'));
    // QS8-1066, K10: de beschermde kernzin zou hier onwaar zijn (na een gemiste week zien de anderen "Weekpas").
    expect(s.tekst()).not.toContain(t('uitnodiging.kern_beschermd'));
    await s.klik(t('uitnodiging.wat_ziet_de_groep'));
    expect(s.tekst()).not.toContain(t('uitnodiging.uitleg_missen_beschermd'));
    // K09: met de ja die meedoen hier vastlegt, ziet de groep "Weekpas", maar nooit welke week of welk doel.
    expect(s.tekst()).toContain(t('privacy.nooit.gemist'));
    expect(s.tekst()).toContain(t('privacy.ziet.deze_week'));
    expect(s.tekst()).not.toContain(t('zichtbaarheid.beschermd_uitleg'));
    expect(s.tekst()).toContain(t('zichtbaarheid.beschermd_uitleg_ruim'));
    await s.klik(t('uitnodiging.deelnemen'));

    expect(mocks.zet).toHaveBeenCalledWith('g-1');
  });

  it('in een bestaande groep: geen uitleg en geen ja', async () => {
    mocks.sessie = JAN;

    const s = await open();
    expect(s.tekst()).not.toContain(t('toestemming.punt_reeks'));
    await s.klik(t('uitnodiging.deelnemen'));

    expect(mocks.neemDeel).toHaveBeenCalledTimes(1);
    expect(mocks.zet).not.toHaveBeenCalled();
  });

  it('mislukt het deelnemen, dan is er geen ja', async () => {
    mocks.sessie = JAN;
    mocks.uitnodiging = { ...GROEP, ruim_standaard: true };
    mocks.neemDeel = vi.fn().mockResolvedValue({ ok: false, melding: 'nee' });

    const s = await open();
    await s.klik(t('uitnodiging.deelnemen'));

    expect(mocks.zet).not.toHaveBeenCalled();
  });
});
