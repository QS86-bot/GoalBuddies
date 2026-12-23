import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

// ⚠️ Een `.mjs` zonder eigen typings — zelfde patroon als `levend-controle.test.ts`.
import {
  SCHRIJFVRAAG,
  VRAAG,
  argumentNa,
  bronbestanden,
  GEEN_SCHRIJFPAD,
  NIET_TE_LEZEN,
  bronnaam,
  beoordeel,
  beoordeelSchrijven,
  kolomNaam,
  losSpreadOp,
  meldingen,
  tabelbredeMeldingen,
  objectSleutels,
  ontleedRechten,
  ontleedSchrijfrechten,
  ontleedSchrijvers,
  geenClientSchrijver,
  SCHRIJVERVRAAG,
  rechtenVoor,
  schrijfacties,
  schrijfIn,
  selectiesIn,
  splitOpBovensteNiveau,
  velduitLokaal,
  verlopenRegels,
  zodSchemas,
} from '../../scripts/kolomrechten-controle.mjs';

/**
 * De ijking van `npm run kolomrechten:controle`.
 *
 * ⚠️ De controle die dit script bewaakt is zelf ontstaan uit een groene test met
 *    een verkeerde aanname erin. Vandaar dat hier niet alleen staat wát hij moet
 *    vinden, maar ook wat hij met rust moet laten: een controle die alles meldt,
 *    leer je te negeren — en dan is hij net zo blind als geen controle.
 */

const RECHTEN = {
  profiles: { kolommen: ['id', 'display_name', 'avatar_url'], totaal: 14, volledig: false },
  goals: { kolommen: ['id', 'title', 'owner_id'], totaal: 3, volledig: true },
};

describe('lezen wat er in de code staat', () => {
  it('vindt tabel en kolommen in een gewone keten', () => {
    const uit = selectiesIn('a.ts', `supabase().from('goals').select('id, title').eq('x', 1)`);

    expect(uit).toEqual([{ pad: 'a.ts', tabel: 'goals', kolommen: ['id', 'title'], alles: false }]);
  });

  it('herkent een ster', () => {
    const uit = selectiesIn('a.ts', `.from('profiles').select('*')`);

    expect(uit[0]?.alles).toBe(true);
  });

  it('telt een ster naast een ingebedde bron nog steeds als ster', () => {
    // ⚠️ De vorm die bij het bouwen twee valse meldingen gaf. `*` is hier geen
    //    kolomnaam maar "alle kolommen van deze tabel".
    const uit = selectiesIn('a.ts', `.from('goals').select('*, weekly_goals!inner(id)')`);

    expect(uit[0]?.alles).toBe(true);
    expect(uit[0]?.kolommen).toEqual([]);
  });

  it('laat een ingebedde bron met drie kolommen één stuk blijven', () => {
    const uit = selectiesIn('a.ts', `.from('goal_group_links').select('group_id, groups(name, zichtbaarheid, organization_id)')`);
    expect(uit[0]?.kolommen).toEqual(['group_id']);
    expect(splitOpBovensteNiveau('a, b(c, d, e), f')).toEqual(['a', ' b(c, d, e)', ' f']);
  });

  it('laat ingebedde bronnen staan — die lopen over de rechten van een andere tabel', () => {
    const uit = selectiesIn('a.ts', `.from('goals').select('id, weekly_goals(title)')`);

    expect(uit[0]?.kolommen).toEqual(['id']);
  });

  it('leest door een alias heen', () => {
    expect(kolomNaam('naam:display_name')).toBe('display_name');
    expect(kolomNaam(' id ')).toBe('id');
  });

  /** ⚠️ Een vorm die de lezer niet kent maakt de hele actie onleesbaar. */
  it('meldt een onbekende vorm als onleesbaar in plaats van als minder kolommen', () => {
    const uit = alsActies(schrijfIn('a.ts', `.from('goals').insert({ [k]: v, id: x })`));

    expect(uit[0]?.kolommen).toBeNull();
    expect(uit[0]?.reden).toContain('niet kent');
  });

  /** ⚠️ `insert([{…},{…}])` — `objectSleutels` leest alleen het eerste object. */
  it('meldt een lijst van objecten als onleesbaar', () => {
    const uit = alsActies(schrijfIn('a.ts', `.from('goals').insert([{ a: 1 }, { b: 2 }])`));

    expect(uit[0]?.kolommen).toBeNull();
    expect(uit[0]?.reden).toContain('lijst van objecten');
  });

  /**
   * ⚠️ **Alleen een tweede argument lezen als er een komma stond.** Anders leest
   *    `argumentNa` door tot de vólgende keten en vindt daar misschien een
   *    `ignoreDuplicates` die bij een heel andere aanroep hoort — waarna het
   *    UPDATE-recht stilzwijgend wegvalt.
   */
  it('pakt geen opties uit tekst die verderop in dezelfde keten staat', () => {
    // ⚠️ Een commentaarregel die `ignoreDuplicates` nóemt staat in deze codebase
    //    bij precies deze aanroepen — zie `koppelDoelAanGroep()`. Zonder de
    //    kommatoets leest `argumentNa` door tot na de sluithaak, vindt hem daar,
    //    en laat het UPDATE-recht stilzwijgend vallen.
    const bron = [
      `.from('week_reviews').upsert({ id: x })`,
      `  // ooit stond hier { ignoreDuplicates: true }, zie migratie 0118`,
      `  .select('id')`,
    ].join('\n');

    expect(schrijfIn('a.ts', bron)[0]?.rechten).toEqual(['INSERT', 'UPDATE']);
  });

  it('kijkt niet verder dan de volgende keten', () => {
    // Zonder die grens plakt de `select` van de tweede keten aan de eerste tabel.
    const uit = selectiesIn('a.ts', `.from('goals').eq('a', 1)\n.from('profiles').select('id')`);

    expect(uit).toHaveLength(1);
    expect(uit[0]?.tabel).toBe('profiles');
  });
});

describe('het oordeel', () => {
  it('meldt een ster op een tabel met een versmalde grant', () => {
    // ⚠️ Precies de storing van 0089: `updateProfiel()` vroeg zijn rij terug met
    //    `select('*')`, en vanaf die migratie gaf PostgREST 42501 op élke
    //    profielopslag — tijdzone, taal, week-startdag, en de onboarding.
    const fouten = beoordeel(selectiesIn('p.ts', `.from('profiles').select('*')`), RECHTEN);

    expect(fouten).toHaveLength(1);
    expect(fouten[0]?.reden).toContain('3 van de 14');
  });

  it('laat een ster staan op een tabel die volledig leesbaar is', () => {
    const fouten = beoordeel(selectiesIn('g.ts', `.from('goals').select('*')`), RECHTEN);

    expect(fouten).toEqual([]);
  });

  it('meldt een kolom die niet in de grant zit', () => {
    const fouten = beoordeel(selectiesIn('p.ts', `.from('profiles').select('id, locale')`), RECHTEN);

    expect(fouten).toHaveLength(1);
    expect(fouten[0]?.reden).toContain('`locale`');
  });

  it('laat kolommen staan die er wél in zitten', () => {
    const fouten = beoordeel(
      selectiesIn('p.ts', `.from('profiles').select('id, display_name')`),
      RECHTEN,
    );

    expect(fouten).toEqual([]);
  });

  it('meldt een tabel waar `authenticated` niets op mag', () => {
    const fouten = beoordeel(selectiesIn('x.ts', `.from('points_ledger').select('id')`), RECHTEN);

    expect(fouten).toHaveLength(1);
    expect(fouten[0]?.reden).toContain('geen enkel leesrecht');
  });
});

interface Recht {
  readonly kolommen: readonly string[];
  readonly totaal: number;
  readonly volledig: boolean;
}

/** `ontleedRechten` komt uit een `.mjs` zonder typings — vandaar deze hulp. */
const alsRechten = (ruw: unknown): Record<string, Recht | undefined> =>
  ruw as Record<string, Recht | undefined>;

