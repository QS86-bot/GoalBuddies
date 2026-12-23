// @vitest-environment jsdom
import { act, createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, routeParams, router, ruimAllesOp } from './scherm';

/**
 * De gedeelde to-do's op de groepspagina en op hun eigen scherm — QS8-1013.
 *
 * ⚠️ Alleen de netwerkgrens (`fetchGroepstaken`) is vervangen. Wat RLS doorlaat staat in `tests/rls/groepstaken.test.ts`.
 *
 * IJKING — met de hand, 23-12-2026:
 *   A  de lege tak uit de kaart weg -> 'deelt niemand iets, dan staat er geen kaart'
 *   B  de fouttak uit de kaart weg -> 'een storing geeft een melding met herladen …'
 *   C  de knop altijd tonen -> 'noemt de volledige lijst alleen als er meer is'
 *   D  `numberOfLines={1}` weg -> 'de omschrijving is één afgekapte regel …'
 *   E  `oud_lid` door een lege tekst vervangen -> 'noemt wie de taak deelt …'
 *   F  `isEmpty` op het eigen scherm op `false` -> 'leeg zegt dat er niets gedeeld is'
 *   G  `key={id}` op het eigen scherm weg -> 'een andere groep begint leeg …'
 *   H  `team` op het eigen scherm op `false` -> 'leeg in een teamgroep nodigt niet uit tot delen'
 *   I  `team` op het eigen scherm op `true` -> 'leeg zegt dat er niets gedeeld is' en 'laadt de groep niet …'
 */
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
(globalThis as { __DEV__?: boolean }).__DEV__ = false;

const ophalen = vi.hoisted(() => vi.fn());
vi.mock('@/modules/todos', () => ({ fetchGroepstaken: ophalen }));
vi.mock('@/modules/auth', () => ({ useSession: () => ({ userId: 'ik' }) }));
const groepOphalen = vi.hoisted(() => vi.fn());
vi.mock('@/modules/buddies', async () => ({
  fetchGroep: groepOphalen,
  isTeamgroep: (await vi.importActual<typeof import('../../src/modules/buddies/deling')>('../../src/modules/buddies/deling')).isTeamgroep,
}));
vi.mock('@/schermen/groep', async () => await import('../../src/schermen/groep/Groepstaken'));

const taak = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  userId: 'bram',
  naam: 'Bram',
  tekst: `Taak ${id}`,
  klaar: false,
  omschrijving: null,
  ...extra,
});
const bladzijde = (rijen: readonly unknown[], volgende: string | null = null) => ({ rijen, volgende });

async function kaart() {
  const { GroepstakenKaart } = await import('../../src/schermen/groep/Groepstaken');
  return renderScherm(() => createElement(GroepstakenKaart, { groupId: 'g', userId: 'ik' }));
}
async function eigenScherm() {
  const { default: Scherm } = await import('../../app/groep/taken/[id]');
  return renderScherm(Scherm);
}

beforeEach(() => {
  ophalen.mockReset();
  groepOphalen.mockReset();
  groepOphalen.mockResolvedValue({ id: 'g', organization_id: null });
  routeParams.id = 'g';
});
afterEach(() => ruimAllesOp());

