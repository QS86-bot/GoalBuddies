// @vitest-environment jsdom
/**
 * Het groepsscherm met mislukte blokken: een melding bovenaan en een knop — QS8-1072 (K28).
 *
 * Het echte scherm met al zijn blokken en de echte modules; alleen de database is nagemaakt. De groep, het overzicht
 * en je lidmaatschap lukken (of niet), elk ander verzoek mislukt.
 *
 * IJKING, met de hand, 24-12-2026: `Foutbundel` uit `GroepLijst` → de twee eerste toetsen rood (de ene zin staat er niet,
 * en er staan 12 knoppen "Opnieuw proberen" in plaats van een).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, ruimAllesOp } from './scherm';

vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const net = vi.hoisted(() => ({ lezingen: 0, groepStuk: false, namen: [] as string[] }));
vi.mock('@/lib/supabase', () => {
  const stuk = { data: null, error: { message: 'geheime servertekst', code: '500' }, count: null };
  const GROEP = {
    id: 'g-1', name: 'Woensdagclub', huddle_day: 3, tz: 'Europe/Amsterdam', zichtbaarheid: 'open', status: 'active',
    organization_id: null, automatisch: false, klassement_aan: true, ontdekbaar: false, invite_code: null,
  };
  const LID = {
    user_id: 'ik', display_name: 'Anna', member_status: 'active', role: 'member', current_streak: 1,
    best_streak: null, closed_this_period: false, goal_id: null, total_members: 1,
  };
  const antwoord = (naam: string) => {
    if (net.groepStuk) return stuk;
    if (naam === 'groups') return { data: GROEP, error: null, count: 1 };
    if (naam === 'group_overview') return { data: [LID], error: null, count: 1 };
    if (naam === 'group_members') return { data: { role: 'member', status: 'active' }, error: null, count: 1 };
    return stuk;
  };
  const keten = (naam: string): unknown =>
    new Proxy(() => undefined, {
      get: (_d, eig) =>
        eig === 'then'
          ? (klaar: (v: unknown) => void) => {
              net.lezingen += 1;
              net.namen.push(naam);
              klaar(antwoord(naam));
            }
          : () => keten(naam),
    });
  return {
    supabase: () => ({
      from: (naam: string) => keten(naam),
      rpc: (naam: string) => keten(naam),
      storage: { from: () => keten('storage') },
      auth: { getUser: async () => stuk, getSession: async () => stuk },
      channel: () => keten('channel'),
      removeChannel: () => undefined,
    }),
  };
});
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/lib/env', () => ({ clientEnv: () => ({ appUrl: 'https://voorbeeld.test' }) }));
vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<object>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: null, loading: false, error: null, herlaad: () => undefined }),
}));

const { default: GroepDetail } = await import('../../app/groep/[id]');

afterEach(() => {
  ruimAllesOp();
  net.groepStuk = false;
  net.namen = [];
});

async function open() {
  routeParams.id = 'g-1';
  const scherm = await renderScherm(GroepDetail);
  for (let i = 0; i < 8; i += 1) await scherm.wacht();
  return scherm;
}

const keer = (tekst: string, zin: string) => tekst.split(zin).length - 1;

describe('het groepsscherm met mislukte blokken', () => {
  it('toont de ene melding een keer, zonder de zinnen van de losse blokken', async () => {
    const scherm = await open();

    expect(scherm.tekst()).toContain('Anna');
    expect(keer(scherm.tekst(), t('groepdetail.deel_mislukt'))).toBe(1);
    for (const sleutel of [
      'groepdetail.ketting_mislukt', 'klassement.laden_mislukt', 'groepshelden.laden_mislukt',
      'groepdetail.deze_week_mislukt', 'dagzet.groep_laden', 'groepstaken.laden_mislukt', 'toestemming.laden_mislukt',
      'uitdaging.laden_mislukt', 'teamdoel.ingang_storing', 'laden.kop_mislukt',
    ] as const) {
      expect(scherm.tekst(), sleutel).not.toContain(t(sleutel));
    }
    // De teller zegt in zijn eigen kaart wat er ontbreekt (K28 c), zonder knop.
    expect(scherm.tekst()).toContain(t('klassement.teller_mislukt'));
    expect(scherm.tekst()).not.toContain('geheime servertekst');
  });

  it('heeft precies een knop "Opnieuw proberen", en die leest opnieuw', async () => {
    const scherm = await open();
    expect(scherm.knoppen().filter((k) => k === t('laden.opnieuw'))).toHaveLength(1);

    const voor = net.lezingen;
    net.namen = [];
    await scherm.klik(t('laden.opnieuw'));
    for (let i = 0; i < 8; i += 1) await scherm.wacht();
    expect(net.lezingen).toBeGreaterThan(voor);
    // Een ronde: de blokken delen dezelfde `herlaad`, en het scherm laadt de groep niet vijf keer.
    expect(net.namen.filter((n) => n === 'group_overview')).toHaveLength(1);
  });

  it('mislukt de groep zelf, dan is het een gewone laadfout en niet "een deel"', async () => {
    net.groepStuk = true;
    const scherm = await open();

    expect(scherm.tekst()).toContain(t('laden.kop_mislukt'));
    expect(scherm.tekst()).not.toContain(t('groepdetail.deel_mislukt'));
  });
});
