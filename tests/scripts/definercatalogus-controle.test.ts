import { describe, expect, it } from 'vitest';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `definerkeuze-controle.test.ts`.
import {
  beoordeelOpbouw,
  definersVan,
  FK_ACTIES,
  fkMeldingen,
  kort,
  ontleed,
  sleutelUitCatalogus,
  tekstbeeld,
  vergelijk,
  VIEWS_ALS_EIGENAAR,
  VRAAG,
} from '../../scripts/definercatalogus-controle.mjs';
import { speelAf } from '../../scripts/definerkeuze-controle.mjs';

/**
 * De ijking van `npm run definercatalogus:controle` (QS8-1096).
 *
 * ⚠️ **Elke grendel krijgt een eigen geval dat alléén hem raakt**: de definer die de
 *    tekst niet ziet, de definer die de database niet heeft, het aggregaat, de
 *    extensie, de view buiten het register en de registerrij zonder view. Daarnaast
 *    de vormen die groen moeten blijven, want een controle die alles meldt, leer je
 *    negeren.
 *
 * ⚠️⚠️ **De naad is de sleutel.** De catalogus schrijft een handtekening met
 *    `format_type()`, de tekst met `sleutel()` uit `definerkeuze`. Lopen die twee
 *    spellingen uiteen, dan is elke definer in de ene lijst "weg" uit de andere: rood
 *    zonder reden, of, erger, een register om de ruis te dempen. Het blok hieronder
 *    legt beide spellingen voor dezelfde handtekeningen naast elkaar.
 */

const registerviews = Object.entries(VIEWS_ALS_EIGENAAR).map(([naam, rij]) => ({ naam, definitie: rij.definitie }));
type FkRij = { sleutel: string; doel: string };
type OuderRij = { doel: string; verwijdert: boolean; wijzigt: boolean };
type FkGroep = { clientVerwijdert: boolean; clientWijzigt: boolean; f1: string; f2: string; sleutels: readonly string[] };
const fkGroepen = Object.entries(FK_ACTIES as Record<string, FkGroep>);
const registerfks: FkRij[] = fkGroepen.flatMap(([doel, rij]) => rij.sleutels.map((sleutel) => ({ sleutel, doel })));
const registerouders: OuderRij[] = fkGroepen.map(([doel, rij]) => ({ doel, verwijdert: rij.clientVerwijdert, wijzigt: rij.clientWijzigt }));
const groen: {
  definer: string[];
  aggregaat: string[];
  extensie: string[];
  view: { naam: string; definitie: string }[];
  rule: string[];
  schaduwtype: string[];
  overerving: string[];
  eigenaar: string[];
  fk_actie: FkRij[];
  fk_ouder: OuderRij[];
} = {
  definer: [],
  aggregaat: [],
  extensie: [],
  view: registerviews,
  rule: [],
  schaduwtype: [],
  overerving: [],
  eigenaar: [],
  fk_actie: registerfks,
  fk_ouder: registerouders,
};
const leeg = { tekst: [], steiger: [] };

/** De definer-sleutels die `definerkeuze` uit één stuk SQL haalt. */
function uitTekst(sql: string): string[] {
  return definersVan(speelAf([{ bestand: '0001_x.sql', bron: sql }], '\uffff').beeld);
}

describe('de sleutel uit de catalogus is de sleutel uit de tekst', () => {
  const gevallen: [string, string][] = [
    ['create function f() returns int language sql security definer as $$select 1$$;', 'public\tf\t'],
    ['create function public.f(p uuid, q text) returns int language sql security definer as $$select 1$$;', 'public\tf\tuuid, text'],
    [
      'create function f(p timestamptz, q int, r varchar(10), s bool) returns int language sql security definer as $$select 1$$;',
      'public\tf\ttimestamp with time zone, integer, character varying, boolean',
    ],
    ['create function f(p uuid[], q public.soort) returns int language sql security definer as $$select 1$$;', 'public\tf\tuuid[], public.soort'],
    ['create function f(p int8, out q int) returns int language sql security definer as $$select 1$$;', 'public\tf\tbigint'],
    ['create function f(p double precision) returns int language sql security definer as $$select 1$$;', 'public\tf\tdouble precision'],
    ['create function private.f(p uuid) returns int language sql security definer as $$select 1$$;', 'private\tf\tuuid'],
  ];
  for (const [sql, catalogus] of gevallen) {
    it(`gelijk voor ${catalogus.replace(/\t/g, ' ')}`, () => {
      const [schema = '', naam = '', typen = ''] = catalogus.split('\t');
      expect(uitTekst(sql)).toEqual([sleutelUitCatalogus(schema, naam, typen === '' ? [] : typen.split(', '))]);
    });
  }
});

