// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { focus, renderScherm, ruimAllesOp } from './scherm';

/**
 * De schermen van de sociale lus — QS8-1065 (K07, K48, K35). Alleen de netwerkgrens is vervangen; wat de database
 * afdwingt staat in `tests/rls/sociale-lus.test.ts`.
 */
const db = vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  return {
    bevestigingen: [] as unknown[],
    signalen: [] as unknown[],
    feedback: [] as unknown[],
    antwoord: { ok: true } as { ok: boolean; reason?: string },
    aanroepen: [] as { naam: string; args: unknown }[],
    wachtrij: [] as unknown[],
    oordelen: [] as unknown[],
    /** Groepen waar een zin terug mag; `null` is "nog niet bekend" (de belofte lost nooit op). */
    zinTerugIn: ['g-1'] as string[] | null,
  };
});

vi.mock('@/lib/supabase', () => ({
  supabase: () => ({
    rpc: async (naam: string, args: unknown) => {
      db.aanroepen.push({ naam, args });
      if (naam === 'stuur_feedback') return { data: db.antwoord, error: null };
      if (naam === 'feedback_voor_beheerder') return { data: db.feedback, error: null };
      if (naam === 'groepskaart_signalen') return { data: db.signalen, error: null };
      return { data: db.bevestigingen, error: null };
    },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
  }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('@/modules/auth', () => ({
  useProfiel: () => ({ profiel: { tz: 'Europe/Amsterdam' } }),
  useSession: () => ({ userId: 'ik' }),
}));
vi.mock('@/modules/completions', async () => ({
  ...(await vi.importActual<object>('@/modules/completions/bevestigingen')),
  ...(await vi.importActual<object>('@/modules/completions/approval-schemas')),
  useTeBeoordelen: () => ({ stand: 'geen' }),
  INTREKVENSTER_MINUTEN: 15,
  fetchBeoordelingen: async () => ({ rijen: db.wachtrij, meer: false, cursor: null }),
  volgBeoordelingen: () => () => {},
  trekGoedkeuringIn: async () => ({ ok: true }),
  beoordeel: async (_c: string, _g: string, _a: string, invoer: unknown) => {
    db.oordelen.push(invoer);
    return { ok: true, waarde: 'a-1' };
  },
}));
vi.mock('@/modules/buddies', async () => ({
  ...(await vi.importActual<object>('@/modules/buddies/groepskaart')),
  groepenMetZinTerug: (ids: readonly string[]) =>
    db.zinTerugIn === null ? new Promise(() => {}) : Promise.resolve(new Set(ids.filter((id) => db.zinTerugIn?.includes(id)))),
  huddledagLabel: () => 'zondag',
  isHuddledagVandaag: () => false,
}));
vi.mock('@/schermen/groep', () => ({
  laadGroepenlijst: async () => ({
    groepen: [{ id: 'g-1', name: 'Zondaglopers', status: 'active', huddle_day: 0 }],
    secties: null,
  }),
}));
vi.mock('@/schermen/klassementen', () => ({ AlleKlassementenKnop: () => null }));
// De uitnodigingen op de tab staan in `tests/render/uitnodigen-vanaf-profiel.test.ts`.
vi.mock('@/schermen/uitnodigen', () => ({ MijnUitnodigingen: () => null }));
vi.mock('@/shared/ui', async (orig) => ({
  ...(await orig<object>()),
  TeBeoordelenKaart: () => null,
}));

const signaal = (bericht: string | null, applaus: string | null = null) => ({
  group_id: 'g-1',
  leden: [{ display_name: 'Robin', avatar_url: null }],
  laatste_bericht_op: bericht,
  laatste_applaus_op: applaus,
});

async function groepTab() {
  const { default: GroepTab } = await import('../../app/(tabs)/groep');
  const s = await renderScherm(GroepTab);
  await s.wacht();
  return s;
}

beforeEach(() => {
  Object.assign(db, { bevestigingen: [], signalen: [], feedback: [], antwoord: { ok: true }, aanroepen: [], wachtrij: [], oordelen: [], zinTerugIn: ['g-1'] });
  window.localStorage.clear();
});
afterEach(() => ruimAllesOp());

describe('K07 — een zin terug', () => {
  const zin = `${'a'.repeat(193)}👨‍👩‍👧‍👦`;

  it('staat 200 codepunten met een emojigezin toe, en weigert er 201', async () => {
    const { oordeelSchema } = await import('@/modules/completions/approval-schemas');
    const { ZinTerug } = await import('@/schermen/beoordelen/ZinTerug');

    expect(oordeelSchema.safeParse({ status: 'approved', comment: zin }).success).toBe(true);
    expect(oordeelSchema.safeParse({ status: 'approved', comment: `${zin}a` }).success).toBe(false);

    const goed = await renderScherm(() => createElement(ZinTerug, { waarde: zin, onWijzig: () => {} }));
    expect(goed.tekst()).toContain(t('zin_terug.teller', { aantal: 200, max: 200 }));
    expect(goed.tekst()).not.toContain(t('zin_terug.te_lang', { max: 200 }));
    expect(document.querySelector('textarea')?.getAttribute('maxlength')).toBeNull();
    ruimAllesOp();

    const lang = await renderScherm(() => createElement(ZinTerug, { waarde: `${zin}a`, onWijzig: () => {} }));
    expect(lang.tekst()).toContain(t('zin_terug.te_lang', { max: 200 }));
  });
});

describe('K07 — goedkeuren op Beoordelen', () => {
  const week = (nodig: number) => ({
    completion_id: 'c-1',
    group_id: 'g-1',
    owner_name: 'Robin',
    owner_avatar: null,
    goal_title: 'Hardlopen',
    weekly_title: 'Drie ochtenden',
    floor_text: null,
    ceiling_text: null,
    achieved_level: 'ceiling',
    note: null,
    attachment_url: null,
    approvals_done: 0,
    approvals_required: nodig,
  });
  async function keurGoed(nodig: number) {
    db.wachtrij = [week(nodig)];
    const { default: Beoordelen } = await import('../../app/beoordelen');
    const s = await renderScherm(Beoordelen);
    await s.klik(t('beoordeling.goedkeuren'));
    await s.wacht();
    return s;
  }

  it('zegt "ziet het meteen" als jouw bevestiging genoeg is, en stuurt de zin mee', async () => {
    const s = await keurGoed(1);
    expect(s.tekst()).toContain(t('zin_terug.gezien', { naam: 'Robin' }));
    expect(db.oordelen).toEqual([{ status: 'approved', comment: '' }]);
  });

  it('houdt de bestaande zin zolang het quorum niet gehaald is', async () => {
    const s = await keurGoed(2);
    expect(s.tekst()).toContain(t('beoordelen.bevestigd', { naam: 'Robin' }));
    expect(s.tekst()).not.toContain(t('zin_terug.gezien', { naam: 'Robin' }));
  });

  async function scherm() {
    db.wachtrij = [week(1)];
    const { default: Beoordelen } = await import('../../app/beoordelen');
    const s = await renderScherm(Beoordelen);
    await s.wacht();
    return s;
  }

  it('toont het veld voor een zin terug in een gewone groep', async () => {
    expect((await scherm()).tekst()).toContain(t('zin_terug.label'));
  });

  it('toont het veld niet in een groep die vindbaar is of was, en stuurt dan geen zin', async () => {
    db.zinTerugIn = [];
    const s = await scherm();
    expect(s.tekst()).not.toContain(t('zin_terug.label'));
    await s.klik(t('beoordeling.goedkeuren'));
    await s.wacht();
    expect(db.oordelen).toEqual([{ status: 'approved', comment: '' }]);
  });

  it('toont het veld niet zolang niet bekend is of het mag', async () => {
    db.zinTerugIn = null;
    expect((await scherm()).tekst()).not.toContain(t('zin_terug.label'));
  });
});

describe('K07 — je week is bevestigd', () => {
  async function kaart(status: 'approved' | 'pending') {
    const { Bevestigd, useBevestigingen } = await import('@/schermen/vandaag/Bevestigd');
    const weken = [{ id: 'w-1', status }] as never[];
    const s = await renderScherm(() =>
      createElement(Bevestigd, { rijen: useBevestigingen(weken).get('w-1') ?? [] }),
    );
    await s.wacht();
    return s;
  }
  const rij = (naam: string | null, zin: string | null) => ({
    weekly_goal_id: 'w-1',
    naam,
    avatar_url: null,
    zin,
    bevestigd_op: '2026-12-24T10:00:00Z',
  });

  it('toont niets bij een lege uitkomst', async () => {
    const s = await kaart('approved');
    expect(s.tekst()).toBe('');
    expect(db.aanroepen).toHaveLength(1);
  });

  it('vraagt niets voor een week die nog wacht', async () => {
    await kaart('pending');
    expect(db.aanroepen).toHaveLength(0);
  });

  it('noemt de naam en de zin, en een oud-lid zonder zin', async () => {
    db.bevestigingen = [rij('Sanne', 'Goed bezig'), rij(null, null)];
    const s = await kaart('approved');
    expect(s.tekst()).toContain(t('bevestigd.titel'));
    expect(s.tekst()).toContain(t('bevestigd.door', { naam: 'Sanne' }));
    expect(s.tekst()).toContain('Goed bezig');
    expect(s.tekst()).toContain(t('bevestigd.door', { naam: t('algemeen.oud_lid') }));
  });
});

describe('K35 — de groepskaart', () => {
  const sleutel = 'goalbuddies.chat-gezien.g-1';

  it('doet één aanroep en toont "Nieuw in de chat" bij een later bericht', async () => {
    window.localStorage.setItem(sleutel, '2026-12-24T09:00:00Z');
    db.signalen = [signaal('2026-12-24T10:00:00.5+00:00')];
    const s = await groepTab();

    expect(s.tekst()).toContain(t('groepslijst.nieuw_in_chat'));
    expect(s.tekst()).not.toContain(t('groepslijst.applaus'));
    expect(db.aanroepen.map((a) => a.naam)).toEqual(['groepskaart_signalen']);
  });

  it('toont niets als het laatste bericht ouder is dan de gezien-tijd', async () => {
    window.localStorage.setItem(sleutel, '2026-12-24T11:00:00Z');
    db.signalen = [signaal('2026-12-24T10:00:00+00:00')];
    const s = await groepTab();

    expect(s.tekst()).not.toContain(t('groepslijst.nieuw_in_chat'));
  });

  it('leest de gezien-stand opnieuw bij terugkeer', async () => {
    focus.aan = true;
    db.signalen = [signaal('2026-12-24T10:00:00+00:00', '2026-12-24T10:00:00+00:00')];
    const s = await groepTab();
    expect(s.tekst()).toContain(t('groepslijst.applaus'));

    const { markeerGezien } = await import('@/schermen/groep/gezien');
    markeerGezien('chat', 'g-1', '2026-12-24T10:00:00+00:00');
    markeerGezien('applaus', 'g-1', '2026-12-24T10:00:01Z');
    await focus.opnieuw();

    expect(s.tekst()).not.toContain(t('groepslijst.nieuw_in_chat'));
    expect(s.tekst()).not.toContain(t('groepslijst.applaus'));
  });

  it('zet de stand alleen als de chat iets toont, en nooit terug', async () => {
    const { useChatGezien } = await import('@/schermen/groep/useChatGezien');
    const { isNieuw, markeerGezien } = await import('@/schermen/groep/gezien');
    const chat = (nieuwste: string | null) => () => {
      useChatGezien('g-1', nieuwste, true);
      return null;
    };

    await renderScherm(chat(null));
    expect(window.localStorage.getItem(sleutel)).toBeNull();
    await renderScherm(chat('2026-12-24T10:00:00Z'));
    markeerGezien('chat', 'g-1', '2026-12-23T10:00:00Z');
    expect(window.localStorage.getItem(sleutel)).toBe('2026-12-24T10:00:00Z');
    expect(isNieuw('applaus', 'g-1', '2000-01-01T00:00:00Z')).toBe(false);
  });
});

describe('K48 — feedback', () => {
  async function formulier() {
    const { FeedbackFormulier } = await import('@/schermen/feedback/FeedbackFormulier');
    return renderScherm(FeedbackFormulier);
  }
  async function typ(tekst: string) {
    const veld = document.querySelector('textarea')!;
    const zet = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => {
      zet.call(veld, tekst);
      veld.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('bevestigt na versturen en leegt het veld', async () => {
    const s = await formulier();
    await typ('Mooi');
    await s.klik(t('feedback.versturen'));

    expect(s.tekst()).toContain(t('feedback.verstuurd'));
    expect(document.querySelector('textarea')!.value).toBe('');
  });

  it.each([
    ['limiet', 'feedback.limiet'],
    ['iets_onbekends', 'feedback.mislukt'],
  ] as const)('houdt je tekst bij weigering %s', async (reason, zin) => {
    db.antwoord = { ok: false, reason };
    const s = await formulier();
    await typ('Mooi');
    await s.klik(t('feedback.versturen'));

    expect(s.tekst()).toContain(t(zin));
    expect(document.querySelector('textarea')!.value).toBe('Mooi');
  });

  it('stuurt een leeg veld niet', async () => {
    const s = await formulier();
    await s.klik(t('feedback.versturen'));

    expect(s.tekst()).toContain(t('feedback.leeg'));
    expect(db.aanroepen).toHaveLength(0);
  });

  it('toont de beheerderslijst alleen met rijen', async () => {
    const { BeheerderFeedback } = await import('@/schermen/feedback/BeheerderFeedback');
    const leeg = await renderScherm(BeheerderFeedback);
    await leeg.wacht();
    expect(leeg.tekst()).toBe('');
    ruimAllesOp();

    db.feedback = [{ id: 'f-1', tekst: 'Meer kleur', created_at: '2026-12-24T10:00:00Z' }];
    const vol = await renderScherm(BeheerderFeedback);
    await vol.wacht();
    expect(vol.tekst()).toContain(t('feedback.lijst_titel'));
    expect(vol.tekst()).toContain('Meer kleur');
  });
});
