/**
 * QS8-1053: welke regel er onder een wachtende week staat. Hoogstens één, en die van QS8-1017 gaat voor: is er
 * helemaal niemand meer, dan helpt "deel het doel weer" en niet "vraag een nieuwe buddy erbij".
 */
import { describe, expect, it } from 'vitest';


import { regelOnderWeek } from './regel-onder-week';

const week = { id: 'w', goal_id: 'g' };

describe('regelOnderWeek', () => {
  it('geeft niets voor een gewone wachtende week', () => {
    expect(regelOnderWeek(week, new Set(), new Set())).toBeNull();
  });
  it('geeft tekst A als de week niet vanzelf wordt goedgekeurd', () => {
    expect(regelOnderWeek(week, new Set(), new Set(['w']))).toBe('zonder_termijn');
  });
  it('geeft de regel van QS8-1017 als er niemand meer is, ook als de week vastzit', () => {
    expect(regelOnderWeek(week, new Set(['g']), new Set(['w']))).toBe('zonder_buddy');
  });
  it('kijkt naar het weekdoel en niet naar het doel voor tekst A', () => {
    expect(regelOnderWeek(week, new Set(), new Set(['g']))).toBeNull();
  });
});