describe('wat rood moet worden', () => {
  it('een definer in de database die de tekst niet ziet (dynamische SQL, escape)', () => {
    const uit = vergelijk({ ...groen, definer: ['ijk()'] }, leeg);
    expect(uit).toEqual([expect.stringContaining('`ijk()` is SECURITY DEFINER in de database, maar de tekst')]);
  });

  it('een definer in de tekst die de database niet heeft (de lexer leest anders)', () => {
    const uit = vergelijk(groen, { tekst: ['ijk()'], steiger: [] });
    expect(uit).toEqual([expect.stringContaining('`ijk()` is definer in het tekstbeeld, maar niet in de database')]);
  });

  it('een definer met dezelfde naam maar een andere handtekening', () => {
    const uit = vergelijk({ ...groen, definer: ['f(uuid)'] }, { tekst: ['f(text)'], steiger: [] });
    expect(uit).toHaveLength(2);
  });

  it('een aggregaat op een definer-functie', () => {
    const uit = vergelijk({ ...groen, aggregaat: ['public.a(integer) gebruikt public.s(integer,integer)'] }, leeg);
    expect(uit).toEqual([expect.stringMatching(/^aggregaat public\.a\(integer\)/)]);
  });

  it('een object van een extensie in public', () => {
    const uit = vergelijk({ ...groen, extensie: ['citext: type public.citext'] }, leeg);
    expect(uit).toEqual(['extensie in public — citext: type public.citext']);
  });

  it('een view die als eigenaar leest en niet in het register staat', () => {
    const uit = vergelijk({ ...groen, view: [...groen.view, { naam: 'public.ijk_v', definitie: 'x' }] }, leeg);
    expect(uit).toEqual([expect.stringContaining('view `public.ijk_v` leest als zijn eigenaar')]);
  });

  it('een registerrij waarvan de view niet (meer) als eigenaar leest', () => {
    const uit = vergelijk({ ...groen, view: [] }, leeg);
    expect(uit).toHaveLength(Object.keys(VIEWS_ALS_EIGENAAR).length);
    expect(uit[0]).toContain('haal de rij weg');
  });

  it('een view uit het register waarvan de definitie veranderde (M2)', () => {
    const [eerste, ...rest] = registerviews;
    const uit = vergelijk({ ...groen, view: [{ naam: eerste?.naam ?? '', definitie: 'anders' }, ...rest] }, leeg);
    expect(uit).toEqual([expect.stringContaining('zijn definitie is veranderd')]);
  });

  it('een nieuwe definer die met zijn sleutel samenvalt met een bestaande (K1, K2)', () => {
    const uit = vergelijk({ ...groen, definer: ['is_group_member(uuid)', 'is_group_member(uuid)'] }, { tekst: ['is_group_member(uuid)'], steiger: [] });
    expect(uit).toEqual([expect.stringContaining('`is_group_member(uuid)` staat meer dan eens')]);
  });

  it('een rule op een tabel (K4)', () => {
    const uit = vergelijk({ ...groen, rule: ['lees op public.lokaas'] }, leeg);
    expect(uit).toEqual([expect.stringMatching(/^rule lees op public\.lokaas/)]);
  });

  it('een type in een eigen schema met de naam van een ingebouwd type (K2)', () => {
    const uit = vergelijk({ ...groen, schaduwtype: ['public.uuid'] }, leeg);
    expect(uit).toEqual([expect.stringMatching(/^type public\.uuid heeft de naam/)]);
  });

  it('een tab of regeleinde in een naam vervalst geen sleutel en geen rij (K1)', () => {
    const json = JSON.stringify([
      ['definer', 'public', 'shares_group_with_user\tuuid', []],
      ['definer', 'public', 'x\ndefiner\tpublic\tis_group_member', ['uuid']],
    ]);
    const uit = ontleed(json);
    expect(uit.definer).toEqual(['shares_group_with_user\tuuid()', 'x\ndefiner\tpublic\tis_group_member(uuid)']);
    expect(vergelijk({ ...groen, definer: uit.definer }, { tekst: ['shares_group_with_user(uuid)', 'is_group_member(uuid)'], steiger: [] })).toHaveLength(4);
  });

  it('een tabel die erft of een partitie is (R4)', () => {
    const uit = vergelijk({ ...groen, overerving: ['points_ledger erft van proef_alles'] }, leeg);
    expect(uit).toEqual([expect.stringMatching(/^overerving points_ledger erft van proef_alles/)]);
  });

  it('een object met een andere eigenaar dan postgres (F3)', () => {
    const uit = vergelijk({ ...groen, eigenaar: ['relatie geheim is van authenticated'] }, leeg);
    expect(uit).toEqual([expect.stringMatching(/^eigenaar: relatie geheim is van authenticated/)]);
  });

  it('een opbouw met exitcode 0 maar zonder slotregel', () => {
    expect(beoordeelOpbouw({ code: 0, uitvoer: '→ steiger\n' }).stand).toBe('rood');
  });

  it('een opbouw die omviel', () => {
    expect(beoordeelOpbouw({ code: 3, uitvoer: '✓ 12 migraties afgespeeld op een lege database' }).stand).toBe('rood');
  });

  it('een onbekende soort in de uitvoer: dan is de vraag veranderd zonder de lezer', () => {
    expect(() => ontleed('[["trigger","x"]]')).toThrow(/onbekende soort/);
  });
});

