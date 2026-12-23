import { describe, expect, it } from 'vitest';

import { dagzetkeuze } from './dagzet-vorm';

/** Wat er bij een nieuwe Dagzet te kiezen valt — QS8-956. */
const groep = (groupId: string, antwoord: 'ja' | 'nee' | null, kanVragen = true) => ({
  groupId,
  groepsnaam: `Groep ${groupId}`,
  antwoord,
  kanVragen,
});
const a = { groupId: 'a', naam: 'Groep a' };
const b = { groupId: 'b', naam: 'Groep b' };

describe('dagzetkeuze', () => {
  it('biedt alleen groepen met een ja waar dat ook mag', () => {
    expect(dagzetkeuze(null, [groep('a', 'ja'), groep('b', 'nee'), groep('c', null), groep('d', 'ja', false)])).toEqual({
      stand: 'kiezen',
      groepen: [a],
    });
  });

  it('zonder zo een groep valt er niets te kiezen, en zegt of het aan te zetten is', () => {
    expect(dagzetkeuze(null, [])).toEqual({ stand: 'geen-groep', kanAan: false });
    expect(dagzetkeuze(null, [groep('a', null, false)])).toEqual({ stand: 'geen-groep', kanAan: false });
    expect(dagzetkeuze({ groupId: 'a' }, [groep('a', 'nee')])).toEqual({ stand: 'geen-groep', kanAan: true });
  });

  it('nog nooit gekozen is iets anders dan gekozen voor alleen ik', () => {
    expect(dagzetkeuze(null, [groep('a', 'ja')]).stand).toBe('kiezen');
    expect(dagzetkeuze({ groupId: null }, [groep('a', 'ja')])).toEqual({ stand: 'gekozen', groepen: [a], groep: null });
  });

  it('vraagt opnieuw als de gekozen groep het niet meer mag lezen, en springt nooit zelf naar een andere', () => {
    const antwoorden = [groep('a', 'nee'), groep('b', 'ja')];
    expect(dagzetkeuze({ groupId: 'a' }, antwoorden)).toEqual({ stand: 'kiezen', groepen: [b] });
    expect(dagzetkeuze({ groupId: 'b' }, antwoorden)).toEqual({ stand: 'gekozen', groepen: [b], groep: b });
  });
});
