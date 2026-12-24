import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { psqlMetInvoer, stackBeschikbaarOfFaal } from './psql-stack';

/**
 * Een antwoord op een por — QS8-1066, K40, migratie 0445 (besluit Quinten 24-12-2026, optie (a)).
 *
 * ⚠️ **De beloftes van de database:**
 *    - alleen de ontvanger antwoordt, één keer, met een van twee vaste antwoorden;
 *    - alleen de gever leest het antwoord, en nooit `gezien_op`;
 *    - de groep ziet niets: geen bericht en geen gebeurtenis;
 *    - een weigering zegt niet waarom;
 *    - een blokkade, vertrek of porren uitzetten na het antwoord haalt het weg bij de gever.
 *
 * ⚠️ Elk geval bouwt zijn eigen groep in een transactie die terugdraait (zelfde opbouw als `tests/rls/porren.test.ts`).
 *
 * IJKING — verwachting, **niet uitgevoerd: geen stack in de sessie waarin dit bestand geschreven is**:
 *   A  `and ontvanger_id = v_ik` uit `beantwoord_por()` -> rood: 'alleen de ontvanger'.
 *   B  `and antwoord is null` weg -> rood: 'één keer'.
 *   C  de blokkadetoets uit `mijn_porantwoorden()` -> rood: 'een blokkade na het antwoord'.
 *   D  `grant select on public.porren to authenticated` -> rood: 'de tabel blijft dicht'.
 */
const LEDEN = ['anna', 'bram', 'cor'] as const;
type Naam = (typeof LEDEN)[number];

interface Helpers {
  readonly id: Record<Naam, string>;
  readonly als: (wie: Naam) => string;
  readonly baas: string;
}

function toneel(stappen: (h: Helpers) => string): string[] {
  const id = Object.fromEntries(LEDEN.map((n) => [n, randomUUID()])) as Record<Naam, string>;
  const als = (wie: Naam) =>
    `reset role; select set_config('request.jwt.claims', '{"sub":"${id[wie]}","role":"authenticated"}', true); set local role authenticated;`;
  const uit = psqlMetInvoer(`
    begin;
    insert into auth.users (id, email, raw_user_meta_data) values
      ${LEDEN.map((n) => `('${id[n]}', '${n}-${id[n]}@example.test', '{"display_name":"${n}"}')`).join(',')};
    ${als('anna')}
    select set_config('t.g', r -> 'group' ->> 'id', true), set_config('t.c', r -> 'group' ->> 'invite_code', true)
    from public.create_group(group_name => 'Antwoord', zichtbaarheid => 'beschermd') r;
    ${als('bram')} select public.join_group_with_code(code => current_setting('t.c'));
    ${als('cor')} select public.join_group_with_code(code => current_setting('t.c'));
    ${als('bram')} select public.zet_groepstoestemming(current_setting('t.g')::uuid, 'ja', 1);
    ${als('anna')} select public.por(current_setting('t.g')::uuid, '${id.bram}');
    reset role; select set_config('t.p', (select id::text from public.porren where ontvanger_id = '${id.bram}'), true);
    ${stappen({ id, als, baas: 'reset role;' })}
    rollback;
  `);
  return uit
    .split('\n')
    .filter((r) => r.startsWith('L:'))
    .map((r) => r.slice(2));
}

const antwoord = (a: string) => `select 'L:' || public.beantwoord_por(current_setting('t.p')::uuid, '${a}');`;
const gelezen = `select 'L:' || coalesce(string_agg(split_part(display_name, '-', 1) || '=' || antwoord, ','), '') from public.mijn_porantwoorden();`;

