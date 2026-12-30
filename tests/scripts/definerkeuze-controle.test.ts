import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `levend-controle.test.ts`.
import {
  beoordeel,
  isCode,
  keurReden,
  LAATSTE_ZONDER_REDEN,
  migratiesUitDeMap,
  RATEL,
  REDENEN,
  redenBoven,
  sleutel,
  speelAf,
  stappenIn,
  typeVan,
} from '../../scripts/definerkeuze-controle.mjs';

/**
 * De ijking van `npm run definerkeuze:controle` (QS8-181).
 *
 * ⚠️ **Elke grendel krijgt een eigen geval dat alléén hem raakt**, zodat een
 *    rode toets zegt wélke grendel omviel en niet alleen dát er iets omviel:
 *    de reden (ontbreekt, onbekend, niet direct boven), de herkenning van
 *    definer (hoofdletters, attribuut ná het lichaam, `security definer` in het
 *    lichaam of in commentaar), het afspelen (drop, alter, hernoeming,
 *    overloads) en de ratel in twee richtingen.
 */

const NIEUW = `${String(LAATSTE_ZONDER_REDEN + 1).padStart(4, '0')}_nieuw.sql`;
const OUD = '0001_oud.sql';

const definer = (naam: string, kop = '') =>
  `${kop}create or replace function public.${naam}(p_id uuid)\nreturns void\nlanguage plpgsql\nsecurity definer\nset search_path = public, pg_temp\nas $$\nbegin\n  perform 1;\nend;\n$$;\n`;

const invoker = (naam: string) =>
  `create or replace function public.${naam}(p_id uuid)\nreturns void language sql security invoker as $$ select 1 $$;\n`;

const overtredingen = (bron: string, bestand = NIEUW) => speelAf([{ bestand, bron }]).overtredingen;

describe('de reden boven een nieuwe definer-functie', () => {
  it('een definer-functie zonder reden in een nieuwe migratie is rood', () => {
    const uit = overtredingen(definer('f'));
    expect(uit).toHaveLength(1);
    expect(uit[0]?.functie).toBe('f(uuid)');
    expect(uit[0]?.fout).toMatch(/geen `-- definer: <reden>`/);
  });

  it('met een geldige reden direct erboven is hij groen', () => {
    expect(overtredingen(definer('f', '-- definer: leest-met-poort — alleen eigen rijen\n'))).toEqual([]);
  });

  it('de reden mag hoger in hetzelfde commentaarblok staan', () => {
    const kop = '-- definer: systeem\n-- Draait in de uurjob.\n-- ⚠️ Nooit voor een client.\n';
    expect(overtredingen(definer('f', kop))).toEqual([]);
  });

  it('een onbekende reden is rood', () => {
    const uit = overtredingen(definer('f', '-- definer: gemak\n'));
    expect(uit[0]?.fout).toMatch(/onbekende reden `gemak`/);
  });

  it('een reden die door een lege regel of code gescheiden is, telt niet', () => {
    expect(overtredingen(definer('f', '-- definer: systeem\n\n'))).toHaveLength(1);
    expect(overtredingen(definer('f', '-- definer: systeem\nselect 1;\n'))).toHaveLength(1);
  });

  it('een reden in een ander commentaarblok hoger in het bestand telt niet voor deze functie', () => {
    const bron = `${definer('a', '-- definer: systeem\n')}${definer('b')}`;
    const uit = overtredingen(bron);
    expect(uit.map((o: { functie: string }) => o.functie)).toEqual(['b(uuid)']);
  });

  it('een invoker-functie vraagt niets', () => {
    expect(overtredingen(invoker('f'))).toEqual([]);
  });

  it('een oude migratie vraagt geen reden', () => {
    expect(overtredingen(definer('f'), OUD)).toEqual([]);
  });

  it('elke reden in REDENEN is geldig, en alleen die', () => {
    for (const reden of Object.keys(REDENEN)) expect(keurReden(reden)).toBeNull();
    expect(keurReden('iets-anders')).not.toBeNull();
    expect(keurReden(null)).not.toBeNull();
  });
});

describe('herkennen wat een definer-functie is', () => {
  it('ook in hoofdletters en over meerdere regels', () => {
    const bron = 'CREATE OR REPLACE FUNCTION public.F(\n  p_a uuid,\n  p_b text\n)\nRETURNS void LANGUAGE plpgsql\nSECURITY   DEFINER\nAS $$ begin end; $$;\n';
    expect(overtredingen(bron)).toHaveLength(1);
  });

  it('ook als security definer ná het lichaam staat', () => {
    const bron = 'create function f(p uuid) returns void as $body$ begin end; $body$ language plpgsql security definer;\n';
    expect(overtredingen(bron)).toHaveLength(1);
  });

  it('niet als "security definer" alleen in het lichaam of in commentaar staat', () => {
    const lichaam = "create function f(p uuid) returns text language sql as $$ select 'security definer' $$;\n";
    const commentaar = '-- create function f(p uuid) returns void security definer as $$ $$;\n';
    const blok = '/* create function g(p uuid) returns void security definer as $$ $$; */\n';
    expect(overtredingen(lichaam)).toEqual([]);
    expect(overtredingen(commentaar)).toEqual([]);
    expect(overtredingen(blok)).toEqual([]);
  });

  it('niet buiten public', () => {
    const bron = 'create function private.f(p uuid) returns void language sql security definer as $$ select 1 $$;\n';
    expect(overtredingen(bron)).toEqual([]);
  });

  it('isCode onderscheidt code van commentaar', () => {
    const bron = '-- create function\n/* create function */ create function';
    expect(isCode(bron, bron.indexOf('create'))).toBe(false);
    expect(isCode(bron, bron.lastIndexOf('create'))).toBe(true);
  });
});

