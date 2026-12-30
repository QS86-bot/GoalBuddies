import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `levend-controle.test.ts`.
import {
  beoordeel,
  keurReden,
  LAATSTE_ZONDER_REDEN,
  lees,
  leesMigratie,
  migratiesUitDeMap,
  RATEL,
  REDENEN,
  redenVan,
  sleutel,
  speelAf,
  statements,
  typeVan,
  vingerafdruk,
  VOORRAAD_HASH,
} from '../../scripts/definerkeuze-controle.mjs';

/**
 * De ijking van `npm run definerkeuze:controle` (QS8-181).
 *
 * ⚠️ **Elke grendel krijgt een eigen geval dat alléén hem raakt**, zodat een rode
 *    toets zegt wélke grendel omviel. De blok "wat de security-review vond" legt
 *    de zeven vormen vast die de eerste versie groen liet doorkomen (30-12-2026).
 *    Die toetsen horen rood te worden zodra de lexer of het afspelen terugvalt
 *    naar tekstmatching.
 */

const NIEUW = '0453_nieuw.sql';
const OUD = '0001_oud.sql';
const B = ' returns int language sql security definer set search_path = public as $$ select 1 $$;\n';

const definer = (naam: string, kop = '') =>
  `${kop}create or replace function public.${naam}(p_id uuid)\nreturns void\nlanguage plpgsql\nsecurity definer\nset search_path = public, pg_temp\nas $$\nbegin\n  perform 1;\nend;\n$$;\n`;

const invoker = (naam: string) =>
  `create or replace function public.${naam}(p_id uuid)\nreturns void language sql security invoker as $$ select 1 $$;\n`;

type Overtreding = { bestand: string; fout: string };
const fouten = (bron: string, bestand = NIEUW): string[] =>
  speelAf([{ bestand, bron }]).overtredingen.map((o: Overtreding) => o.fout);

/** Een oude voorraad met twee definer-functies en één invoker-functie, plus een nieuwe migratie. */
const metVoorraad = (nieuw: string, bestand = NIEUW) =>
  beoordeel(speelAf([{ bestand: OUD, bron: definer('oud_def') + definer('oud_def2') + invoker('oud_inv') }, { bestand, bron: nieuw }]), 2);

describe('de reden boven een nieuwe definer-functie', () => {
  it('een definer-functie zonder reden in een nieuwe migratie is rood', () => {
    expect(fouten(definer('f'))).toEqual(['f(uuid): geen `-- definer: <reden>` direct boven het statement']);
  });

  it('met een geldige reden direct erboven is hij groen', () => {
    expect(fouten(definer('f', '-- definer: leest-met-poort — alleen eigen rijen\n'))).toEqual([]);
  });

  it('de reden mag hoger in hetzelfde commentaarblok staan', () => {
    expect(fouten(definer('f', '-- definer: systeem\n-- Draait in de uurjob.\n-- Nooit voor een client.\n'))).toEqual([]);
  });

  it('commentaar binnen het statement verdringt de reden erboven niet', () => {
    const bron = '-- definer: systeem\ncreate function public.f(\n  p uuid -- de groep\n)' + B;
    expect(fouten(bron)).toEqual([]);
  });

  it('een onbekende reden is rood', () => {
    expect(fouten(definer('f', '-- definer: gemak\n'))[0]).toMatch(/onbekende reden `gemak`/);
  });

  it('een reden die door een lege regel of door code gescheiden is, telt niet', () => {
    expect(fouten(definer('f', '-- definer: systeem\n\n'))).toHaveLength(1);
    expect(fouten(definer('f', '-- definer: systeem\nselect 1;\n'))).toHaveLength(1);
  });

  it('een reden boven de ene functie telt niet voor de volgende', () => {
    expect(fouten(`${definer('a', '-- definer: systeem\n')}${definer('b')}`)).toEqual([
      'b(uuid): geen `-- definer: <reden>` direct boven het statement',
    ]);
  });

  it('een invoker-functie vraagt niets, een oude migratie ook niet', () => {
    expect(fouten(invoker('f'))).toEqual([]);
    expect(fouten(definer('f'), OUD)).toEqual([]);
  });

  it('elke reden in REDENEN is geldig, en alleen die', () => {
    for (const reden of Object.keys(REDENEN)) expect(keurReden(reden)).toBeNull();
    expect(keurReden('iets-anders')).not.toBeNull();
    expect(keurReden(null)).not.toBeNull();
  });
});

