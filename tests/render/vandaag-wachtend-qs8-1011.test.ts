// @vitest-environment jsdom
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { opmaaktaal, t } from '@/shared/i18n';
import { freezeNow, toonDatum, unfreezeNow } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Het blok "Wacht nog op je buddy" op Vandaag — QS8-1011.
 *
 * ⚠️ De naad: `useVandaag()` haalt de lijst, geeft door wat daar al staat, en `WachtendBlok` zet per week de echte
 *    `WeekdoelKaart` neer. Alleen de netwerkgrens is vervangen; de query zelf staat onder `tests/rls/wachtende-weken.test.ts`.
 *
 * IJKING: zie `docs/decisions/2026-12-23-een-ingediende-week-blijft-in-beeld.md`.
 */

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
// QS8-1065: de meldingenkaart trekt de pushmodule mee, en die laadt in node niet.
vi.mock('@/modules/notifications/expo-bron', () => ({ expoPush: {} }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const db = vi.hoisted(() => ({
  profiel: null as Record<string, unknown> | null,
  lijst: (() => Promise.resolve([])) as () => Promise<Record<string, unknown>[]>,
  /** Alle ingediende weken in de database, ook die in de lijst. */
  ingediend: [] as { id: string }[],
  wachtendStuk: false,
  gevraagd: [] as (readonly string[])[],
  standen: [] as (readonly string[])[],
  /** QS8-1017: de doelen waar niemand meer kan goedkeuren, en welke doelen het blok daarvoor vroeg. */
  zonder: new Set<string>(),
  zonderGevraagd: [] as (readonly string[])[],
  /** QS8-1053: de weekdoelen die niet vanzelf goedgekeurd worden. */
  zonderTermijn: new Set<string>(),
}));
const naarDoel = vi.hoisted(() => vi.fn());
const opnieuw = vi.hoisted(() => vi.fn());

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: db.profiel }),
}));
vi.mock('@/modules/completions', async (echt) => ({
  ...(await echt<typeof import('@/modules/completions')>()),
  fetchAfvinkingenPerWeekdoel: () => Promise.resolve(new Map()),
  fetchAfgevinktOp: () => Promise.resolve(new Set()),
  // Sinds QS8-1016 vraagt het blok ook wat er is ingediend; de echte functie praat met de database.
  fetchIngediendeNiveaus: () => Promise.resolve(new Map()),
  fetchWekenZonderTermijn: (ids: readonly string[]) => Promise.resolve(new Set(ids.filter((id) => db.zonderTermijn.has(id)))),
  fetchBevestigingsstanden: (ids: readonly string[]) => {
    db.standen.push(ids);
    return Promise.resolve(new Map(ids.map((id) => [id, { gedaan: 1, nodig: 2 }])));
  },
  fetchDagzetten: () => Promise.resolve([]),
  // Een vervangen voltooiing draagt geen vraag meer, zoals in `fetchVragen()`.
  fetchVragen: (id: string) => Promise.resolve(opnieuw.mock.calls.length > 0 ? [] : [{ id: `v-${id}`, comment: `Hoe ging ${id}?`, created_at: '2026-11-20T10:00:00Z' }]),
  opnieuwMetBewijs: opnieuw,
  bewijseisVoorDoel: () => Promise.resolve('none'),
}));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<typeof import('@/modules/goals')>()),
  fetchWeekdoelen: () => db.lijst(),
  // Doet wat de query doet: alles wat wacht, zonder wat de aanroeper al toont.
  fetchWachtendeWeken: (_wie: string, inBeeld: readonly string[]) => {
    db.gevraagd.push(inBeeld);
    return db.wachtendStuk
      ? Promise.reject(new Error('stuk'))
      : Promise.resolve(db.ingediend.filter((w) => !inBeeld.includes(w.id)));
  },
  fetchDoelenZonderBeoordelaar: (_wie: string, ids: readonly string[]) => {
    db.zonderGevraagd.push(ids);
    return Promise.resolve(new Set(ids.filter((id) => db.zonder.has(id))));
  },
  fetchDoelStanden: () => Promise.resolve(new Map()),
  fetchDoelnamen: () => Promise.resolve(new Map()),
  fetchBadges: () => Promise.resolve([]),
  fetchDoorschuifbaar: () => Promise.resolve([]),
  fetchIngeschovenDezeCyclus: () => Promise.resolve(new Set()),
  fetchPuntenDezeWeek: () => Promise.resolve(0),
  fetchWeekpasVensters: () => Promise.resolve(new Map()),
  fetchAdempauzeRoutes: () => Promise.resolve(new Map()),
}));
vi.mock('@/modules/commitments', async (echt) => ({
  ...(await echt<typeof import('@/modules/commitments')>()),
  fetchGetuigenissen: () => Promise.resolve([]),
}));
vi.mock('@/modules/helden', async (echt) => ({
  ...(await echt<typeof import('@/modules/helden')>()),
  laatsteVerschijning: () => Promise.resolve(null),
}));