describe.runIf(stackBeschikbaarOfFaal("select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'porren' and column_name = 'beantwoord_op'", import.meta.url))('een antwoord op een por (QS8-1066)', () => {
  it('alleen de ontvanger antwoordt, en alleen de gever leest het', () => {
    const uit = toneel((h) =>
      [
        `${h.als('anna')} ${antwoord('bedankt')}`,
        `${h.als('cor')} ${antwoord('bedankt')}`,
        `${h.als('bram')} ${antwoord('ik_ga_ervoor')}`,
        `${h.als('anna')} ${gelezen}`,
        `${h.als('bram')} ${gelezen}`,
        `${h.als('cor')} ${gelezen}`,
      ].join('\n'),
    );
    expect(uit).toEqual(['nu_niet', 'nu_niet', 'ok', 'bram=ik_ga_ervoor', '', '']);
  });

  it('één keer, en alleen met een van de twee vaste antwoorden', () => {
    const uit = toneel((h) =>
      [
        `${h.als('bram')} ${antwoord('je bent te laat')}`,
        `${h.als('bram')} ${antwoord('bedankt')}`,
        `${h.als('bram')} ${antwoord('ik_ga_ervoor')}`,
        `${h.als('anna')} ${gelezen}`,
      ].join('\n'),
    );
    expect(uit).toEqual(['onbekend_antwoord', 'ok', 'nu_niet', 'bram=bedankt']);
  });

  it('een vreemde id geeft dezelfde weigering als een por van een ander', () => {
    const uit = toneel((h) =>
      [`${h.als('bram')} select 'L:' || public.beantwoord_por('${randomUUID()}', 'bedankt');`, `${h.als('cor')} ${antwoord('bedankt')}`].join('\n'),
    );
    expect(uit).toEqual(['nu_niet', 'nu_niet']);
  });

  it('de groep ziet niets: geen bericht en geen gebeurtenis', () => {
    const stand = `select 'L:' ||
      (select count(*) from chat_messages where group_id = current_setting('t.g')::uuid) || '/' ||
      (select count(*) from group_events where group_id = current_setting('t.g')::uuid);`;
    const uit = toneel((h) => [`${h.baas} ${stand}`, `${h.als('bram')} ${antwoord('bedankt')}`, `${h.baas} ${stand}`].join('\n'));
    expect(uit[2]).toBe(uit[0]);
  });

  it('de tabel blijft dicht en anon kan de functies niet aanroepen', () => {
    // ⚠️ Alleen de rechten en geen `select` als authenticated: psql stopt bij "permission denied" (ON_ERROR_STOP), en
    //    wie dat later "repareert", is geneigd een grant toe te voegen (security-review QS8-1066, M2).
    const uit = toneel((h) =>
      [
        `${h.baas} select 'L:' || has_table_privilege('authenticated', 'public.porren', 'select')
           || has_table_privilege('authenticated', 'public.porren', 'update')
           || has_function_privilege('anon', 'public.beantwoord_por(uuid, text)', 'execute')
           || has_function_privilege('anon', 'public.mijn_porantwoorden()', 'execute');`,
      ].join('\n'),
    );
    expect(uit).toEqual(['falsefalsefalsefalse']);
  });

  it.each([
    ['een blokkade na het antwoord', (h: Helpers) => `${h.baas} insert into user_blocks (blocker_id, blocked_id) values ('${h.id.bram}', '${h.id.anna}');`],
    ['porren uitzetten na het antwoord', (h: Helpers) => `${h.als('bram')} select public.zet_porren_uit(true);`],
    ['vertrek van de ontvanger na het antwoord', (h: Helpers) => `${h.als('bram')} select public.verlaat_groep(current_setting('t.g')::uuid, true);`],
    ['een ingetrokken ja na het antwoord', (h: Helpers) => `${h.als('bram')} select public.zet_groepstoestemming(current_setting('t.g')::uuid, 'nee', 1);`],
  ])('%s haalt het weg bij de gever', (_naam, daarna) => {
    const uit = toneel((h) => [`${h.als('bram')} ${antwoord('bedankt')}`, daarna(h), `${h.als('anna')} ${gelezen}`].join('\n'));
    expect(uit[0]).toBe('ok');
    expect(uit.at(-1)).toBe('');
  });

  it('een antwoord zet de por op gezien: hij verdwijnt bij de ontvanger', () => {
    const uit = toneel((h) =>
      [`${h.als('bram')} ${antwoord('bedankt')}`, `${h.als('bram')} select 'L:' || count(*) from public.mijn_porren();`].join('\n'),
    );
    expect(uit).toEqual(['ok', '0']);
  });
});
