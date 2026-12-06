import { describe, expect, it } from 'vitest';

import { VENSTERFUNCTIE, sluitVenster, vensterUit, type VensterKlant } from './index';

/** Een klant die het antwoord geeft dat de test hem voorschrijft, en telt. */
function klant(antwoord: Promise<{ data: unknown; error: { code?: string; message?: string } | null }>) {
  const aanroepen: Array<{ naam: string; job: string }> = [];
  const k: VensterKlant = {
    rpc: (naam, args) => {
      aanroepen.push({ naam, job: args.p_job });
      return antwoord;
    },
  };
  return { k, aanroepen };
}

function melder() {
  const codes: string[] = [];
  return { codes, melden: async (_fout: unknown, code: string) => { codes.push(code); } };
}

describe('vensterUit — QS8-846', () => {
  it('leest true als gesloten en elke andere waarde als al dicht', () => {
    expect(vensterUit({ data: true, error: null })).toBe('gesloten');
    expect(vensterUit({ data: false, error: null })).toBe('was_dicht');
    expect(vensterUit({ data: null, error: null })).toBe('was_dicht');
  });

  it('kent een ontbrekende RPC alleen aan PGRST202 mét de functienaam', () => {
    const ontbreekt = `Could not find the function public.${VENSTERFUNCTIE}(p_job) in the schema cache`;
    expect(vensterUit({ data: null, error: { code: 'PGRST202', message: ontbreekt } })).toBe('zonder_venster');
    expect(vensterUit({ data: null, error: { code: 'PGRST202', message: 'public.iets_anders' } })).toBe('fout');
    expect(vensterUit({ data: true, error: { code: '57014' } })).toBe('fout');
  });
});

describe('sluitVenster — alleen na een volledige run (QS8-846)', () => {
  it('roept de RPC niet aan bij een onvolledige run: het uur blijft open voor een herkansing', async () => {
    const { k, aanroepen } = klant(Promise.resolve({ data: true, error: null }));
    const { codes, melden } = melder();
    expect(await sluitVenster(k, 'rollover', false, melden)).toBe('niet_volledig');
    expect(aanroepen).toEqual([]);
    expect(codes).toEqual([]);
  });

  it('sluit het venster van de eigen job na een volledige run', async () => {
    const { k, aanroepen } = klant(Promise.resolve({ data: true, error: null }));
    const { codes, melden } = melder();
    expect(await sluitVenster(k, 'notificaties', true, melden)).toBe('gesloten');
    expect(aanroepen).toEqual([{ naam: VENSTERFUNCTIE, job: 'notificaties' }]);
    expect(codes).toEqual([]);
  });

  it('meldt een fout of een ontbrekende RPC, met een code per job', async () => {
    const fout = melder();
    expect(await sluitVenster(klant(Promise.resolve({ data: null, error: { code: '57014' } })).k, 'rollover', true, fout.melden)).toBe('fout');
    expect(fout.codes).toEqual(['rollover_venster_fout']);

    const weg = melder();
    const ontbreekt = { code: 'PGRST202', message: `public.${VENSTERFUNCTIE}` };
    expect(await sluitVenster(klant(Promise.resolve({ data: null, error: ontbreekt })).k, 'notificaties', true, weg.melden)).toBe('zonder_venster');
    expect(weg.codes).toEqual(['notificaties_venster_onbekend']);
  });

  it('wacht niet langer dan de termijn, en dat is een fout', async () => {
    const { codes, melden } = melder();
    const nooit = new Promise<never>(() => {});
    expect(await sluitVenster(klant(nooit).k, 'rollover', true, melden, 5)).toBe('fout');
    expect(codes).toEqual(['rollover_venster_fout']);
  });
});