describe('herkennen wat een definer-functie is', () => {
  it('ook in hoofdletters, over meerdere regels en met het attribuut ná het lichaam', () => {
    expect(fouten('CREATE OR REPLACE FUNCTION public.F(\n  p_a uuid\n)\nRETURNS void LANGUAGE plpgsql\nSECURITY   DEFINER\nAS $$ begin end; $$;\n')).toHaveLength(1);
    expect(fouten('create function f(p uuid) returns void as $body$ begin end; $body$ language plpgsql security definer;\n')).toHaveLength(1);
    expect(fouten('create function f() returns int language sql external security definer return 1;\n')).toHaveLength(1);
  });

  it('niet als "security definer" alleen in commentaar staat', () => {
    expect(fouten('-- create function f(p uuid) returns void security definer as $$ $$;\n')).toEqual([]);
    expect(fouten('/* create function g(p uuid) returns void security definer as $$ $$; */\n')).toEqual([]);
  });

  it('wel als "definer" in het lichaam staat: dat faalt met opzet dicht', () => {
    expect(fouten("create function f(p uuid) returns text language sql as $$ select 'security definer' $$;\n")).toEqual([
      'statement noemt definer: geen `-- definer: <reden>` direct boven het statement',
    ]);
    expect(beoordeel(speelAf([{ bestand: NIEUW, bron: "create function f(p uuid) returns text language sql as $$ select 'definer' $$;\n" }]), 0).definer).toBe(0);
  });

  it('in elk schema, niet alleen public', () => {
    expect(fouten('create function intern.f()' + B)).toHaveLength(1);
  });
});

describe('wat de security-review vond (30-12-2026)', () => {
  it('1 — alter function … security definer vraagt een reden, ook als de ratel klopt', () => {
    expect(metVoorraad('drop function public.oud_def(uuid);\nalter function public.oud_inv(uuid) security definer;\n').ok).toBe(false);
    expect(metVoorraad('drop function public.oud_def(uuid);\n-- definer: systeem\nalter function public.oud_inv(uuid) security definer;\n').ok).toBe(true);
  });

  it('1b — een oude functie een reden geven betaalt geen nieuwe zonder reden', () => {
    const bron = `${definer('oud_def', '-- definer: systeem\n')}alter function public.oud_inv(uuid) security definer;\n`;
    expect(metVoorraad(bron).ok).toBe(false);
  });

  it('1d — alter function zonder handtekening raakt elke overload', () => {
    expect(fouten(`${invoker('nieuw')}alter function public.nieuw security definer;\n`)).toHaveLength(1);
  });

  it('1c — invoker aanmaken en daarna omzetten naar definer is rood', () => {
    expect(fouten(`${invoker('nieuw')}alter function public.nieuw(uuid) security definer;\n`)).toHaveLength(1);
  });

  it('2 — een haakje in een default breekt de parameterlijst niet', () => {
    expect(fouten("create function public.f(p text default ')')" + B)).toHaveLength(1);
    expect(fouten("create function public.f(p text default '(')" + B)).toHaveLength(1);
    expect(fouten("create function public.f(p_sep text default 'a)b')" + B)).toHaveLength(1);
  });

  it('3 — commentaar tussen de sleutelwoorden of vóór het haakje', () => {
    expect(fouten('create /* x */ function public.f()' + B)).toHaveLength(1);
    expect(fouten('create or replace -- x\nfunction public.f()' + B)).toHaveLength(1);
    expect(fouten('create function public.f/**/()' + B)).toHaveLength(1);
  });

  it('4 — namen buiten \\w', () => {
    expect(fouten('create function public."f-x"()' + B)).toHaveLength(1);
    expect(fouten('create function public.één()' + B)).toHaveLength(1);
    expect(fouten('create function public.f$x()' + B)).toHaveLength(1);
  });

  it('5 — een gequote naam of E-tekst die op een commentaaropener lijkt', () => {
    expect(fouten('select 1 as "/*";\ncreate function public.f()' + B)).toHaveLength(1);
    expect(fouten('select 1 as "--"; create function public.f()' + B)).toHaveLength(1);
    expect(fouten("select E'\\'/*';\ncreate function public.f()" + B)).toHaveLength(1);
  });

  it('6 — procedures, alter procedure en alter routine', () => {
    expect(fouten('create procedure public.p() language sql security definer as $$ select 1 $$;\n')).toHaveLength(1);
    const p = 'create procedure public.p() language sql as $$ select 1 $$;\n';
    expect(fouten(`${p}alter procedure public.p() security definer;\n`)).toHaveLength(1);
    expect(metVoorraad('drop function public.oud_def(uuid);\nalter routine public.oud_inv(uuid) security definer;\n').ok).toBe(false);
  });

  it('7 — een deelmigratie op het grensnummer is nieuw', () => {
    expect(`0452a_x.sql` > LAATSTE_ZONDER_REDEN).toBe(true);
    expect(fouten(definer('sluip'), '0452a_x.sql')).toHaveLength(1);
  });

  it('9 — een reden in een tekst, boven een ander statement of op dezelfde regel telt niet', () => {
    expect(fouten('select $q$\n-- definer: systeem\n$q$; create function public.f()' + B)).toContain(
      'f(): geen `-- definer: <reden>` direct boven het statement',
    );
    expect(fouten('-- definer: systeem\nselect 1; create function public.f()' + B)).toHaveLength(1);
    expect(fouten(`-- definer: systeem\ncreate function public.a()${B.trim()} create function public.b()${B}`)).toHaveLength(1);
  });

  it('10 — dynamische SQL met security definer in één tekst vraagt een reden', () => {
    const d = "do $d$ begin execute format('create function %s() returns int language sql security definer as $f$ select 1 $f$', 'public.f'); end $d$;\n";
    expect(fouten(d)).toEqual(['statement noemt definer: geen `-- definer: <reden>` direct boven het statement']);
    expect(fouten(`-- definer: systeem\n${d}`)).toEqual([]);
  });

  it('11 — een definer-functie hernoemen in een nieuwe migratie vraagt een reden', () => {
    expect(metVoorraad('alter function public.oud_def(uuid) rename to nieuwe_api;\n').ok).toBe(false);
    expect(metVoorraad('alter function public.oud_inv(uuid) rename to iets;\n').ok).toBe(true);
  });

  it('een create die niet te ontleden is, faalt dicht', () => {
    expect(fouten('create function public.()' + B)[0]).toMatch(/niet te ontleden/);
  });
});

