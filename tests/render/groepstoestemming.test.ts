// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De vraag en de instelling zijn één antwoord — QS8-925, op de naad.
 *
 * ⚠️ Alleen de netwerkgrens is vervangen: `mijn_groepstoestemmingen` en `zet_groepstoestemming` praten met een stand in
 *    het geheugen. De module (`toestemming.ts`), de kaart en het paneel zijn de echte, dus een kaart die iets anders
 *    wegschrijft dan het paneel leest, wordt hier rood. Wat de database zelf afdwingt staat in
 *    `tests/rls/groepstoestemming.test.ts`.
 */
const db = vi.hoisted(() => ({
  antwoord: null as 'ja' | 'nee' | null,
  kanVragen: true,
  faalt: false,
  aanroepen: [] as unknown[],
}));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: Record<string, unknown>) => {
      if (db.faalt) return { data: null, error: { message: 'weg' } };
      if (naam === 'mijn_groepstoestemmingen') {
        return {
          data: [{ group_id: 'g-1', group_name: 'Woensdagclub', antwoord: db.antwoord, beantwoord_op: null, kan_vragen: db.kanVragen }],
          error: null,
        };
      }
      db.aanroepen.push(args);
      db.antwoord = args.p_antwoord as 'ja' | 'nee';
      return { data: { ok: true }, error: null };
    },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/buddies', async () => await vi.importActual<object>('@/modules/buddies/toestemming'));
vi.mock('@/schermen/groep', async () => await vi.importActual<object>('@/schermen/groep/ToestemmingUitleg'));

async function vraag() {
  const { ToestemmingVraag } = await import('@/schermen/groep/ToestemmingVraag');
  return renderScherm(() => createElement(ToestemmingVraag, { groupId: 'g-1' }));
}
async function paneel() {
  const { GroepstoestemmingPaneel } = await import('@/schermen/instellingen/GroepstoestemmingPaneel');
  return renderScherm(GroepstoestemmingPaneel);
}
const schakelaar = () => document.querySelector<HTMLElement>('[role="switch"]');

beforeEach(() => {
  db.antwoord = null;
  db.kanVragen = true;
  db.faalt = false;
  db.aanroepen = [];
});
afterEach(() => ruimAllesOp());

describe('de vraag en de instelling', () => {
  it('ja op de kaart staat in Instellingen als aan; intrekken daar brengt de kaart niet terug', async () => {
    const kaart = await vraag();
    expect(kaart.tekst()).toContain(t('toestemming.titel'));
    for (const punt of ['punt_week', 'punt_pauze', 'punt_reeks', 'punt_doel', 'punt_dagzet', 'punt_klassement', 'punt_porren'] as const) {
      expect(kaart.tekst()).toContain(t(`toestemming.${punt}`));
    }
    // QS8-925: eerlijk over wat een groepsgenoot kan raden.
    expect(kaart.tekst()).toContain(t('toestemming.afleiden'));
    await kaart.klik(t('toestemming.ja'));
    expect(db.aanroepen).toEqual([{ p_group_id: 'g-1', p_antwoord: 'ja', p_tekstversie: 1, p_herkomst: 'vraag' }]);
    expect(kaart.tekst()).not.toContain(t('toestemming.titel'));
    ruimAllesOp();

    const instelling = await paneel();
    expect(instelling.tekst()).toContain(t('toestemming.stand_ja'));
    expect(schakelaar()?.getAttribute('aria-checked')).toBe('true');
    await act(async () => schakelaar()?.click());
    await instelling.wacht();
    expect(db.antwoord).toBe('nee');
    expect(instelling.tekst()).toContain(t('toestemming.stand_nee'));
    ruimAllesOp();

    expect((await vraag()).tekst()).toBe('');
  });

  it('zonder antwoord staat de schakelaar uit', async () => {
    const instelling = await paneel();
    expect(instelling.tekst()).toContain(t('toestemming.stand_open'));
    expect(schakelaar()?.getAttribute('aria-checked')).toBe('false');
  });

  it('een teamgroep of groep met onbekenden krijgt geen vraag en geen schakelaar', async () => {
    db.kanVragen = false;
    expect((await vraag()).tekst()).toBe('');
    ruimAllesOp();
    const instelling = await paneel();
    expect(instelling.tekst()).toContain(t('toestemming.instelling_leeg'));
    expect(schakelaar()).toBeNull();
  });

  it('een laadfout zegt het en toont niet "uit"', async () => {
    db.faalt = true;
    const kaart = await vraag();
    expect(kaart.tekst()).toContain(t('toestemming.laden_mislukt'));
    ruimAllesOp();
    await paneel();
    expect(schakelaar()).toBeNull();
  });
});
