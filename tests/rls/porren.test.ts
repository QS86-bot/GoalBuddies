import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Porren: een vaste por aan een groepsgenoot die ja zei — QS8-928, migratie 0368.
 *
 * ⚠️ **De belofte is die van de database:** alleen de ontvanger leest een por, niemand schrijft buiten `por()`, een
 *    weigering zegt niet waaróm, en niets hangt af van iemands week.
 *
 * ⚠️ Elk geval bouwt zijn eigen groep binnen een transactie die terugdraait; er blijft niets achter.
 *
 * IJKING (met de hand op de lokale stack, 22-12-2026): zie de PR-tekst van QS8-928.
 */
const LEDEN = ['anna', 'bram', 'cor', 'dirk', 'eva', 'fay', 'gijs'] as const;
type Naam = (typeof LEDEN)[number];

/** Bouwt de groep, laat `wel` ja zeggen, en voert daarna `stappen` uit. Geeft de regels die met `L:` beginnen. */
function toneel(wel: readonly Naam[], stappen: (h: Helpers) => string): string[] {
  const id = Object.fromEntries(LEDEN.map((n) => [n, randomUUID()])) as Record<Naam, string>;
  const als = (wie: Naam) =>
    `reset role; select set_config('request.jwt.claims', '{"sub":"${id[wie]}","role":"authenticated"}', true); set local role authenticated;`;
  const h: Helpers = {
    id,
    als,
    baas: 'reset role;',
    por: (van, naar) => `${als(van)} select 'L:' || public.por(current_setting('t.g')::uuid, '${id[naar]}');`,
  };
  const uit = psqlMetInvoer(`
    begin;
    insert into auth.users (id, email, raw_user_meta_data) values
      ${LEDEN.map((n) => `('${id[n]}', '${n}-${id[n]}@example.test', '{"display_name":"${n}"}')`).join(',')};
    ${als('anna')}
    select set_config('t.g', r -> 'group' ->> 'id', true), set_config('t.c', r -> 'group' ->> 'invite_code', true)
    from public.create_group(group_name => 'Porren', zichtbaarheid => 'beschermd') r;
    ${LEDEN.slice(1)
      .map((n) => `${als(n)} select public.join_group_with_code(code => current_setting('t.c'));`)
      .join('\n')}
    ${wel.map((n) => `${als(n)} select public.zet_groepstoestemming(current_setting('t.g')::uuid, 'ja', 1);`).join('\n')}
    ${stappen(h)}
    rollback;
  `);
  return uit
    .split('\n')
    .filter((r) => r.startsWith('L:'))
    .map((r) => r.slice(2));
}

interface Helpers {
  readonly id: Record<Naam, string>;
  readonly als: (wie: Naam) => string;
  readonly baas: string;
  readonly por: (van: Naam, naar: Naam) => string;
}

const porbaar = `select 'L:' || coalesce(string_agg(user_id || ':' || al_gepord, ',' order by user_id), '')
  from public.porbare_leden(current_setting('t.g')::uuid);`;
const binnen = `select 'L:' || coalesce(string_agg(split_part(display_name, '-', 1), ',' order by display_name), '') from public.mijn_porren();`;