const { useVandaag, KaartenLijst, WachtendBlok } = await import('@/schermen/vandaag');

function Scherm() {
  const v = useVandaag();
  return createElement(Fragment, null, createElement(KaartenLijst, { v }), createElement(WachtendBlok, { v, onNaarDoel: naarDoel }));
}

const week = (id: string, start: string, status = 'pending', goal_id = 'g1') => ({
  id,
  goal_id,
  title: `Titel ${id}`,
  status,
  floor_text: null,
  ceiling_text: 'vijf keer',
  floor_days: null,
  ceiling_days: null,
  cycle_start_date: start,
});

const kop = () => t('vandaag.wachtend');
const weekVan = (datum: string) => t('dashboard.week_van', { datum: toonDatum(datum, opmaaktaal()) });
const aantal = (tekst: string, deel: string) => tekst.split(deel).length - 1;

async function open() {
  const scherm = await renderScherm(Scherm);
  for (let i = 0; i < 4; i += 1) await scherm.wacht();
  return scherm;
}

/** Woensdag 25 november 2026; de lopende week begon op de startdag van het geval. */
const gevallen = [
  { naam: 'maandag', dag: 1, nu: '2026-11-23', oud: ['2026-11-19', '2026-11-12'] },
  { naam: 'zondag', dag: 0, nu: '2026-11-22', oud: ['2026-11-18', '2026-11-11'] },
] as const;

beforeEach(async () => {
  freezeNow(new Date('2026-11-25T11:00:00Z'));
  Object.assign(db, { wachtendStuk: false, gevraagd: [], standen: [], ingediend: [], zonder: new Set(), zonderGevraagd: [], zonderTermijn: new Set() });
  naarDoel.mockReset();
  opnieuw.mockReset().mockResolvedValue({ ok: true, waarde: 'c2' });
  // jsdom kent geen `matchMedia`, en dan geeft react-native-web geen abonnement terug.
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
});

afterEach(() => {
  ruimAllesOp();
  unfreezeNow();
});

