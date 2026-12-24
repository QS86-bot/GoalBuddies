// @vitest-environment jsdom
/**
 * Een scherm met meer dan een mislukt blok toont een melding — QS8-1068, K28.
 *
 * De belofte is van het geheel: de echte `AsyncView`s in de echte `Foutbundel`. Er staat precies een melding met de zin
 * van de bundel en een knop, die knop laadt elk mislukt blok opnieuw, en de melding verdwijnt als niets meer fout is.
 */
import { createElement as h, Fragment } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/shared/i18n';
import { renderScherm, ruimAllesOp } from './scherm';

const { AsyncView } = await import('../../src/shared/ui/AsyncView');
const { Foutbundel } = await import('../../src/shared/ui/Foutmelding');

afterEach(() => ruimAllesOp());

const ZIN = 'Een deel van je dag kon niet geladen worden.';
const RAUW = 'duplicate key value violates unique constraint: geheime notitie';

const stand = { a: true, b: true, toonB: true };
const opnieuwA = vi.fn();
const opnieuwB = vi.fn();

const blok = (fout: boolean, onRetry: (() => void) | undefined, naam: string) =>
  h(AsyncView<string>, {
    loading: false,
    error: fout ? new Error(RAUW) : null,
    data: naam,
    isEmpty: () => false,
    empty: { title: 'leeg', body: 'leeg' },
    onRetry,
    children: (d: string) => d,
  });

const herstel = () => {
  stand.a = true;
  stand.b = true;
  stand.toonB = true;
  opnieuwA.mockReset();
  opnieuwB.mockReset();
};
afterEach(herstel);
herstel();

const gebundeld = () =>
  h(Foutbundel, {
    zin: ZIN,
    children: [
      h(Fragment, { key: 'a' }, blok(stand.a, opnieuwA, 'blok-a')),
      h(Fragment, { key: 'b' }, stand.toonB ? blok(stand.b, opnieuwB, 'blok-b') : null),
      h(Fragment, { key: 'c' }, blok(false, undefined, 'blok-c')),
    ],
  });

const meldingen = () => document.querySelectorAll('[role="alert"]');
const aantal = (tekst: string, deel: string) => tekst.split(deel).length - 1;

describe('binnen een Foutbundel', () => {
  it('twee mislukte blokken geven samen precies een melding met de zin en een knop', async () => {
    const scherm = await renderScherm(gebundeld);

    expect(meldingen()).toHaveLength(1);
    expect(aantal(scherm.tekst(), ZIN)).toBe(1);
    expect(scherm.knoppen().filter((k) => k === 'Opnieuw proberen')).toHaveLength(1);
    // De blokken zelf tekenen niets; het gelukte blok staat er gewoon.
    expect(scherm.tekst()).not.toContain(t('laden.kop_mislukt'));
    expect(scherm.tekst()).not.toContain(t('laden.mislukt'));
    expect(scherm.tekst()).toContain('blok-c');
    expect(scherm.tekst()).not.toContain('blok-a');
    expect(scherm.tekst()).not.toContain('geheime notitie');
  });

  it('de ene knop laadt elk mislukt blok opnieuw, een keer', async () => {
    const scherm = await renderScherm(gebundeld);
    await scherm.klik('Opnieuw proberen');
    expect(opnieuwA).toHaveBeenCalledTimes(1);
    expect(opnieuwB).toHaveBeenCalledTimes(1);
  });

  it('een hersteld blok doet niet meer mee, en zonder fouten is de melding weg', async () => {
    const scherm = await renderScherm(gebundeld);

    stand.a = false;
    await scherm.herrender();
    expect(meldingen()).toHaveLength(1);
    expect(scherm.tekst()).toContain('blok-a');
    await scherm.klik('Opnieuw proberen');
    expect(opnieuwA).not.toHaveBeenCalled();
    expect(opnieuwB).toHaveBeenCalledTimes(1);

    stand.b = false;
    await scherm.herrender();
    expect(meldingen()).toHaveLength(0);
    expect(scherm.tekst()).not.toContain(ZIN);
    expect(scherm.knoppen()).not.toContain('Opnieuw proberen');
  });

  it('een mislukt blok dat van het scherm verdwijnt, neemt zijn melding mee', async () => {
    stand.a = false;
    const scherm = await renderScherm(gebundeld);
    expect(meldingen()).toHaveLength(1);

    stand.toonB = false;
    await scherm.herrender();
    expect(meldingen()).toHaveLength(0);
  });

  it('kan geen blok opnieuw, dan is er de zin zonder knop', async () => {
    const scherm = await renderScherm(() => h(Foutbundel, { zin: ZIN, children: blok(true, undefined, 'x') }));
    expect(scherm.tekst()).toContain(ZIN);
    expect(scherm.knoppen()).toEqual([]);
  });
});

describe('buiten een bundel', () => {
  it('toont elk blok zijn eigen melding met kop en knop, zonder de rauwe fout', async () => {
    const scherm = await renderScherm(() => h(Fragment, null, blok(true, opnieuwA, 'a'), blok(true, opnieuwB, 'b')));

    expect(meldingen()).toHaveLength(2);
    expect(aantal(scherm.tekst(), t('laden.kop_mislukt'))).toBe(2);
    expect(scherm.knoppen()).toEqual(['Opnieuw proberen', 'Opnieuw proberen']);
    expect(scherm.tekst()).not.toContain('geheime notitie');

    await scherm.klik('Opnieuw proberen');
    expect(opnieuwA).toHaveBeenCalledTimes(1);
    expect(opnieuwB).not.toHaveBeenCalled();
  });
});