describe('wat groen moet blijven', () => {
  it('de catalogus is precies de tekst plus de steiger, ook in een andere volgorde', () => {
    const uit = vergelijk({ ...groen, definer: ['b()', 'shim()', 'a(uuid)'] }, { tekst: ['a(uuid)', 'b()'], steiger: ['shim()'] });
    expect(uit).toEqual([]);
  });

  it('een opbouw met slotregel en exitcode 0', () => {
    expect(beoordeelOpbouw({ code: 0, uitvoer: 'NOTICE: x\n✓ 455 migraties afgespeeld op een lege database (Postgres 16)\n' })).toEqual({
      stand: 'groen',
      aantal: 455,
    });
  });

  it('de uitvoer van de vraag, één rij per soort', () => {
    const uit = ontleed(
      JSON.stringify([
        ['definer', 'public', 'f', ['uuid', 'public.soort[]']],
        ['definer', 'extensions', 'g', []],
        ['view', 'public.v', 'abc'],
      ]),
    );
    expect(uit).toEqual({
      definer: ['f(uuid, soort[])', 'extensions.g()'],
      aggregaat: [],
      extensie: [],
      view: [{ naam: 'public.v', definitie: 'abc' }],
      rule: [],
      schaduwtype: [],
      overerving: [],
      eigenaar: [],
      fk_actie: [],
      fk_ouder: [],
    });
  });
});

describe('de vraag en het beeld', () => {
  it('vraagt elk van de acht soorten, op oid en zonder uitzondering voor extensieleden', () => {
    for (const soort of ['definer', 'aggregaat', 'extensie', 'view', 'rule', 'schaduwtype', 'overerving', 'eigenaar', 'fk_actie', 'fk_ouder'])
      expect(VRAAG).toContain(`'${soort}'`);
    // ⚠️ R1 en R2: de rule op zijn eigen oid, en `_RETURN` alleen in de vorm van een view.
    expect(VRAAG).toContain('r.oid >= 16384');
    expect(VRAAG).toContain("r.ev_type = '1'");
    expect(VRAAG).toContain('security_invoker=true');
    // ⚠️ K3: op oid, niet op schemanaam, en zonder uitzondering voor extensieleden.
    expect(VRAAG).toContain('c.oid >= 16384');
    expect(VRAAG).not.toContain("'information_schema'");
    expect(VRAAG).toContain('json_build_array');
  });

  it('haalt de steiger uit het steigerbestand, en die heeft definers', () => {
    const { tekst, steiger } = tekstbeeld();
    expect(steiger.length).toBeGreaterThan(0);
    expect(steiger.every((k: string) => k.startsWith('shim_'))).toBe(true);
    // ⚠️ Een lege tekst is een groene vergelijking tegen een lege catalogus.
    expect(tekst.length).toBeGreaterThan(400);
  });
});