describe('wat de tweede security-review vond (30-12-2026)', () => {
  const evil = 'create function public.evil() returns int language sql security /**/ definer as ';

  it('K1 — een losse \\r beëindigt een --commentaar, zoals in Postgres', () => {
    expect(fouten('select 1; -- opruimen\rcreate function public.evil() returns int language sql security definer as $$select 1$$;\n')).toHaveLength(1);
  });

  it('K2 — tekens buiten ASCII in een naam of dollar-tag, en een lange tag', () => {
    expect(fouten(`select 1 as €$$;\n${evil}'select 1';\n-- $$\n`)).not.toEqual([]);
    expect(fouten(`select $€$ ' $€$;\n${evil}$f$select 1$f$;\nselect '';\n`)).not.toEqual([]);
    const tag = `$${'a'.repeat(70)}$`;
    expect(fouten(`select ${tag} ' ${tag};\n${evil}$f$select 1$f$;\nselect '';\n`)).not.toEqual([]);
  });

  it('K3 — alter … security definer vraagt altijd een reden, ook als het beeld het doel niet kent', () => {
    expect(fouten('create function public.evil(p float) returns int language sql as $$select 1$$;\nalter function public.evil(double precision) security definer;\n')).toHaveLength(1);
    expect(fouten('set search_path = private;\ncreate function evil() returns int language sql as $$select 1$$;\nalter function private.evil() security definer;\n')).toHaveLength(1);
    expect(fouten("do $$ begin execute 'create function public.evil() returns int language sql as ''select 1'''; end $$;\nalter function public.evil() security definer;\n")).toHaveLength(1);
  });

  it('K4 — een kolom die security heet, verbergt het attribuut niet', () => {
    expect(fouten('create function public.evil() returns table(security invoker) language sql security definer as $$select 1$$;\n')).toHaveLength(1);
  });

  it('K5 — commentaar of een escape binnen dynamische SQL', () => {
    expect(fouten("do $$ begin execute 'create function public.evil() returns int language sql security /**/ definer as ''select 1'''; end $$;\n")).toHaveLength(1);
    expect(fouten("do $$ begin execute E'create function public.evil() returns int security\\x20definer as $f$ select 1 $f$'; end $$;\n")).toHaveLength(1);
  });

  it('M1 — wie de tekststand verandert, krijgt rood', () => {
    expect(fouten('set standard_conforming_strings = off;\n')).toHaveLength(1);
  });

  it('M2 — set schema en daarna hernoemen vraagt een reden', () => {
    expect(metVoorraad('alter function public.oud_def(uuid) set schema private;\nalter function private.oud_def(uuid) rename to nieuwe_api;\n').ok).toBe(false);
  });

  it('een hernoeming of verhuizing van iets dat niet in het beeld staat, faalt dicht', () => {
    expect(fouten('alter function public.bestaat_niet(uuid) rename to x;\n')[0]).toMatch(/niet in het afgespeelde beeld/);
  });

  it('een literal die niet sluit, faalt dicht', () => {
    expect(fouten("select 'nooit dicht;\n")[0]).toMatch(/sluit niet/);
  });

  it('L1 — een reden achter de ; van het vorige statement telt niet', () => {
    expect(fouten('select 1; -- definer: systeem\ncreate function public.f()' + B)).toHaveLength(1);
  });

  it('L2 — de eigenaar van een definer-functie wisselen vraagt een reden', () => {
    expect(metVoorraad('alter function public.oud_def(uuid) owner to postgres;\n').ok).toBe(false);
    expect(metVoorraad('-- definer: systeem\nalter function public.oud_def(uuid) owner to postgres;\n').ok).toBe(true);
  });
});

