// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';
import type { TimeZone } from '@/shared/time';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * De lijst Geblokkeerd zonder naam — QS8-1079, migratie 0439, besluit Quinten 24-12-2026 (optie a).
 *
 * ⚠️ **Op de naad.** Alleen de netwerkgrens is vervangen. `fetchBlokkades()`, de parser en `Blokkades` zijn
 *    de echte. Dat de database `display_name` op `null` zet voor wie je nergens anders zou zien, staat in
 *    `tests/rls/geblokkeerd-zonder-naam-qs8-1079.test.ts`. Deze toets eist dat zo'n rij te herkennen blijft
 *    (de datum, in jouw tijdzone) en op te heffen, en dat er geen naam uit een andere bron in komt.
 *
 * 📏 IJKING (24-12-2026): in `PrivacyPaneel.tsx` de terugval `blokkade.naam ?? t(…)` vervangen door
 *    `blokkade.naam ?? ''` en de `Caption` weg maakte de toets zonder naam rood. De `tz` van het scherm vervangen door `'UTC'`
 *    maakte de datumtoets rood (23:30 UTC is in Amsterdam al de volgende dag).
 */
const db = vi.hoisted(() => ({ opgeheven: [] as string[] }));

vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: Record<string, unknown>) => {
      if (naam === 'mijn_blokkades') {
        return {
          data: [
            // Nieuwste eerst, zoals `order by b.created_at desc`.
            { user_id: 'geheim-id', display_name: null, created_at: '2026-12-21T23:30:00Z' },
            { user_id: 'bram-id', display_name: 'Bram', created_at: '2026-12-20T10:00:00Z' },
          ],
          error: null,
        };
      }
      if (naam === 'deblokkeer') {
        db.opgeheven.push(String(args.p_user));
        return { data: { ok: true }, error: null };
      }
      throw new Error(`onverwachte RPC ${naam}`);
    },
  }),
}));

afterEach(() => ruimAllesOp());

async function toon() {
  const { Blokkades } = await import('@/schermen/instellingen/PrivacyPaneel');
  return renderScherm(() => createElement(Blokkades, { tz: 'Europe/Amsterdam' as TimeZone }));
}

describe('de lijst Geblokkeerd (QS8-1079)', () => {
  it('toont de naam als de database hem geeft, en anders "Iemand die je blokkeerde" met de datum', async () => {
    const s = await toon();
    expect(s.tekst()).toContain('Bram');
    expect(s.tekst()).toContain(t('melden.geblokkeerd_zonder_naam'));
    expect(s.tekst()).toContain(t('melden.geblokkeerd_op', { datum: '22-12-2026' }));
    // De datum staat alleen bij een rij zonder naam: bij Bram herken je de rij aan de naam.
    expect(s.tekst()).not.toContain(t('melden.geblokkeerd_op', { datum: '20-12-2026' }));
    expect(s.tekst()).not.toContain('geheim');
  });

  it('een rij zonder naam is op te heffen, met zijn eigen id', async () => {
    db.opgeheven = [];
    const s = await toon();
    const knoppen = s.knoppen().filter((k) => k === t('melden.deblokkeer_knop'));
    expect(knoppen).toHaveLength(2);
    await s.klik(t('melden.deblokkeer_knop'));
    expect(db.opgeheven).toEqual(['geheim-id']);
  });
});