describe('de kaart op de groepspagina', () => {
  it('deelt niemand iets, dan staat er geen kaart', async () => {
    ophalen.mockResolvedValue(bladzijde([]));
    expect((await kaart()).tekst()).toBe('');
  });

  it('noemt wie de taak deelt: jij, een groepsgenoot of een oud-lid, en of hij klaar is', async () => {
    ophalen.mockResolvedValue(
      bladzijde([taak('1', { userId: 'ik', naam: 'Anna' }), taak('2', { klaar: true }), taak('3', { naam: null })]),
    );
    const tekst = (await kaart()).tekst();
    expect(tekst).toContain(`Taak 1${t('groepstaken.jij')}`);
    expect(tekst).not.toContain('Anna');
    expect(tekst).toContain(`Taak 2${t('groepstaken.van_klaar', { naam: 'Bram' })}`);
    expect(tekst).toContain(`Taak 3${t('groepstaken.oud_lid')}`);
  });

  it('noemt de volledige lijst alleen als er meer is, en gaat er dan heen', async () => {
    ophalen.mockResolvedValue(bladzijde([taak('1')]));
    expect((await kaart()).knoppen()).not.toContain(t('groepstaken.alles'));
    ophalen.mockResolvedValue(bladzijde([taak('1')], '3'));
    await (await kaart()).klik(t('groepstaken.alles'));
    expect(router.push).toHaveBeenCalledWith('/groep/taken/g');
  });

  it('een storing geeft een melding met herladen, en geen verdwenen kaart', async () => {
    ophalen.mockRejectedValueOnce(new Error('stuk'));
    const scherm = await kaart();
    expect(scherm.tekst()).toContain(t('groepstaken.laden_mislukt'));
    ophalen.mockResolvedValue(bladzijde([taak('1')]));
    await scherm.klik(t('laden.opnieuw'));
    await scherm.wacht();
    expect(scherm.tekst()).toContain('Taak 1');
  });

  it('de omschrijving is één afgekapte regel, en een tik klapt hem uit', async () => {
    ophalen.mockResolvedValue(bladzijde([taak('1', { omschrijving: 'een lange tekst' })]));
    await kaart();
    const knop = document.querySelector<HTMLElement>('[aria-expanded]')!;
    const afgekapt = () => getComputedStyle(knop.firstElementChild!).whiteSpace === 'nowrap';
    expect([knop.textContent, knop.getAttribute('aria-expanded'), afgekapt()]).toEqual(['een lange tekst', 'false', true]);
    await act(async () => knop.click());
    expect([knop.getAttribute('aria-expanded'), afgekapt()]).toEqual(['true', false]);
  });
});

describe('het eigen scherm', () => {
  it('leeg zegt dat er niets gedeeld is', async () => {
    ophalen.mockResolvedValue(bladzijde([]));
    const scherm = await eigenScherm();
    await scherm.wacht();
    expect(scherm.tekst()).toContain(t('groepstaken.leeg_titel'));
    expect(scherm.tekst()).not.toContain(t('groepstaken.leeg_team_tekst'));
  });

  it('leeg in een teamgroep nodigt niet uit tot delen (V7=B)', async () => {
    groepOphalen.mockResolvedValue({ id: 'g', organization_id: 'org' });
    ophalen.mockResolvedValue(bladzijde([]));
    const scherm = await eigenScherm();
    await scherm.wacht();
    const tekst = scherm.tekst();
    expect(tekst).toContain(t('groepstaken.leeg_team_titel'));
    expect(tekst).toContain(t('groepstaken.leeg_team_tekst'));
    expect(tekst).not.toContain(t('groepstaken.leeg_tekst'));
    expect(tekst).not.toContain(t('groepstaken.leeg_titel'));
  });

  it('laadt de groep niet, dan blijft het de gewone lege tekst', async () => {
    groepOphalen.mockRejectedValue(new Error('stuk'));
    ophalen.mockResolvedValue(bladzijde([]));
    const scherm = await eigenScherm();
    await scherm.wacht();
    expect(scherm.tekst()).toContain(t('groepstaken.leeg_tekst'));
    expect(scherm.tekst()).not.toContain(t('groepstaken.leeg_team_tekst'));
  });

  it('een storing is een fout met een herstelknop', async () => {
    ophalen.mockRejectedValue(new Error(t('groepstaken.laden_mislukt')));
    const scherm = await eigenScherm();
    expect(scherm.knoppen()).toContain(t('laden.opnieuw'));
    expect(scherm.tekst()).not.toContain(t('groepstaken.leeg_titel'));
  });

  it('meer laden plakt de volgende bladzijde eronder', async () => {
    ophalen.mockResolvedValueOnce(bladzijde([taak('1')], '1')).mockResolvedValueOnce(bladzijde([taak('2')]));
    const scherm = await eigenScherm();
    await scherm.klik(t('groepstaken.meer_laden'));
    await scherm.wacht();
    expect(ophalen).toHaveBeenLastCalledWith('g', '1');
    expect(scherm.tekst()).toMatch(/Taak 1.*Taak 2/);
    expect(scherm.knoppen()).not.toContain(t('groepstaken.meer_laden'));
  });

  it('een andere groep begint leeg, en niet met de rijen van de vorige', async () => {
    ophalen.mockResolvedValueOnce(bladzijde([taak('1')])).mockReturnValueOnce(new Promise(() => {}));
    const scherm = await eigenScherm();
    expect(scherm.tekst()).toContain('Taak 1');
    routeParams.id = 'h';
    await scherm.herrender();
    expect(ophalen).toHaveBeenLastCalledWith('h', null);
    expect(scherm.tekst()).not.toContain('Taak 1');
  });
});
