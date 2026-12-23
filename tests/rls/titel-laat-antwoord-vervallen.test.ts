import { afterAll, describe, expect, it } from 'vitest';

import { proefCode, proefId } from './proefid';
import { psql, psqlMetInvoer, psqlParallel, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een andere titel laat "nee" en "liever niet" op de gezondheidsvraag vervallen — QS8-980, migratie 0395.
 *
 * De belofte staat op de naad en niet op de tabel: **na een andere titel komt het doel bij niemand nieuw terecht tot er
 * opnieuw geantwoord is.** Daarom vragen de tests het aan de koppeling, de zoekrij en de matcher zelf.
 *
 * Alles draait als `authenticated` met de claims van de gebruiker, in één transactie die terugdraait.
 *
 * IJKING: zie de tabel in `docs/decisions/2026-12-23-een-andere-titel-vraagt-opnieuw.md`.
 */

const STACK = stackBeschikbaarOfFaal(
  "select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'laat_antwoord_vervallen'",
  import.meta.url,
);

const A = proefId(1);
const B = proefId(2);
const GROEP = proefId(3);
const DOEL = proefId(4);

const als = (wie: string) =>
  `reset role; select set_config('request.jwt.claims', '{"sub":"${wie}","role":"authenticated"}', true) \\g /dev/null
set local role authenticated;`;

const antwoord = (keuze: string) =>
  `insert into doel_gevoeligheid (goal_id, antwoord) values ('${DOEL}', '${keuze}')
   on conflict (goal_id) do update set antwoord = excluded.antwoord;`;
const titel = (nieuw: string) => `update goals set title = '${nieuw}' where id = '${DOEL}';`;
const koppel = `insert into goal_group_links (goal_id, group_id) values ('${DOEL}', '${GROEP}');`;
const ANTWOORD = `select 'antwoord=' || coalesce((select antwoord from doel_gevoeligheid where goal_id = '${DOEL}'), 'geen');`;
const GEKOPPELD = `select 'gekoppeld=' || count(*) from goal_group_links where goal_id = '${DOEL}';`;

const OPZET = `
    insert into auth.users (id, email) values ('${A}', '${A}@voorbeeld.test'), ('${B}', '${B}@voorbeeld.test');
    insert into profiles (id, display_name, tz) values ('${A}', 'Anna', 'UTC'), ('${B}', 'Bob', 'UTC')
      on conflict (id) do update set display_name = excluded.display_name;
    insert into groups (id, name, invite_code, created_by) values ('${GROEP}', 'Vrienden', '${proefCode('qs980', 1)}', '${A}');
    insert into group_members (group_id, user_id, status) values ('${GROEP}', '${A}', 'active'), ('${GROEP}', '${B}', 'active')
      on conflict do nothing;
    insert into goals (id, owner_id, title, category, target_date) values ('${DOEL}', '${A}', 'Vaker afspreken', 'fitness', '2099-01-01');`;

function speel(...stappen: string[]): string[] {
  const uit = psqlMetInvoer(`begin; ${OPZET}\n${stappen.join('\n')}\nrollback;`);
  return uit.split('\n').map((r) => r.trim()).filter((r) => r !== '');
}

/** De fouttekst van een blok dat hoort te weigeren. */
function weigert(...stappen: string[]): string {
  try {
    speel(...stappen);
  } catch (fout) {
    return String((fout as { stderr?: unknown }).stderr ?? fout);
  }
  return 'er werd niets geweigerd';
}

describe.skipIf(!STACK)('een andere titel laat het antwoord vervallen (0395)', () => {
  it.each(['nee', 'liever_niet'])('"%s" vervalt, en daarna kan het doel niet nieuw naar een groep', (keuze) => {
    expect(speel(als(A), antwoord(keuze), titel('Stoppen met drinken'), ANTWOORD)).toEqual(['antwoord=geen']);
    // Zonder de titelwijziging lukt dezelfde koppeling wel: de weigering komt dus van de titel.
    expect(speel(als(A), antwoord(keuze), koppel, GEKOPPELD)).toEqual(['gekoppeld=1']);
    expect(weigert(als(A), antwoord(keuze), titel('Stoppen met drinken'), koppel)).toContain('nog niet beantwoord');
  });

  it('daarna kan er ook geen buddy gezocht worden', () => {
    const zoek = `select 'zoek=' || zoek_buddies_aan('${DOEL}', true)::text;`;
    expect(speel(als(A), antwoord('nee'), zoek)[0]).toContain('"ok": true');
    expect(speel(als(A), antwoord('nee'), titel('Stoppen met drinken'), zoek)).toEqual([
      'zoek={"ok": false, "reason": "niet_beantwoord"}',
    ]);
  });

  it('een nieuw antwoord geldt weer, en een "ja" vraagt daarna een bevestiging voor de groep', () => {
    expect(speel(als(A), antwoord('nee'), titel('Vaker bellen'), antwoord('nee'), koppel, GEKOPPELD)).toEqual(['gekoppeld=1']);
    expect(weigert(als(A), antwoord('nee'), titel('Stoppen met drinken'), antwoord('ja'), koppel)).toContain(
      'uitdrukkelijke bevestiging',
    );
  });

  it('een "ja" blijft staan: een andere titel maakt een doel nooit losser', () => {
    expect(speel(als(A), antwoord('ja'), titel('Iets heel anders'), ANTWOORD)).toEqual(['antwoord=ja']);
  });

  it('een bestaande koppeling blijft staan', () => {
    expect(speel(als(A), antwoord('nee'), koppel, titel('Stoppen met drinken'), ANTWOORD, GEKOPPELD)).toEqual([
      'antwoord=geen',
      'gekoppeld=1',
    ]);
  });

  it('een oude bevestiging voor een groep geldt niet voor de nieuwe titel, ook niet bij een "ja" dat blijft', () => {
    const bevestig = `select 'ok=' || (bevestig_delen('${DOEL}', '${GROEP}', 'beschermd', true) ->> 'ok');`;
    const BEVESTIGD = `select 'bevestigd=' || count(*) from doel_deelbevestiging where goal_id = '${DOEL}';`;
    const ja = [als(A), antwoord('ja'), bevestig];
    expect(speel(...ja, antwoord('nee'), titel('Stoppen met drinken'), antwoord('ja'), BEVESTIGD, GEKOPPELD)).toEqual([
      'ok=true',
      'bevestigd=0',
      'gekoppeld=1',
    ]);
    expect(speel(...ja, titel('Stoppen met drinken'), ANTWOORD, BEVESTIGD, GEKOPPELD)).toEqual([
      'ok=true',
      'antwoord=ja',
      'bevestigd=0',
      'gekoppeld=1',
    ]);
    // De app vraagt opnieuw, en dezelfde knop legt het weer vast.
    expect(speel(...ja, titel('Stoppen met drinken'), bevestig, BEVESTIGD)).toEqual(['ok=true', 'ok=true', 'bevestigd=1']);
    expect(speel(...ja, antwoord('nee'), titel('VAKER afspreken'), BEVESTIGD)).toEqual(['ok=true', 'bevestigd=1']);
  });

  it('dezelfde titel, andere hoofdletters, extra spaties of een ander veld laten het antwoord staan', () => {
    for (const gelijk of ['Vaker afspreken', 'VAKER afspreken', 'Vaker  afspreken']) {
      expect(speel(als(A), antwoord('nee'), titel(gelijk), ANTWOORD)).toEqual(['antwoord=nee']);
    }
    const omschrijving = `update goals set description = 'iets anders' where id = '${DOEL}';`;
    expect(speel(als(A), antwoord('nee'), omschrijving, ANTWOORD)).toEqual(['antwoord=nee']);
  });

  it('een ander kan het antwoord niet laten vervallen, en leest niet dat het vervallen is', () => {
    expect(speel(als(A), antwoord('nee'), koppel, als(B), titel('Stoppen met drinken'), als(A), ANTWOORD)).toEqual([
      'antwoord=nee',
    ]);
    expect(speel(als(A), antwoord('nee'), koppel, titel('Stoppen met drinken'), als(B), ANTWOORD)).toEqual(['antwoord=geen']);
    expect(speel(als(A), antwoord('nee'), koppel, als(B), ANTWOORD)).toEqual(['antwoord=geen']);
  });

  it('een lopende straf vraagt na een nieuw "ja" of je haar zo houdt (0369)', () => {
    const straf = `insert into commitments (goal_id, type, body, beneficiary_group_id, confirmed_at)
      values ('${DOEL}', 'penalty', 'ik trakteer', '${GROEP}', now());`;
    const VRAGEN = `select 'vragen=' || count(*) from doel_strafvraag;`;
    expect(speel(als(A), antwoord('nee'), straf, titel('Stoppen met drinken'), VRAGEN, antwoord('ja'), VRAGEN)).toEqual([
      'vragen=0',
      'vragen=1',
    ]);
  });
});

describe.skipIf(!STACK)('een titelwijziging die nog loopt (0395)', () => {
  const ruimOp = () => psql(`delete from auth.users where id in ('${A}', '${B}'); delete from groups where id = '${GROEP}';`);
  afterAll(ruimOp);

  it('laat een koppeling wachten, en die weigert dan', async () => {
    ruimOp();
    psql(`${OPZET} insert into doel_gevoeligheid (goal_id, user_id, antwoord) values ('${DOEL}', '${A}', 'nee');`);
    // ⚠️ Las de koppeling het oude "nee", dan stond ze er straks: de telling hieronder bewijst dus het wachten.
    await psqlParallel(
      [
        `begin; ${titel('Stoppen met drinken')} select pg_sleep(1.5); commit;`,
        `select pg_sleep(0.5); do $$ begin ${koppel} exception when check_violation then null; end $$;`,
      ],
      { gelijktijdig: 2 },
    );
    expect(psql(GEKOPPELD).trim()).toBe('gekoppeld=0');
  }, 20_000);

  it('wacht op een bevestiging die nog loopt, en laat die ook vervallen', async () => {
    ruimOp();
    psql(`${OPZET} insert into doel_gevoeligheid (goal_id, user_id, antwoord) values ('${DOEL}', '${A}', 'ja');`);
    await psqlParallel(
      [
        `begin; do $$ begin perform set_config('request.jwt.claims', '{"sub":"${A}","role":"authenticated"}', true);
           perform bevestig_delen('${DOEL}', '${GROEP}', 'beschermd', true); end $$; select pg_sleep(1.5); commit;`,
        `select pg_sleep(0.5); ${titel('Stoppen met drinken')}`,
      ],
      { gelijktijdig: 2 },
    );
    // De koppeling bewijst dat de bevestiging er was.
    expect(psql(GEKOPPELD).trim()).toBe('gekoppeld=1');
    expect(psql(`select count(*) from doel_deelbevestiging where goal_id = '${DOEL}';`).trim()).toBe('0');
  }, 20_000);

  it('botst niet met ontkoppelen: geen van beide draait terug', async () => {
    ruimOp();
    psql(`${OPZET} insert into doel_gevoeligheid (goal_id, user_id, antwoord) values ('${DOEL}', '${A}', 'nee'); ${koppel}
      update doel_gevoeligheid set antwoord = 'ja' where goal_id = '${DOEL}';
      insert into doel_deelbevestiging (goal_id, group_id, user_id, zichtbaarheid) values ('${DOEL}', '${GROEP}', '${A}', 'beschermd');`);
    // ⚠️ De eerste sessie heeft het doel vast vóór de bevestiging aan de beurt is; dat venster zit normaal binnen één update.
    //    Een deadlock laat een van beide werpen, en dan faalt deze test hier.
    await psqlParallel(
      [
        `begin; select 1 from goals where id = '${DOEL}' for no key update; select pg_sleep(1); ${titel('Stoppen met drinken')} commit;`,
        `select pg_sleep(0.5); delete from goal_group_links where goal_id = '${DOEL}';`,
      ],
      { gelijktijdig: 2 },
    );
    expect(psql(GEKOPPELD).trim()).toBe('gekoppeld=0');
    expect(psql(`select title from goals where id = '${DOEL}';`).trim()).toBe('Stoppen met drinken');
  }, 20_000);
});