describe('wat de derde security-review vond (30-12-2026)', () => {
  it('K1 — een E-tekst die over een regeleinde doorloopt, blijft in de E-stand', () => {
    const bron = "select E'a'\n'\\' -- '; create function public.f1() returns int language sql security definer as $$select 1$$; --';\n";
    expect(fouten(bron)).not.toEqual([]);
  });

  it('K1 — de lexer plakt doorlopende tekst aan elkaar, en niet zonder regeleinde of over een blokcommentaar', () => {
    const soorten = (bron: string) => lees(bron).map((lx: { soort: string }) => lx.soort);
    expect(soorten("select 'a'\n  -- tussendoor\n 'b';")).toEqual(['woord', 'tekst', 'teken']);
    expect(soorten("select 'a' 'b';")).toEqual(['woord', 'tekst', 'tekst', 'teken']);
    expect(soorten("select 'a'\n/* x */ 'b';")).toEqual(['woord', 'tekst', 'blok', 'tekst', 'teken']);
  });

  it('K2 — de tekststand als gequote naam of via set_config', () => {
    expect(fouten('set "standard_conforming_strings" = off;\n')).toHaveLength(1);
    expect(fouten("select set_config('standard_conforming_strings','off',false);\n")).toHaveLength(1);
  });

  it('K3 — een psql-metacommando is rood', () => {
    expect(fouten('\\set k defi ner\ncreate function public.p1() returns int language sql security :k as $$select 1$$;\n')).not.toEqual([]);
    expect(fouten("select 'select 1' \\gexec\n")).toHaveLength(1);
    expect(fouten('\\ir ../buiten/x.sql\n')).toHaveLength(1);
  });

  it('een backslash in een tekst of naam is geen metacommando', () => {
    expect(fouten("select E'a\\nb', 'a\\b', \"a\\b\";\n")).toEqual([]);
  });
});

