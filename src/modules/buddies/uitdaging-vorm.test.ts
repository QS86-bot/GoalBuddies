import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { IsoDate } from '../../shared/time';

import { uitdagingInvoerSchema } from './schemas';
import { bannervorm, meldbareUitdaging, type Uitdaging, type Uitdagingstand } from './uitdaging-vorm';

vi.mock('../../lib/observability', () => ({ reportError: vi.fn() }));

/** Wat de banner laat zien, per stand van de database en per moment op de klok van de groep — QS8-935. */
const ZONDAG = { huddle_day: 0, tz: 'Europe/Amsterdam' };
const WOENSDAG = { huddle_day: 3, tz: 'Europe/Amsterdam' };
const om = (dag: string) => new Date(`${dag}T11:00:00Z`);
const loopt = (van: string, tot: string): Uitdagingstand => ({ actief: { id: 'u1', starts_on: van, ends_on: tot, regels: null, schrijver: null, van_mij: false }, laatste: null });
const voorbij = (stand: 'wordt_geteld' | 'afgerond', weken: number | null): Uitdagingstand => ({
  actief: null,
  laatste: { starts_on: '2026-10-04', ends_on: '2026-10-31', stand, weken },
});

describe('bannervorm', () => {
  beforeEach(() => vi.clearAllMocks());

  it('geeft niets als er niets is', () => {
    expect(bannervorm(ZONDAG, { actief: null, laatste: null }, om('2026-11-01'))).toBeNull();
  });

  it('telt af op zondag én op woensdag, met de week van de groep', () => {
    expect(bannervorm(ZONDAG, loopt('2026-10-04', '2026-10-31'), om('2026-10-14'))).toMatchObject({ soort: 'loopt', dagen: 18, week: 2, weken: 4 });
    expect(bannervorm(WOENSDAG, loopt('2026-10-07', '2026-11-03'), om('2026-10-14'))).toMatchObject({ soort: 'loopt', dagen: 21, week: 2, weken: 4 });
  });

  it('kent een geplande, en een lezing die een dag oud is', () => {
    expect(bannervorm(ZONDAG, loopt('2026-10-04', '2026-10-31'), om('2026-10-01'))).toMatchObject({ soort: 'gepland', dagen: 3 });
    expect(bannervorm(ZONDAG, loopt('2026-10-04', '2026-10-31'), om('2026-11-01'))).toEqual({ soort: 'geteld', uitslagOp: '2026-11-15' });
  });

  it('noemt de dag waarop de database de uitslag vastlegt: de eerste dag ná veertien dagen', () => {
    // 0367: `ends_on + 14 < vandaag`, dus 31 oktober + 15.
    expect(bannervorm(ZONDAG, voorbij('wordt_geteld', null), om('2026-11-05'))).toEqual({ soort: 'geteld', uitslagOp: '2026-11-15' });
  });

  it('laat de uitslag vier weken staan en daarna niet meer', () => {
    expect(bannervorm(ZONDAG, voorbij('afgerond', 12), om('2026-12-12'))).toMatchObject({ soort: 'afgerond', weken: 12 });
    expect(bannervorm(ZONDAG, voorbij('afgerond', 12), om('2026-12-13'))).toBeNull();
  });

  it('zet een nieuwe uitdaging vóór de oude uitslag', () => {
    const beide = { ...voorbij('afgerond', 12), actief: loopt('2026-11-15', '2026-12-12').actief };
    expect(bannervorm(ZONDAG, beide, om('2026-11-20'))?.soort).toBe('loopt');
  });

  it('werpt niet op een zone of datum die het toestel niet kent', () => {
    const vreemd = { huddle_day: 0, tz: 'Bogus/Zone' };
    expect(bannervorm(vreemd, voorbij('afgerond', 3), om('2026-11-20'))).toBeNull();
    expect(bannervorm(vreemd, loopt('2026-10-04', '2026-10-31'), om('2026-10-10'))).toBeNull();
    expect(bannervorm(ZONDAG, loopt('kapot', 'stuk'), om('2026-10-10'))).toBeNull();
  });
});

describe('uitdagingInvoerSchema', () => {
  const start = '2026-10-04' as IsoDate;
  it('telt codepunten en geen UTF-16, zoals de CHECK', () => {
    expect(uitdagingInvoerSchema.safeParse({ start, weken: 4, regels: '😀'.repeat(280) }).success).toBe(true);
    expect(uitdagingInvoerSchema.safeParse({ start, weken: 4, regels: '😀'.repeat(281) }).success).toBe(false);
  });
  it('maakt van een leeg veld geen regels, en houdt een alinea', () => {
    expect(uitdagingInvoerSchema.parse({ start, weken: 4, regels: ' \n ' }).regels).toBeNull();
    expect(uitdagingInvoerSchema.parse({ start, weken: 4, regels: 'een\ntwee' }).regels).toBe('een\ntwee');
  });
  it('telt regeleinden, zoals group_challenges_regels_leesbaar', () => {
    expect(uitdagingInvoerSchema.safeParse({ start, weken: 4, regels: `a${'\n'.repeat(10)}b` }).success).toBe(true);
    expect(uitdagingInvoerSchema.safeParse({ start, weken: 4, regels: `a${'\n'.repeat(11)}b` }).success).toBe(false);
  });
  it('weigert 3 en 14 weken en een datum die er geen is', () => {
    for (const weken of [3, 14, 4.5]) expect(uitdagingInvoerSchema.safeParse({ start, weken, regels: '' }).success).toBe(false);
    expect(uitdagingInvoerSchema.safeParse({ start: '2026-02-31', weken: 4, regels: '' }).success).toBe(false);
  });
});

describe('meldbareUitdaging (QS8-948)', () => {
  const basis: Uitdaging = {
    id: 'u1', starts_on: '2026-10-04', ends_on: '2026-10-31', regels: 'Tekst', schrijver: 'Sanne', van_mij: false,
  };
  const loop = (over: Partial<Uitdaging>) =>
    meldbareUitdaging({ soort: 'loopt', dagen: 3, week: 1, weken: 4, uitdaging: { ...basis, ...over } });

  it('biedt melden aan bij een afspraak van een ander, ook als hij nog moet beginnen', () => {
    expect(loop({})).toBe('u1');
    expect(meldbareUitdaging({ soort: 'gepland', dagen: 2, uitdaging: basis })).toBe('u1');
  });

  it('niet bij je eigen afspraak, zonder afspraak, zonder schrijver of na afloop', () => {
    expect(loop({ van_mij: true })).toBeNull();
    expect(loop({ regels: null })).toBeNull();
    expect(loop({ schrijver: null })).toBeNull();
    expect(meldbareUitdaging({ soort: 'afgerond', van: basis.starts_on, tot: basis.ends_on, weken: 3 })).toBeNull();
  });
});
