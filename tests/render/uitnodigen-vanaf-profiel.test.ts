// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { focus, renderScherm, routeParams, router, ruimAllesOp } from './scherm';

/**
 * Uitnodigen vanaf een profiel — QS8-1065 (K39), migratie 0442. Alleen de netwerkgrens is vervangen.
 *
 * IJKING — met de hand, 24-12-2026: in `NodigUit.tsx` bij `kies()` de `if (groep.legtVast)` weg en direct
 *   `verstuur(groep, true)` → "vraagt eerst een bevestiging" rood.
 */
const db = vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  return {
    groepen: [] as unknown[],
    uitnodigingen: [] as unknown[],
    antwoord: { ok: true } as { ok: boolean; reason?: string; group_id?: string },
    fout: null as { message: string } | null,
    aanroepen: [] as { naam: string; args: unknown }[],
  };
});

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: unknown) => {
      db.aanroepen.push({ naam, args });
      if (db.fout) return { data: null, error: db.fout };
      if (naam === 'uitnodigbare_groepen_voor') return { data: db.groepen, error: null };
      if (naam === 'mijn_groepsuitnodigingen') return { data: db.uitnodigingen, error: null };
      if (naam === 'zoek_mensen') return { data: [{ id: 'u-2', display_name: 'Robin', avatar_url: null }], error: null };
      return { data: db.antwoord, error: null };
    },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: 'ik' }) }));
vi.mock('@/modules/auth/avatar', () => ({ metGetekendeAvatars: async (rijen: unknown) => rijen }));
vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies/profiel-uitnodiging')),
  ...(await vi.importActual<object>('@/modules/buddies/zoeken')),
  fetchProfielVanLid: async () => null,
  profielTabs: () => ['voltooiingen'],
  isEigenTab: () => false,
}));
// BlokkeerKnop staat sinds QS8-1075 ook op het profiel (naad batch R4d).
vi.mock('@/schermen/profiel', () => ({ DezeWeek: () => null, BlokkeerKnop: () => null }));

const groep = (legtVast: boolean) => ({ group_id: 'g-1', naam: 'Zondaglopers', legt_vast: legtVast });
const verzonden = () => db.aanroepen.filter((a) => a.naam === 'nodig_uit_voor_groep').map((a) => a.args);
const knopNaam = () => t('groepsuitnodiging.verstuur_voor', { groep: 'Zondaglopers' });

async function keuze() {
  const { NodigUit } = await import('@/schermen/uitnodigen/NodigUit');
  const s = await renderScherm(() => createElement(NodigUit, { ontvanger: 'u-2' }));
  expect(db.aanroepen).toHaveLength(0);
  await s.klik(t('groepsuitnodiging.knop'));
  await s.wacht();
  return s;
}
// De knop in een rij heet voor een test naar zijn zichtbare tekst.
const kies = (s: Awaited<ReturnType<typeof keuze>>) => s.klik(t('groepsuitnodiging.verstuur'));

beforeEach(() => {
  Object.assign(db, { groepen: [], uitnodigingen: [], antwoord: { ok: true }, fout: null, aanroepen: [] });
});
afterEach(() => ruimAllesOp());

