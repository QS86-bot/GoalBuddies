// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Commitment } from '../../src/modules/commitments';
import { renderScherm, ruimAllesOp } from '../render/scherm';

import { zonderCommentaar } from './roept-aan';

/**
 * De vraag "zo houden of intrekken" bij een straf van vóór het latere "ja" — QS8-982, V5.
 *
 * De belofte: **er gebeurt niets tot de eigenaar kiest en bevestigt**, en het scherm zegt dat zijn straf blijft gelden.
 * De Supabase-client is de enige mock; de echte modules en de echte intrekstappen draaien.
 *
 * De databasekant staat in `tests/rls/straf-na-later-ja.test.ts`.
 * IJKING: zie de tabel in `docs/decisions/2026-12-23-een-gezondheidsdoel-buiten-de-koppeling.md`.
 */

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const net = vi.hoisted(() => ({
  antwoord: 'ja' as string | null,
  /** De straffen waar de database nog een open vraag bij heeft. */
  open: ['s1'] as string[],
  naam: 'Vrienden' as string | null,
  rpcUit: { ok: true } as object,
  rpcFout: null as null | { message: string },
  rpc: vi.fn(),
  update: vi.fn(),
  gelezen: vi.fn(),
}));

vi.mock('../../src/lib/supabase', () => {
  const rijen: Record<string, (filter: Record<string, unknown>) => unknown> = {
    doel_strafvraag: (f) => {
      const ids = f['in:commitment_id'] as string[];
      return f['is:gehouden_op'] === null ? net.open.filter((i) => ids.includes(i)).map((commitment_id) => ({ commitment_id })) : [];
    },
    doel_gevoeligheid: () => (net.antwoord === null ? null : { antwoord: net.antwoord }),
    groups: () => (net.naam === null ? [] : [{ name: net.naam }]),
  };
  const vraag = (tabel: string) => {
    const filter: Record<string, unknown> = {};
    const uit = async () => {
      net.gelezen(tabel);
      return { data: rijen[tabel]!(filter), error: null };
    };
    const keten = {
      select: () => keten,
      eq: () => keten,
      in: (k: string, w: unknown) => ((filter[`in:${k}`] = w), keten),
      is: (k: string, w: unknown) => ((filter[`is:${k}`] = w), keten),
      limit: uit,
      maybeSingle: uit,
      update: (waarden: unknown) => {
        net.update(tabel, waarden);
        return { eq: () => ({ select: async () => ({ data: [{ id: 's1' }], error: null }) }) };
      },
    };
    return keten;
  };
  return {
    supabase: () => ({
      from: vraag,
      rpc: async (naam: string, args: unknown) => {
        net.rpc(naam, args);
        return net.rpcFout ? { data: null, error: net.rpcFout } : { data: net.rpcUit, error: null };
      },
    }),
  };
});
vi.mock('../../src/lib/observability', () => ({ reportError: () => undefined }));

const { StrafVraag } = await import('../../src/schermen/straf');
const { t } = await import('../../src/shared/i18n');

const STRAF: Commitment = {
  id: 's1',
  goal_id: 'd1',
  type: 'penalty',
  body: 'Ik trakteer op taart',
  image_url: null,
  beneficiary_group_id: 'g1',
  beneficiary_user_id: null,
  status: 'set',
  confirmed_at: '2026-12-01T10:00:00Z',
  created_at: '2026-12-01T10:00:00Z',
  periode_start: null,
} as unknown as Commitment;

const onKlaar = vi.fn();
async function toon(...commitments: Commitment[]) {
  const scherm = await renderScherm(() =>
    createElement(StrafVraag, { goalId: 'd1', commitments, metUitstelverzoek: false, onKlaar }),
  );
  // Drie leesstappen na elkaar.
  for (let i = 0; i < 4; i += 1) await scherm.wacht();
  return scherm;
}
async function kies(tekst: string) {
  const optie = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === tekst);
  if (!optie) throw new Error(`Geen keuze "${tekst}".`);
  await act(async () => optie.click());
}

beforeEach(() => {
  net.antwoord = 'ja';
  net.open = ['s1'];
  net.naam = 'Vrienden';
  net.rpcUit = { ok: true };
  net.rpcFout = null;
  for (const f of [net.rpc, net.update, net.gelezen, onKlaar]) f.mockReset();
});
afterEach(() => ruimAllesOp());

