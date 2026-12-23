// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { opmaaktaal, t } from '@/shared/i18n';
import { freezeNow, toonDatum, unfreezeNow } from '@/shared/time';

import { focus, renderScherm, ruimAllesOp } from './scherm';

/**
 * Van de knop in Groepsbeheer tot de banner boven de groep — QS8-935.
 *
 * ⚠️ De belofte is de keten: het formulier geeft de periodestart van de gróép door, er gaat niets de deur uit vóór
 *    "Ja", en wat de database teruggeeft staat daarna als aftelling in de banner. Alleen de netwerkgrens
 *    (`@/lib/supabase`) is vervangen; `tests/rls/groepsuitdaging.test.ts` toetst dezelfde drie functies echt.
 */
const mocks = vi.hoisted(() => ({
  aanroepen: [] as { naam: string; args: Record<string, unknown> }[],
  stand: { actief: null, laatste: null } as { actief: unknown; laatste: unknown },
  antwoord: { ok: true } as Record<string, unknown>,
  leesfout: false,
}));

/** De vorm van `groepsuitdaging()` sinds 0368. */
function actief(starts_on: string, ends_on: string, regels: string | null, over: Record<string, unknown> = {}) {
  return { id: 'u-1', starts_on, ends_on, regels, schrijver: regels === null ? null : 'Sanne', van_mij: false, ...over };
}

vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: Record<string, unknown>) => {
      mocks.aanroepen.push({ naam, args });
      if (naam === 'groepsuitdaging') {
        return mocks.leesfout ? { data: null, error: { message: 'geheime servertekst' } } : { data: mocks.stand, error: null };
      }
      if (mocks.antwoord.ok === true && naam === 'start_groepsuitdaging') {
        const start = args.p_start as string;
        mocks.stand = { actief: actief(start, '2026-11-14', (args.p_regels as string | undefined) ?? null), laatste: null };
      }
      return { data: mocks.antwoord, error: null };
    },
  }),
}));

const GROEP = { id: 'g-1', huddle_day: 0, tz: 'Europe/Amsterdam', status: 'active', automatisch: false, organization_id: null };
const schrijfacties = () => mocks.aanroepen.filter((a) => a.naam !== 'groepsuitdaging');

async function beheer(groep: Record<string, unknown> = {}) {
  const { UitdagingBeheer } = await import('@/schermen/groep');
  return renderScherm(() => createElement(UitdagingBeheer, { groep: { ...GROEP, ...groep } }));
}
async function banner() {
  const { UitdagingBanner } = await import('@/schermen/groep');
  return renderScherm(() => createElement(UitdagingBanner, { groep: GROEP }));
}

