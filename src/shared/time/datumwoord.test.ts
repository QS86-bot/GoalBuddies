import { describe, expect, it } from 'vitest';

import { datumUitWoord, type Datumwoord } from './datumwoord';
import type { UserClock, Weekday } from './types';

/**
 * De datum van een gesproken taak — QS8-902.
 *
 * ⚠️ De belofte is niet "er wordt een datum uitgerekend" maar "het is de dag die deze gebruiker bedoelt": elk geval
 *    draagt daarom een tijdzone en een startdag, en de tests eronder laten hetzelfde moment en dezelfde woorden twee
 *    antwoorden geven.
 */
const klok = (tz: string, weekStartDay: Weekday = 1): UserClock => ({ tz, weekStartDay });
const NL = klok('Europe/Amsterdam');
/** Woensdag 23 december 2026, 12.00 uur in Amsterdam. */
const WOENSDAG = new Date('2026-12-23T11:00:00Z');

const woord = (deel: Partial<Datumwoord> & Pick<Datumwoord, 'soort'>): Datumwoord => ({
  aantal: 0, weekdag: 0, dag: 0, maand: 0, jaar: 0, ...deel,
});

describe('elke soort aanduiding', () => {
  it.each<[string, Datumwoord, string | null]>([
    ['geen', woord({ soort: 'geen' }), null],
    ['vandaag', woord({ soort: 'vandaag' }), '2026-12-23'],
    ['morgen', woord({ soort: 'morgen' }), '2026-12-24'],
    ['overmorgen', woord({ soort: 'overmorgen' }), '2026-12-25'],
    ['vrijdag', woord({ soort: 'weekdag', weekdag: 5 }), '2026-12-25'],
    ['dinsdag ligt al achter ons', woord({ soort: 'weekdag', weekdag: 2 }), '2026-12-29'],
    ['woensdag op een woensdag is de volgende', woord({ soort: 'weekdag', weekdag: 3 }), '2026-12-30'],
    ['zondag', woord({ soort: 'weekdag', weekdag: 0 }), '2026-12-27'],
    ['volgende week vrijdag', woord({ soort: 'weekdag_volgende_week', weekdag: 5 }), '2027-01-01'],
    ['over drie dagen', woord({ soort: 'over_dagen', aantal: 3 }), '2026-12-26'],
    ['over twee weken', woord({ soort: 'over_weken', aantal: 2 }), '2027-01-06'],
    ['over een maand', woord({ soort: 'over_maanden', aantal: 1 }), '2027-01-23'],
    ['over twaalf maanden', woord({ soort: 'over_maanden', aantal: 12 }), '2027-12-23'],
    ['5 januari zonder jaar', woord({ soort: 'kalenderdatum', dag: 5, maand: 1 }), '2027-01-05'],
    ['23 december is vandaag', woord({ soort: 'kalenderdatum', dag: 23, maand: 12 }), '2026-12-23'],
    ['de 15e', woord({ soort: 'kalenderdatum', dag: 15 }), '2027-01-15'],
    ['de 31e', woord({ soort: 'kalenderdatum', dag: 31 }), '2026-12-31'],
    ['met jaar', woord({ soort: 'kalenderdatum', dag: 1, maand: 3, jaar: 2027 }), '2027-03-01'],
    ['29 februari wacht op een schrikkeljaar', woord({ soort: 'kalenderdatum', dag: 29, maand: 2 }), '2028-02-29'],
  ])('%s', (_naam, w, verwacht) => {
    expect(datumUitWoord(w, NL, WOENSDAG)).toBe(verwacht);
  });

  it('31 januari plus een maand is de laatste dag van februari', () => {
    const nu = new Date('2027-01-31T11:00:00Z');
    expect(datumUitWoord(woord({ soort: 'over_maanden', aantal: 1 }), NL, nu)).toBe('2027-02-28');
  });
});

describe('bij onzin of verleden geen datum', () => {
  it.each<[string, Datumwoord]>([
    ['een weekdag die niet bestaat', woord({ soort: 'weekdag', weekdag: 7 })],
    ['een weekdag die niet bestaat, volgende week', woord({ soort: 'weekdag_volgende_week', weekdag: -1 })],
    ['over nul dagen', woord({ soort: 'over_dagen' })],
    ['over min twee weken', woord({ soort: 'over_weken', aantal: -2 })],
    ['over een half jaar als breuk', woord({ soort: 'over_maanden', aantal: 0.5 })],
    ['over honderdduizend dagen', woord({ soort: 'over_dagen', aantal: 100_000 })],
    ['31 februari', woord({ soort: 'kalenderdatum', dag: 31, maand: 2 })],
    ['maand dertien', woord({ soort: 'kalenderdatum', dag: 1, maand: 13, jaar: 2027 })],
    ['een datum die voorbij is', woord({ soort: 'kalenderdatum', dag: 1, maand: 12, jaar: 2026 })],
    ['een jaar dat niemand meent', woord({ soort: 'kalenderdatum', dag: 1, maand: 1, jaar: 2900 })],
  ])('%s', (_naam, w) => {
    expect(datumUitWoord(w, NL, WOENSDAG)).toBeNull();
  });
});

describe('de klok van de gebruiker beslist', () => {
  it('hetzelfde moment en hetzelfde woord, twee tijdzones, twee dagen', () => {
    // 23.30 uur op 23 december in Amsterdam, en al 24 december in Tokio.
    const nu = new Date('2026-12-23T22:30:00Z');
    const morgen = woord({ soort: 'morgen' });
    expect(datumUitWoord(morgen, NL, nu)).toBe('2026-12-24');
    expect(datumUitWoord(morgen, klok('Asia/Tokyo'), nu)).toBe('2026-12-25');
    expect(datumUitWoord(morgen, klok('America/New_York'), nu)).toBe('2026-12-24');
  });

  it('volgende week begint op de startdag van de gebruiker', () => {
    const week = woord({ soort: 'volgende_week' });
    expect(datumUitWoord(week, klok('Europe/Amsterdam', 1), WOENSDAG)).toBe('2026-12-28');
    expect(datumUitWoord(week, klok('Europe/Amsterdam', 0), WOENSDAG)).toBe('2026-12-27');
    expect(datumUitWoord(week, klok('Europe/Amsterdam', 4), WOENSDAG)).toBe('2026-12-24');
  });

  it('volgende week zondag valt in de volgende week van de gebruiker, en niet in die van een ander', () => {
    const zondag = woord({ soort: 'weekdag_volgende_week', weekdag: 0 });
    expect(datumUitWoord(zondag, klok('Europe/Amsterdam', 1), WOENSDAG)).toBe('2027-01-03');
    expect(datumUitWoord(zondag, klok('Europe/Amsterdam', 0), WOENSDAG)).toBe('2026-12-27');
  });

  it('de dag van de klokwissel telt als een dag', () => {
    const nu = new Date('2027-03-27T22:30:00Z');
    expect(datumUitWoord(woord({ soort: 'morgen' }), NL, nu)).toBe('2027-03-28');
    expect(datumUitWoord(woord({ soort: 'over_dagen', aantal: 2 }), NL, nu)).toBe('2027-03-29');
  });
});
