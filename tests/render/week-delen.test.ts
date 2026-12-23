// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

/**
 * Zelf een notitie of foto delen — QS8-962, op de naad tussen de schakelaars, `delen.ts` en de RPC's.
 *
 * ⚠️ Alleen de netwerkgrens is vervangen. Wat de database afdwingt staat in `tests/rls/week-delen.test.ts`; hier gaat het om
 *    wat de gebruiker te zien krijgt en wat er de deur uit gaat: **alles staat uit, en er gaat niets weg wat je niet
 *    aanzette.**
 */
interface Keuze {
  group_id: string;
  group_name: string;
  mag_delen: boolean;
  heeft_notitie: boolean;
  heeft_foto: boolean;
  deelt_notitie: boolean;
  deelt_foto: boolean;
  gevoelig: boolean;
  bevestigd?: boolean;
  completion_id: string | null;
}
const db = vi.hoisted(() => ({
  keuzes: [] as unknown[],
  gedeeld: [] as unknown[],
  weigert: false,
  leesfout: false,
  gezet: [] as unknown[],
  gelezen: [] as unknown[],
  geldigheid: [] as number[],
}));

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: Record<string, unknown>) => {
      if (naam === 'zet_weekdeling') {
        db.gezet.push(args);
        if (db.weigert) return { data: { ok: false, reason: 'not_allowed' }, error: null };
        db.keuzes = (db.keuzes as Keuze[]).map((k) =>
          k.group_id === args.p_group_id ? { ...k, deelt_notitie: args.p_notitie ?? k.deelt_notitie, deelt_foto: args.p_foto ?? k.deelt_foto } : k,
        );
        return { data: { ok: true }, error: null };
      }
      if (db.leesfout) return { data: null, error: { message: 'weg' } };
      if (naam === 'mijn_weekdelingen') return { data: db.keuzes, error: null };
      db.gelezen.push(args);
      const vanaf = (db.gedeeld as { weekly_goal_id: string }[]).findIndex((g) => g.weekly_goal_id === args.p_voor_id) + 1;
      return { data: db.gedeeld.slice(vanaf, vanaf + 20), error: null };
    },
    storage: {
      from: () => ({
        createSignedUrls: async (paden: string[], s: number) => {
          db.geldigheid.push(s);
          return { data: paden.map((path) => ({ path, signedUrl: `https://nep/${path}`, error: null })), error: null };
        },
      }),
    },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/completions', async () => await vi.importActual<object>('@/modules/completions/delen'));
