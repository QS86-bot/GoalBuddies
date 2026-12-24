// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import type { IsoDate } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Wat het scherm belooft over wie een Dagzet leest, is wat er opgeslagen wordt — QS8-956, op de naad.
 *
 * ⚠️ Alleen de netwerkgrens is vervangen. De modules (`dagzet-groep.ts`, `api.ts`, `toestemming.ts`), de keuze en het blok
 *    zijn de echte. Wat de database afdwingt staat in `tests/rls/dagzet-in-een-groep.test.ts`.
 */
type Groep = { group_id: string; group_name: string; antwoord: 'ja' | 'nee' | null; beantwoord_op: null; kan_vragen: boolean };
const db = vi.hoisted(() => ({
  groepen: [] as unknown[],
  voorkeur: null as { group_id: string | null } | null,
  laadfout: false,
  gedeeld: [] as unknown[],
  gedeeldFilter: [] as unknown[][],
  weigert: false,
  ingevoegd: [] as Record<string, unknown>[],
  rpc: [] as { naam: string; args: Record<string, unknown> }[],
}));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: Record<string, unknown>) => {
      if (naam === 'mijn_groepstoestemmingen') {
        return db.laadfout ? { data: null, error: { message: 'weg' } } : { data: db.groepen, error: null };
      }
      db.rpc.push({ naam, args });
      if (naam === 'zet_dagzet_voorkeur') db.voorkeur = { group_id: args.p_group_id as string | null };
      return { data: { ok: true }, error: null };
    },
    from: (tabel: string) =>
      // Batch M: `fetchGroepstoestemmingen()` leest sinds QS8-959 ook `groups` (groepen met een oud klassement).
      tabel === 'groups'
        ? { select: () => ({ in: () => ({ eq: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) }
        : tabel === 'dagzet_voorkeur'
        ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.voorkeur, error: null }) }) }) }
        : {
            // Alleen `fetchGedeeldeDagzetten()` leest hier: eigen rijen, met een groep, vanaf een dag.
            select: () => {
              const keten = {
                eq: (...a: unknown[]) => (db.gedeeldFilter.push(['eq', ...a]), keten),
                not: (...a: unknown[]) => (db.gedeeldFilter.push(['not', ...a]), keten),
                gte: (...a: unknown[]) => (db.gedeeldFilter.push(['gte', ...a]), keten),
                order: () => keten,
                limit: async () => ({ data: db.gedeeld, error: null }),
              };
              return keten;
            },
            insert: (rij: Record<string, unknown>) => ({
              select: () => ({
                single: async () => {
                  if (db.weigert) return { data: null, error: { code: '42501', message: 'dagzet_groep_mag_niet' } };
                  db.ingevoegd.push(rij);
                  return { data: { id: 'd-1', ...rij }, error: null };
                },
              }),
            }),
          },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/buddies', async () => await vi.importActual<object>('@/modules/buddies/toestemming'));
vi.mock('@/modules/completions', async () => ({
  ...(await vi.importActual<object>('@/modules/completions/api')),
  ...(await vi.importActual<object>('@/modules/completions/dagzet-groep')),
  ...(await vi.importActual<object>('@/modules/completions/dagzet-vorm')),
}));

const G1 = '11111111-1111-4111-8111-111111111111';
const G2 = '22222222-2222-4222-8222-222222222222';
const groep = (group_id: string, group_name: string, antwoord: Groep['antwoord'] = 'ja', kan_vragen = true): Groep => ({
  group_id,
  group_name,
  antwoord,
  beantwoord_op: null,
  kan_vragen,
});
const eigen = (extra: object) => ({ id: 'd-9', user_id: 'u', body: 'Eerder', local_date: '2026-12-22', ...extra });

async function blok(zetten: readonly object[] = []) {
  const { DagzetBlok } = await import('@/schermen/vandaag/Dagzet');
  return renderScherm(() =>
    createElement(DagzetBlok, { userId: 'u', localDate: '2026-12-23' as IsoDate, zetten: zetten as never, onKlaar: () => undefined }),
  );
}
type Scherm = Awaited<ReturnType<typeof blok>>;