describe('de sleutel volgt de handtekening zoals Postgres', () => {
  it('namen, defaults, modes en aliassen vallen weg', () => {
    expect(sleutel('public.f', 'p_a uuid, p_b int default 3, out p_c text, inout p_d timestamptz')).toBe(
      'f(uuid, integer, timestamp with time zone)',
    );
  });

  it('types zonder parameternaam, met meerdere woorden en als reeks', () => {
    expect(typeVan('double precision')).toBe('double precision');
    expect(typeVan('timestamp with time zone')).toBe('timestamp with time zone');
    expect(typeVan('p_ids uuid[]')).toBe('uuid[]');
    expect(typeVan('varchar(20)')).toBe('character varying');
    expect(typeVan('out p_x text')).toBeNull();
  });
});

describe('het afspelen', () => {
  const beeld = (...migraties: { bestand: string; bron: string }[]) => speelAf(migraties).beeld;

  it('een drop met handtekening haalt alleen die overload weg', () => {
    const b = beeld(
      { bestand: OUD, bron: `${definer('f')}create function f(p uuid, q date) returns void security definer as $$ $$;\n` },
      { bestand: '0002_x.sql', bron: 'drop function if exists public.f(uuid) cascade;\n' },
    );
    expect([...b.keys()]).toEqual(['f(uuid, date)']);
  });

  it('een drop zonder handtekening en een lijst van drops', () => {
    const b = beeld(
      { bestand: OUD, bron: definer('f') + definer('g') + definer('h') },
      { bestand: '0002_x.sql', bron: 'drop function f;\ndrop function if exists g(uuid), public.h(uuid);\n' },
    );
    expect(b.size).toBe(0);
  });

  it('alter function zet de beveiliging om en hernoemt', () => {
    const b = beeld(
      { bestand: OUD, bron: definer('f') + definer('g') },
      { bestand: '0002_x.sql', bron: 'alter function f(uuid) security invoker;\nalter function public.g(uuid) rename to h;\n' },
    );
    expect(b.get('f(uuid)')?.definer).toBe(false);
    expect(b.has('g(uuid)')).toBe(false);
    expect(b.get('h(uuid)')?.definer).toBe(true);
  });

  it('create or replace zonder security-clausule is weer invoker', () => {
    const b = beeld({ bestand: OUD, bron: definer('f') }, { bestand: '0002_x.sql', bron: invoker('f') });
    expect(b.get('f(uuid)')?.definer).toBe(false);
  });

  it('een drop die vóór de create in hetzelfde bestand staat, wist hem niet', () => {
    const b = beeld({ bestand: OUD, bron: `drop function if exists f(uuid);\n${definer('f')}` });
    expect(b.get('f(uuid)')?.definer).toBe(true);
  });

  it('een herdefinitie mét reden haalt een oude functie uit de voorraad zonder reden', () => {
    const uitslag = speelAf([
      { bestand: OUD, bron: definer('f') },
      { bestand: NIEUW, bron: definer('f', '-- definer: systeem\n') },
    ]);
    expect(beoordeel(uitslag, 0)).toMatchObject({ definer: 1, zonderReden: 0, ok: true });
  });

  it('stappenIn leest een drop in commentaar niet', () => {
    expect(stappenIn('-- drop function f(uuid);\n')).toEqual([]);
  });
});

describe('de ratel', () => {
  const uitslag = speelAf([{ bestand: OUD, bron: definer('a') + definer('b') }]);

  it('precies het plafond is groen', () => {
    expect(beoordeel(uitslag, 2)).toMatchObject({ ok: true, teveel: false, teruim: false });
  });

  it('erboven is rood', () => {
    expect(beoordeel(uitslag, 1)).toMatchObject({ ok: false, teveel: true });
  });

  it('eronder zonder dat de ratel meezakt is óók rood', () => {
    expect(beoordeel(uitslag, 3)).toMatchObject({ ok: false, teruim: true });
  });

  it('een overtreding is rood, ook als de ratel klopt', () => {
    const metFout = speelAf([{ bestand: OUD, bron: definer('a') + definer('b') }, { bestand: NIEUW, bron: definer('c') }]);
    expect(beoordeel(metFout, 3)).toMatchObject({ ok: false });
  });
});

describe('de echte map', () => {
  it('staat op de ratel en heeft geen nieuwe definer-functie zonder reden', () => {
    const uitslag = beoordeel(speelAf(migratiesUitDeMap()));
    expect(uitslag.overtredingen).toEqual([]);
    expect(uitslag.zonderReden).toBe(RATEL);
    expect(uitslag.ok).toBe(true);
  });
});

describe('redenBoven', () => {
  it('leest alleen het aaneengesloten commentaarblok erboven', () => {
    const bron = '-- definer: trigger\ncreate function f() returns trigger as $$ $$;';
    expect(redenBoven(bron, bron.indexOf('create'))).toBe('trigger');
    expect(redenBoven(`x;\n${bron.slice(bron.indexOf('create'))}`, 3)).toBeNull();
  });
});