for (const g of gevallen) {
  describe(`eerdere ingediende weken op Vandaag (startdag ${g.naam})`, () => {
    const nu = week('nu', g.nu);
    const oud = g.oud.map((start, i) => week(`oud${i}`, start));

    beforeEach(() => {
      db.profiel = { week_start_day: g.dag, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' };
      db.lijst = () => Promise.resolve([nu]);
      db.ingediend = [nu, ...oud];
    });

    it('toont elke eerdere week met haar datum en de vraag van je buddy, en de lopende week één keer', async () => {
      const tekst = (await open()).tekst();

      expect(aantal(tekst, kop())).toBe(1);
      for (const w of oud) {
        expect(tekst).toContain(weekVan(w.cycle_start_date));
        expect(aantal(tekst, w.title)).toBe(1);
        expect(tekst).toContain(`Hoe ging ${w.id}?`);
      }
      expect(aantal(tekst, nu.title)).toBe(1);
      expect(tekst).not.toContain(weekVan(g.nu));
    });

    it('haalt de bevestigingsstanden van het blok in één verzoek op', async () => {
      await open();
      expect(db.standen.filter((ids) => ids.includes('oud0'))).toEqual([['oud0', 'oud1']]);
    });

    it('dient een eerdere week opnieuw in, en ververst daarna', async () => {
      db.lijst = () => Promise.resolve([]);
      db.ingediend = [oud[0]!];
      const scherm = await open();
      const eerder = db.gevraagd.length;

      await scherm.klik(t('vandaag.antwoord_opnieuw'));
      await scherm.klik(t('vandaag.opnieuw_indienen'));
      await scherm.wacht();

      expect(opnieuw).toHaveBeenCalledTimes(1);
      expect(opnieuw.mock.calls[0]!.slice(0, 2)).toEqual(['oud0', 'ik']);
      expect(db.gevraagd.length).toBeGreaterThan(eerder);
      // De week blijft wachten, maar de beantwoorde vraag is weg.
      expect(scherm.tekst()).toContain(oud[0]!.title);
      expect(scherm.tekst()).not.toContain('Hoe ging oud0?');
    });

    it('toont niets als er geen eerdere week wacht', async () => {
      db.ingediend = [nu];
      expect((await open()).tekst()).not.toContain(kop());
    });
  });
}

describe('het blok en de gewone lijst slepen elkaar niet mee', () => {
  beforeEach(() => {
    db.profiel = { week_start_day: 1, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' };
    db.ingediend = [week('nu', '2026-11-23'), week('oud0', '2026-11-19')];
  });

  it('vraagt niets op zolang de lijst nog laadt, want dan zou de lopende week dubbel staan', async () => {
    db.lijst = () => new Promise(() => undefined);
    const tekst = (await open()).tekst();
    expect(db.gevraagd).toEqual([]);
    expect(tekst).not.toContain(kop());
  });

  it('vraagt niets op als de lijst niet geladen kon worden', async () => {
    db.lijst = () => Promise.reject(new Error('stuk'));
    await open();
    expect(db.gevraagd).toEqual([]);
  });

  it('laat de lijst staan als het blok zelf mislukt', async () => {
    db.lijst = () => Promise.resolve([week('nu', '2026-11-23')]);
    db.wachtendStuk = true;
    const tekst = (await open()).tekst();
    expect(tekst).toContain('Titel nu');
    expect(tekst).not.toContain(kop());
  });
});

/**
 * QS8-1017: een week waar niemand meer kan goedkeuren zegt dat, met de weg terug. Na ontkoppelen blijft zo'n week open
 * tot je het doel weer deelt (besluit 2a op QS8-1015), dus zonder deze regel wacht je op een buddy die er niet is.
 */
describe('een wachtende week zonder iemand die kan goedkeuren', () => {
  const zonderBuddy = () => t('vandaag.wachtend_zonder_buddy');

  beforeEach(() => {
    db.profiel = { week_start_day: 1, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' };
    db.lijst = () => Promise.resolve([]);
    db.ingediend = [week('los', '2026-11-19', 'pending', 'g-los'), week('mee', '2026-11-12', 'pending', 'g-mee')];
    db.zonder = new Set(['g-los']);
  });

  it('zet de regel alleen onder de week van het doel zonder buddy, en de kop blijft', async () => {
    const tekst = (await open()).tekst();
    expect(aantal(tekst, kop())).toBe(1);
    expect(aantal(tekst, zonderBuddy())).toBe(1);
    expect(tekst.indexOf(zonderBuddy())).toBeGreaterThan(tekst.indexOf('Titel los'));
    expect(tekst.indexOf(zonderBuddy())).toBeLessThan(tekst.indexOf('Titel mee'));
  });

  it('opent het doel van díe week', async () => {
    const scherm = await open();
    await scherm.klik(t('vandaag.wachtend_naar_doel'));
    expect(naarDoel).toHaveBeenCalledTimes(1);
    expect(naarDoel).toHaveBeenCalledWith('g-los');
  });

  it('vraagt het voor alle wachtende weken in één verzoek, en zonder de weken uit de lijst', async () => {
    db.lijst = () => Promise.resolve([week('nu', '2026-11-23', 'pending', 'g-nu')]);
    db.ingediend = [week('nu', '2026-11-23', 'pending', 'g-nu'), ...db.ingediend];
    await open();
    expect(db.zonderGevraagd.at(-1)).toEqual(['g-los', 'g-mee']);
  });

  it('zegt niets als elke week een buddy heeft', async () => {
    db.zonder = new Set();
    expect((await open()).tekst()).not.toContain(zonderBuddy());
  });
});

/**
 * QS8-1053, tekst A: een week die niet vanzelf goedgekeurd wordt omdat de drempel niet meer te halen is. Hoogstens één
 * regel per week, en de regel van QS8-1017 gaat voor.
 */
describe('een wachtende week die niet vanzelf goedgekeurd wordt', () => {
  const tekstA = () => t('vandaag.wachtend_zonder_termijn');

  beforeEach(() => {
    db.profiel = { week_start_day: 1, tz: 'Europe/Amsterdam', created_at: '2026-01-01T00:00:00Z' };
    db.lijst = () => Promise.resolve([]);
    db.ingediend = [week('vast', '2026-11-19', 'pending', 'g-vast'), week('mee', '2026-11-12', 'pending', 'g-mee')];
    db.zonderTermijn = new Set(['vast']);
  });

  it('zet tekst A alleen onder die week, met de knop naar het doel', async () => {
    const scherm = await open();
    const tekst = scherm.tekst();
    expect(aantal(tekst, tekstA())).toBe(1);
    expect(tekst.indexOf(tekstA())).toBeGreaterThan(tekst.indexOf('Titel vast'));
    expect(tekst.indexOf(tekstA())).toBeLessThan(tekst.indexOf('Titel mee'));
    await scherm.klik(t('vandaag.wachtend_naar_doel'));
    expect(naarDoel).toHaveBeenCalledWith('g-vast');
  });

  it('toont de regel van QS8-1017 en niet tekst A als er helemaal niemand meer is', async () => {
    db.zonder = new Set(['g-vast']);
    const tekst = (await open()).tekst();
    expect(aantal(tekst, t('vandaag.wachtend_zonder_buddy'))).toBe(1);
    expect(tekst).not.toContain(tekstA());
  });

  it('zegt niets als geen week vastzit', async () => {
    db.zonderTermijn = new Set();
    expect((await open()).tekst()).not.toContain(tekstA());
  });
});

describe('het scherm Vandaag', () => {
  it('zet het blok onder de lijst', async () => {
    const { readFileSync } = await import('node:fs');
    const bron = readFileSync('app/(tabs)/index.tsx', 'utf8');
    expect(bron).toMatch(/<KaartenLijst v=\{v\} \/>\s*<WachtendBlok v=\{v\} onNaarDoel=/);
  });
});