async function legVast(scherm: Scherm, tekst = 'Gewerkt') {
  const veld = document.querySelector<HTMLInputElement>('input, textarea');
  if (!veld) throw new Error('geen invoerveld');
  const zet = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(veld), 'value')?.set;
  await act(async () => {
    zet?.call(veld, tekst);
    veld.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await scherm.klik(t('dagzet.vastleggen'));
  await scherm.wacht();
}
async function kies(naam: string) {
  const knop = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === naam);
  if (!knop) throw new Error(`geen keuze ${naam}`);
  await act(async () => knop.click());
}
const aan = () =>
  [...document.querySelectorAll('[role="radio"]')].filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent);

beforeEach(() => {
  db.groepen = [groep(G1, 'Woensdagclub'), groep(G2, 'Hardlopers')];
  db.voorkeur = null;
  db.laadfout = false;
  db.gedeeld = [];
  db.gedeeldFilter = [];
  db.weigert = false;
  db.ingevoegd = [];
  db.rpc = [];
});
afterEach(() => ruimAllesOp());

describe('een gedeelde Dagzet van vorige week (M8)', () => {
  it('staat op Vandaag met de knop, ook als de groep hem nu niet ziet', async () => {
    db.groepen = [groep(G1, 'Woensdagclub', 'nee')];
    db.gedeeld = [eigen({ id: 'd-oud', body: 'Van vorige week', local_date: '2026-12-18', group_id: G1 })];
    const scherm = await blok();
    expect(scherm.tekst()).toContain('Van vorige week');
    expect(scherm.tekst()).toContain(t('dagzet.gedeeld_rust'));
    await scherm.klik(t('dagzet.trek_terug'));
    await scherm.klik(t('bevestiging.dagzet_terugtrekken.knop'));
    expect(db.rpc).toEqual([{ naam: 'trek_dagzet_terug', args: { p_dagzet_id: 'd-oud' } }]);
    expect(db.gedeeldFilter.slice(0, 3)).toEqual([
      ['eq', 'user_id', 'u'],
      ['not', 'group_id', 'is', null],
      ['gte', 'local_date', '2026-12-16'],
    ]);
  });

  it('staat er één keer als hij ook van deze week is', async () => {
    const rij = eigen({ body: 'Deze week', group_id: G1 });
    db.gedeeld = [rij];
    const scherm = await blok([rij]);
    expect(scherm.tekst().split('Deze week')).toHaveLength(2);
  });
});

describe('het veld (QS8-1064)', () => {
  // Bij tekst 17 werd het voorbeeld in een veld van één regel afgekapt (besluit Quinten 24-12-2026). Een `textarea` laat
  // het doorlopen op de volgende regel; een `input` kan dat op geen enkele breedte.
  // IJKING, met de hand, 24-12-2026: `multiline` weg uit `Dagzet.tsx` -> alleen deze toets rood.
  it('het voorbeeld staat in een veld dat meegroeit, en een regeleinde gaat ongewijzigd mee', async () => {
    db.groepen = [];
    const scherm = await blok();
    const veld = document.querySelector(`[placeholder="${t('dagzet.voorbeeld')}"]`);
    expect(veld?.tagName).toBe('TEXTAREA');
    await legVast(scherm, 'Twee uur gewerkt\nen nog een regel');
    expect(db.ingevoegd.at(-1)?.body).toBe('Twee uur gewerkt\nen nog een regel');
  });
});