describe('de grants inlezen', () => {
  it('houdt alleen tabellen over waar iets op mag', () => {
    const rechten = alsRechten(
      ontleedRechten('profiles|3|14|id,display_name,avatar_url\npoints_ledger|0|9|\n'),
    );

    expect(rechten.profiles?.volledig).toBe(false);
    expect(rechten.profiles?.kolommen).toEqual(['id', 'display_name', 'avatar_url']);
    expect(rechten.points_ledger).toBeUndefined();
  });

  it('ziet een volledige grant als volledig', () => {
    const rechten = alsRechten(ontleedRechten('goals|3|3|id,title,owner_id\n'));

    expect(rechten.goals?.volledig).toBe(true);
  });

  // ⚠️ **De vorm die twaalf valse meldingen gaf, en alleen op Windows.** psql
  //    schrijft daar `\r\n`; een split op `\n` laat de `\r` aan de kolomlijst
  //    plakken, dus de láátste kolom van elke tabel werd `avatar_url\r`. Dan
  //    meldt de controle "geen leesrecht op `avatar_url`" voor élke select die
  //    precies die kolom terugvraagt — op een schema waar niets aan mankeert.
  //    Deze ijking breekt als iemand terugvalt op `split('\n')`.
  it('laat geen \\r achter bij een Windows-regeleinde (\\r\\n)', () => {
    const rechten = alsRechten(ontleedRechten('profiles|3|14|id,display_name,avatar_url\r\n'));

    expect(rechten.profiles?.kolommen).toEqual(['id', 'display_name', 'avatar_url']);
    // De naad: de laatste kolom mag geen leesrecht verliezen door een regeleinde.
    expect(beoordeel(selectiesIn('p.ts', `.from('profiles').select('avatar_url')`), rechten)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// De schrijfkant — QS8-258
// ---------------------------------------------------------------------------

/**
 * IJking van de schrijfkant.
 *
 * ⚠️ **De belofte die hier bewaakt wordt is een náád en geen onderdeel.** Grants
 *    staan in migraties, kolommen in Zod-schema's, en de `insert()` staat weer
 *    ergens anders. Elk van die drie was bij 0140 correct; de combinatie brak
 *    élk doel aanmaken met 42501, en geen enkele test kon dat zien.
 *
 * ⚠️ **De must-allow-helft weegt hier zwaar.** Deze controle draait over élke
 *    `insert()` en `update()` in de codebase, en een kolom die hij verzint of
 *    een grant die hij ten onrechte dood noemt, is een rode poort op werk dat
 *    klopt. Bij het bouwen gebeurde dat twee keer: `note: x ? null : y` leverde
 *    een kolom `null` op, en een `upsert` met `ignoreDuplicates` een gat in
 *    `goal_group_links` dat er niet is. Beide staan hieronder als eigen geval.
 *
 * IJKING — mutatie per grendel, en niet één voor de hele controle. Met de hand
 * gedraaid op 01-09-2026:
 *
 *   A  de `inWaarde`-tak uit `objectSleutels` halen          → 1 rood
 *   B  `argumentNa` op het eerste sluitteken laten stoppen  → 6 rood
 *   C  regelcommentaar niet overslaan                       → 1 rood
 *   D  `velduitLokaal` alleen de toewijzingen laten lezen   → 1 rood
 *   E  `losSpreadOp` altijd `null`                          → 4 rood
 *   F  `rechtenVoor` voor elke upsert INSERT+UPDATE         → 2 rood
 *   G  `breed` niet overslaan in `beoordeelSchrijven`       → 1 rood
 *   H  een onleesbare actie niet meer `volledig: false`     → 1 rood
 *   I  `verlopenRegels` niets laten teruggeven              → 1 rood
 *   J  een sleutel tussen aanhalingstekens als string lezen → 1 rood
 *   K  de toets op een ontbrekend kolomrecht eruit          → 1 rood
 *   L  de toets op een tabel zonder enig recht eruit        → 1 rood
 *   M  de worp op een afgekapte psql-regel eruit             → 1 rood
 *
 * Na de review op PR #140 erbij. N tot en met P zijn stille gaten: de controle
 * gaf mínder kolommen terug in plaats van "dit kan ik niet lezen", en daarmee
 * kwam de 0140-storing er groen doorheen.
 *
 *   N  de ES6-verkorting niet als sleutel lezen              → 2 rood
 *   O  `onbekend` niet luid maken in `schrijfIn`             → 1 rood
 *   P  een schema met een spread tóch registreren            → 2 rood
 *   Q  `ongemeten` uit `verlopenRegels` halen                → 1 rood
 *   R  de normalisatie uit `bronnaam` slopen                 → 1 rood (in `padvormen`)
 *   S  het `schemas`-argument uit `schrijfacties`            → 2 rood
 *   T  opties lezen ook zonder voorafgaande komma            → 1 rood
 *   U  een lijst van objecten niet melden                    → 1 rood
 *   V  een botsende schemanaam stil laten winnen             → 1 rood
 *
 * ⚠️ **R en T waren bij hun eerste meting allebei 0 rood, en dat is het leerzame
 *    deel.** R stond in `padvormen.test.ts` op het wóórd `metSchuineStrepen` —
 *    dat komt in het commentaar van elk normaliserend script voor, dus de
 *    grendel bewaakte commentaar. T had een ijking die zijn geval door een pad
 *    voerde dat een éérdere grendel al afving: de vensterknip op `.from('` haalde
 *    de tweede keten al weg. Beide zijn de val die CLAUDE.md beschrijft — een
 *    ijking die groen blijft als je de grendel uit zijn eigen naam weghaalt.
 *
 * ⚠️ **J stond er niet toen dit geschreven werd, en dat is het punt.** De
 *    ijkingstest voor een sleutel tussen aanhalingstekens was meteen rood: de
 *    aanhalingsmodus sloeg aan vóór de sleutelherkenning, dus `'goal_id':` werd
 *    in zijn geheel als string ingeslikt. Een controle die stilletjes mínder
 *    ziet, en niemand had hem ooit gevoed.
 */

describe('argumentNa', () => {
  it('leest een objectliteraal met haakjes en kommas erin', () => {
    expect(argumentNa(`{ a: 1, b: f(x, y) }, { onConflict: 'x' })`, 0)).toBe('{ a: 1, b: f(x, y) }');
  });

  it('stopt op het eerste argument en niet op het laatste', () => {
    expect(argumentNa(`x, y)`, 0)).toBe('x');
  });

  it('kijkt niet in een string', () => {
    expect(argumentNa(`{ a: 'een ) haakje' })`, 0)).toBe(`{ a: 'een ) haakje' }`);
  });

  it('geeft null als het argument niet afgesloten wordt', () => {
    expect(argumentNa('{ a: 1', 0)).toBeNull();
  });
});

describe('objectSleutels', () => {
  it('leest de sleutels op het bovenste niveau', () => {
    expect(objectSleutels('{ goal_id: x, title: y }').sleutels).toEqual(['goal_id', 'title']);
  });

  it('laat een geneste sleutel staan', () => {
    // `onConflict` is een optie van PostgREST en geen kolom.
    expect(objectSleutels('{ a: { b: 1 } }').sleutels).toEqual(['a']);
  });

  /**
   * ⚠️ **Het geval dat bij het bouwen twee kolommen verzon.** De tweede helft van
   *    een ternaire staat op precies dezelfde diepte als een sleutel, dus
   *    `null :` leest als een sleutelnaam — en dan meldt de controle een kolom
   *    `null` die niet bestaat.
   */
  it('leest de tweede helft van een ternaire niet als sleutel', () => {
    expect(objectSleutels(`{ note: leeg === '' ? null : leeg, id: x }`).sleutels).toEqual([
      'note',
      'id',
    ]);
  });

  /** ⚠️ In dit project staat er een halve alinea uitleg tússen de velden. */
  it('slaat commentaar over, ook met een dubbele punt erin', () => {
    const tekst = ['{', '  // let op: dit is geen sleutel', '  /* en dit: ook niet */', '  a: 1,', '}'].join('\n');
    expect(objectSleutels(tekst).sleutels).toEqual(['a']);
  });

  /**
   * ⚠️ **Het gat dat de security-review vond, en het zwaarste van deze PR.** Een
   *    ES6-verkorting is een doodgewone TS-vorm, en deze lezer sloeg hem stil
   *    over. Nagespeeld met de grants van `693149e`:
   *    `.insert({ owner_id: u, title: t, ritme })` gaf `['owner_id', 'title']` —
   *    de kolom zonder INSERT-recht was weg, de controle zweeg, en PostgREST
   *    geeft daar 42501 op élke rij. Woordelijk de storing waarvoor deze controle
   *    bestaat, en de poort bleef groen.
   */
  it('leest een ES6-verkorting als sleutel', () => {
    expect(objectSleutels('{ owner_id: u, title }').sleutels).toEqual(['owner_id', 'title']);
  });

  it('leest een sleutel tussen dubbele aanhalingstekens', () => {
    expect(objectSleutels('{ "goal_id": x, id: y }').sleutels).toEqual(['goal_id', 'id']);
  });

  /**
   * ⚠️ **Alles wat deze lezer niet kent, gaat luid naar buiten.** Dat is de
   *    reparatie achter alle drie de gevallen hierboven: bij "dit kan ik niet
   *    lezen" word je rood en kijk je zelf, bij "minder kolommen" ben je groen en
   *    denk je dat het nagekeken is. Het verschil is het hele issue.
   */
  it('meldt een berekende sleutel als onbekend in plaats van hem over te slaan', () => {
    const uit = objectSleutels('{ [kolom]: waarde, id: x }');

    expect(uit.sleutels).toEqual(['id']);
    expect(uit.onbekend.length).toBeGreaterThan(0);
  });

  it('meldt een spread apart in plaats van hem te negeren', () => {
    const uit = objectSleutels('{ ...gevalideerd.data, owner_id: u }');

    expect(uit.sleutels).toEqual(['owner_id']);
    expect(uit.spreads).toEqual(['gevalideerd.data']);
  });

  it('leest een sleutel tussen aanhalingstekens', () => {
    expect(objectSleutels(`{ 'goal_id': x }`).sleutels).toEqual(['goal_id']);
  });

  it('valt niet om zonder accolade', () => {
    expect(objectSleutels('rijen')).toEqual({ sleutels: [], spreads: [], onbekend: [] });
  });
});

describe('zodSchemas', () => {
  it('leest de velden van een z.object', () => {
    const bron = `export const doelSchema = z.object({\n  ritme: z.enum(R).default('weekly'),\n  title: z.string(),\n});`;

    expect(zodSchemas(bron)).toEqual({ doelSchema: ['ritme', 'title'] });
  });

  /**
   * ⚠️ **Een half gelezen schema is gevaarlijker dan geen schema.** `losSpreadOp()`
   *    geeft een te korte lijst terug als volledig antwoord, en dan telt
   *    `schrijfIn()` de actie als gelezen terwijl er kolommen ontbreken — de
   *    storing van 0140 opnieuw, en groen. Niet registreren is het luide antwoord.
   */
  it.each([
    ['een spread erin', `export const xSchema = z.object({ ...basis, title: z.string() });`],
    ['een extend erachter', `export const xSchema = z.object({ a: z.string() }).extend({ b: z.string() });`],
  ])('registreert een schema met %s niet', (_naam, bron) => {
    expect(zodSchemas(bron)).toEqual({});
  });

  /**
   * ⚠️ `afrondSchema` bestaat vandaag twee keer — in `weekly-schemas.ts` en in
   *    `completion-schemas.ts`. De laatste in de mapvolgorde zou stil winnen, en
   *    dan lost een spread op naar het verkeerde schema.
   */
  it('laat een botsende schemanaam niet stil winnen', () => {
    const bron = [
      `export const xSchema = z.object({ a: z.string() });`,
      `export const xSchema = z.object({ b: z.string() });`,
    ].join('\n');

    expect((zodSchemas(bron) as Record<string, string[] | null>)['xSchema']).toBeNull();
  });

  /** ⚠️ Een afgeleid schema is bewust geen bron — zie de kop van `zodSchemas`. */
  it('laat een afgeleid schema eruit', () => {
    const bron = `export const doelPatchSchema = doelSchema.omit({ target_date: true }).partial();`;

    expect(zodSchemas(bron)).toEqual({});
  });
});

describe('velduitLokaal', () => {
  /** De vorm van `wijzigDoel()`, `updateProfiel()` en `wijzigGroep()`. */
  it('leest een leeg beginobject plus zijn toewijzingen', () => {
    const bron = [
      `const update: TablesUpdate<'goals'> = {};`,
      `if (v.title !== undefined) update.title = v.title;`,
      `if (v.category !== undefined) update.category = v.category;`,
    ].join('\n');

    expect(velduitLokaal(bron, 'update')?.sort()).toEqual(['category', 'title']);
  });

  /** ⚠️ Zonder de sleutels van het beginobject mist hij een vooraf gezet veld. */
  it('neemt de sleutels van het beginobject mee', () => {
    const bron = [`const update = { id: x };`, `update.title = y;`].join('\n');

    expect(velduitLokaal(bron, 'update')?.sort()).toEqual(['id', 'title']);
  });

  /** De vorm van `maakWeekplan()`. */
  it('leest een map die een objectliteraal teruggeeft', () => {
    const bron = `const rijen = data.map((s, i) => ({ goal_id: g, order_index: i, title: s.title }));`;

    expect(velduitLokaal(bron, 'rijen')).toEqual(['goal_id', 'order_index', 'title']);
  });

  it('houdt een vergelijking uit elkaar met een toewijzing', () => {
    const bron = [`const update = {};`, `if (update.title === 'x') doeIets();`].join('\n');

    expect(velduitLokaal(bron, 'update')).toEqual([]);
  });

  it.each([
    ['een functieaanroep', `const patch = spiegelpatch(antwoorden);`],
    ['een naam die er niet is', `const iets = {};`],
  ])('geeft null bij %s', (_naam, bron) => {
    expect(velduitLokaal(bron, 'patch')).toBeNull();
  });

  /**
   * ⚠️⚠️ **Een voorbeeld in commentaar is geen declaratie (QS8-567).** De match
   *    is niet-globaal en pakt de **eerste** `const <naam> =`. 📏 Gemeten vóór
   *    de knip: met `/* voorbeeld: const velden = { onschuldig: 1 } *\/` erboven
   *    gaf `velduitLokaal` `['onschuldig']` in plaats van `['titel','notitie']`.
   *
   * ⚠️⚠️ **Wat dit raakt is de schrijfkant, niet de leeskant.**
   *    `velduitLokaal()` hangt onder `schrijfIn()`; `selectiesIn()` leest nog
   *    ruw. En de faalvorm is een **42501 in productie** (de 0089/0140-klasse),
   *    geen stil datalek — de grant is de grendel, deze controle de
   *    pre-flight-check. Een eerdere versie van deze kop riep domeinregel 7 aan
   *    en hing die grond aan de helft die niet gewijzigd is.
   */
  it('leest de échte declaratie, niet een voorbeeld in een blokcommentaar erboven', () => {
    const bron =
      '/* voorbeeld: const velden = { onschuldig: 1 } */\n' +
      'const velden = { titel: 1, notitie: 2 };\n';
    expect(velduitLokaal(bron, 'velden')?.sort()).toEqual(['notitie', 'titel']);
  });

  it('leest de échte declaratie, niet een voorbeeld op een regelcommentaar erboven', () => {
    const bron =
      '// ooit: const velden = { onschuldig: 1 }\n' + 'const velden = { titel: 1, notitie: 2 };\n';
    expect(velduitLokaal(bron, 'velden')?.sort()).toEqual(['notitie', 'titel']);
  });
});

describe('losSpreadOp', () => {
  const bron = `const gevalideerd = doelSchema.safeParse(invoer);`;
  const schemas = { doelSchema: ['ritme', 'title'] };

  it('volgt een spread naar het schema dat hem valideerde', () => {
    expect(losSpreadOp(bron, 'gevalideerd.data', schemas)).toEqual(['ritme', 'title']);
  });

  it.each([
    ['een spread zonder .data', 'gevalideerd'],
    ['een naam die nergens gevalideerd is', 'iets.data'],
    ['een losse variabele uit een map', 'm'],
  ])('geeft null bij %s', (_naam, spread) => {
    expect(losSpreadOp(bron, spread, schemas)).toBeNull();
  });
});

describe('rechtenVoor', () => {
  it.each([
    ['insert', 'insert', undefined, ['INSERT']],
    ['update', 'update', undefined, ['UPDATE']],
    ['een gewone upsert', 'upsert', `{ onConflict: 'a,b' }`, ['INSERT', 'UPDATE']],
  ])('%s', (_naam, soort, opties, verwacht) => {
    expect(rechtenVoor(soort, opties)).toEqual(verwacht);
  });

  /**
   * ⚠️ **De must-allow die bij het bouwen vals alarm gaf.** `do nothing` heeft
   *    het UPDATE-recht niet nodig, en `goal_group_links` heeft het sinds 0118
   *    ook niet meer. Zonder dit onderscheid meldt de controle daar een gat dat
   *    er niet is — en migratie 0118 leunt precies op dat verschil.
   */
  it('vraagt geen UPDATE bij een upsert die duplicaten negeert', () => {
    expect(rechtenVoor('upsert', `{ onConflict: 'a', ignoreDuplicates: true }`)).toEqual(['INSERT']);
  });
});

interface Actie {
  readonly pad: string;
  readonly tabel: string;
  readonly soort: string;
  readonly kolommen: string[] | null;
  readonly reden?: string;
}

/** `schrijfIn` komt uit een `.mjs` zonder typings — vandaar deze hulp. */
const alsActies = (ruw: unknown): Actie[] => ruw as Actie[];

interface Schrijfrecht {
  readonly kolommen: readonly string[];
  readonly totaal: number;
  readonly breed: boolean;
}

/** `ontleedSchrijfrechten` komt uit een `.mjs` zonder typings — vandaar deze hulp. */
const alsSchrijfrechten = (ruw: unknown): Record<string, Record<string, Schrijfrecht | undefined> | undefined> =>
  ruw as Record<string, Record<string, Schrijfrecht | undefined> | undefined>;

describe('schrijfIn', () => {
  it('vindt tabel, soort en kolommen in een gewone keten', () => {
    const uit = schrijfIn('a.ts', `supabase().from('goals').insert({ title: t, owner_id: u })`);

    expect(uit).toEqual([
      { pad: 'a.ts', tabel: 'goals', soort: 'insert', rechten: ['INSERT'], kolommen: ['title', 'owner_id'] },
    ]);
  });

  /** ⚠️ Precies de vorm van 0140: het schema levert de kolom, niet de aanroep. */
  it('volgt een spread naar het schema dat hem valideerde', () => {
    const bron = [
      `const gevalideerd = doelSchema.safeParse(invoer);`,
      `supabase().from('goals').insert({ ...gevalideerd.data, owner_id: u })`,
    ].join('\n');

    expect(schrijfIn('a.ts', bron, { doelSchema: ['ritme', 'title'] })[0]?.kolommen?.sort()).toEqual(
      ['owner_id', 'ritme', 'title'],
    );
  });

  it('leest een kale variabele uit hetzelfde bestand', () => {
    const bron = [
      `const update: TablesUpdate<'goals'> = {};`,
      `update.title = x;`,
      `supabase().from('goals').update(update).eq('id', i)`,
    ].join('\n');

    expect(schrijfIn('a.ts', bron)[0]?.kolommen).toEqual(['title']);
  });

  /** ⚠️ Ongemeten en niet leeg — anders verdwijnt een schrijfpad in stilte. */
  it.each([
    ['een spread die nergens heen wijst', `.from('milestones').insert(rijen.map((m) => ({ ...m, goal_id: g })))`],
    ['een variabele uit een functieaanroep', `const patch = f(x);\n.from('goals').update(patch)`],
  ])('meldt %s als onleesbaar', (_naam, bron) => {
    const uit = alsActies(schrijfIn('a.ts', bron));

    expect(uit[0]?.kolommen).toBeNull();
    expect(uit[0]?.reden).toBeTruthy();
  });

  it('kijkt niet verder dan de volgende keten', () => {
    const bron = `.from('goals').eq('a', 1)\n.from('profiles').update({ tz: z })`;
    const uit = schrijfIn('a.ts', bron);

    expect(uit).toHaveLength(1);
    expect(uit[0]?.tabel).toBe('profiles');
  });

  /** Een keten zonder schrijfactie hoort hier helemaal niet te verschijnen. */
  it('laat een gewone select met rust', () => {
    expect(schrijfIn('a.ts', `.from('goals').select('id').eq('x', 1)`)).toEqual([]);
  });

  it('leest het tweede argument van een upsert mee', () => {
    const bron = `.from('goal_group_links').upsert({ goal_id: g }, { onConflict: 'a', ignoreDuplicates: true })`;

    expect(schrijfIn('a.ts', bron)[0]?.rechten).toEqual(['INSERT']);
  });
});

describe('ontleedSchrijfrechten', () => {
  it('splitst per tabel en per recht', () => {
    const uit = alsSchrijfrechten(
      ontleedSchrijfrechten('goals|INSERT|14|8|owner_id,ritme\ngoals|UPDATE|14|0|\n'),
    );

    expect(uit.goals?.INSERT).toEqual({ kolommen: ['owner_id', 'ritme'], totaal: 14, breed: false });
    expect(uit.goals?.UPDATE?.kolommen).toEqual([]);
  });

  /**
   * ⚠️ **Een halve regel is een fout en geen lege grant**, en dat verschil is hier
   *    het hele punt. Zonder deze worp valt `kolommen.split()` om met een
   *    TypeError, en die werd in `hoofd()` opgevangen door de tak die "geen
   *    database" meldt — waarna de poort een kapotte uitlezing *ongemeten* noemt
   *    in plaats van rood. Een grendel die een fout in stilte omzet in een
   *    overslag is erger dan geen grendel; die zin staat in `poort.mjs`.
   */
  it('gooit op een afgekapte regel in plaats van hem als lege grant te lezen', () => {
    expect(() => ontleedSchrijfrechten('goals|INSERT|14|8')).toThrow(/onleesbare regel/);
  });

  /**
   * ⚠️ **De must-allow ernaast: een tabel waar niets op mag, is géén fout.** Die
   *    heeft een lege kolomlijst en een afsluitende `|`, en die hoort gewoon
   *    ingelezen te worden — anders valt de controle om op de helft van het
   *    schema.
   */
  it('leest een tabel zonder enige grant gewoon in', () => {
    const uit = alsSchrijfrechten(ontleedSchrijfrechten('points_ledger|INSERT|10|0|\n'));

    expect(uit.points_ledger?.INSERT?.kolommen).toEqual([]);
  });

  /** ⚠️ De grens die de controle bruikbaar houdt: breed is geen besluit per kolom. */
  it('herkent een tabelbrede grant', () => {
    const uit = alsSchrijfrechten(ontleedSchrijfrechten('milestones|INSERT|10|10|a,b\n'));

    expect(uit.milestones?.INSERT?.breed).toBe(true);
  });
});

const RECHTEN_SCHRIJF = {
  goals: {
    INSERT: { kolommen: ['owner_id', 'title'], totaal: 14, breed: false },
    UPDATE: { kolommen: [], totaal: 14, breed: false },
  },
  milestones: {
    INSERT: { kolommen: ['id', 'title', 'goal_id'], totaal: 3, breed: true },
    UPDATE: { kolommen: [], totaal: 3, breed: false },
  },
};

describe('beoordeelSchrijven', () => {
  /**
   * ⚠️ **Precies de toestand van commit `693149e`, en de reden dat dit issue
   *    bestaat.** `ritme` staat in het schema en dus in élke insert, en niet in
   *    de grant. Zonder deze grendel is dat een 42501 op iedere gebruiker die een
   *    doel aanmaakt, en blijft de hele poort groen.
   */
  it('meldt een kolom die geschreven wordt zonder recht', () => {
    const acties = schrijfIn('a.ts', `.from('goals').insert({ owner_id: u, title: t, ritme: r })`);
    const uit = beoordeelSchrijven({ acties, rechten: RECHTEN_SCHRIJF });

    expect(uit.ontbrekend).toHaveLength(1);
    expect(uit.ontbrekend[0]?.reden).toContain('`ritme`');
    expect(uit.ontbrekend[0]?.reden).toContain('42501');
  });

  /**
   * ⚠️ **De must-allow-helft, en het tweede acceptatiepunt van dit issue.** Op
   *    een tabelbrede grant is élke nieuwe kolom vanzelf schrijfbaar. Zou de
   *    controle daar ook melden, dan gaat hij over `id`, `created_at` en elke
   *    triggerkolom van elke tabel — en dan leer je hem uitzetten.
   */
  it('zwijgt over een tabel met een tabelbrede grant', () => {
    const acties = schrijfIn('a.ts', `.from('milestones').insert({ wat_dan_ook: x })`);

    expect(beoordeelSchrijven({ acties, rechten: RECHTEN_SCHRIJF }).ontbrekend).toEqual([]);
  });

  it('meldt een schrijfactie op een tabel waar niets mag', () => {
    const acties = schrijfIn('a.ts', `.from('goals').update({ title: t })`);
    const uit = beoordeelSchrijven({ acties, rechten: RECHTEN_SCHRIJF });

    expect(uit.ontbrekend[0]?.reden).toContain('geen enkel UPDATE-recht');
  });

  it('meldt een tabel die niet bestaat', () => {
    const acties = schrijfIn('a.ts', `.from('gaols').insert({ title: t })`);
    const uit = beoordeelSchrijven({ acties, rechten: RECHTEN_SCHRIJF });

    expect(uit.ontbrekend[0]?.reden).toContain('bestaat niet');
  });

  /** ⚠️ Het dode hout van QS8-113: een recht dat niemand ooit gebruikt. */
  it('meldt een grant zonder schrijfpad', () => {
    const acties = schrijfIn('a.ts', `.from('goals').insert({ owner_id: u })`);
    const uit = beoordeelSchrijven({ acties, rechten: RECHTEN_SCHRIJF });

    expect(uit.ongeschreven).toEqual([{ tabel: 'goals', soort: 'INSERT', kolommen: ['title'] }]);
  });

  /**
   * ⚠️ **Ongemeten is niet groen, en hier is dat een stílle val.** Eén onleesbare
   *    insert op een tabel zou anders élke andere kolom van die tabel "dood"
   *    maken — een lijst valse bevindingen, precies de vorm die je leert negeren.
   */
  it('houdt de dode-houtmelding in als één schrijfpad onleesbaar is', () => {
    const bron = [
      `.from('goals').insert({ owner_id: u })`,
      `const patch = f(x);`,
      `supabase().from('goals').insert(patch)`,
    ].join('\n');
    const uit = beoordeelSchrijven({ acties: schrijfIn('a.ts', bron), rechten: RECHTEN_SCHRIJF });

    expect(uit.ongeschreven).toEqual([]);
    expect(uit.onleesbaar).toHaveLength(1);
  });

  /**
   * ⚠️⚠️ **De vondst van QS8-483, en hij zit ín het geval hierboven.** De tak
   *    `!g.volledig` hield niet alleen de dode-houtmelding in — hij zweeg over
   *    **álle** kolommen van dat paar, ook over de kolommen die geen enkel
   *    leesbaar pad schrijft. Hierboven is dat `title`: de grant geeft
   *    `owner_id, title`, het leesbare pad zet alleen `owner_id`, en of de
   *    blinde `insert(patch)` `title` zet weet niemand.
   *
   * ⚠️ **Daarom een eigen lijst en niet `ongeschreven`.** Die zou beweren dat
   *    niets de kolom schrijft, en dat is precies wat hier níet gemeten is.
   */
  it('legt de kolommen apart die geen léésbaar pad zet, als één pad blind is', () => {
    const bron = [
      `.from('goals').insert({ owner_id: u })`,
      `const patch = f(x);`,
      `supabase().from('goals').insert(patch)`,
    ].join('\n');
    const uit = beoordeelSchrijven({ acties: schrijfIn('a.ts', bron), rechten: RECHTEN_SCHRIJF });

    expect(uit.onbeoordeeld).toHaveLength(1);
    expect(uit.onbeoordeeld[0]?.tabel).toBe('goals');
    expect(uit.onbeoordeeld[0]?.soort).toBe('INSERT');
    expect(uit.onbeoordeeld[0]?.kolommen).toEqual(['title']);
    expect(uit.onbeoordeeld[0]?.paden[0]?.pad).toBe('a.ts');
  });

  /**
   * ⚠️ **De must-allow, en hij is niet theoretisch — hij is de stand van
   *    vandaag.** 📏 Op 14-09-2026 zijn `goals|UPDATE` en `milestones|INSERT` de
   *    enige twee paren met een blind pad, en bij allebei dekken de leesbare
   *    paden élke gegunde kolom. Zou deze tak ook dán melden, dan begint hij
   *    zijn leven met twee valse bevindingen en leer je hem wegklikken.
   */
  it('zwijgt als de leesbare paden élke gegunde kolom al dekken', () => {
    const bron = [
      `.from('goals').insert({ owner_id: u, title: t })`,
      `const patch = f(x);`,
      `supabase().from('goals').insert(patch)`,
    ].join('\n');
    const uit = beoordeelSchrijven({ acties: schrijfIn('a.ts', bron), rechten: RECHTEN_SCHRIJF });

    expect(uit.onleesbaar).toHaveLength(1);
    expect(uit.onbeoordeeld).toEqual([]);
  });

  /**
   * ⚠️ **`ongemeten` blijft, en dat is geen detail maar de val van PR #140.**
   *    `verlopenRegels()` leest deze sleutel: zonder hem leest hij "wordt
   *    geschreven — haal de uitzondering weg" en geeft hij de opdracht om een
   *    grendel te slopen. Nu de tak óók een bevinding oplevert, is de verleiding
   *    om `ongemeten` te laten vallen het grootst — vandaar deze test.
   */
  it('houdt het paar in `ongemeten` ook nu de tak een bevinding geeft', () => {
    const bron = [
      `.from('goals').insert({ owner_id: u })`,
      `const patch = f(x);`,
      `supabase().from('goals').insert(patch)`,
    ].join('\n');
    const uit = beoordeelSchrijven({ acties: schrijfIn('a.ts', bron), rechten: RECHTEN_SCHRIJF });

    // ⚠️ Zelfde vorm als bij `zodSchemas` hierboven: de module is `.mjs`, dus de
    //    sleutels van dit object zijn voor TypeScript niet bekend.
    const ongemeten = uit.ongemeten as Record<string, string | undefined>;

    expect(ongemeten['goals|INSERT']).toContain('niet te lezen');
  });

  it('zwijgt als alles geschreven wordt', () => {
    const acties = schrijfIn('a.ts', `.from('goals').insert({ owner_id: u, title: t })`);
    const uit = beoordeelSchrijven({ acties, rechten: RECHTEN_SCHRIJF });

    expect(uit.ontbrekend).toEqual([]);
    expect(uit.ongeschreven).toEqual([]);
    expect(uit.onleesbaar).toEqual([]);
  });
});


/**
 * ⚠️ **Twee functies die de tegenovergestelde kant op kijken, en daarom apart.**
 *    `meldingen()` zoekt bevindingen die niet op een lijst staan; `verlopenRegels()`
 *    zoekt lijstregels die geen bevinding meer zijn. Samengevoegd zijn ze niet te
 *    voeden: elk verzonnen voorbeeld heeft een lege bevindingenlijst, en dan is
 *    élke uitzondering "verlopen". Dat is de vorm uit QS8-115 — een controle die
 *    je niet kunt voeden, kun je niet ijken.
 */
describe('meldingen', () => {
  const leeg = { ontbrekend: [], ongeschreven: [], onleesbaar: [] };

  /**
   * ⚠️ **Eigen lijsten en niet die van de module.** Lazen deze tests
   *    `GEEN_SCHRIJFPAD` rechtstreeks, dan hangen ze aan productiegegevens:
   *    zodra het groepsinstellingenscherm `icon` gaat schrijven — wat de reden
   *    bij die rij zélf aankondigt — breken ze om iets dat niets met hun
   *    onderwerp te maken heeft, en is de goedkoopste reparatie een andere
   *    willekeurige rij invullen. Dan bewaakt de ijking niets meer.
   */
  const lijsten = {
    geenSchrijfpad: [{ tabel: 'groups', soort: 'UPDATE', kolom: 'icon', reden: 'geen scherm' }],
    nietTeLezen: [
      { pad: 'src/modules/goals/interview.ts', tabel: 'goals', reden: 'een functie, geen literaal' },
    ],
    // ⚠️ Leeg en niet weggelaten — QS8-349: het type eist alle drie de registers.
    //    Een register dat je kunt vergeten, dekt stilzwijgend niets.
    geenAanroeper: [],
  };

  it('zwijgt als er niets te melden valt', () => {
    expect(meldingen(leeg, lijsten)).toEqual([]);
  });

  /** ⚠️ De must-allow: een beoordeelde uitzondering hoort níet elke dag te piepen. */
  it('laat een bekende uitzondering met rust', () => {
    const uit = meldingen(
      { ...leeg, ongeschreven: [{ tabel: 'groups', soort: 'UPDATE', kolommen: ['icon'] }] },
      lijsten,
    );

    expect(uit).toEqual([]);
  });

  it('meldt een dode kolom die niet op de lijst staat', () => {
    const uit = meldingen(
      { ...leeg, ongeschreven: [{ tabel: 'groups', soort: 'UPDATE', kolommen: ['verzonnen'] }] },
      lijsten,
    );

    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('groups.verzonnen');
  });

  it('splitst een dode grant op twee kolommen in twee meldingen', () => {
    const uit = meldingen(
      { ...leeg, ongeschreven: [{ tabel: 'groups', soort: 'UPDATE', kolommen: ['een', 'twee'] }] },
      lijsten,
    );

    expect(uit).toHaveLength(2);
  });

  it('meldt een onleesbaar pad dat niet op de lijst staat', () => {
    const uit = meldingen(
      { ...leeg, onleesbaar: [{ pad: 'src/nieuw.ts', tabel: 'goals', soort: 'insert', reden: 'iets' }] },
      lijsten,
    );

    expect(uit[0]).toContain('ongemeten is niet groen');
  });

  it('laat een bekend onleesbaar pad met rust', () => {
    const uit = meldingen(
      {
        ...leeg,
        onleesbaar: [
          { pad: 'src/modules/goals/interview.ts', tabel: 'goals', soort: 'update', reden: 'x' },
        ],
      },
      lijsten,
    );

    expect(uit).toEqual([]);
  });

  /**
   * ⚠️⚠️ **De toon is hier de belofte en niet de vondst — QS8-483.** Een kolom
   *    achter een blind pad is **niet beoordeeld**, en dat is iets anders dan
   *    dood. Beweert deze melding "die grant gebruikt niets", dan trekt de
   *    volgende lezer een grant in die het blinde pad wél nodig heeft — dezelfde
   *    klasse als de melding die bij PR #140 opdracht gaf een grendel te slopen.
   */
  it('meldt een onbeoordeelde kolom zonder te beweren dat hij dood is', () => {
    const uit = meldingen(
      {
        ...leeg,
        onbeoordeeld: [
          {
            tabel: 'goals',
            soort: 'INSERT',
            kolommen: ['title'],
            paden: [{ pad: 'src/a.ts', reden: 'geen objectliteraal' }],
          },
        ],
      },
      lijsten,
    );

    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('onbeoordeeld is niet groen');
    expect(uit[0]).toContain('`title`');
    // ⚠️ Het pad én zijn reden, want de lezer moet naar het pád en niet naar de grant.
    expect(uit[0]).toContain('src/a.ts');
    expect(uit[0]).toContain('geen objectliteraal');
    // ⚠️ **En nadrukkelijk níet de taal van een dode grant.** Deze tegentoets is
    //    de helft die de belofte draagt; zonder haar zou elke formulering slagen.
    expect(uit[0]).not.toContain('niets gebruikt');
  });

  /** ⚠️ Eén regel per paar, niet één per kolom — drie regels over hetzelfde blinde pad leer je overslaan. */
  it('bundelt twee onbeoordeelde kolommen van één paar in één melding', () => {
    const uit = meldingen(
      {
        ...leeg,
        onbeoordeeld: [
          {
            tabel: 'goals',
            soort: 'INSERT',
            kolommen: ['een', 'twee'],
            paden: [{ pad: 'src/a.ts', reden: 'x' }],
          },
        ],
      },
      lijsten,
    );

    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('`een`');
    expect(uit[0]).toContain('`twee`');
  });

  /**
   * ⚠️ **Een ijking die deze sleutel weglaat, mag niet omvallen.** De andere
   *    tests in dit blok geven `leeg` mee zonder `onbeoordeeld`; zou de standaard
   *    ontbreken, dan zijn ze rood om iets dat niets met hun onderwerp te maken
   *    heeft — en is de goedkoopste reparatie de sleutel overal invullen.
   */
  it('valt niet om als de aanroeper geen onbeoordeelde lijst meegeeft', () => {
    expect(meldingen(leeg, lijsten)).toEqual([]);
  });
});

describe('verlopenRegels', () => {
  /**
   * ⚠️ **Een verlopen uitzondering is een leugen in een grendel.** Hij zegt "dit
   *    is beoordeeld" over een toestand die niet meer bestaat, en dekt daarna de
   *    volgende bevinding op diezelfde plek stilletjes af.
   */
  it('meldt elke regel waarvoor geen bevinding meer bestaat', () => {
    const lijsten = {
      geenSchrijfpad: [{ tabel: 'groups', soort: 'UPDATE', kolom: 'icon', reden: 'x' }],
      nietTeLezen: [{ pad: 'src/a.ts', tabel: 'goals', reden: 'x' }],
      // ⚠️ Leeg en niet weggelaten — QS8-349: het type eist alle drie de registers.
      //    Een register dat je kunt vergeten, dekt stilzwijgend niets.
      geenAanroeper: [],
    };
    const uit = verlopenRegels({ ongeschreven: [], onleesbaar: [], ongemeten: {} }, lijsten);

    expect(uit).toHaveLength(2);
    expect(uit.some((r: string) => r.includes('GEEN_SCHRIJFPAD'))).toBe(true);
    expect(uit.some((r: string) => r.includes('NIET_TE_LEZEN'))).toBe(true);
  });

  /**
   * ⚠️ **Het gat dat de review vond, en het gevaarlijkste van deze PR.**
   *    `ongeschreven` zwijgt om drie redenen: de grant werd tabelbreed, er is
   *    geen grant, of één schrijfpad is onleesbaar. Zonder onderscheid leest
   *    `verlopenRegels()` alle drie als "wordt geschreven — haal de uitzondering
   *    weg". Nagespeeld: één onleesbare insert op `chat_messages` gaf de opdracht
   *    om de rij voor `system_event` te verwijderen — de kolom die CLAUDE.md met
   *    drie sloten bewaakt, omdat systeemberichten anders te vervalsen zijn.
   *
   *    **Een rode grendel die je vertelt een grendel te slopen, is erger dan geen
   *    grendel**, en een verkeerde instructie in een grendel wordt op een dag
   *    opgevolgd.
   */
  it('zegt "herzie" en niet "haal weg" als de tabel ongemeten is', () => {
    const lijsten = {
      geenSchrijfpad: [{ tabel: 'chat_messages', soort: 'INSERT', kolom: 'system_event', reden: 'x' }],
      nietTeLezen: [],
      // ⚠️ Leeg en niet weggelaten — QS8-349: het type eist alle drie de registers.
      //    Een register dat je kunt vergeten, dekt stilzwijgend niets.
      geenAanroeper: [],
    };
    const uit = verlopenRegels(
      {
        ongeschreven: [],
        onleesbaar: [],
        ongemeten: { 'chat_messages|INSERT': 'één schrijfpad naar deze tabel is niet te lezen' },
      },
      lijsten,
    );

    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('ongemeten');
    expect(uit[0]).not.toMatch(/wórdt geschreven/);
  });

  /** ⚠️ En zonder die reden is het wél gewoon verlopen — beide kanten. */
  it('zegt "haal weg" als er niets ongemeten is', () => {
    const lijsten = {
      geenSchrijfpad: [{ tabel: 'groups', soort: 'UPDATE', kolom: 'icon', reden: 'x' }],
      nietTeLezen: [],
      // ⚠️ Leeg en niet weggelaten — QS8-349: het type eist alle drie de registers.
      //    Een register dat je kunt vergeten, dekt stilzwijgend niets.
      geenAanroeper: [],
    };
    const uit = verlopenRegels({ ongeschreven: [], onleesbaar: [], ongemeten: {} }, lijsten);

    expect(uit[0]).toMatch(/wórdt geschreven/);
  });

  it('zwijgt over een regel die nog steeds een bevinding is', () => {
    const lijsten = {
      geenSchrijfpad: [{ tabel: 'groups', soort: 'UPDATE', kolom: 'icon', reden: 'x' }],
      nietTeLezen: [],
      // ⚠️ Leeg en niet weggelaten — QS8-349: het type eist alle drie de registers.
      //    Een register dat je kunt vergeten, dekt stilzwijgend niets.
      geenAanroeper: [],
    };
    const uit = verlopenRegels(
      { ongeschreven: [{ tabel: 'groups', soort: 'UPDATE', kolommen: ['icon'] }], onleesbaar: [], ongemeten: {} },
      lijsten,
    );

    expect(uit).toEqual([]);
  });

  /**
   * ⚠️⚠️ **De naad, en niet de twee kanten ervan — QS8-483, regel 18 vraag 1.**
   *    De test hierboven voedt `ongemeten` met de hand; die hieronder voedt
   *    `verlopenRegels()` met wat `beoordeelSchrijven()` er écht uit geeft. Dat
   *    verschil is de hele bewaking: wordt `ongemeten[sleutel]` ooit uit de tak
   *    `!g.volledig` gehaald — de verleiding nu diezelfde tak óók een bevinding
   *    oplevert — dan blijft de handgevoede test groen en valt deze om.
   */
  it('noemt een uitzondering achter een blind pad ongemeten, door de hele keten heen', () => {
    const bron = [
      `.from('goals').insert({ owner_id: u })`,
      `const patch = f(x);`,
      `supabase().from('goals').insert(patch)`,
    ].join('\n');
    const oordeel = beoordeelSchrijven({ acties: schrijfIn('a.ts', bron), rechten: RECHTEN_SCHRIJF });

    const uit = verlopenRegels(oordeel, {
      geenSchrijfpad: [{ tabel: 'goals', soort: 'INSERT', kolom: 'title', reden: 'x' }],
      nietTeLezen: [],
      geenAanroeper: [],
    });

    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('ongemeten');
    // ⚠️ De gevaarlijke uitkomst is de tegenovergestelde opdracht.
    expect(uit[0]).not.toContain('haal hem weg');
  });
});

/**
 * ⚠️ **De ijking tegen het échte project.** Verzonnen voorbeelden zijn groen op
 *    alles wat je bedacht hebt. Deze legt de controle de codebase voor die er
 *    werkelijk ligt — precies het gat dat `tekst:controle` maandenlang had.
 *
 * ⚠️ **Zonder database is dit ongemeten en niet groen**, want de grants staan
 *    niet in de code. Wat hier wél zonder database te toetsen is, is de leeskant
 *    van de schrijfkant: welke kolommen de codebase volgens deze controle
 *    schrijft, en waar ze niet te lezen zijn.
 */
describe('een grant zonder aanroeper — QS8-349', () => {
  /**
   * ⚠️ **Waarom dit blok bestaat, en het is een meting.** Tot 08-09-2026 zweeg
   *    deze controle over precies deze klasse: geen schrijfpad ⇒ `ongemeten` ⇒
   *    geen melding. 📏 Gevoed met de tien UPDATE-kolomgrants die
   *    `chat_messages` tot migratie 0193 had, en de schrijfpaden van de app
   *    ongewijzigd, gaf `meldingen()` een **lege lijst**. Dat is het mechanisme
   *    waardoor dat recht vier maanden bleef staan zonder aanroeper — gevonden
   *    door een mens die het schema las en niet door de controle die er precies
   *    voor bestaat (QS8-327).
   *
   * ⚠️ Eigen lijsten, om dezelfde reden als hierboven: `GEEN_AANROEPER` draagt
   *    achttien echte rijen, en die veranderen zodra iemand een scherm bouwt.
   */
  const lijsten = {
    geenSchrijfpad: [],
    nietTeLezen: [],
    // ⚠️ Mét `kolommen`, want een registerrij dekt kolommen en geen tabel — zie
    //    het geval 'meldt een kolom die er later bij komt' hieronder.
    geenAanroeper: [
      {
        tabel: 'reports',
        soort: 'INSERT',
        kolommen: ['reason', 'body'],
        reden: 'de policy weigert elke rij',
      },
    ],
  };

  it('meldt een kolomgrant op een tabel waar niets naartoe schrijft', () => {
    const oordeel = beoordeelSchrijven({
      acties: [],
      rechten: { chat_messages: { UPDATE: { breed: false, kolommen: ['body', 'attachment_url'] } } },
    });

    // ⚠️ `dbSchrijvers: null` is sinds QS8-573 onderdeel van de vorm, en het
    //    betekent hier *niet gevraagd* — deze aanroep geeft geen `schrijvers`
    //    mee. Dat is iets anders dan `[]`, en dat onderscheid hoort in de toets
    //    te staan in plaats van weggelaten te worden met een losser matcher.
    expect(oordeel.zonderAanroeper).toEqual([
      {
        tabel: 'chat_messages',
        soort: 'UPDATE',
        kolommen: ['body', 'attachment_url'],
        dbSchrijvers: null,
      },
    ]);
    expect(meldingen(oordeel, lijsten)).toHaveLength(1);
    expect(meldingen(oordeel, lijsten)[0]).toContain('chat_messages');
  });

  /** ⚠️ De must-allow: een beoordeeld paar hoort niet elke dag te piepen. */
  it('laat een paar met rust dat in `GEEN_AANROEPER` staat', () => {
    const oordeel = beoordeelSchrijven({
      acties: [],
      rechten: { reports: { INSERT: { breed: false, kolommen: ['reason', 'body'] } } },
    });

    expect(oordeel.zonderAanroeper).toHaveLength(1);
    expect(meldingen(oordeel, lijsten)).toEqual([]);
  });

  /**
   * ⚠️ **De tweede must-allow, en die is er om de grens scherp te houden.** Geen
   *    kolomgrant is geen bevinding maar een lege verzameling: er valt niets dood
   *    te zijn. Zonder deze regel zou "meld alles zonder schrijfpad" ook groen
   *    zijn, en dan meldt de controle 46 tabellen die niets uitdelen — precies de
   *    ruis die je hem leert negeren.
   */
  it('zwijgt over een tabel die helemaal geen kolomgrant heeft', () => {
    const oordeel = beoordeelSchrijven({
      acties: [],
      rechten: { points_ledger: { INSERT: { breed: false, kolommen: [] } } },
    });

    expect(oordeel.zonderAanroeper).toEqual([]);
    expect(meldingen(oordeel, lijsten)).toEqual([]);
  });

  /**
   * ⚠️ **De derde must-allow: mét een schrijfpad is dit een ándere bevinding.**
   *    Dan gaat de kolom door `ongeschreven` en niet door `zonderAanroeper` —
   *    twee klassen die niet mogen samenvallen, want de opdracht verschilt
   *    ("trek de kolom in" tegen "trek de grant in of registreer het paar").
   */
  it('rekent een dode kolom mét schrijfpad niet tot deze klasse', () => {
    const oordeel = beoordeelSchrijven({
      acties: schrijfIn('a.ts', `.from('reports').insert({ reason: r })`),
      rechten: { reports: { INSERT: { breed: false, kolommen: ['reason', 'body'] } } },
    });

    expect(oordeel.zonderAanroeper, 'er is een schrijfpad, dus dit is deze klasse niet').toEqual([]);
    expect(oordeel.ongeschreven).toEqual([{ tabel: 'reports', soort: 'INSERT', kolommen: ['body'] }]);
  });

  it('meldt een kolom die er later bij komt op een geregistreerd paar', () => {
    // ⚠️⚠️ **Het gat dat de security-review op deze PR mat.** Het register stond
    //    eerst per `tabel|soort`, dus één rij dekte élke kolom die er later bij
    //    kwam. 📏 Gemeten met precies de gevaarlijke kolom — `grant update
    //    (status) on weekly_goals` — en de controle bleef groen, terwijl een
    //    client daarmee zijn weekdoel op `approved` kan zetten.
    const oordeel = beoordeelSchrijven({
      acties: [],
      rechten: { reports: { INSERT: { breed: false, kolommen: ['reason', 'body', 'status'] } } },
    });

    const uit = meldingen(oordeel, lijsten);
    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('status');
    expect(uit[0], 'de melding hoort te zeggen dat de rij bestáát maar niet dekt').toContain(
      'niet beoordeeld',
    );
  });

  it('meldt een tabelbrede grant, ook als het paar geregistreerd is', () => {
    // ⚠️ **De controle zweeg het hardst bij de ergste fout.** 📏 `grant insert on
    //    points_ledger to authenticated` — tabelbreed op het puntenboek — gaf
    //    geen enkele melding. Een tabelbrede grant dekt élke kolom die de tabel
    //    ooit krijgt en is dus niet per kolom te beoordelen; een registerrij mag
    //    hem daarom niet afdekken.
    const oordeel = beoordeelSchrijven({
      acties: [],
      rechten: { reports: { INSERT: { breed: true, kolommen: [] } } },
    });

    const uit = meldingen(oordeel, lijsten);
    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('tabelbrede');
  });

  it('meldt een regel in `GEEN_AANROEPER` die geen bevinding meer is', () => {
    // ⚠️ De ratel de andere kant op. Zonder deze lus is registreren een deur die
    //    maar één kant op gaat, en dekt een verlopen rij de vólgende bevinding op
    //    diezelfde plek af.
    const oordeel = beoordeelSchrijven({
      acties: schrijfIn('a.ts', `.from('reports').insert({ reason: r })`),
      rechten: { reports: { INSERT: { breed: false, kolommen: ['reason'] } } },
    });

    const uit = verlopenRegels(oordeel, lijsten);
    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('er is een schrijfpad bijgekomen');
  });

  it('zegt bij een verlopen regel wélke van de twee redenen het is', () => {
    // ⚠️ Grant ingetrokken is iets anders dan "er is een schrijfpad bijgekomen",
    //    en de tekst moet dat zeggen — anders zoekt de lezer de verkeerde kant op.
    const oordeel = beoordeelSchrijven({
      acties: [],
      rechten: { reports: { INSERT: { breed: false, kolommen: [] } } },
    });

    const uit = verlopenRegels(oordeel, lijsten);
    expect(uit).toHaveLength(1);
    expect(uit[0]).toContain('er is geen kolomgrant');
  });
});

describe('de echte codebase', () => {
  const WORTEL = join(__dirname, '..', '..');

  /**
   * ⚠️ **Via `bronbestanden()` en `schrijfacties()` uit het script zélf**, en niet
   *    via een eigen kopie ervan. Die kopie stond hier tot de review op PR #140,
   *    en toen bleek waarom dat niet werkt: haal je in `schrijfacties()` het
   *    `schemas`-argument weg, dan mist de échte controle `goals.ritme` — de
   *    bevinding waar dit hele issue voor bestaat — en blijft élke test hier
   *    groen, want het blok bouwde zijn eigen schema-map. Regel 18 vraag 3, met
   *    een gemeten antwoord.
   */
  const acties: Actie[] = alsActies(
    schrijfacties(bronbestanden(), (pad: string) => readFileSync(pad, 'utf8')),
  );

  const van = (tabel: string, soort: string): Actie[] =>
    acties.filter((a) => a.tabel === tabel && a.soort === soort);

  /**
   * ⚠️ **Gelijkheid en geen ondergrens, en dat verschil is de hele test.** Hier
   *    stond `toBeGreaterThanOrEqual(27)` met erboven de zin "zakt dit getal, dan
   *    is er een vorm bijgekomen die deze controle niet leest". Dat is precies
   *    wat een ondergrens *niet* meet: een onzichtbare schrijfactie verlaagt de
   *    teller niet, hij verhoogt hem gewoon niet. De test bleef dan groen terwijl
   *    de belofte brak — regel 18 vraag 3, en vraag 4 erbij, want hij greep naar
   *    een aantal in plaats van naar de belofte.
   *
   *    De tweede telling is onafhankelijk: een kale grep over dezelfde bestanden.
   *    Die kent de parser niet en kan dus niet met hem meebewegen.
   *
   * ⚠️⚠️ **Maar commentaar gaat er eerst af, en dat is sinds QS8-474 zo.** 📏 De
   *    kop van `src/modules/helden/heldprofiel.ts` legt uit dat `.upsert()` op
   *    `hero_profiles` niet werkt — met de gemeten 42501 erbij — en dáárop telde
   *    deze grep een schrijfactie die er niet is. De test werd rood met de tekst
   *    *"een schrijfactie die de parser niet ziet"*, terwijl er geen schrijfactie
   *    was. Dat is erger dan geen melding: hij stuurt de lezer naar de parser
   *    terwijl het probleem in zijn eigen telling zit.
   *
   *    Zelfde klasse als `held.strix.naam` bij QS8-469, dat in een comment stond
   *    en daardoor als aanroeper telde. En juist hier is het duur: een comment
   *    dat wáárschuwt voor een schrijfvorm, is precies het comment dat je wilt
   *    kunnen schrijven.
   *
   * ⚠️ De onafhankelijkheid blijft overeind — `zonderCommentaar()` is een
   *    gedeelde knip met een eigen toets en weet niets van deze parser. Knipt
   *    hij ooit te veel weg, dan zakt dit getal en wordt de test rood; dat is de
   *    veilige kant.
   */
  it('vindt élke PostgREST-schrijfketen in src en app', () => {
    const geteld = bronbestanden()
      .map(
        (pad: string) =>
          zonderCommentaar(readFileSync(pad, 'utf8')).match(/\.(insert|update|upsert)\(/g) ?? [],
      )
      .reduce((n: number, m: RegExpMatchArray | string[]) => n + m.length, 0);

    expect(
      acties.length,
      'een schrijfactie die de parser niet ziet, telt hier niet mee — en dan zwijgt ' +
        'de controle over die tabel in béide richtingen',
    ).toBe(geteld);
  });

  /** ⚠️ Zonder deze regel bewaakt de test hierboven een leeg getal. */
  it('vindt er meer dan een handvol', () => {
    expect(acties.length).toBeGreaterThan(20);
  });

  /**
   * ⚠️ **Het geval van 0140, in het echt.** `ritme` staat nergens in de aanroep:
   *    hij komt uitsluitend uit `doelSchema` via de spread. Leest de controle die
   *    spread niet, dan is dit precies de kolom die hij mist — en dan is dit
   *    issue voor niets gebouwd.
   */
  it('ziet `ritme` in de insert op goals, hoewel het er niet staat', () => {
    expect(van('goals', 'insert')[0]?.kolommen).toContain('ritme');
  });

  /**
   * ⚠️ **De keten van QS8-253 is gesloten — QS8-260.** Deze test stond
   *    omgedraaid: hij eiste dat `maakWeekdoel()` de twee dagvelden **niet**
   *    schrijft, want de grant erop was dood hout zolang geen enkel scherm ze
   *    meegaf.
   *
   *    Waaróm hij zo stond, hoort hier te blijven staan. Een eerdere versie van
   *    de QS8-258-PR zette de kolommen in de insert en maakte daarmee de
   *    `GEEN_SCHRIJFPAD`-melding stil, zonder dat er ooit een getal in kon komen:
   *    geen enkel scherm gaf ze mee en `weekdoelSchema` heeft `.default(null)`.
   *    **De dode-houtrichting toetst of een kolomnaam vóórkomt, niet of er een
   *    pad is dat er een waarde in stopt** — een kolom in een literaal zetten is
   *    dus de goedkoopste manier om zo'n melding te doven.
   *
   *    Sinds QS8-260 is er wél een pad: het weekdoelformulier vraagt de dagen en
   *    `maakWeekdoel()` geeft ze door. De test kijkt daarom nu de andere kant op.
   *    Hij bewaakt daarmee nog steeds niet dat er een schérm is — dat kán deze
   *    controle niet zien — maar wel dat de doorgifte er is; het scherm zelf
   *    hangt aan `tests/beloftes/bereikbaar.test.ts`.
   */
  it.each(['floor_days', 'ceiling_days'])('schrijft %s naar weekly_goals — QS8-260', (kolom) => {
    expect(van('weekly_goals', 'insert')[0]?.kolommen).toContain(kolom);
  });

  it.each(['floor_days', 'ceiling_days'])('schrijft %s naar weekly_plan_steps, nieuw en bijgesteld — QS8-990', (kolom) => {
    expect(van('weekly_plan_steps', 'insert')[0]?.kolommen).toContain(kolom);
    expect(van('weekly_plan_steps', 'update').some((a) => a.kolommen?.includes(kolom))).toBe(true);
  });

  /**
   * ⚠️ De lijst is uitputtend en geen ondergrens: komt er een derde onleesbare
   *    vorm bij, dan hoort die beoordeeld te worden en niet meegeteld.
   */
  it('leest de kolommen van elke schrijfactie op twee na', () => {
    const onleesbaar = acties.filter((a) => a.kolommen === null);

    expect(onleesbaar.map((a) => a.pad).sort()).toEqual([
      'src/modules/ai/plan-toepassen.ts',
      'src/modules/goals/interview.ts',
    ]);
  });

  /**
   * ⚠️ **De vorm van de uitzonderingslijsten, tegen het echte project.** De
   *    unittests hierboven voeden hun eigen lijsten — anders hangen ze aan
   *    productiegegevens en breken ze zodra iemand `groups.icon` gaat schrijven.
   *    Wat dán niemand meer toetst is of de échte lijsten kloppen van vorm, en
   *    dat is wat hier staat.
   */
  it('schrijft elk pad in NIET_TE_LEZEN met schuine strepen', () => {
    for (const regel of NIET_TE_LEZEN) {
      expect(regel.pad, `${regel.pad} — vergelijk met bronnaam(), die normaliseert`).not.toContain(
        '\\',
      );
      expect(regel.reden.length).toBeGreaterThan(20);
    }
  });

  it('geeft elke regel in GEEN_SCHRIJFPAD een reden', () => {
    for (const regel of GEEN_SCHRIJFPAD) {
      expect(regel.reden.length, `${regel.tabel}.${regel.kolom} staat er zonder reden`).toBeGreaterThan(
        20,
      );
    }
  });

  /** ⚠️ Op Windows levert `relative()` backslashes; de lijsten gebruiken `/`. */
  it('normaliseert een pad naar de vorm die de lijsten opschrijven', () => {
    expect(bronnaam(join(WORTEL, 'src', 'modules', 'goals', 'interview.ts'))).toBe(
      'src/modules/goals/interview.ts',
    );
  });
});

describe('de vragen lezen het effectieve recht en niet de boekhouding — QS8-334', () => {
  // ⚠️ **Dit is een tekstuele grendel, en dat is hier met opzet.** De SQL is niet
  //    te voeden zoals de ontleders hierboven: hij draait tegen een database of
  //    hij draait niet. Wat wél vast te leggen valt is de vórm, en precies die
  //    vorm was het defect: een filter op `grantee = 'authenticated'` mist een
  //    recht dat via `grant … to public` is uitgedeeld, want dat staat op de rij
  //    `grantee = 'PUBLIC'` terwijl het wél voor `authenticated` geldt.
  //
  // 📏 Gemeten op de lokale stack vóór de reparatie:
  //    `grant update (goal_id) on public.commitments to public` liet deze
  //    controle groen terwijl `has_column_privilege` `t` gaf.
  //
  // ⚠️ Spiegelbeeld van onwrikbare regel 4: daar leest `revoke … from public,
  //    anon` als "van iedereen" en houdt precies `authenticated` over; hier leest
  //    `grant … to public` als onschuldig en is hij onzichtbaar. Wie deze test
  //    rood ziet omdat hij een grantee-filter terugzet, leest eerst QS8-334.
  it.each([
    ['de leeskant', VRAAG],
    ['de schrijfkant', SCHRIJFVRAAG],
  ])('%s vraagt has_column_privilege', (_naam, vraag) => {
    expect(vraag).toContain('has_column_privilege');
  });

  it.each([
    ['de leeskant', VRAAG],
    ['de schrijfkant', SCHRIJFVRAAG],
  ])('%s filtert niet op een grantee-naam', (_naam, vraag) => {
    expect(vraag).not.toMatch(/grantee\s*=/);
  });
});

/**
 * De tegenvraag van QS8-573 — rij 634 van `docs/ENGINEER-REVIEW.md`.
 *
 * ⚠️⚠️ **Beide helften staan hieronder, en de tweede draagt de reparatie.** Een
 *    melding die zegt *"de database schrijft hier"* waar dat niet zo is, praat de
 *    lezer van een échte dode grant af — en dat is precies wat er gebeurt als de
 *    tabelnaam in een **comment** meetelt.
 */
describe('ontleedSchrijvers', () => {
  it('leest een paar met schrijvers en een paar zonder', () => {
    expect(ontleedSchrijvers('groups|INSERT|create_group\ngroups|UPDATE|\n')).toEqual({
      'groups|INSERT': ['create_group'],
      'groups|UPDATE': [],
    });
  });

  it('splitst meerdere schrijvers', () => {
    const uit = ontleedSchrijvers('group_members|UPDATE|verlaat_groep,verwijder_lid\n');

    expect(uit['group_members|UPDATE']).toEqual(['verlaat_groep', 'verwijder_lid']);
  });

  /** ⚠️ Een halve regel is een fout en geen lege lijst — zelfde vorm als `ontleedSchrijfrechten()`. */
  it('werpt op een onleesbare regel in plaats van hem als leeg te lezen', () => {
    expect(() => ontleedSchrijvers('groups|INSERT\n')).toThrow(/onleesbare regel/);
  });
});

describe('geenClientSchrijver — welk van de drie gevallen', () => {
  it('zegt "dood hout" als de database er ook niet naar schrijft', () => {
    const uit = geenClientSchrijver({ 'reports|UPDATE': [] }, 'reports|UPDATE');

    expect(uit.dbSchrijvers).toEqual([]);
    expect(uit.reden).toContain('geen enkele databasefunctie ook');
  });

  /**
   * ⚠️⚠️ **Het geval dat 21 tests kostte.** `group_members` UPDATE: niets in
   *    `src/` of `app/` schrijft ernaar, en de database wél.
   */
  it('noemt de databaseschrijvers als die er zijn', () => {
    const uit = geenClientSchrijver(
      { 'group_members|UPDATE': ['beslis_lidmaatschapsverzoek', 'verlaat_groep'] },
      'group_members|UPDATE',
    );

    expect(uit.dbSchrijvers).toEqual(['beslis_lidmaatschapsverzoek', 'verlaat_groep']);
    expect(uit.reden).toContain('2 databasefunctie(s) wél');
  });

  /**
   * ⚠️ **Ongemeten is niet hetzelfde als niemand.** Zonder database is er geen
   *    antwoord, en dan mag de melding niet klinken alsof er wél gemeten is.
   */
  it('zegt dat er niet gevraagd is als het paar ontbreekt', () => {
    const uit = geenClientSchrijver({}, 'groups|INSERT');

    expect(uit.dbSchrijvers).toBeNull();
    expect(uit.reden).toContain('niet bevraagd');
  });
});

describe('SCHRIJVERVRAAG — de vorm van de vraag', () => {
  /**
   * ⚠️⚠️ **Zonder deze knip telt een comment als schrijver.** `prosrc` bevat het
   *    commentaar, en dit project schrijft er veel. Dit is de grendel die de hele
   *    reparatie draagt; hem weglaten laat de controle "de database schrijft
   *    hier" zeggen over een functie die dat juist níet doet.
   */
  it('knipt commentaar weg vóór hij naar een schrijver zoekt', () => {
    expect(SCHRIJVERVRAAG).toContain('code_zonder_commentaar(p.prosrc)');
  });

  /**
   * ⚠️ `as materialized` is een meting en geen smaak: 📏 zonder dat woord voert
   *    Postgres de scanner per join-poging opnieuw uit en liep dezelfde vraag na
   *    twee minuten nog; mét duurt hij 11 seconden.
   */
  it('rekent de knip één keer uit', () => {
    expect(SCHRIJVERVRAAG).toContain('as materialized');
  });

  /**
   * ⚠️⚠️ **`\M` sluit de tabelnaam af.** Zonder die grens telt `update groups`
   *    ook als schrijver van `group_members`, en dan draagt élk paar op een
   *    tabel met een langere naamgenoot een schrijver die er niet is.
   */
  it('sluit de tabelnaam af, zodat `groups` geen `group_members` matcht', () => {
    expect(SCHRIJVERVRAAG).toContain(String.raw`|| '\M'`);
  });
});

describe('beoordeelSchrijven met de tegenvraag', () => {
  const RECHTEN = {
    group_members: { UPDATE: { kolommen: ['role', 'status'], totaal: 6, breed: false } },
  };

  it('hangt de databaseschrijvers aan het paar zonder clientschrijver', () => {
    const uit = beoordeelSchrijven({
      acties: [],
      rechten: RECHTEN,
      schrijvers: { 'group_members|UPDATE': ['verlaat_groep'] },
    });

    expect(uit.zonderAanroeper[0]?.dbSchrijvers).toEqual(['verlaat_groep']);
    expect(uit.ongemeten['group_members|UPDATE']).toContain('1 databasefunctie(s) wél');
  });

  /** ⚠️ De must-allow: een paar zonder enige schrijver blijft gewoon dood hout. */
  it('laat een paar zonder enige schrijver dood hout heten', () => {
    const uit = beoordeelSchrijven({
      acties: [],
      rechten: RECHTEN,
      schrijvers: { 'group_members|UPDATE': [] },
    });

    expect(uit.zonderAanroeper[0]?.dbSchrijvers).toEqual([]);
    expect(uit.ongemeten['group_members|UPDATE']).toContain('geen enkele databasefunctie ook');
  });

  /** ⚠️ Zonder `schrijvers` verandert er niets aan wélke paren gemeld worden. */
  it('meldt hetzelfde paar ook zonder database, met een andere reden', () => {
    const uit = beoordeelSchrijven({ acties: [], rechten: RECHTEN });

    expect(uit.zonderAanroeper).toHaveLength(1);
    expect(uit.ongemeten['group_members|UPDATE']).toContain('niet bevraagd');
  });
});

// ---------------------------------------------------------------------------

/**
 * De leeskant knipt ook — QS8-567, en dit is een correctie op die reparatie zelf.
 *
 * ⚠️⚠️ **Waarom dit er later bij kwam.** De eerste versie knipte alleen in
 *    `velduitLokaal()` (de schrijfkant). Daarmee gold dit bestand voor de nieuwe
 *    helft van `knip:controle` als "knipt" — want die kijkt naar de import — en
 *    de leeskant bleef ruw lezen met een pas die niet meer verliep.
 *
 *    Dat is exact het neveneffect-in-plaats-van-eigenschap waar QS8-567 over
 *    gaat, nu in de reparatie van QS8-567. Aangewezen door de security-review,
 *    zelf nagemeten.
 *
 * 📏 De gevaarlijke vorm, gemeten vóór de knip:
 *
 *      "// vroeger: .from('goals')\nconst r = await q.select('secret');"
 *        → { tabel: 'goals', kolommen: ['secret'] }
 *
 *    De tabelnaam kwam uit een comment, de kolom uit échte code, en de selectie
 *    werd tegen de grant van de **verkeerde tabel** gelegd. Dat faalt open.
 *
 * 📏 En de reparatie kost niets: 71 selecties en 33 schrijfacties, gelijk aan
 *    `main`.
 */
describe('selectiesIn knipt commentaar weg', () => {
  it('leest een échte selectie gewoon', () => {
    expect(selectiesIn('x.ts', "const r = await sb.from('goals').select('title');")).toEqual([
      { pad: 'x.ts', tabel: 'goals', kolommen: ['title'], alles: false },
    ]);
  });

  it('telt een uitgecommentarieerde keten niet mee', () => {
    expect(selectiesIn('x.ts', "// vroeger: .from('goals').select('*')")).toEqual([]);
  });

  it('plakt een kolom uit code niet aan een tabelnaam uit commentaar', () => {
    const bron = "// vroeger: .from('goals')\nconst r = await q.select('secret');";
    expect(selectiesIn('x.ts', bron)).toEqual([]);
  });
});

/**
 * De ijking van de tabelbrede grant — QS8-592.
 *
 * ⚠️⚠️ **Deze bevinding had geen toets voor het geval dat ertoe deed, en dat is
 *    hoe de fout kon ontstaan.** De `breed`-melding zat in
 *    `zonderAanroeperMeldingen()` en dus achter dezelfde voorwaarde als de rest
 *    van die functie: *niets in `src/` of `app/` schrijft naar deze tabel*.
 *    Daarmee meldde de controle een tabelbrede grant alléén op een tabel die de
 *    app níet gebruikt, en zweeg hij zodra de client er actief naartoe schreef.
 *    📏 Gemeten op 22-09-2026 met één tabelbrede INSERT-grant op
 *    `points_ledger`: mét schrijver **nul** bevindingen, zonder schrijver één.
 *
 *    Er stónd wél een toets op de melding zelf: *"meldt een tabelbrede grant, ook
 *    als het paar geregistreerd is"* (QS8-349). Hij voedde `acties: []`, dus
 *    precies het geval dat werkte. Daarom bleef de hele suite groen bij het
 *    verplaatsen: er was geen toets met een **schrijver**.
 *
 *    📏 Nagemeten op 05-10-2026 (QS8-640) met de regel
 *    `uit.push(...tabelbredeMeldingen(tabelbreed))` uitgezet: **vier** toetsen
 *    vallen om — de bestaande van QS8-349 en de drie hieronder. Zonder de drie
 *    hieronder was het er één geweest, en dat was het geval zonder schrijver.
 */
describe('tabelbrede grants — QS8-592', () => {
  const BREED = { kolommen: ['id', 'user_id', 'punten', 'reden'], breed: true };
  const SCHRIJFT = {
    pad: 'src/modules/points/api.ts',
    tabel: 'points_ledger',
    soort: 'INSERT',
    rechten: ['INSERT'],
    kolommen: ['punten'],
  };
  const LEEG = { geenSchrijfpad: [], geenAanroeper: [], nietTeLezen: [] };

  const oordeelMet = (acties: unknown[]) =>
    beoordeelSchrijven({
      acties,
      rechten: { points_ledger: { INSERT: BREED } },
    } as never) as never as { tabelbreed: { geschreven: boolean }[] };

  // ⚠️ **De must-find die dit issue is.** Hiervóór was dit nul.
  it('meldt een tabelbrede grant óók als de app naar die tabel schrijft', () => {
    const oordeel = oordeelMet([SCHRIJFT]);
    expect(oordeel.tabelbreed).toEqual([
      { tabel: 'points_ledger', soort: 'INSERT', geschreven: true },
    ]);
    expect(meldingen(oordeel as never, LEEG as never)).toHaveLength(1);
  });

  it('meldt hem nog steeds als niemand naar die tabel schrijft', () => {
    const oordeel = oordeelMet([]);
    expect(oordeel.tabelbreed).toEqual([
      { tabel: 'points_ledger', soort: 'INSERT', geschreven: false },
    ]);
    expect(meldingen(oordeel as never, LEEG as never)).toHaveLength(1);
  });

  // ⚠️⚠️ **Twee gevallen, twee teksten, en dat is geen opmaak.** Zonder
  //    schrijfpad is dit dood hout en is de opdracht "trek hem in"; mét
  //    schrijfpad is de grant in gebruik en is het probleem dat hij élke kolom
  //    onzichtbaar maakt. Eén tekst voor allebei stuurt de helft van de lezers de
  //    verkeerde kant op — de klasse van QS8-268.
  it('zegt bij een grant die in gebruik is iets anders dan bij dood hout', () => {
    const inGebruik = tabelbredeMeldingen([
      { tabel: 'points_ledger', soort: 'INSERT', geschreven: true },
    ])[0];
    const doodHout = tabelbredeMeldingen([
      { tabel: 'points_ledger', soort: 'INSERT', geschreven: false },
    ])[0];

    expect(inGebruik).toContain('onzichtbaar voor deze controle');
    expect(inGebruik).toContain('die de server hoort te zetten');
    expect(doodHout).toContain('niets in `src/`');
    expect(doodHout).toContain('trek hem in');
    expect(inGebruik).not.toEqual(doodHout);
  });

  // ⚠️ Een registerrij mag dit niet afdekken: een tabelbrede grant dekt élke
  //    kolom die de tabel óóit krijgt, dus er valt per kolom niets te beoordelen.
  it('laat zich niet afdekken door een registerrij', () => {
    const oordeel = oordeelMet([SCHRIJFT]);
    const register = {
      geenSchrijfpad: [],
      geenAanroeper: [{ tabel: 'points_ledger', soort: 'INSERT', reden: 'beoordeeld' }],
      nietTeLezen: [],
    };
    expect(meldingen(oordeel as never, register as never)).toHaveLength(1);
  });

  // ⚠️ Must-allow. Een versmalde grant is géén tabelbrede grant, en een controle
  //    die élke grant meldt leer je te negeren.
  it('laat een versmalde grant met rust', () => {
    const oordeel = beoordeelSchrijven({
      acties: [SCHRIJFT],
      rechten: { points_ledger: { INSERT: { kolommen: ['punten'], breed: false } } },
    } as never) as never as { tabelbreed: unknown[] };
    expect(oordeel.tabelbreed).toEqual([]);
  });

  it('meldt niets als er helemaal geen grant is', () => {
    const oordeel = beoordeelSchrijven({
      acties: [],
      rechten: { points_ledger: { INSERT: { kolommen: [], breed: false } } },
    } as never) as never as { tabelbreed: unknown[] };
    expect(oordeel.tabelbreed).toEqual([]);
  });

  it('geeft een lege lijst terug als de sleutel ontbreekt — geen crash', () => {
    expect(tabelbredeMeldingen([])).toEqual([]);
  });
});
