import { describe, expect, it } from 'vitest';

import { TAAK_MAX, TAAK_OMSCHRIJVING_MAX, taakInvoerSchema } from '../../modules/todos/todo-schemas';
import { telTekens } from '../tekst';

import { VOORSTELLEN_MAX, VOORSTEL_OMSCHRIJVING_MAX, VOORSTEL_TITEL_MAX, voorstellenUit } from './index';

const TEKST = 'Ik moet morgen Café bellen over de taart.\nEn   vrijdag de fiets ophalen, o ja en melk kopen.';
const context = {
  tekst: TEKST,
  klok: { tz: 'Europe/Amsterdam', weekStartDay: 1 as const },
  nu: new Date('2026-12-23T11:00:00Z'),
};
const GEEN = { soort: 'geen', aantal: 0, weekdag: 0, dag: 0, maand: 0, jaar: 0 };
const taak = (deel: Record<string, unknown> = {}) => ({
  bron: 'melk kopen', titel: 'Melk kopen', omschrijving: '', moment_bron: '', moment: GEEN, ...deel,
});
const lees = (...taken: unknown[]) => voorstellenUit({ taken }, context);

describe('wat er een voorstel wordt', () => {
  it('een gewone lijst, met datum en omschrijving', () => {
    expect(
      lees(
        taak({ bron: 'morgen café bellen', titel: 'Café bellen', omschrijving: 'Over de taart', moment_bron: 'morgen', moment: { ...GEEN, soort: 'morgen' } }),
        taak(),
      ),
    ).toEqual({
      onvolledig: false,
      voorstellen: [
        { titel: 'Café bellen', omschrijving: 'Over de taart', datum: '2026-12-24', moment: 'morgen' },
        { titel: 'Melk kopen', omschrijving: null, datum: null, moment: null },
      ],
    });
  });

  it('witruimte, hoofdletters en accenten in de bron mogen afwijken', () => {
    expect(lees(taak({ bron: 'EN VRIJDAG de fiets' })).voorstellen).toHaveLength(1);
    expect(lees(taak({ bron: 'cafe bellen' })).voorstellen).toHaveLength(1);
  });
});

describe('wat er niet door mag', () => {
  it.each([
    ['een bron die niet in de tekst staat', taak({ bron: 'de belasting doen' })],
    ['een lege bron', taak({ bron: '  ' })],
    ['een bron van alleen onzichtbare tekens', taak({ bron: '\u200B\u2060' })],
    ['een lege titel', taak({ titel: ' \n ' })],
    ['een titel die geen tekst is', taak({ titel: 7 })],
    ['geen object', 'melk'],
  ])('%s: het voorstel vervalt, en dat wordt gezegd', (_naam, rij) => {
    expect(lees(rij, taak())).toMatchObject({ onvolledig: true, voorstellen: [{ titel: 'Melk kopen' }] });
  });

  it('een moment dat de gebruiker niet noemde, geeft geen datum', () => {
    const [v] = lees(taak({ moment_bron: 'zaterdag', moment: { ...GEEN, soort: 'morgen' } })).voorstellen;
    expect(v).toMatchObject({ datum: null, moment: null });
  });

  it('een moment zonder woorden erbij, geeft geen datum', () => {
    expect(lees(taak({ moment: { ...GEEN, soort: 'morgen' } })).voorstellen[0]?.datum).toBeNull();
  });

  it('een onbekende soort geeft geen datum, en de woorden blijven staan', () => {
    const [v] = lees(taak({ moment_bron: 'vrijdag', moment: { ...GEEN, soort: 'ooit' } })).voorstellen;
    expect(v).toMatchObject({ datum: null, moment: 'vrijdag' });
  });
});

describe('leeg, onzin en te veel', () => {
  it('geen taken in de tekst is een goed antwoord', () => {
    expect(lees()).toEqual({ voorstellen: [], onvolledig: false });
  });

  it.each([[null], ['tekst'], [{}], [{ taken: 'x' }], [[]]])('onbruikbare uitvoer %j geeft nul voorstellen', (ruw) => {
    expect(voorstellenUit(ruw, context)).toEqual({ voorstellen: [], onvolledig: true });
  });

  it('boven het maximum valt de rest weg, en dat wordt gezegd', () => {
    const uit = lees(...Array.from({ length: VOORSTELLEN_MAX + 1 }, () => taak()));
    expect(uit.voorstellen).toHaveLength(VOORSTELLEN_MAX);
    expect(uit.onvolledig).toBe(true);
  });
});

/** ⚠️ De naad met De Lijst: wat hieruit komt, moet `maakTaak()` zonder fout aannemen. */
describe('een voorstel past in een taak', () => {
  it('de grenzen zijn die van een taak', () => {
    expect([VOORSTEL_TITEL_MAX, VOORSTEL_OMSCHRIJVING_MAX]).toEqual([TAAK_MAX, TAAK_OMSCHRIJVING_MAX]);
  });

  it('een te lange titel vol emoji en stuurtekens wordt een geldige taak', () => {
    const [v] = lees(taak({ titel: `\u202E${'👨‍👩‍👧‍👦'.repeat(200)}\n` })).voorstellen;
    expect(telTekens(v?.titel ?? '')).toBeLessThanOrEqual(TAAK_MAX);
    expect(taakInvoerSchema.safeParse({ body: v?.titel }).success).toBe(true);
  });
});