describe.runIf(stackBeschikbaarOfFaal('select 1 from (select count(*) from public.porren) t', import.meta.url))('porren (QS8-928)', () => {
  it('komt alleen bij de ontvanger aan, en de groep ziet er niets van', () => {
    const stand = `select 'L:' ||
      (select count(*) from chat_messages where group_id = current_setting('t.g')::uuid) || '/' ||
      (select count(*) from group_events where group_id = current_setting('t.g')::uuid);`;
    const uit = toneel(['bram'], (h) =>
      [
        `${h.baas} ${stand}`,
        h.por('anna', 'bram'),
        `${h.baas} ${stand}`,
        `${h.als('bram')} ${binnen}`,
        `${h.als('anna')} ${binnen}`,
        `${h.als('cor')} ${binnen}`,
      ].join('\n'),
    );
    expect(uit[2]).toBe(uit[0]); // geen bericht en geen gebeurtenis voor de groep
    expect([uit[1], ...uit.slice(3)]).toEqual(['ok', 'anna', '', '']);
  });

  it('gaat alleen naar wie ja zei, en nooit naar jezelf of naar buiten de groep', () => {
    const uit = toneel(['anna'], (h) =>
      [
        h.por('anna', 'bram'),
        h.por('anna', 'anna'),
        `${h.als('anna')} select 'L:' || public.por(current_setting('t.g')::uuid, '${randomUUID()}');`,
        `${h.als('bram')} ${porbaar}`,
      ].join('\n'),
    );
    expect(uit.slice(0, 3)).toEqual(['nu_niet', 'nu_niet', 'nu_niet']);
    expect(uit[3]).toMatch(/^[0-9a-f-]{36}:false$/); // alleen anna
  });

  it.each(['gever', 'ontvanger'] as const)('weigert bij een blokkade door de %s, zonder te zeggen waarom', (door) => {
    const [a, b] = door === 'gever' ? (['anna', 'bram'] as const) : (['bram', 'anna'] as const);
    const uit = toneel(['bram'], (h) =>
      [
        `${h.baas} insert into user_blocks (blocker_id, blocked_id) values ('${h.id[a]}', '${h.id[b]}');`,
        h.por('anna', 'bram'),
        `${h.als('anna')} ${porbaar}`,
      ].join('\n'),
    );
    expect(uit).toEqual(['nu_niet', '']);
  });

  it('een blokkade na de por haalt hem ook bij de ontvanger weg', () => {
    const uit = toneel(['bram'], (h) =>
      [
        h.por('anna', 'bram'),
        `${h.baas} insert into user_blocks (blocker_id, blocked_id) values ('${h.id.bram}', '${h.id.anna}');`,
        `${h.als('bram')} ${binnen}`,
      ].join('\n'),
    );
    expect(uit).toEqual(['ok', '']);
  });

  it('een per paar per dag', () => {
    const uit = toneel(['bram'], (h) => [h.por('anna', 'bram'), h.por('anna', 'bram'), `${h.als('anna')} ${porbaar}`].join('\n'));
    expect(uit.slice(0, 2)).toEqual(['ok', 'al_gepord']);
    expect(uit[2]).toMatch(/:true$/);
  });

  it('vijf per gever per dag, en van tijdzone wisselen geeft geen nieuwe voorraad boven de tien', () => {
    const allen = LEDEN.slice(1);
    const uit = toneel(allen, (h) =>
      [
        ...allen.map((n) => h.por('anna', n)),
        // vijf rijen van een andere lokale dag, binnen 24 uur: samen tien
        `${h.baas} update porren set gever_datum = gever_datum - 1, ontvanger_datum = ontvanger_datum - 1;`,
        ...allen.slice(0, 5).map((n) => h.por('anna', n)),
        `${h.baas} update porren set gever_datum = gever_datum - 1 where gever_datum = (select max(gever_datum) from porren);`,
        h.por('anna', 'gijs'),
      ].join('\n'),
    );
    expect(uit).toEqual(['ok', 'ok', 'ok', 'ok', 'ok', 'dagmax', 'ok', 'ok', 'ok', 'ok', 'ok', 'dagmax']);
  });

  it('drie per ontvanger per dag, met dezelfde weigering als een blokkade', () => {
    const uit = toneel(['bram'], (h) =>
      (['anna', 'cor', 'dirk', 'eva'] as const).map((n) => h.por(n, 'bram')).join('\n'),
    );
    expect(uit).toEqual(['ok', 'ok', 'ok', 'nu_niet']);
  });

  it('een volle ontvanger verdwijnt uit de lijst, behalve voor wie al porde', () => {
    const uit = toneel(['bram'], (h) =>
      [
        ...(['anna', 'cor', 'dirk'] as const).map((n) => h.por(n, 'bram')),
        `${h.als('eva')} ${porbaar}`,
        `${h.als('anna')} ${porbaar}`,
      ].join('\n'),
    );
    expect(uit[3]).toBe('');
    expect(uit[4]).toMatch(/:true$/);
  });

  it('na intrekken van het ja is een openstaande por weg', () => {
    const uit = toneel(['bram'], (h) =>
      [
        h.por('anna', 'bram'),
        `${h.als('bram')} ${binnen}`,
        `${h.als('bram')} select public.zet_groepstoestemming(current_setting('t.g')::uuid, 'nee', 1); ${binnen}`,
      ].join('\n'),
    );
    expect(uit).toEqual(['ok', 'anna', '']);
  });

  it('Gezien laat een por staan die niet op het scherm stond', () => {
    const uit = toneel(['bram'], (h) =>
      [h.por('anna', 'bram'), `${h.als('bram')} select public.porren_gezien(array[]::uuid[]); ${binnen}`].join('\n'),
    );
    expect(uit).toEqual(['ok', 'anna']);
  });

  it('Gezien raakt alleen je eigen rijen', () => {
    const uit = toneel(['bram', 'cor'], (h) =>
      [
        h.por('anna', 'bram'),
        h.por('anna', 'cor'),
        `${h.als('bram')} select public.porren_gezien(array(select id from public.mijn_porren())); ${binnen}`,
        `${h.als('cor')} ${binnen}`,
      ].join('\n'),
    );
    expect(uit).toEqual(['ok', 'ok', '', 'anna']);
  });

  it('geen client leest of schrijft de tabel zelf, en de anonieme rol roept niets aan', () => {
    const [rechten] = toneel([], (h) =>
      `${h.baas} select 'L:' || concat_ws(',',
         has_table_privilege('authenticated', 'public.porren', 'select'),
         has_table_privilege('authenticated', 'public.porren', 'insert'),
         has_table_privilege('authenticated', 'public.porren', 'update'),
         has_table_privilege('authenticated', 'public.porren', 'delete'),
         has_table_privilege('anon', 'public.porren', 'select'),
         has_function_privilege('anon', 'public.por(uuid,uuid)', 'execute'),
         has_function_privilege('anon', 'public.porbare_leden(uuid)', 'execute'),
         has_function_privilege('anon', 'public.mijn_porren()', 'execute'),
         has_function_privilege('anon', 'public.porren_gezien(uuid[])', 'execute'));`,
    );
    expect(rechten).toBe('f,f,f,f,f,f,f,f,f');
  });

  it('verdwijnt met het account van de gever en van de ontvanger', () => {
    for (const weg of ['anna', 'bram'] as const) {
      const uit = toneel(['bram'], (h) =>
        [
          h.por('anna', 'bram'),
          `${h.baas} delete from auth.users where id = '${h.id[weg]}';`,
          `select 'L:' || count(*) from porren;`,
        ].join('\n'),
      );
      expect(uit).toEqual(['ok', '0']);
    }
  });
});
