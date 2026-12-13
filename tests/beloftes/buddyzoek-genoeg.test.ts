import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * "Genoeg mensen" belooft geen tijd — QS8-852.
 *
 * ⚠️ **De belofte zit op de naad tussen de telling en de zin.** `buddyzoek_stand()` telt voor `nog_nodig` de wachtenden in de bak, en
 *    blokkades tellen daar niet in mee: er staat geen `blokkade_tussen()` in die functie (0306). Wie mensen in zijn bak geblokkeerd heeft, kan
 *    dus `nog_nodig = 0` lezen terwijl er nooit een groep met hem komt. Een zin die dan "binnenkort" zegt, belooft iets wat niet uitkomt.
 *
 * ⚠️ **En de reparatie is géén telling die blokkades meeneemt.** Dan ziet de gebruiker aan een getal dat iemand hem geblokkeerd heeft, of dat
 *    hij iemand geblokkeerd heeft die nog zoekt. De tweede toets legt vast dat de telling blind blijft; wil iemand dat ooit veranderen, dan
 *    is dat een eigen besluit onder domeinregel 7 en niet iets dat deze test stil laat passeren.
 *
 * De test leest de sleutel die `app/doel/samen.tsx` werkelijk voor `nogNodig <= 0` gebruikt, niet een vaste naam.
 *
 * IJKING (met de hand, 06-12-2026, per grendel gekeken wélke toets omvalt):
 * - de oude nl-zin "Er zijn genoeg mensen. Je groep wordt binnenkort gemaakt." terug -> alleen 'belooft geen tijd …' valt om;
 * - alleen de en-zin stellig maken ("There are enough people. …", zonder tijdwoord) -> alleen 'belooft geen tijd …' valt om (de zekerheidstoets);
 * - in het scherm `nogNodig <= 0` herschrijven tot `nogNodig < 1` -> 'leest de sleutel uit het scherm' en de teksttoets vallen om: dicht, niet stil;
 * - een migratie die `buddyzoek_stand` herdefinieert met `blokkade_tussen()` erin -> alleen 'telt blokkades niet mee …' valt om.
 */
const wortel = join(__dirname, '../..');
const samen = zonderCommentaar(readFileSync(join(wortel, 'app/doel/samen.tsx'), 'utf8'));
const genoeg = /if \(nogNodig <= 0\) return t\('([^']+)'\)/.exec(samen)?.[1] ?? '';
type Sleutel = keyof typeof nl & keyof typeof en;

const TIJD = /\bbinnenkort\b|\bstraks\b|\bzo meteen\b|\bspoedig\b|\bshortly\b|\bsoon\b|\bin a moment\b/i;
const ZEKER_NL = /^Er zijn genoeg\b|\bwordt .* gemaakt\b/;
const ZEKER_EN = /^There are enough\b|\bwill be created\b/i;

describe('de zin bij "genoeg mensen"', () => {
  it('leest de sleutel uit het scherm', () => {
    expect(genoeg, 'if (nogNodig <= 0) return t(…) niet gevonden in app/doel/samen.tsx').not.toBe('');
  });

  it('belooft geen tijd en stelt niet vast dat de groep er komt, in nl en en', () => {
    const n = String(nl[genoeg as Sleutel] ?? '');
    const e = String(en[genoeg as Sleutel] ?? '');
    expect(n).not.toBe('');
    expect(e).not.toBe('');
    expect(n).not.toMatch(TIJD);
    expect(e).not.toMatch(TIJD);
    expect(n).not.toMatch(ZEKER_NL);
    expect(e).not.toMatch(ZEKER_EN);
  });
});

describe('de telling waar de zin op leunt', () => {
  const laatste = readdirSync(join(wortel, 'supabase/migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(join(wortel, 'supabase/migrations', f), 'utf8').replace(/--[^\n]*/g, ''))
    .findLast((sql) => /create or replace function public\.buddyzoek_stand\b/.test(sql));

  it('buddyzoek_stand() bestaat in de migraties', () => {
    expect(laatste).toBeDefined();
  });

  it('telt blokkades niet mee: een getal mag niet verraden wie wie geblokkeerd heeft', () => {
    const lichaam = (laatste ?? '').split(/create or replace function public\.buddyzoek_stand\b/)[1]?.split(/\$\$;/)[0] ?? '';
    expect(lichaam).toMatch(/nog_nodig/);
    expect(lichaam).not.toMatch(/blokkade|blocked|blocks/i);
  });
});
