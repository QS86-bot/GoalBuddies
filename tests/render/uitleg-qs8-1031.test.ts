// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderScherm, routeParams, ruimAllesOp } from './scherm';

/**
 * Vijf oudere uitlegteksten, per sleutel beoordeeld — QS8-1031, besluit Quinten 23-12-2026.
 *
 * - `klassementen.uitleg` en `teamdoel.afgerond_uitleg`: achter de i. Dicht staat de tekst niet in beeld; de i noemt
 *   waarover hij gaat, en tikken toont hem.
 * - `meldingen.toelichting_kop`, `meldingen.geen_toelichting` en `profiel_ander.eigen_tab_uitleg`: in beeld, zonder i.
 *
 * ⚠️ De belofte is wat er in de DOM staat, via de echte schermen. Alleen de netwerkgrens is vervangen. Dat de sleutels in
 *    het juiste register staan, toetst `tests/beloftes/toelichting.test.ts` (de uitleg-controle).
 *
 * IJKING — met de hand, 23-12-2026 (zie de PR):
 *   A  `klassementen.uitleg` terug als `<Caption>` -> 'klassementen: dicht' rood.
 *   B  `toelichting=` weg van de Sectie in `AfrondKaart` (tekst als `<Caption>` erin) -> 'teamdoel: dicht' rood.
 *   C  `meldingen.geen_toelichting` achter een `Toelichting` -> 'meldingen: in beeld' rood.
 *   D  `profiel_ander.eigen_tab_uitleg` achter een `Toelichting` -> 'profiel van een ander: in beeld' rood.
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-image-manipulator', () => ({}));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

vi.mock('@/modules/auth', async (echt) => ({
  ...(await echt<typeof import('@/modules/auth')>()),
  useSession: () => ({ userId: 'ik', loading: false }),
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam', week_start_day: 1 } }),
}));
vi.mock('@/modules/buddies', async (echt) => ({
  ...(await echt<typeof import('@/modules/buddies')>()),
  fetchMijnGroepen: async () => [],
  fetchOpenstaandeMeldingen: async () => [
    {
      id: 'm1', onderwerp_naam: 'Persoon 1', groepsnaam: 'Hardlopers', reden: 'spam', toelichting: null, bericht_kopie: null,
      created_at: '2026-12-10T10:00:00Z', via_escalatie: false, meldingen_over_onderwerp: 1,
    },
  ],
  fetchProfielVanLid: async (id: string) => ({ userId: id, naam: 'Sanne', avatarUrl: null, benIk: true }),
  fetchProfielDoelen: async () => [],
}));

const { t } = await import('@/shared/i18n');
const label = (onderwerp: string) => t('toelichting.label', { onderwerp });

beforeEach(async () => {
  const { AccessibilityInfo } = await import('react-native');
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: () => undefined } as never);
});
afterEach(ruimAllesOp);

describe('achter de i (QS8-1031)', () => {
  it('klassementen: dicht staat de uitleg niet in beeld, en tikken toont hem', async () => {
    const { Klassementenscherm } = await import('@/schermen/klassementen');
    const rij = {
      groupId: 'g1', groepnaam: 'Hardlopers', ledental: 2, totaalGroepen: 1, cursorAt: '2026-01-01T00:00:00Z',
      userId: 'ik', naam: 'Sanne', punten: 4, positie: 1,
    };
    const s = await renderScherm(() =>
      createElement(Klassementenscherm, { laad: async () => ({ rijen: [rij], volgende: null }) }),
    );
    await s.wacht();
    expect(s.tekst()).toContain('Hardlopers');
    expect(s.tekst()).not.toContain(t('klassementen.uitleg'));
    await s.klik(label(t('klassementen.titel')));
    expect(s.tekst()).toContain(t('klassementen.uitleg'));
  });

  it('teamdoel: dicht staat de uitleg niet in beeld, en tikken toont hem', async () => {
    const { AfrondKaart } = await import('@/schermen/teamdoel/AfrondKaart');
    const stand = {
      teamdoel: { id: 't1', groepId: 'g1', titel: 'Samen 100 km', beschrijving: null, streefdatum: '2027-01-31', status: 'completed' },
      balk: { aantal: 3 },
      aandeelDoelId: null,
    };
    const s = await renderScherm(() => createElement(AfrondKaart, { stand: stand as never, onVerandert: () => undefined }));
    expect(s.tekst()).toContain(t('teamdoel.afgerond_tekst'));
    expect(s.tekst()).not.toContain(t('teamdoel.afgerond_uitleg'));
    await s.klik(label(t('teamdoel.afgerond_kop')));
    expect(s.tekst()).toContain(t('teamdoel.afgerond_uitleg'));
  });
});

describe('in beeld, zonder i (QS8-1031)', () => {
  it('meldingen: de kop en "geen toelichting" staan in beeld zonder te tikken', async () => {
    const { default: Scherm } = await import('../../app/meldingen');
    const s = await renderScherm(Scherm);
    await s.wacht();
    expect(s.tekst()).toContain(t('meldingen.toelichting_kop'));
    expect(s.tekst()).toContain(t('meldingen.geen_toelichting'));
    expect(document.querySelector(`[aria-label="${label(t('meldingen.toelichting_kop'))}"]`)).toBeNull();
  });

  it('profiel van een ander: "dit staat op een eigen scherm" staat in beeld zonder te tikken', async () => {
    routeParams.id = 'ik';
    const { default: Scherm } = await import('../../app/mensen/[id]');
    const s = await renderScherm(Scherm);
    await s.wacht();
    const tab = [...document.querySelectorAll<HTMLElement>('[role="radio"], [role="tab"], [role="button"]')].find(
      (e) => e.textContent === t('profiel_ander.tab_statistieken'),
    );
    expect(tab, 'geen tab Statistieken').toBeDefined();
    await act(async () => tab!.click());
    await s.wacht();
    expect(s.tekst()).toContain(t('profiel_ander.eigen_tab_uitleg'));
    // De enige i is die van de kop ("Uitleg over Sanne"), niet een bij de tab.
    expect(s.knoppen().filter((k) => k.startsWith(label('')))).toEqual([label('Sanne')]);
  });
});
