import { describe, expect, it } from 'vitest';

import { addDays, now, userCycle, type IsoDate, type Weekday } from '../../src/shared/time';

import { psql, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een adempauze achteraf die niets vrijstelt, wordt geweigerd — QS8-875, migratie 0350.
 *
 * ⚠️⚠️ **De naad: een gemist weekdoel op het oude raster.** `zet_week_startdag()` verhuist alleen de lopende
 *    `todo`-weekdoelen; een gemist weekdoel blijft op het raster waarop het gemist is. Een pauze op het nieuwe raster
 *    dekt het dan niet. Vóór 0350 gaf `plan_adempauze()` daarop `ok` met `hersteld: 0`: een pauze die niets deed en
 *    die, omdat hij al begonnen is, niet meer te annuleren was.
 *
 * ⚠️ **De klok van nu**, want `plan_adempauze()` rekent `te_ver_terug` tegen de echte datum. De weken komen uit
 *    `userCycle()` in `shared/time` (domeinregel 1). Twee rasters: maandag (gemist) en donderdag (nu).
 *
 * ⚠️ De wissel van week-startdag gaat hier met een directe `update` op `profiles`, niet via `zet_week_startdag()`:
 *    die weigert bij een lopende weekbelofte en verhuist `todo`-doelen, en geen van beide speelt in dit geval. Wat
 *    hier telt, is dat het gemiste weekdoel op het oude raster blijft staan, en dat doet het in beide gevallen.
 *
 * Alles draait in een transactie die terugrolt. Breek: haal in 0350 het blok `niets_vrij` weg, en het eerste geval
 * geeft `ok:0` met een pauze die blijft staan.
 */
const beschikbaar = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where proname = 'plan_adempauze'",
  import.meta.url,
);

const TZ = 'Europe/Amsterdam';
const startVan = (dag: Weekday) => userCycle({ weekStartDay: dag, tz: TZ }, now()).startDate;

function opzet(startdag: Weekday, weken: readonly [IsoDate, string][], volgnummer: number): string {
  return `
    create temp table v (uid uuid, goal uuid);
    grant select on v to authenticated;
    insert into v (uid) values (shim_maak_gebruiker('nv-eig${volgnummer}@proef.test', 'Eig'));
    update profiles set tz = '${TZ}', week_start_day = ${startdag} where id = (select uid from v);
    insert into goals (owner_id, title, target_date) select uid, 'Niets-vrij-doel', current_date + 400 from v;
    update v set goal = (select id from goals where owner_id = (select uid from v) limit 1);
    ${
      weken.length === 0
        ? ''
        : `insert into weekly_goals (goal_id, title, cycle_start_date, status)
      select goal, 'w', w.datum::date, w.status from v,
        (values ${weken.map(([d, s]) => `('${d}', '${s}')`).join(', ')}) w(datum, status);`
    }
  `;
}

const ALS_EIGENAAR = `
  select set_config('request.jwt.claims',
    json_build_object('sub', (select uid from v), 'role', 'authenticated')::text, true);
  set local role authenticated;
`;

const pauze = (van: IsoDate, tot: IsoDate) => `
  ${ALS_EIGENAAR}
  select '»' || (select coalesce(r ->> 'reason', 'ok:' || (r ->> 'hersteld'))
    from (select plan_adempauze((select goal from v), date '${van}', date '${tot}') as r) s);
  reset role;
`;
const pauzes = "select '»' || (select count(*) from breathers where goal_id = (select goal from v))::text;";

function uitkomsten(sql: string): string[] {
  return psql(`begin; ${sql} rollback;`)
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.startsWith('»'))
    .map((r) => r.slice(1));
}

describe.skipIf(!beschikbaar)('QS8-875 — een adempauze achteraf die niets vrijstelt (0350)', () => {
  const gemistMa = addDays(startVan(1), -7);
  const laatstGeslotenDo = addDays(startVan(4), -7);

  it('een gemiste week op het oude raster: de pauze op het nieuwe raster wordt geweigerd, er blijft niets staan', () => {
    const uit = uitkomsten(`
      ${opzet(1, [[gemistMa, 'missed']], 1)}
      update profiles set week_start_day = 4 where id = (select uid from v);
      ${pauze(laatstGeslotenDo, laatstGeslotenDo)}
      ${pauzes}
      select '»' || (select status from weekly_goals where goal_id = (select goal from v));
    `);
    expect(uit).toEqual(['niets_vrij', '0', 'missed']);
  });

  it('op hetzelfde raster stelt de pauze de week gewoon vrij', () => {
    const uit = uitkomsten(`
      ${opzet(1, [[gemistMa, 'missed']], 2)}
      ${pauze(gemistMa, gemistMa)}
      ${pauzes}
    `);
    expect(uit).toEqual(['ok:1', '1']);
  });

  it.each(['todo', 'cancelled', 'pending'])(
    'een voorbije week die de rollover nog niet sloot (%s, binnen de coulance): de pauze wordt gezet',
    (status) => {
      // Security-review van QS8-875: in de eerste uren van een nieuwe cyclus staat de vorige week nog open. Breek:
      // laat de toets alleen naar `missed`/`carried` kijken, en dit geeft `niets_vrij`.
      const uit = uitkomsten(`
        ${opzet(1, [[gemistMa, status]], 10)}
        ${pauze(gemistMa, gemistMa)}
        ${pauzes}
      `);
      expect(uit).toEqual(['ok:0', '1']);
    },
  );

  it('binnen de coulance gezet, en daarna sluit de rollover de week als vrijgesteld en niet als gemist', () => {
    // De keten: pauze binnen de coulance, dan `sluit_verstreken_weken_af()` met de lopende cyclus als grens.
    const uit = uitkomsten(`
      ${opzet(1, [[gemistMa, 'todo']], 11)}
      ${pauze(gemistMa, gemistMa)}
      select sluit_verstreken_weken_af((select uid from v), date '${startVan(1)}');
      select '»' || (select status from weekly_goals where goal_id = (select goal from v));
      select '»' || (select coalesce(sum(delta), 0)::text from points_ledger where user_id = (select uid from v));
    `);
    expect(uit).toEqual(['ok:0', 'excused', '0']);
  });

  it('een voorbije week zonder gemist weekdoel: ook geweigerd', () => {
    const uit = uitkomsten(`
      ${opzet(1, [[gemistMa, 'approved']], 3)}
      ${pauze(gemistMa, gemistMa)}
      ${pauzes}
    `);
    expect(uit).toEqual(['niets_vrij', '0']);
  });

  it('een voorbije week zonder enig weekdoel: ook geweigerd', () => {
    const uit = uitkomsten(`
      ${opzet(1, [], 5)}
      ${pauze(gemistMa, gemistMa)}
      ${pauzes}
    `);
    expect(uit).toEqual(['niets_vrij', '0']);
  });

  it('een pauze die nog komt, plant vooruit en wordt niet geweigerd', () => {
    const volgende = addDays(startVan(1), 7);
    const uit = uitkomsten(`
      ${opzet(1, [[gemistMa, 'approved']], 4)}
      ${pauze(volgende, volgende)}
      ${pauzes}
    `);
    expect(uit).toEqual(['ok:0', '1']);
  });
});
