import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestUser, removeTestUsers, rlsTestsConfigured, type TestUser } from './harness';
import { psql } from './psql-stack';

/**
 * Een onvormbare bak houdt een vormbare niet meer tegen — QS8-832, migratie 0347.
 *
 * ⚠️⚠️ **De belofte: elke vormbare bak komt binnen een begrensd aantal runs aan
 *    de beurt, hoeveel onvormbare bakken er ook voor staan.** Op 0302 telde de
 *    grens van `vorm_buddygroepen()` bekeken bakken in plaats van gevormde
 *    groepen. Een bak die drie mensen telt maar niets vormt (hier: blokkades
 *    die in elk drietal zitten) hield een plek in de twintig bezet, en
 *    niets aan zo'n bak verandert tussen twee runs. 📏 Dit bestand was op 0302
 *    rood: `gevormd: 0`.
 *
 * ⚠️ De wachtrijrijen staan er met `psql` als eigenaar van de tabel en niet via
 *    `zoek_buddies_aan()`: die RPC heeft een daglimiet, en deze test heeft er
 *    96 nodig. Wat hier getoetst wordt is de matcher, niet de aanmelding — die
 *    staat in `tests/rls/buddywachtrij.test.ts`.
 *
 * ⚠️ Het blokkeren gaat ook met `psql`: `user_blocks` kent alleen de
 *    blokkeerder als schrijver, en een blokkade is hier opbouw en geen toets.
 */

const SETUP_TIMEOUT = 240_000;
const TEST_TIMEOUT = 240_000;

/** Twaalf categorieën × twee banden = 24 onvormbare bakken: meer dan twintig. */
const CATEGORIEEN = [
  'fitness', 'nutrition', 'self_care', 'mindfulness',
  'creativity', 'productivity', 'connection', 'other',
  'business', 'study', 'building', 'skills',
] as const;
const BANDEN = [40, 120] as const; // doelperiode 0 en 1

let aanvoerder: TestUser;
let geblokkeerd: TestUser[] = [];
let vormbaar: TestUser[] = [];
let klein: TestUser[] = [];
let groot: TestUser[] = [];

function lijst(gebruikers: readonly TestUser[]): string {
  return gebruikers.map((u) => `'${u.id}'::uuid`).join(',');
}

/**
 * Zet voor elke gebruiker één doel per (categorie, band) op de wachtrij, met
 * `created_at` = nu min `minutenGeleden` plus de positie van de gebruiker in de
 * lijst — de eerste gebruiker is zo in elke bak de oudste rij.
 */
function zetOpDeWachtrij(
  gebruikers: readonly TestUser[],
  categorieen: readonly string[],
  banden: readonly number[],
  minutenGeleden: number,
  label: string,
): void {
  const cats = categorieen.map((c) => `'${c}'`).join(',');
  psql(`
    with gebruiker as (
      select u, ord from unnest(array[${lijst(gebruikers)}]) with ordinality as t(u, ord)
    ), nieuw as (
      insert into goals (owner_id, title, category, target_date)
      select g.u, '${label}-' || c || '-' || b, c, current_date + b
      from gebruiker g, unnest(array[${cats}]) as c, unnest(array[${banden.join(',')}]) as b
      returning id, owner_id
    ), antwoord as (
      insert into doel_gevoeligheid (goal_id, user_id, antwoord) select id, owner_id, 'nee' from nieuw
    )
    insert into goal_match_queue (goal_id, user_id, status, created_at, expires_at)
    select n.id, n.owner_id, 'wachtend',
           now() - make_interval(mins => ${minutenGeleden}) + make_interval(secs => g.ord),
           now() + interval '13 days'
    from nieuw n join gebruiker g on g.u = n.owner_id`);
}

/** De matcher, als eigenaar — de enige die hem mag aanroepen. */
function draaiMatcher(maxGroepen: number): { bakken: number; gevormd: number; leden: number } {
  return JSON.parse(
    psql(`select public.vorm_buddygroepen(current_date, ${maxGroepen})::text`).trim(),
  ) as { bakken: number; gevormd: number; leden: number };
}

/** De statussen van alle wachtrijrijen van deze gebruikers, geteld. */
function statussen(gebruikers: readonly TestUser[]): Record<string, number> {
  const ruw = psql(
    `select coalesce(json_object_agg(status, n), '{}')::text from (
       select status, count(*) as n from goal_match_queue
       where user_id = any(array[${lijst(gebruikers)}]) group by status
     ) s`,
  ).trim();
  return JSON.parse(ruw) as Record<string, number>;
}

/** Of deze gebruikers samen in één automatisch gevormde groep zitten. */
function samenInEenGroep(gebruikers: readonly TestUser[]): boolean {
  const ruw = psql(
    `select count(*) from groups g
     where g.automatisch
       and (select count(*) from group_members m
            where m.group_id = g.id and m.user_id = any(array[${lijst(gebruikers)}])) = ${gebruikers.length}`,
  ).trim();
  return Number(ruw) === 1;
}