describe('wie leest een nieuwe Dagzet', () => {
  it('de eerste keer: uitleg, alle groepen, niets voorgeselecteerd, en zonder keuze blijft hij privé', async () => {
    const scherm = await blok();
    expect(scherm.tekst()).toContain(t('dagzet.uitleg_groep'));
    expect(scherm.tekst()).toContain('Woensdagclub');
    expect(scherm.tekst()).toContain('Hardlopers');
    expect(aan()).toEqual([]);
    await legVast(scherm);
    expect(db.ingevoegd).toHaveLength(1);
    expect(db.ingevoegd[0]).not.toHaveProperty('group_id');
    expect(db.rpc).toEqual([]); // geen keuze gemaakt, dus ook geen keuze bewaard
    expect(scherm.tekst()).toContain(t('dagzet.uitleg_groep'));
  });

  it('een gekozen groep gaat mee en staat de volgende keer klaar, zonder de andere groepen', async () => {
    const scherm = await blok();
    await kies('Hardlopers');
    await legVast(scherm);
    expect(db.ingevoegd[0]).toMatchObject({ group_id: G2 });
    expect(db.rpc).toEqual([{ naam: 'zet_dagzet_voorkeur', args: { p_group_id: G2 } }]);
    expect(scherm.tekst()).not.toContain(t('dagzet.uitleg_groep'));
    expect(scherm.tekst()).not.toContain('Woensdagclub');
    expect(aan()).toEqual(['Hardlopers']);
  });

  it('"Alleen ik" geldt één keer en verandert de standaard niet', async () => {
    db.voorkeur = { group_id: G1 };
    const scherm = await blok();
    await kies(t('dagzet.alleen_ik'));
    await legVast(scherm);
    expect(db.ingevoegd[0]).not.toHaveProperty('group_id');
    expect(db.rpc).toEqual([]);
    expect(aan()).toEqual(['Woensdagclub']);
  });

  it('heeft de gekozen groep geen ja meer, dan wordt er opnieuw gevraagd en gaat er niets vanzelf naar een andere', async () => {
    db.voorkeur = { group_id: G1 };
    db.groepen = [groep(G1, 'Woensdagclub', 'nee'), groep(G2, 'Hardlopers')];
    const scherm = await blok();
    expect(aan()).toEqual([]);
    await legVast(scherm);
    expect(db.ingevoegd[0]).not.toHaveProperty('group_id');
  });

  it('zonder groep met een ja: geen keuze, wel de zin', async () => {
    db.groepen = [groep(G1, 'Woensdagclub', 'nee')];
    const scherm = await blok();
    expect(scherm.tekst()).toContain(t('dagzet.geen_groep_kan_aan'));
    expect(document.querySelectorAll('[role="radio"]')).toHaveLength(0);
    ruimAllesOp();
    db.groepen = [groep(G1, 'Team', null, false)];
    expect((await blok()).tekst()).toContain(t('dagzet.geen_groep'));
  });

  it('konden de groepen niet geladen worden, dan staat dat er en is de Dagzet privé, ook met een oude keuze', async () => {
    db.voorkeur = { group_id: G1 };
    db.laadfout = true;
    const scherm = await blok();
    expect(scherm.tekst()).toContain(t('dagzet.keuze_laden'));
    await legVast(scherm);
    expect(db.ingevoegd[0]).not.toHaveProperty('group_id');
  });

  it('weigert de database de groep, dan staat er dat er niets is opgeslagen', async () => {
    db.voorkeur = { group_id: G1 };
    db.weigert = true;
    const scherm = await blok();
    await legVast(scherm);
    expect(db.ingevoegd).toEqual([]);
    expect(scherm.tekst()).toContain(t('dagzet.groep_kan_niet'));
  });
});

describe('je eigen gedeelde Dagzet', () => {
  it('noemt de groep en trekt pas na bevestiging terug', async () => {
    const scherm = await blok([eigen({ group_id: G1 })]);
    expect(scherm.tekst()).toContain(t('dagzet.gedeeld_met', { groep: 'Woensdagclub' }));
    await scherm.klik(t('dagzet.trek_terug'));
    expect(scherm.tekst()).toContain(t('bevestiging.dagzet_terugtrekken.uitleg'));
    expect(db.rpc).toEqual([]);
    await scherm.klik(t('bevestiging.dagzet_terugtrekken.knop'));
    expect(db.rpc).toEqual([{ naam: 'trek_dagzet_terug', args: { p_dagzet_id: 'd-9' } }]);
  });

  it('een privé Dagzet heeft geen terugtrekknop, en een groep zonder ja heet niet "gedeeld met"', async () => {
    expect((await blok([eigen({ group_id: null })])).tekst()).not.toContain(t('dagzet.trek_terug'));
    ruimAllesOp();
    db.groepen = [groep(G1, 'Woensdagclub', 'nee')];
    const scherm = await blok([eigen({ group_id: G1 })]);
    expect(scherm.tekst()).toContain(t('dagzet.gedeeld_rust'));
    expect(scherm.tekst()).toContain(t('dagzet.trek_terug'));
  });
});
