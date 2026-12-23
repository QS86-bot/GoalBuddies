import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { en } from '../../src/shared/i18n/en';
import { nl } from '../../src/shared/i18n/nl';

/**
 * De lege staat van "Alle klassementen" belooft niets wat de database uitsluit — QS8-851.
 *
 * ⚠️ **De belofte is een eigenschap van de naad tussen scherm, catalogus en schema.** Een teamgroep en een automatisch samengestelde groep krijgen
 *    nooit een klassement (CHECK's `groups_team_geen_klassement` en `groups_automatisch_geen_klassement`, A57). Een lege staat die "zodra" of "nog"
 *    zegt, belooft hun leden iets wat niet komt. De test leest daarom de sleutels die het scherm wérkelijk aan de lege staat geeft (niet een vaste
 *    sleutelnaam), toetst hun tekst in nl en en, en toetst dat de twee CHECK's er nog staan: valt er één weg, dan klopt de tekst niet meer.
 *
 * IJKING (met de hand, 06-12-2026, per grendel gekeken wélke toets omvalt):
 * - de oude zin "Zodra een van je groepen …" terugzetten (met de andere woorden erbij) -> alleen 'belooft geen tijd' valt om;
 * - de zin over organisatie en automatisch weghalen -> alleen 'noemt de groepen die nooit een klassement krijgen' valt om;
 * - `body:` in het scherm naar `klassement.leeg` laten wijzen -> 'zegt wie het klassement aanzet', 'noemt de groepen …' en 'belooft geen tijd'
 *   vallen om (die tekst zegt "nog"): de toets volgt de sleutel die het scherm gebruikt, niet een vaste naam;
 * - een migratie met `drop constraint if exists groups_team_geen_klassement` erbij -> alleen 'groups_team_geen_klassement staat er nog' valt om.
 */
const wortel = join(__dirname, '../..');
const scherm = zonderCommentaar(readFileSync(join(wortel, 'src/schermen/klassementen/Klassementenscherm.tsx'), 'utf8'));
const leeg = /empty=\{\{\s*(?:symbool:\s*'\w+',\s*)?title:\s*t\('([^']+)'\),\s*body:\s*t\('([^']+)'\)/.exec(scherm);
type Sleutel = keyof typeof nl & keyof typeof en;

function tekst(sleutel: string): { readonly nl: string; readonly en: string } {
  return { nl: String(nl[sleutel as Sleutel] ?? ''), en: String(en[sleutel as Sleutel] ?? '') };
}

const TIJDSBELOFTE = /\bzodra\b|\bbinnenkort\b|\bnog\b|\bstraks\b|\bonce\b|\bsoon\b|\byet\b|\blater\b/i;

describe('de lege staat van Alle klassementen', () => {
  it('leest de sleutels uit het scherm', () => {
    expect(leeg, 'empty={{ title: t(…), body: t(…) }} niet gevonden').not.toBeNull();
  });

  const [titel, tekstSleutel] = [leeg?.[1] ?? '', leeg?.[2] ?? ''];

  it('belooft geen tijd: geen "zodra", "nog", "binnenkort", "once" of "yet"', () => {
    for (const sleutel of [titel, tekstSleutel]) {
      const { nl: n, en: e } = tekst(sleutel);
      expect(n, sleutel).not.toBe('');
      expect(e, sleutel).not.toBe('');
      expect(n, sleutel).not.toMatch(TIJDSBELOFTE);
      expect(e, sleutel).not.toMatch(TIJDSBELOFTE);
    }
  });

  it('zegt wie het klassement aanzet', () => {
    const { nl: n, en: e } = tekst(tekstSleutel);
    expect(n).toMatch(/beheerder/);
    expect(n).toMatch(/aanzetten/);
    expect(e).toMatch(/admin/);
    expect(e).toMatch(/turn the leaderboard on/);
  });

  it('noemt de groepen die nooit een klassement krijgen', () => {
    const { nl: n, en: e } = tekst(tekstSleutel);
    expect(n).toMatch(/organisatie/);
    expect(n).toMatch(/automatisch/);
    expect(n).toMatch(/nooit/);
    expect(e).toMatch(/organisation/);
    expect(e).toMatch(/automatically/);
    expect(e).toMatch(/never/);
  });
});

describe('het schema waar de tekst op leunt', () => {
  const migraties = readdirSync(join(wortel, 'supabase/migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(join(wortel, 'supabase/migrations', f), 'utf8').replace(/--[^\n]*/g, ''));

  it.each(['groups_team_geen_klassement', 'groups_automatisch_geen_klassement'])('%s staat er nog', (naam) => {
    // Een drop ná de laatste add maakt de tekst onwaar; een drop die direct weer een add krijgt (idempotent) telt niet.
    const add = new RegExp(`add constraint ${naam}\\b`);
    const drop = new RegExp(`drop constraint (?:if exists )?${naam}\\b`);
    const laatsteAdd = migraties.findLastIndex((sql) => add.test(sql));
    expect(laatsteAdd, naam).toBeGreaterThanOrEqual(0);
    expect(migraties.slice(laatsteAdd + 1).some((sql) => drop.test(sql)), `${naam} wordt later gedropt`).toBe(false);
  });
});
