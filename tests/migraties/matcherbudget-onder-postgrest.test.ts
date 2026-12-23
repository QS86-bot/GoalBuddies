import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Het tijdsbudget van de buddymatcher ligt binnen de time-out van PostgREST — QS8-862.
 *
 * ⚠️⚠️ **De belofte zit tussen twee getallen die op verschillende plekken staan.** 📏 Op productie heeft
 *    `authenticator` `statement_timeout = 8s` (gemeten door B28 met `pg_roles.rolconfig`, 07-12-2026), en `koppelen`
 *    roept `vorm_buddygroepen()` via PostgREST aan. Het budget in de functie moet daar ruim onder liggen, anders breekt
 *    PostgREST de run af met 57014 en draait alles terug: elke run in de worstcase faalt dan, en niemand wordt gekoppeld.
 *    De eerste vorm van deze migratie had 60 s, en een test die alleen het gedrag van de functie toetste bleef groen.
 *
 * ⚠️ Wat hier vastligt: in de **nieuwste** migratie die `vorm_buddygroepen` definieert (een latere herdefinitie wint)
 *    is het budget hoogstens `POSTGREST_TIMEOUT_S - MARGE_S`, en de klok begint bij `statement_timestamp()`, hetzelfde
 *    moment waarop de time-out van PostgREST begint. Commentaar telt niet mee.
 *
 * ⚠️ **Wat niet:** dat productie nog 8 s heeft. Verandert die rolinstelling, dan hoort deze constante mee te veranderen;
 *    het getal is een meting en geen afleiding. Dat het budget via de échte PostgREST onder die grens blijft, toetst
 *    `tests/rls/matcherbudget-via-postgrest.test.ts` (QS8-862), met de 8 s van productie op `service_role` voor de duur van die test.
 *
 * IJKING (09-12-2026), met de hand in de migratie:
 *   - `least(6, …6)` -> `least(60, …60)`               -> rood: 'het budget ligt ruim onder …'
 *   - `least(6, …6)` -> `least(7, …7)` (marge 1 s)     -> rood: 'het budget ligt ruim onder …'
 *   - `statement_timestamp()` -> `clock_timestamp()`    -> rood: 'de klok begint bij het statement'
 *   - de budgetregel naar een `--`-commentaar           -> rood: 'het budget ligt ruim onder …' (niet gevonden)
 */

/** 📏 `pg_roles.rolconfig` van `authenticator` op productie, B28, 07-12-2026 (QS8-862). */
const POSTGREST_TIMEOUT_S = 8;
/** De laatste bak, de commit en het antwoord: zie de kop van de migratie. */
const MARGE_S = 2;

const MAP = join(__dirname, '../../supabase/migrations');

function nieuwsteLichaam(): { bestand: string; sql: string } {
  const bestanden = readdirSync(MAP).filter((n) => n.endsWith('.sql')).sort();
  for (const bestand of bestanden.reverse()) {
    const sql = readFileSync(join(MAP, bestand), 'utf8').replace(/--[^\n]*/g, '');
    const i = sql.search(/create\s+or\s+replace\s+function\s+public\.vorm_buddygroepen\s*\(/i);
    if (i !== -1) return { bestand, sql: sql.slice(i, sql.indexOf('$function$', sql.indexOf('$function$', i) + 1)) };
  }
  throw new Error('geen migratie definieert vorm_buddygroepen');
}

describe('het budget van de matcher en de time-out van PostgREST — QS8-862', () => {
  const { bestand, sql } = nieuwsteLichaam();

  it('het budget ligt ruim onder de 8 s van PostgREST, en de GUC kan het niet verhogen', () => {
    const m = /least\(\s*(\d+(?:\.\d+)?)\s*,\s*coalesce\(\s*nullif\(\s*current_setting\('goalbuddies\.matcher_budget_s',\s*true\)\s*,\s*''\s*\)::numeric\s*,\s*(\d+(?:\.\d+)?)\s*\)/i.exec(
      sql,
    );
    expect(m, `${bestand}: geen budgetregel gevonden`).not.toBeNull();
    const [plafond, terugval] = [Number(m?.[1]), Number(m?.[2])];
    expect(plafond).toBe(terugval);
    expect(plafond).toBeLessThanOrEqual(POSTGREST_TIMEOUT_S - MARGE_S);
  });

  it('de klok begint bij het statement, net als de time-out van PostgREST', () => {
    expect(sql).toMatch(/v_begin\s*:=\s*statement_timestamp\(\)/i);
    expect(sql).not.toMatch(/v_begin\s*:=\s*clock_timestamp\(\)/i);
  });
});