describe('de ingang', () => {
  it('staat op het profiel van een ander, ook als je nog geen groep deelt', async () => {
    routeParams.id = 'u-2';
    const { default: Profiel } = await import('../../app/mensen/[id]');
    const s = await renderScherm(Profiel);
    await s.wacht();
    expect(s.knoppen()).toContain(t('groepsuitnodiging.knop'));
  });

  it('staat niet op je eigen profiel', async () => {
    routeParams.id = 'ik';
    const { default: Profiel } = await import('../../app/mensen/[id]');
    const s = await renderScherm(Profiel);
    expect(s.knoppen()).not.toContain(t('groepsuitnodiging.knop'));
  });

  it('is te bereiken vanaf een zoekresultaat', async () => {
    const { default: Zoek } = await import('../../app/mensen/zoek');
    const s = await renderScherm(Zoek);
    const veld = document.querySelector('input')!;
    const zet = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const { act } = await import('react');
    await act(async () => {
      zet.call(veld, 'Rob');
      veld.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await s.klik(t('mensen.titel'));
    await s.wacht();
    await s.klik(`${t('profiel_ander.ingang_knop')}: Robin`);
    expect(router.push).toHaveBeenCalledWith('/mensen/u-2');
  });
});

describe('de keuze', () => {
  it('legt bij geen groepen uit waarom', async () => {
    const s = await keuze();
    expect(s.tekst()).toContain(t('groepsuitnodiging.leeg_tekst'));
  });

  it('toont een fout met opnieuw proberen', async () => {
    db.fout = { message: 'x' };
    const s = await keuze();
    expect(s.tekst()).toContain(t('laden.mislukt'));
    expect(s.knoppen()).toContain(t('laden.opnieuw'));
  });

  it('verstuurt zonder bevestiging als de groep al vastligt', async () => {
    db.groepen = [groep(false)];
    const s = await keuze();
    await kies(s);
    expect(verzonden()).toEqual([{ p_ontvanger: 'u-2', p_group_id: 'g-1', p_bevestigd: false }]);
    expect(s.tekst()).toContain(t('groepsuitnodiging.verstuurd'));
  });

  it('vraagt eerst een bevestiging, en pas die stuurt bevestigd = true', async () => {
    db.groepen = [groep(true)];
    const s = await keuze();
    await kies(s);
    expect(verzonden()).toEqual([]);
    expect(s.tekst()).toContain(t('bevestiging.uitnodigen_legt_vast.uitleg'));

    await s.klik(t('bevestiging.annuleren'));
    expect(verzonden()).toEqual([]);

    await kies(s);
    await s.klik(t('bevestiging.uitnodigen_legt_vast.knop'));
    expect(verzonden()).toEqual([{ p_ontvanger: 'u-2', p_group_id: 'g-1', p_bevestigd: true }]);
    expect(s.tekst()).toContain(t('groepsuitnodiging.verstuurd'));
  });

  it('vraagt alsnog als de database om bevestiging vraagt', async () => {
    db.groepen = [groep(false)];
    db.antwoord = { ok: false, reason: 'needs_confirmation' };
    const s = await keuze();
    await kies(s);
    expect(s.tekst()).toContain(t('bevestiging.uitnodigen_legt_vast.uitleg'));
  });

  it.each([
    ['self', 'groepsuitnodiging.jezelf'],
    ['group_not_eligible', 'groepsuitnodiging.groep_kan_niet'],
    ['not_available', 'groepsuitnodiging.niet_beschikbaar'],
    ['already_member', 'groepsuitnodiging.al_lid'],
    ['removed', 'groepsuitnodiging.verwijderd_lid'],
    ['group_full', 'groep.vol'],
    ['rate_limited', 'groepsuitnodiging.daglimiet'],
    ['onbekend', 'groepsuitnodiging.versturen_mislukt'],
  ] as const)('zegt bij %s wat er is', async (reason, sleutel) => {
    db.groepen = [groep(false)];
    db.antwoord = { ok: false, reason };
    const s = await keuze();
    await kies(s);
    expect(s.tekst()).toContain(t(sleutel));
    expect(s.tekst()).not.toContain(t('groepsuitnodiging.verstuurd'));
  });

  it('noemt de groep in het label van de knop', async () => {
    db.groepen = [groep(false)];
    await keuze();
    expect(document.querySelector(`[aria-label="${knopNaam()}"]`)).not.toBeNull();
  });
});

describe('de uitnodigingen aan jou', () => {
  const rij = {
    id: 'u-1',
    groepsnaam: 'Zondaglopers',
    uitnodiger_voornaam: 'Sanne',
    created_at: '2026-12-24T10:00:00Z',
  };
  const antwoorden = () => db.aanroepen.filter((a) => a.naam === 'beantwoord_groepsuitnodiging').map((a) => a.args);

  async function inbox(onAangenomen = vi.fn()) {
    const { MijnUitnodigingen } = await import('@/schermen/uitnodigen/MijnUitnodigingen');
    const s = await renderScherm(() => createElement(MijnUitnodigingen, { onAangenomen }));
    await s.wacht();
    return s;
  }

  it('toont niets zonder uitnodigingen', async () => {
    const s = await inbox();
    expect(s.tekst()).toBe('');
  });

  it('toont een fout met opnieuw proberen', async () => {
    db.fout = { message: 'x' };
    const s = await inbox();
    expect(s.tekst()).toContain(t('laden.mislukt'));
  });

  it('toont alleen de groepsnaam en de voornaam, ook als er meer meekomt', async () => {
    db.uitnodigingen = [{ ...rij, group_id: 'g-geheim', leden: 7, achternaam: 'Jansen' }];
    const s = await inbox();
    const eigen = [
      t('groepsuitnodiging.inbox_titel'),
      rij.groepsnaam,
      t('groepsuitnodiging.van', { naam: 'Sanne' }),
      t('groepsuitnodiging.ja'),
      t('groepsuitnodiging.nee'),
    ];
    expect(s.tekst()).toBe(eigen.join(''));
  });

  it('gaat bij ja naar de groep', async () => {
    db.uitnodigingen = [rij];
    db.antwoord = { ok: true, group_id: 'g-1' };
    const aangenomen = vi.fn();
    const s = await inbox(aangenomen);
    await s.klik(t('groepsuitnodiging.ja'));
    expect(antwoorden()).toEqual([{ p_id: 'u-1', p_ja: true }]);
    expect(router.push).toHaveBeenCalledWith('/groep/g-1');
    expect(aangenomen).toHaveBeenCalled();
  });

  it('blijft bij nee waar je bent en leest de lijst opnieuw', async () => {
    db.uitnodigingen = [rij];
    const s = await inbox();
    db.uitnodigingen = [];
    await s.klik(t('groepsuitnodiging.nee'));
    expect(antwoorden()).toEqual([{ p_id: 'u-1', p_ja: false }]);
    expect(router.push).not.toHaveBeenCalled();
    expect(s.tekst()).toBe('');
  });

  it('leest opnieuw bij terugkeer', async () => {
    focus.aan = true;
    const s = await inbox();
    db.uitnodigingen = [rij];
    await focus.opnieuw();
    expect(s.tekst()).toContain('Zondaglopers');
  });

  it.each([
    ['not_found', 'groepsuitnodiging.niet_meer_geldig'],
    ['rate_limited', 'groepsuitnodiging.te_vaak_geprobeerd'],
    ['invalid', 'groepsuitnodiging.kan_niet_meedoen'],
    ['archived', 'groep.link_gearchiveerd'],
    ['removed', 'groepsuitnodiging.zelf_verwijderd'],
    ['group_full', 'groep.vol'],
    ['too_many_groups', 'groep.te_veel_groepen'],
    ['unknown_decision', 'groepsuitnodiging.antwoord_mislukt'],
    ['onbekend', 'groepsuitnodiging.antwoord_mislukt'],
  ] as const)('zegt bij %s wat er is, ook als de uitnodiging daarna weg is', async (reason, sleutel) => {
    db.uitnodigingen = [rij];
    db.antwoord = { ok: false, reason };
    const s = await inbox();
    db.uitnodigingen = [];
    await s.klik(t('groepsuitnodiging.ja'));
    expect(s.tekst()).toContain(t(sleutel));
    expect(router.push).not.toHaveBeenCalled();
  });
});