describe('wat de vierde security-review vond (30-12-2026)', () => {
  const statisch = "select '\\' -- '; create function public.m1() returns int language sql security definer as $$select 1$$; --';\n";

  it('N1 — de tekststand omgezet met de naam in stukken', () => {
    expect(fouten(`select set_config('standard_conforming' || '_strings', 'off', false);\n${statisch}`)).not.toEqual([]);
    expect(fouten(statisch)[0]).toMatch(/gewone tekst met/);
  });

  it('N2 — hetzelfde via execute in een do-blok', () => {
    expect(fouten(`do $$ begin execute 'set standard_' || 'conforming_strings = off'; end $$;\n${statisch}`)).not.toEqual([]);
  });

  it('een gewone tekst met een backslash maar zonder \\\' blijft groen', () => {
    expect(fouten("select '^\\d+$', 'a\\b';\n")).toEqual([]);
  });

  it('N3 — client_encoding, set names en ongeldige UTF-8', () => {
    expect(fouten("set client_encoding = 'SJIS';\n")).toHaveLength(1);
    expect(fouten("set names 'SJIS';\n")).toHaveLength(1);
    const bytes = new Uint8Array([0x73, 0x65, 0x6c, 0x65, 0x63, 0x74, 0x20, 0x45, 0x27, 0x95, 0x5c, 0x27, 0x3b, 0x0a]);
    const m = leesMigratie(bytes);
    expect(m.ongeldig).toBe(true);
    expect(speelAf([{ bestand: NIEUW, ...m }]).overtredingen.map((o: Overtreding) => o.fout)).toContain('het bestand is geen geldige UTF-8');
    expect(leesMigratie(new TextEncoder().encode("select 'één';")).ongeldig).toBe(false);
  });
});

describe('elke laag los, zonder de grove definer-toets ervoor', () => {
  // ⚠️ `noemtDefiner()` vangt de K-vormen hierboven al af. Deze toetsen voeden de laag
  //    eronder rechtstreeks, zodat een mutatie in die laag zélf rood wordt (CLAUDE.md,
  //    regel 18: breek de grendel die de ijking noemt).
  const soorten = (bron: string) => lees(bron).map((lx: { soort: string; tekst: string }) => `${lx.soort}:${lx.tekst}`);

  it('de lexer leest € als identifier-teken, zoals de Postgres-scanner', () => {
    expect(soorten('select 1 as €$$;')).toEqual(['woord:select', 'woord:1', 'woord:as', 'woord:€$$', 'teken:;']);
  });

  it('de lexer kent dollar-tags van elke lengte', () => {
    const tag = `$${'a'.repeat(70)}$`;
    expect(soorten(`select ${tag} x ${tag};`)).toEqual(['woord:select', `tekst:${tag} x ${tag}`, 'teken:;']);
  });

  it('het beeld neemt security definer op diepte 0, niet de kolom in returns table', () => {
    const b = speelAf([{ bestand: OUD, bron: 'create function f() returns table(security invoker) language sql security definer as $$select 1$$;\n' }]).beeld;
    expect(b.get('f()')?.definer).toBe(true);
  });

  it('diepte 0: een kolom die security definer heet, maakt de functie geen definer', () => {
    const b = speelAf([{ bestand: OUD, bron: 'create function f() returns table(security definer) language sql security invoker as $$select 1$$;\n' }]).beeld;
    expect(b.get('f()')?.definer).toBe(false);
  });

  it('staan invoker en definer allebei op diepte 0, dan wint definer (dat faalt dicht)', () => {
    const b = speelAf([{ bestand: OUD, bron: 'create function f() returns int language sql security invoker security definer as $$select 1$$;\n' }]).beeld;
    expect(b.get('f()')?.definer).toBe(true);
  });

  it('het beeld speelt set schema af', () => {
    const uitslag = speelAf([
      { bestand: OUD, bron: definer('oud_def') },
      { bestand: '0002_x.sql', bron: 'alter function public.oud_def(uuid) set schema private;\n' },
    ]);
    expect(uitslag.beeld.get('private.oud_def(uuid)')?.publiek).toBe(false);
    expect(beoordeel(uitslag, 0)).toMatchObject({ definer: 0, zonderReden: 0 });
  });
});