/**
 * De foreign keys met een actie (QS8-1101, security-review F1 en F2 van QS8-1096).
 *
 * ⚠️ **Eén geval per grendel**, en elk geval raakt alleen die grendel: een nieuwe sleutel,
 *    een sleutel die weg is, een sleutel in de verkeerde groep, dubbel in de catalogus,
 *    dubbel in het register, een lege reden, een lege groep, en de twee aannames over de
 *    ouder. Daarnaast wat groen moet blijven.
 */
describe('de foreign keys met een actie', () => {
  const ouder = (doel: string, verwijdert = false, wijzigt = false): OuderRij => ({ doel, verwijdert, wijzigt });
  const register = {
    goals: { clientVerwijdert: false, clientWijzigt: false, f1: 'r', f2: 'r', sleutels: ['a(goal_id) → goals(id) on delete cascade on update no action'] },
  };
  const fk = { sleutel: 'a(goal_id) → goals(id) on delete cascade on update no action', doel: 'goals' };

  it('is groen op het register zelf: catalogus gelijk aan het register', () => {
    expect(vergelijk(groen, leeg)).toEqual([]);
    expect(fkMeldingen([fk], [ouder('goals')], register)).toEqual([]);
  });

  it('heeft 151 sleutels in de nulmeting, elk met een reden voor F1 en F2', () => {
    // ⚠️ De nulmeting van 31-12-2026 (map t/m 0455, productie t/m 0452 gelijk). Verandert dit getal,
    //    dan is er een foreign key met een actie bij of af: dat is een regel in de diff, met reden.
    expect(registerfks).toHaveLength(151);
    for (const [, rij] of fkGroepen) {
      expect(rij.f1.length).toBeGreaterThan(40);
      expect(rij.f2.length).toBeGreaterThan(40);
    }
  });

  it('wordt rood op een nieuwe foreign key met een actie', () => {
    const nieuw = { sleutel: 'b(goal_id) → goals(id) on delete cascade on update no action', doel: 'goals' };
    // ⚠️ Op de tekst van de melding en niet alleen op de sleutel: zonder deze grendel viel de sleutel
    //    in de tak "verkeerde groep" (onder `undefined`), en dan was deze toets groen op de verkeerde melding.
    expect(fkMeldingen([fk, nieuw], [ouder('goals')], register)).toEqual([
      expect.stringMatching(/^foreign key `b\(goal_id\) → goals\(id\) on delete cascade on update no action` schrijft buiten RLS en staat niet in FK_ACTIES/),
    ]);
  });

  it('komt door vergelijk() heen, naast de andere soorten', () => {
    const nieuw = { sleutel: 'b(goal_id) → goals(id) on delete cascade on update no action', doel: 'goals' };
    expect(vergelijk({ ...groen, fk_actie: [...registerfks, nieuw] }, leeg)).toEqual([expect.stringContaining('staat niet in FK_ACTIES')]);
  });

  it('wordt rood als een sleutel uit het register niet meer in de catalogus staat (actie veranderd of weg)', () => {
    expect(fkMeldingen([], [], register)).toEqual([expect.stringContaining('bestaat niet (meer) met deze actie')]);
  });

  it('wordt rood op een andere actie: de nieuwe vorm is onbekend en de oude weg', () => {
    const anders = { sleutel: 'a(goal_id) → goals(id) on delete set null on update no action', doel: 'goals' };
    const uit = fkMeldingen([anders], [ouder('goals')], register);
    expect(uit).toHaveLength(2);
    expect(uit).toEqual(expect.arrayContaining([expect.stringContaining('staat niet in FK_ACTIES'), expect.stringContaining('bestaat niet (meer)')]));
  });

  it('wordt rood op een sleutel in de verkeerde groep', () => {
    const fout = { profiles: { ...register.goals } };
    expect(fkMeldingen([fk], [ouder('goals')], fout)).toEqual([expect.stringContaining('staat in FK_ACTIES onder `profiles`, maar zijn ouder is `goals`')]);
  });

  it('wordt rood op dezelfde foreign key twee keer in de catalogus', () => {
    expect(fkMeldingen([fk, fk], [ouder('goals')], register)).toEqual([expect.stringContaining('staat meer dan eens in de catalogus')]);
  });

  it('wordt rood op dezelfde sleutel twee keer in het register', () => {
    const twee = { ...register, profiles: { ...register.goals } };
    expect(fkMeldingen([fk], [ouder('goals')], twee)).toEqual(
      expect.arrayContaining([expect.stringContaining('FK_ACTIES noemt `a(goal_id) → goals(id) on delete cascade on update no action` meer dan eens')]),
    );
  });

  it('wordt rood op een groep zonder reden voor F1 of F2', () => {
    expect(fkMeldingen([fk], [ouder('goals')], { goals: { ...register.goals, f2: ' ' } })).toEqual([expect.stringContaining('geen reden voor F1 of F2')]);
  });

  it('wordt rood op een groep zonder sleutels', () => {
    expect(fkMeldingen([fk], [ouder('goals')], { ...register, leeg: { ...register.goals, sleutels: [] } })).toEqual([
      expect.stringContaining('`leeg` heeft geen sleutels'),
    ]);
  });

  it('wordt rood als een client de ouder kan verwijderen terwijl het register zegt van niet (F1)', () => {
    expect(fkMeldingen([fk], [ouder('goals', true)], register)).toEqual([expect.stringContaining('de catalogus zegt wel — de reden voor F1')]);
  });

  it('wordt rood als het register zegt dat een client de ouder verwijdert en dat niet meer kan', () => {
    expect(fkMeldingen([fk], [ouder('goals')], { goals: { ...register.goals, clientVerwijdert: true } })).toEqual([expect.stringContaining('de catalogus zegt niet')]);
  });

  it('wordt rood als een client de doelkolom van een on update-actie kan wijzigen (F1)', () => {
    expect(fkMeldingen([fk], [ouder('goals', false, true)], register)).toEqual([expect.stringContaining('`on update`-actie kan wijzigen')]);
  });

  it('laat de spelling van public weg, en alleen die', () => {
    expect(kort('public.a(x) → public.b(id) on delete cascade on update no action')).toBe('a(x) → b(id) on delete cascade on update no action');
    expect(kort('public.a(x) → auth.users(id) on delete cascade on update no action')).toBe('a(x) → auth.users(id) on delete cascade on update no action');
    expect(kort('auth.users')).toBe('auth.users');
    expect(kort('public."public.x"')).toBe('"public.x"');
  });

  it('leest fk_actie en fk_ouder uit de uitvoer, en een true is alleen true', () => {
    const uit = ontleed(
      JSON.stringify([
        ['fk_actie', 'public.a(x) → public.goals(id) on delete cascade on update no action', 'public.goals'],
        ['fk_ouder', 'public.goals', true, 'true'],
      ]),
    );
    expect(uit.fk_actie).toEqual([{ sleutel: 'a(x) → goals(id) on delete cascade on update no action', doel: 'goals' }]);
    expect(uit.fk_ouder).toEqual([{ doel: 'goals', verwijdert: true, wijzigt: false }]);
  });

  it('elke sleutel in het register staat in de groep van zijn eigen doel', () => {
    for (const [doel, rij] of fkGroepen) for (const k of rij.sleutels) expect(k.split(' → ')[1]?.startsWith(`${doel}(`)).toBe(true);
  });

  it('vraagt alleen de schrijvende acties, en de kolommen van set null erbij', () => {
    expect(VRAAG).toContain("confdeltype in ('c', 'n', 'd')");
    expect(VRAAG).toContain("confupdtype in ('c', 'n', 'd')");
    expect(VRAAG).toContain('confdelsetcols');
    expect(VRAAG).toContain('quote_ident(a.attname)');
  });
});