vi.mock('@/modules/auth', () => ({ useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam' } }) }));

const groep = (o: Partial<Keuze> = {}): Keuze => ({
  group_id: 'g-1',
  group_name: 'Zondaglopers',
  mag_delen: true,
  heeft_notitie: true,
  heeft_foto: true,
  deelt_notitie: false,
  deelt_foto: false,
  gevoelig: false,
  completion_id: 'c-1',
  ...o,
});
const item = (n: number, wie = 'ander') => ({
  weekly_goal_id: `w-${n}`,
  user_id: wie,
  display_name: wie === 'ik' ? 'Sam' : 'Robin',
  avatar_url: null,
  weekly_title: `Week ${n}`,
  gedeeld_op: '2026-12-22T10:00:00Z',
  note: `notitie ${n}`,
  attachment_url: null as string | null,
});

async function later() {
  const { DeelLater } = await import('@/schermen/vandaag/WeekDelen');
  const s = await renderScherm(() => createElement(DeelLater, { weeklyGoalId: 'w-1' }));
  await s.klik(t('delen.open'));
  return s;
}
async function vooraf(kan: { notitie: boolean; foto: boolean }) {
  const { DeelVooraf, useDeelVooraf } = await import('@/schermen/vandaag/WeekDelen');
  const vast: { legVast?: ReturnType<typeof useDeelVooraf>['legVast'] } = {};
  const s = await renderScherm(() => {
    const delen = useDeelVooraf('w-1', true);
    vast.legVast = delen.legVast;
    return createElement(DeelVooraf, { delen, ...kan });
  });
  return { s, legVast: (er: { notitie: boolean; foto: boolean }) => vast.legVast!(er) };
}
async function blok() {
  const { GedeeldBlok } = await import('@/schermen/groep/GedeeldBlok');
  return renderScherm(() => createElement(GedeeldBlok, { groupId: 'g-1', userId: 'ik' }));
}
const schakelaars = () => [...document.querySelectorAll<HTMLElement>('[role="switch"]')];
const standen = () => schakelaars().map((s) => s.getAttribute('aria-checked'));
const tik = async (n: number) => act(async () => schakelaars()[n]?.click());

beforeEach(() => {
  Object.assign(db, { keuzes: [groep()], gedeeld: [], weigert: false, leesfout: false, gezet: [], gelezen: [], geldigheid: [] });
});
afterEach(() => ruimAllesOp());

describe('bij het afronden', () => {
  it('staat alles uit, en gaat er zonder keuze niets weg', async () => {
    db.keuzes = [groep(), groep({ group_id: 'g-2', group_name: 'Familie' })];
    const { legVast } = await vooraf({ notitie: true, foto: true });
    expect(standen()).toEqual(['false', 'false', 'false', 'false']);
    expect(await legVast({ notitie: true, foto: true })).toBeNull();
    expect(db.gezet).toEqual([]);
  });

  it('gaat alleen weg wat aanstaat, naar die ene groep', async () => {
    db.keuzes = [groep(), groep({ group_id: 'g-2', group_name: 'Familie' })];
    const { legVast } = await vooraf({ notitie: true, foto: true });
    await tik(2);
    expect(db.gezet).toEqual([]);
    await legVast({ notitie: true, foto: true });
    expect(db.gezet).toEqual([{ p_weekly_goal_id: 'w-1', p_group_id: 'g-2', p_notitie: true, p_foto: false }]);
  });

  it('deelt geen notitie die bij het indienen weer leeg is', async () => {
    const { legVast } = await vooraf({ notitie: true, foto: false });
    await tik(0);
    await legVast({ notitie: false, foto: false });
    expect(db.gezet).toEqual([]);
  });

  it('is niets aan te zetten zolang er niets is, en zegt dat', async () => {
    const { s } = await vooraf({ notitie: false, foto: false });
    await tik(0);
    expect(standen()).toEqual(['false', 'false']);
    expect(s.tekst()).toContain(t('delen.eerst'));
  });

  it('meldt het als het delen mislukt', async () => {
    db.weigert = true;
    const { legVast } = await vooraf({ notitie: true, foto: true });
    await tik(0);
    expect(await legVast({ notitie: true, foto: true })).toBe(t('delen.vooraf_mislukt'));
  });
});

describe('achteraf', () => {
  it('stuurt alleen de aangeraakte schakelaar, en toont wat de database daarna zegt', async () => {
    const s = await later();
    await tik(1);
    await s.wacht();
    expect(db.gezet).toEqual([{ p_weekly_goal_id: 'w-1', p_group_id: 'g-1', p_notitie: null, p_foto: true, p_completion_id: 'c-1' }]);
    expect(standen()).toEqual(['false', 'true']);
  });

  it('staat na een mislukte intrekking nog aan en zegt dat het mislukte', async () => {
    db.keuzes = [groep({ deelt_notitie: true })];
    db.weigert = true;
    const s = await later();
    await tik(0);
    await s.wacht();
    expect(standen()).toEqual(['true', 'false']);
    expect(s.tekst()).toContain(t('delen.opslaan_mislukt'));
  });

  it('toont zonder ja geen schakelaar, wel waar je het aanzet', async () => {
    db.keuzes = [groep({ mag_delen: false })];
    const s = await later();
    expect(schakelaars()).toEqual([]);
    expect(s.tekst()).toContain(t('delen.geen_ja', { groep: 'Zondaglopers' }));
  });

  /**
   * Besluit Quinten 23-12-2026 (QS8-962): de korte zin als de gezondheidszin al boven in het blok staat, en anders de
   * zin die met de reden begint. Zo staat de reden er precies één keer, in DeelLater en in DeelVooraf.
   */
  it.each([
    ['later', async () => (await later()).tekst()],
    ['vooraf', async () => (await vooraf({ notitie: true, foto: true })).s.tekst()],
  ])('noemt de reden bij een onbevestigde groep precies één keer (%s)', async (_, lees) => {
    const kort = t('delen.niet_bevestigd', { groep: 'Bergwandelaars' });
    const lang = t('delen.niet_bevestigd_met_reden', { groep: 'Bergwandelaars' });
    const onbevestigd = groep({ group_id: 'g-2', group_name: 'Bergwandelaars', gevoelig: true, bevestigd: false });

    db.keuzes = [onbevestigd];
    const alleen = await lees();
    expect(alleen).toContain(lang);
    expect(alleen).not.toContain(t('delen.gevoelig'));
    ruimAllesOp();

    db.keuzes = [groep({ gevoelig: true }), onbevestigd];
    const samen = await lees();
    expect(samen).toContain(t('delen.gevoelig'));
    expect(samen).toContain(kort);
    expect(samen).not.toContain(lang);
  });

  it('zegt bij een gezondheidsdoel wat er gebeurt, en anders niet', async () => {
    expect((await later()).tekst()).not.toContain(t('delen.gevoelig'));
    ruimAllesOp();
    db.keuzes = [groep({ gevoelig: true })];
    expect((await later()).tekst()).toContain(t('delen.gevoelig'));
  });

  it('toont bij een laadfout geen stand', async () => {
    db.leesfout = true;
    const s = await later();
    expect(schakelaars()).toEqual([]);
    expect(s.tekst()).toContain(t('delen.laden_mislukt'));
  });
});

describe('het blok op de groepspagina', () => {
  it('geeft alleen je eigen item een knop om te stoppen, en haalt het dan weg', async () => {
    db.gedeeld = [item(1), item(2, 'ik')];
    const s = await blok();
    expect(s.tekst()).toContain('notitie 1');
    expect(document.querySelectorAll(`[aria-label="${t('delen.stop_label', { titel: 'Week 1' })}"]`)).toHaveLength(0);
    await s.klik(t('delen.stop'));
    expect(db.gezet).toEqual([{ p_weekly_goal_id: 'w-2', p_group_id: 'g-1', p_notitie: false, p_foto: false }]);
    expect(s.tekst()).not.toContain('notitie 2');
    expect(s.tekst()).toContain('notitie 1');
  });

  it('tekent een gedeelde foto voor 60 seconden', async () => {
    db.gedeeld = [{ ...item(1), attachment_url: 'w-1/ander/a.jpg' }];
    await blok();
    expect(db.geldigheid).toEqual([60]);
    expect(document.body.innerHTML).toContain('https://nep/w-1/ander/a.jpg');
  });

  it('laadt meer vanaf het laatste item', async () => {
    db.gedeeld = Array.from({ length: 21 }, (_, i) => item(i + 1));
    const s = await blok();
    expect(s.tekst()).not.toContain('notitie 21');
    await s.klik(t('delen.meer_laden'));
    expect(db.gelezen[1]).toEqual({ p_group_id: 'g-1', p_limit: 20, p_voor: '2026-12-22T10:00:00Z', p_voor_id: 'w-20' });
    expect(s.tekst()).toContain('notitie 21');
  });

  it('noemt niemand als er niets gedeeld is, en zegt een laadfout', async () => {
    expect((await blok()).tekst()).toContain(t('delen.blok_leeg'));
    ruimAllesOp();
    db.leesfout = true;
    const s = await blok();
    expect(s.tekst()).toContain(t('laden.kop_mislukt'));
    expect(s.tekst()).not.toContain(t('delen.blok_leeg'));
  });
});