describe('de uitdaging van beheer tot banner', () => {
  beforeEach(() => {
    mocks.aanroepen = [];
    mocks.stand = { actief: null, laatste: null };
    mocks.antwoord = { ok: true };
    mocks.leesfout = false;
    freezeNow(new Date('2026-10-01T11:00:00Z')); // donderdag
  });
  afterEach(() => {
    focus.aan = false;
    ruimAllesOp();
    unfreezeNow();
  });

  it('start pas na het bevestigingsblad, met de volgende huddledag van de groep', async () => {
    const scherm = await beheer();
    expect(scherm.tekst()).toContain(t('uitdaging.vaste_zin'));
    await scherm.klik(t('uitdaging.start_knop'));
    expect(schrijfacties()).toEqual([]);
    expect(scherm.tekst()).toContain(t('bevestiging.uitdaging_starten.uitleg'));
    await scherm.klik(t('bevestiging.uitdaging_starten.knop'));
    expect(schrijfacties()).toEqual([
      {
        naam: 'start_groepsuitdaging',
        args: { p_group_id: 'g-1', p_start: '2026-10-04', p_weken: 6, p_bevestigd: true },
      },
    ]);
    await scherm.wacht();
    // Het formulier is weg, de melding niet, en stoppen kan nu.
    expect(scherm.tekst()).toContain(t('uitdaging.gestart'));
    expect(scherm.knoppen()).toContain(t('uitdaging.stop_knop'));
    expect(scherm.knoppen()).not.toContain(t('uitdaging.start_knop'));
  });

  it('rekent met de huddledag van de groep en niet met een vaste dag', async () => {
    const scherm = await beheer({ huddle_day: 3 });
    await scherm.klik(t('uitdaging.start_knop'));
    await scherm.klik(t('bevestiging.uitdaging_starten.knop'));
    expect(schrijfacties()[0]?.args.p_start).toBe('2026-10-07');
  });

  it('toont de reden van een weigering en houdt het formulier', async () => {
    mocks.antwoord = { ok: false, reason: 'already_running' };
    const scherm = await beheer();
    await scherm.klik(t('uitdaging.start_knop'));
    await scherm.klik(t('bevestiging.uitdaging_starten.knop'));
    expect(scherm.tekst()).toContain(t('uitdaging.loopt_al'));
    expect(scherm.tekst()).not.toContain(t('uitdaging.gestart'));
  });

  it('stopt pas na het bevestigingsblad', async () => {
    mocks.stand = { actief: actief('2026-09-27', '2026-10-24', 'Regel'), laatste: null };
    const scherm = await beheer();
    await scherm.klik(t('uitdaging.stop_knop'));
    expect(schrijfacties()).toEqual([]);
    await scherm.klik(t('bevestiging.uitdaging_stoppen.knop'));
    expect(schrijfacties()).toEqual([{ naam: 'stop_groepsuitdaging', args: { p_group_id: 'g-1', p_bevestigd: true } }]);
  });

  it.each([{ organization_id: 'o-1' }, { automatisch: true }, { status: 'archived' }])('toont geen kaart en vraagt niets bij %o', async (groep) => {
    const scherm = await beheer(groep);
    expect(scherm.tekst()).toBe('');
    expect(mocks.aanroepen).toEqual([]);
  });

  it('de banner toont de aftelling, de week, de afspraak en de vaste zin', async () => {
    mocks.stand = { actief: actief('2026-09-27', '2026-10-24', 'Elke week één ding'), laatste: null };
    const tekst = (await banner()).tekst();
    expect(tekst).toContain(t('uitdaging.nog_dagen', { n: 24 }));
    expect(tekst).toContain(t('uitdaging.week_van', { week: 1, weken: 4, datum: toonDatum('2026-10-24', opmaaktaal()) }));
    expect(tekst).toContain('Elke week één ding');
    expect(tekst).toContain(t('uitdaging.vaste_zin'));
  });

  it('een uitslag zonder getal leest als afgerond en nergens als nul', async () => {
    mocks.stand = { actief: null, laatste: { starts_on: '2026-08-16', ends_on: '2026-09-12', stand: 'afgerond', weken: null } };
    const tekst = (await banner()).tekst();
    expect(tekst).toContain(t('uitdaging.afgerond'));
    expect(tekst).not.toMatch(/\b0\b/);
  });

  it('zonder uitdaging staat er niets, en een storing zegt dat het een storing is', async () => {
    expect((await banner()).tekst()).toBe('');
    mocks.leesfout = true;
    const stuk = await banner();
    expect(stuk.tekst()).toContain(t('uitdaging.laden_mislukt'));
    expect(stuk.tekst()).not.toContain('geheime servertekst');
    mocks.leesfout = false;
    await stuk.klik(t('klassement.opnieuw'));
    expect(stuk.tekst()).toBe('');
  });

  it('leest opnieuw bij terugkeer op het scherm, en bij de eerste keer niet dubbel', async () => {
    focus.aan = true;
    const scherm = await banner();
    expect(mocks.aanroepen.length).toBe(1);
    mocks.stand = { actief: actief('2026-10-04', '2026-10-31', null), laatste: null };
    await focus.opnieuw();
    await act(async () => {});
    expect(mocks.aanroepen.length).toBe(2);
    expect(scherm.tekst()).toContain(t('uitdaging.begint_over', { n: 3 }));
  });

  // --- QS8-948: van de knop onder de afspraak tot de RPC -------------------------------------

  it('noemt de schrijver en stuurt een melding met de uitdaging die je zag', async () => {
    mocks.stand = { actief: actief('2026-09-27', '2026-10-24', 'Regel'), laatste: null };
    const scherm = await banner();
    expect(scherm.tekst()).toContain(t('uitdaging.geschreven_door', { naam: 'Sanne' }));
    await scherm.klik(t('uitdaging.melden_knop'));
    expect(scherm.tekst()).toContain(t('uitdaging.meld_uitleg'));
    expect(scherm.tekst()).not.toContain(t('melden.wat_gebeurt_er'));
    await scherm.klik(t('melden.versturen'));
    await scherm.wacht();
    expect(schrijfacties().filter((a) => a.naam === 'meld_uitdaging')).toEqual([
      { naam: 'meld_uitdaging', args: { p_group_id: 'g-1', p_uitdaging_id: 'u-1', p_reden: 'harassment' } },
    ]);
    expect(scherm.tekst()).toContain(t('uitdaging.gemeld'));
  });

  it('toont bij een weigering de reden en geen bevestiging', async () => {
    mocks.stand = { actief: actief('2026-09-27', '2026-10-24', 'Regel'), laatste: null };
    mocks.antwoord = { ok: false, reason: 'unknown_challenge' };
    const scherm = await banner();
    await scherm.klik(t('uitdaging.melden_knop'));
    await scherm.klik(t('melden.versturen'));
    await scherm.wacht();
    expect(scherm.tekst()).toContain(t('melden.afspraak_weg'));
    expect(scherm.tekst()).not.toContain(t('uitdaging.gemeld'));
  });

  it('biedt de schrijver zelf geen meldknop', async () => {
    mocks.stand = { actief: actief('2026-09-27', '2026-10-24', 'Regel', { van_mij: true }), laatste: null };
    const scherm = await banner();
    expect(scherm.knoppen()).not.toContain(t('uitdaging.melden_knop'));
  });
});