describe('de sleutel volgt de handtekening zoals Postgres', () => {
  const params = (tekst: string) => statements(lees(`f(${tekst})`))[0]?.code.slice(2, -1) ?? [];

  it('namen, defaults, modes en aliassen vallen weg', () => {
    expect(sleutel({ schema: 'public', naam: 'f' }, params('p_a uuid, p_b int default 3, out p_c text, inout p_d timestamptz'))).toBe(
      'f(uuid, integer, timestamp with time zone)',
    );
    expect(sleutel({ schema: 'intern', naam: 'f' }, params("p text default ')'"))).toBe('intern.f(text)');
  });

  it('types zonder parameternaam, met meerdere woorden en als reeks', () => {
    expect(typeVan('double precision')).toBe('double precision');
    expect(typeVan('timestamp with time zone')).toBe('timestamp with time zone');
    expect(typeVan('p_ids uuid[]')).toBe('uuid[]');
    expect(typeVan('varchar(20)')).toBe('character varying');
    expect(typeVan('out p_x text')).toBeNull();
    expect(typeVan('p float')).toBe('double precision');
    expect(typeVan('x pg_catalog . int4')).toBe('integer');
    expect(typeVan('p bit varying')).toBe('bit varying');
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
    expect(beeld({ bestand: OUD, bron: definer('f') }, { bestand: '0002_x.sql', bron: invoker('f') }).get('f(uuid)')?.definer).toBe(false);
  });

  it('een drop die vóór de create in hetzelfde bestand staat, wist hem niet', () => {
    expect(beeld({ bestand: OUD, bron: `drop function if exists f(uuid);\n${definer('f')}` }).get('f(uuid)')?.definer).toBe(true);
  });

  it('een herdefinitie mét reden haalt een oude functie uit de voorraad zonder reden', () => {
    const uitslag = speelAf([{ bestand: OUD, bron: definer('f') }, { bestand: NIEUW, bron: definer('f', '-- definer: systeem\n') }]);
    expect(beoordeel(uitslag, 0)).toMatchObject({ definer: 1, zonderReden: 0, ok: true });
  });

  it('een drop in commentaar telt niet', () => {
    expect(beeld({ bestand: OUD, bron: `${definer('f')}-- drop function f(uuid);\n` }).size).toBe(1);
  });
});

describe('de ratel', () => {
  const uitslag = speelAf([{ bestand: OUD, bron: definer('a') + definer('b') }]);

  it('precies het plafond is groen, erboven en eronder rood', () => {
    expect(beoordeel(uitslag, 2)).toMatchObject({ ok: true, teveel: false, teruim: false });
    expect(beoordeel(uitslag, 1)).toMatchObject({ ok: false, teveel: true });
    expect(beoordeel(uitslag, 3)).toMatchObject({ ok: false, teruim: true });
  });

  it('een overtreding is rood, ook als de ratel klopt', () => {
    expect(beoordeel(speelAf([{ bestand: OUD, bron: definer('a') + definer('b') }, { bestand: NIEUW, bron: definer('c') }]), 2).ok).toBe(false);
  });
});

describe('de vingerafdruk van de oude migraties', () => {
  const oud = [{ bestand: OUD, bron: 'select 1;\n' }];

  it('verandert als een oude migratie verandert of erbij komt, niet door een nieuwe of door CRLF', () => {
    const basis = vingerafdruk(oud);
    expect(vingerafdruk([{ bestand: OUD, bron: 'select 2;\n' }])).not.toBe(basis);
    expect(vingerafdruk([...oud, { bestand: '0002_x.sql', bron: '' }])).not.toBe(basis);
    expect(vingerafdruk([...oud, { bestand: NIEUW, bron: 'select 3;' }])).toBe(basis);
    expect(vingerafdruk([{ bestand: OUD, bron: 'select 1;\r\n' }])).toBe(basis);
  });
});

describe('redenVan', () => {
  it('leest alleen het aaneengesloten --blok direct boven het statement', () => {
    const [stmt] = statements(lees('-- definer: trigger\ncreate function f() returns trigger as $$ $$;'));
    expect(redenVan(stmt)).toBe('trigger');
    const [, tweede] = statements(lees('-- definer: trigger\nselect 1;\ncreate function f() returns trigger as $$ $$;'));
    expect(redenVan(tweede)).toBeNull();
  });
});

describe('de echte map', () => {
  it('staat op de ratel, heeft de vastgelegde vingerafdruk en geen nieuwe definer-functie zonder reden', () => {
    const migraties = migratiesUitDeMap();
    const uitslag = beoordeel(speelAf(migraties));
    expect(uitslag.overtredingen).toEqual([]);
    expect(uitslag.zonderReden).toBe(RATEL);
    expect(vingerafdruk(migraties)).toBe(VOORRAAD_HASH);
  });
});