describe('een straf van vóór het latere ja', () => {
  it('de kaart zegt wie de tekst te lezen krijgt, welke tekst, en dat niets kiezen de straf laat staan', async () => {
    const scherm = await toon(STRAF);
    expect(scherm.tekst()).toContain(
      t('strafvraag.straf.uitleg', { getuige: t('belofte.iedereen_in', { groep: 'Vrienden' }) }),
    );
    expect(scherm.tekst()).toContain('Ik trakteer op taart');
    expect(scherm.tekst()).toContain(t('strafvraag.straf.geen_reactie'));
  });

  it('niets is voorgeselecteerd, en zonder keuze kan er niets vastgelegd worden', async () => {
    const scherm = await toon(STRAF);
    expect(document.querySelectorAll('[role="radio"][aria-checked="true"]')).toHaveLength(0);
    expect(scherm.isUitgeschakeld(t('gevoelig.keuze_vastleggen'))).toBe(true);
    expect(net.rpc).not.toHaveBeenCalled();
    expect(net.update).not.toHaveBeenCalled();
  });

  it('zo houden legt de keuze vast en raakt de straf niet aan', async () => {
    const scherm = await toon(STRAF);
    await kies(t('strafvraag.straf.houden'));
    expect(net.rpc).not.toHaveBeenCalled();
    await scherm.klik(t('gevoelig.keuze_vastleggen'));
    await scherm.wacht();
    expect(net.rpc.mock.calls).toEqual([['houd_straf', { p_commitment_id: 's1', p_bevestigd: true }]]);
    expect(net.update).not.toHaveBeenCalled();
    expect(onKlaar).toHaveBeenCalledTimes(1);
  });

  it('intrekken kiezen schrijft niets; pas de bevestiging met de gevolgen trekt in', async () => {
    const scherm = await toon(STRAF);
    await kies(t('strafvraag.straf.intrekken'));
    expect(net.update).not.toHaveBeenCalled();
    expect(scherm.tekst()).toContain(t('straf.intrekken_gevolg'));
    await scherm.klik(t('straf.intrekken_ja'));
    await scherm.wacht();
    expect(net.update.mock.calls).toEqual([['commitments', { status: 'cancelled' }]]);
    expect(net.rpc).not.toHaveBeenCalled();
    expect(onKlaar).toHaveBeenCalledTimes(1);
  });

  it('mislukt het vastleggen, dan staat dat er en blijft de vraag staan', async () => {
    net.rpcFout = { message: 'netwerk' };
    const scherm = await toon(STRAF);
    await kies(t('strafvraag.straf.houden'));
    await scherm.klik(t('gevoelig.keuze_vastleggen'));
    await scherm.wacht();
    expect(scherm.tekst()).toContain(t('strafvraag.mislukt'));
    expect(onKlaar).not.toHaveBeenCalled();
  });

  it('is de straf intussen beslist, dan herlaadt het scherm in plaats van een fout te tonen', async () => {
    net.rpcUit = { ok: false, reason: 'al_beslist' };
    const scherm = await toon(STRAF);
    await kies(t('strafvraag.straf.houden'));
    await scherm.klik(t('gevoelig.keuze_vastleggen'));
    await scherm.wacht();
    expect(onKlaar).toHaveBeenCalledTimes(1);
  });

  it('is de naam van de groep niet te lezen, dan verzint de kaart er geen', async () => {
    net.naam = null;
    const scherm = await toon(STRAF);
    expect(scherm.tekst()).toContain(t('strafvraag.straf.uitleg', { getuige: t('strafvraag.je_getuige') }));
  });
});

describe('een weekbelofte krijgt haar eigen woorden en haar eigen intrekstap', () => {
  const BELOFTE = { ...STRAF, periode_start: '2026-12-21' } as Commitment;

  it('zegt weekbelofte en niet straf, en trekt in met de tekst van de belofte', async () => {
    const scherm = await toon(BELOFTE);
    expect(scherm.tekst()).toContain(t('strafvraag.belofte.kop'));
    // QS8-1067: "straf" staat sinds K64 nergens meer in de tekst, dus toets de sleutels van de doelstraf zelf.
    for (const k of ['strafvraag.straf.kop', 'strafvraag.straf.intrekken'] as const) expect(scherm.tekst()).not.toContain(t(k));
    await kies(t('strafvraag.belofte.intrekken'));
    expect(scherm.tekst()).toContain(t('belofte.intrekken_gevolg'));
    await scherm.klik(t('belofte.intrekken_ja'));
    await scherm.wacht();
    expect(net.update).toHaveBeenCalledTimes(1);
  });
});

describe('wanneer er niets gevraagd wordt', () => {
  it('zonder open vraag, dus ook na "zo houden" en bij een straf van ná het ja', async () => {
    net.open = [];
    expect((await toon(STRAF)).tekst()).toBe('');
  });

  it('als het antwoord intussen geen ja meer is', async () => {
    net.antwoord = 'nee';
    expect((await toon(STRAF)).tekst()).toBe('');
  });

  it('bij een straf die al beslist is, en bij een beloning', async () => {
    expect((await toon({ ...STRAF, status: 'due' })).tekst()).toBe('');
    expect((await toon({ ...STRAF, type: 'reward' })).tekst()).toBe('');
    expect(net.gelezen).not.toHaveBeenCalled();
  });
});

it('de naad: het doelscherm toont de vraag aan de eigenaar en herlaadt haar na een nieuw antwoord', () => {
  const bron = zonderCommentaar(readFileSync(join(import.meta.dirname, '..', '..', 'app/doel/[id].tsx'), 'utf8'));
  expect(bron).toMatch(/<GevoeligheidsVraag\b[^>]*onGewijzigd=\{herlaad\}/);
  expect(bron).toMatch(
    /d\.owner_id === userId \? \(\s*<StrafVraag\b[^>]*commitments=\{commitments\}[^>]*uitstelGevraagd\(verzoek, besluit\)[^>]*onKlaar=\{herlaad\}/,
  );
});
