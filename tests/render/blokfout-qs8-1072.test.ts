// @vitest-environment jsdom
/**
 * `Blokfout` en `TabFout` in de gedeelde foutvorm — QS8-1072 (K28).
 */
import { createElement as h, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { t } from '@/shared/i18n';

import { renderScherm, ruimAllesOp } from './scherm';

vi.mock('@/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('../../src/lib/observability', () => ({ reportError: () => undefined }));
vi.mock('@/modules/completions', () => ({
  fetchDeelkeuzes: () => Promise.reject(new Error('geheime servertekst')),
  zetWeekdeling: async () => ({ ok: true }),
}));

const { Blokfout, Foutbundel } = await import('../../src/shared/ui/Foutmelding');
const { TabFout } = await import('../../src/shared/ui/TabFout');
const { DeelLater } = await import('../../src/schermen/vandaag/WeekDelen');

afterEach(() => ruimAllesOp());

const ZIN = 'Een deel kon niet geladen worden.';
const meldingen = () => document.querySelectorAll('[role="alert"]').length;
const opnieuw = () => t('laden.opnieuw');

describe('Blokfout buiten een bundel', () => {
  it('is een melding met de kop, de uitleg en een knop die een keer opnieuw probeert', async () => {
    const herlaad = vi.fn();
    const s = await renderScherm(() => h(Blokfout, { kop: 'Kop van het blok', uitleg: 'Uitleg erbij', onOpnieuw: herlaad }));

    expect(meldingen()).toBe(1);
    expect(s.tekst()).toContain('Kop van het blok');
    expect(s.tekst()).toContain('Uitleg erbij');
    await s.klik(opnieuw());
    expect(herlaad).toHaveBeenCalledTimes(1);
  });
});

describe('Blokfout binnen een bundel', () => {
  it('tekent zelf niets, ook geen lege kaart, en de bundel zegt het zolang hij gemonteerd is', async () => {
    const herlaad = vi.fn();
    let zet: (fout: boolean) => void = () => undefined;
    function Blok() {
      const [fout, setFout] = useState(true);
      zet = setFout;
      return fout ? h(Blokfout, { inKaart: true, kop: 'Kop van het blok', onOpnieuw: herlaad }) : null;
    }
    // ⚠️ `createElement` met kinderen als derde argument past niet in het type van een verplichte `children`-prop.
    const s = await renderScherm(() => h(Foutbundel, { zin: ZIN, children: h(Blok) }));

    expect(s.tekst()).toContain(ZIN);
    expect(s.tekst()).not.toContain('Kop van het blok');
    expect(meldingen()).toBe(1);
    // Alleen de kaart van de bundel zelf: de houder van het scherm heeft dan precies een kind.
    expect(document.body.firstElementChild?.children).toHaveLength(1);
    await s.klik(opnieuw());
    expect(herlaad).toHaveBeenCalledTimes(1);

    const { act } = await import('react');
    await act(async () => zet(false));
    expect(s.tekst()).toBe('');
  });
});

describe('een paneel dat je zelf opende', () => {
  it('houdt zijn melding bij zich en stuurt haar niet naar de bundel bovenaan', async () => {
    const s = await renderScherm(() => h(Foutbundel, { zin: ZIN, children: h(DeelLater, { weeklyGoalId: 'w-1' }) }));
    await s.klik(t('delen.open'));
    await s.wacht();

    expect(s.tekst()).toContain(t('delen.laden_mislukt'));
    expect(s.tekst()).not.toContain(ZIN);
    expect(s.tekst()).not.toContain('geheime servertekst');
  });
});

describe('TabFout', () => {
  it('gebruikt dezelfde vorm, zonder de rauwe fout, en de knop probeert opnieuw', async () => {
    const retry = vi.fn(async () => undefined);
    const s = await renderScherm(() => h(TabFout, { error: new Error('geheime servertekst'), retry }));

    expect(meldingen()).toBe(1);
    expect(s.tekst()).toContain(t('tab.fout_tekst'));
    expect(s.tekst()).not.toContain('geheime servertekst');
    await s.klik(opnieuw());
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