describe.skipIf(!rlsTestsConfigured)('de matcher verhongert niet — QS8-832', () => {
  beforeAll(async () => {
    aanvoerder = await createTestUser('verhonger-aanvoerder');
    geblokkeerd = [
      await createTestUser('verhonger-b'),
      await createTestUser('verhonger-c'),
      await createTestUser('verhonger-d'),
    ];
    vormbaar = [
      await createTestUser('verhonger-e'),
      await createTestUser('verhonger-f'),
      await createTestUser('verhonger-g'),
    ];
    klein = [
      await createTestUser('verhonger-k1'),
      await createTestUser('verhonger-k2'),
      await createTestUser('verhonger-k3'),
    ];
    groot = [];
    for (let i = 1; i <= 6; i += 1) groot.push(await createTestUser(`verhonger-g${i}`));

    // ⚠️ Drie week-startdagen, en dus drie gescheiden families van bakken: de
    //    week-startdag is een harde eis van de bak (domeinregel 1).
    psql(`update profiles set week_start_day = 1 where id in (${lijst([aanvoerder, ...geblokkeerd])})`);
    psql(`update profiles set week_start_day = 3 where id in (${lijst(vormbaar)})`);
    psql(`update profiles set week_start_day = 5 where id in (${lijst([...klein, ...groot])})`);

    // ⚠️ De aanvoerder blokkeert de andere drie, en de eerste van die drie
    //    blokkeert de tweede. Dan zit er in élk drietal uit de bak een
    //    blokkade: vier mensen, en geen groep eruit, welke startrij
    //    `vorm_een_buddygroep()` ook probeert.
    //
    // ⚠️⚠️ **Die tweede blokkade kwam erbij met QS8-836 (0348).** Tot daar
    //    begon de functie altijd bij de oudste rij, en was één blokkerende
    //    aanvoerder genoeg. Sinds 0348 probeert hij de volgende startrij, en
    //    dan vormden de andere drie samen wél een groep: 📏 `gevormd: 11` in
    //    plaats van 1. De test toetste toen niet meer wat zijn titel belooft.
    psql(
      `insert into user_blocks (blocker_id, blocked_id)
       select '${aanvoerder.id}'::uuid, b from unnest(array[${lijst(geblokkeerd)}]) as b`,
    );
    psql(
      `insert into user_blocks (blocker_id, blocked_id)
       values ('${geblokkeerd[0]?.id}', '${geblokkeerd[1]?.id}')`,
    );
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    await removeTestUsers();
  }, SETUP_TIMEOUT);

  it(
    'met 24 onvormbare bakken ervoor wordt de ene vormbare bak in de eerste run gevormd',
    () => {
      // De onvormbare zijn ouder én groter (vier tegen drie): op 0302 stonden
      // ze op beide sorteringen vóór de vormbare.
      zetOpDeWachtrij([aanvoerder, ...geblokkeerd], CATEGORIEEN, BANDEN, 60, 'verhonger-onvormbaar');
      zetOpDeWachtrij(vormbaar, ['fitness'], [40], 1, 'verhonger-vormbaar');

      const uit = draaiMatcher(20);

      expect(uit.gevormd).toBe(1);
      expect(samenInEenGroep(vormbaar)).toBe(true);
      expect(statussen(vormbaar)).toEqual({ gekoppeld: 3 });

      // De onvormbare blijven gewoon wachten; er is niemand ongevraagd
      // gekoppeld met iemand die hem geblokkeerd heeft.
      expect(statussen([aanvoerder, ...geblokkeerd])).toEqual({
        wachtend: CATEGORIEEN.length * BANDEN.length * 4,
      });
      // Alle 25 bakken zijn bekeken: de grens telde gevormde groepen.
      expect(uit.bakken).toBeGreaterThanOrEqual(CATEGORIEEN.length * BANDEN.length + 1);
    },
    TEST_TIMEOUT,
  );

  it(
    'wie het langst wacht gaat voor: een grotere, jongere bak schuift een kleinere niet op',
    () => {
      // Twee vormbare bakken, grens één groep per run. De kleine wacht langer.
      zetOpDeWachtrij(klein, ['study'], [40], 30, 'verhonger-klein');
      zetOpDeWachtrij(groot, ['business'], [40], 5, 'verhonger-groot');

      expect(draaiMatcher(1).gevormd).toBe(1);
      expect(samenInEenGroep(klein)).toBe(true);
      expect(statussen(groot)).toEqual({ wachtend: 6 });

      // En de volgende run is de grote aan de beurt: begrensd, niet "ooit".
      expect(draaiMatcher(1).gevormd).toBe(1);
      expect(statussen(groot)).toEqual({ gekoppeld: 5, wachtend: 1 });
    },
    TEST_TIMEOUT,
  );

  it(
    'een grens van nul of null vormt niets',
    () => {
      expect(draaiMatcher(0)).toEqual({ bakken: 0, gevormd: 0, leden: 0 });
      expect(
        JSON.parse(psql(`select public.vorm_buddygroepen(current_date, null)::text`).trim()),
      ).toEqual({ bakken: 0, gevormd: 0, leden: 0 });
    },
    TEST_TIMEOUT,
  );
});
