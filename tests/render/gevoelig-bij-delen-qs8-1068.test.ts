// @vitest-environment jsdom
/**
 * De gezondheidsvraag komt bij het delen — QS8-1068, K30.
 *
 * Op de naad: de echte `useDeelstand` met `Koppelactie` en het echte antwoordformulier. Alleen het netwerk is vervangen.
 * Dat de database een koppeling zonder antwoord weigert, staat onder `tests/rls/` en niet hier.
 */
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
import { renderScherm, ruimAllesOp } from './scherm';

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;
vi.mock('@/lib/supabase', () => ({ supabase: () => ({}) }));
vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));

const db = vi.hoisted(() => ({ antwoord: null as string | null, zet: vi.fn() }));
vi.mock('@/modules/goals', async (echt) => ({
  ...(await echt<object>()),
  fetchGevoeligheid: async () => db.antwoord,
  zetGevoeligheid: db.zet,
}));
vi.mock('@/modules/buddies', async (echt) => ({
  ...(await echt<object>()),
  fetchDeelbevestigingen: async () => new Map(),
}));

const { Koppelactie, useDeelstand } = await import('../../src/schermen/doel/DeelBevestiging');
const { GevoeligheidsVraag } = await import('../../src/schermen/doel/GevoeligheidsVraag');
const { Button } = await import('../../src/shared/ui/Button');

const VRAAG = 'Gaat dit doel over je gezondheid of een verslaving?';
const DELEN = 'Delen met Lopers';
const GROEP = { group_id: 'g1', name: 'Lopers', zichtbaarheid: 'beschermd', organisatie_id: null } as never;
const koppel = vi.fn();

function Actie({ vraagElders = false }: { readonly vraagElders?: boolean }) {
  const lading = useDeelstand('d1', () => undefined);
  return h(Koppelactie, {
    goalId: 'd1',
    groep: GROEP,
    ...lading,
    onKlaar: () => undefined,
    vraagElders,
    children: h(Button, { onPress: koppel, children: DELEN }),
  });
}

async function kies(antwoord: string) {
  const { act } = await import('react');
  const optie = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((e) => e.textContent === antwoord)!;
  await act(async () => optie.click());
}

beforeEach(() => {
  db.antwoord = null;
  koppel.mockReset();
  db.zet.mockReset().mockImplementation(async (_id: string, keuze: string) => {
    db.antwoord = keuze;
    return { ok: true, waarde: null };
  });
});
afterEach(() => ruimAllesOp());

describe('delen van een doel zonder antwoord', () => {
  it('toont eerst alleen de knop, en de tik deelt niets maar stelt de vraag', async () => {
    const scherm = await renderScherm(() => h(Actie));
    expect(scherm.knoppen()).toEqual([DELEN]);
    expect(scherm.tekst()).not.toContain(VRAAG);

    await scherm.klik(DELEN);
    expect(scherm.tekst()).toContain(VRAAG);
    expect(koppel).not.toHaveBeenCalled();
    expect(db.zet).not.toHaveBeenCalled();
    // Niets voorgeselecteerd: bewaren kan pas na een keuze.
    expect(scherm.isUitgeschakeld(t('gevoelig.bewaren'))).toBe(true);
  });

  it('na "Nee" is het antwoord bewaard en staat de gewone koppelknop er', async () => {
    const scherm = await renderScherm(() => h(Actie));
    await scherm.klik(DELEN);
    await kies(t('gevoelig.nee'));
    await scherm.klik(t('gevoelig.bewaren'));
    await scherm.wacht();

    expect(db.zet).toHaveBeenCalledExactlyOnceWith('d1', 'nee');
    expect(scherm.tekst()).not.toContain(VRAAG);
    expect(scherm.knoppen()).toEqual([DELEN]);
    await scherm.klik(DELEN);
    expect(koppel).toHaveBeenCalledTimes(1);
  });

  it('na "Ja" volgt de bevestiging per groep, en niet de gewone knop', async () => {
    const scherm = await renderScherm(() => h(Actie));
    await scherm.klik(DELEN);
    await kies(t('gevoelig.ja'));
    await scherm.klik(t('gevoelig.bewaren'));
    await scherm.wacht();

    expect(scherm.tekst()).toContain(t('gevoelig.bevestig_beschermd', { naam: 'Lopers' }));
    expect(scherm.isUitgeschakeld(t('gevoelig.keuze_vastleggen'))).toBe(true);
    expect(koppel).not.toHaveBeenCalled();
  });

  it('stelt het scherm de vraag zelf al, dan staat hier alleen de zin', async () => {
    const scherm = await renderScherm(() => h(Actie, { vraagElders: true }));
    expect(scherm.tekst()).toBe('Beantwoord eerst of dit doel over je gezondheid of een verslaving gaat.');
    expect(scherm.knoppen()).toEqual([]);
  });
});

describe('GevoeligheidsVraag met alleenGegeven', () => {
  const toon = () => renderScherm(() => h(GevoeligheidsVraag, { goalId: 'd1', alleenGegeven: true }));

  it('zonder antwoord staat er niets', async () => {
    const scherm = await toon();
    expect(scherm.tekst()).toBe('');
    expect(scherm.knoppen()).toEqual([]);
  });

  it.each(['ja', 'nee', 'liever_niet'] as const)('met het antwoord %s: de zin en de wijzigknop', async (antwoord) => {
    db.antwoord = antwoord;
    const scherm = await toon();
    expect(scherm.tekst()).toContain(t(`gevoelig.gegeven_${antwoord}`));
    expect(scherm.tekst()).not.toContain(VRAAG);
    expect(scherm.knoppen()).toEqual([t('gevoelig.wijzigen')]);
  });

  it('wijzigen opent de vraag, en het nieuwe antwoord komt terug', async () => {
    db.antwoord = 'nee';
    const scherm = await toon();
    await scherm.klik(t('gevoelig.wijzigen'));
    expect(scherm.tekst()).toContain(VRAAG);
    await kies(t('gevoelig.ja'));
    await scherm.klik(t('gevoelig.bewaren'));
    await scherm.wacht();
    expect(scherm.tekst()).toContain(t('gevoelig.gegeven_ja'));
  });
});
