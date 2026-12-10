import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  beoordeel,
  hoofd,
  noemtNet,
  ontleed,
  raaktNet,
  REGISTER,
  roeptAan,
} from '../../scripts/netaanroep-controle.mjs';

/**
 * `netaanroep:controle` — QS8-893, optie 3.
 *
 * ⚠️ **De belofte is "geen client komt langs welke route ook bij `net`", niet "de
 *    regex vindt `net.`".** Daarom staan hier vier lagen los: de herkenning
 *    (`noemtNet`, `roeptAan`), de aanroepgraaf (`raaktNet`), het oordeel over
 *    bereikbaarheid (`beoordeel`) en de keten van psql-uitvoer tot exitcode
 *    (`hoofd`). Elke laag heeft vormen die hij moet vinden én vormen die hij met
 *    rust moet laten.
 *
 * ⚠️ De gevallen onder *beoordeel* met "security-review" erin komen uit de review
 *    van 10-12-2026 op de eerste versie. Die versie was op elk ervan groen.
 */

const S = '\x02';
const R = '\x03';

type Rij = ReturnType<typeof ontleed>[number];

function rij(deel: Partial<Rij> & { naam: string; bron: string }): Rij {
  return {
    soort: 'functie',
    anon: false,
    authenticated: false,
    triggerSchrijfbaar: false,
    hangtAanNet: false,
    ...deel,
  };
}

function psqlRij(r: Rij): string {
  const jn = (b: boolean) => (b ? 'ja' : 'nee');
  return (
    [r.soort, r.naam, jn(r.anon), jn(r.authenticated), jn(r.triggerSchrijfbaar), jn(r.hangtAanNet), r.bron].join(
      S,
    ) + R
  );
}

describe('noemtNet — vindt', () => {
  it.each([
    ['een gewone aanroep', 'select net.http_post(url := x);'],
    ['hoofdletters', 'PERFORM NET.HTTP_GET(x);'],
    ['aanhalingstekens om het schema', 'select "net".http_post(x);'],
    ['aanhalingstekens om beide', 'select "net"."http_post"(x);'],
    ['witruimte rond de punt', 'select net . http_post(x);'],
    ['de wachtrij', 'select headers from net.http_request_queue;'],
    ['de antwoordtabel', 'select * from net._http_response;'],
    ['een letterlijke string in dynamische SQL', "execute 'select net.http_post($1)' using x;"],
    ['aan het begin van de bron', 'net.http_get(x)'],
    ['na een haakje', 'perform (net.http_get(x));'],
    ['na een -- binnen een string', "select 'a--b', net.http_post(x);"],
    ['een aanroep zonder schema (zoekpad)', 'perform http_post(p_url, p_body);'],
    ['een aanroep zonder schema met witruimte', 'perform http_get (x);'],
    ['de wachtrij zonder schema', 'select headers from http_request_queue;'],
    ['de antwoordtabel zonder schema', 'delete from _http_response;'],
  ])('%s', (_naam, bron) => {
    expect(noemtNet(bron)).toBe(true);
  });
});

describe('noemtNet — laat met rust', () => {
  it.each([
    ['een ander woord dat op net eindigt', 'select internet.x, planet.y from t;'],
    ['een kolom die net heet', 'select t.net.waarde from t;'],
    ['een kolom net zonder schema-punt', 'select net from t;'],
    ['een regelcommentaar', 'select 1; -- roep nooit net.http_post aan'],
    ['een blokcommentaar', 'select 1; /* net.http_get is verboden */'],
    ['het woord netto', 'select netto.bedrag from x;'],
    ['een schemanaam die met net begint', 'select netwerk.f();'],
    ['een lege bron', ''],
    ['een -- binnen een string gevolgd door net in commentaar', "select '--'; -- net.http_post"],
    ['een variabele http_get zonder haakje', 'v_http_get := 1; select http_get_teller from t;'],
    ['een eigen functie met http_get in de naam', 'select mijn_http_get(x), http_getter(y);'],
    ['een eigen tabel die op de wachtrij lijkt', 'select * from http_request_queue_archief;'],
    ['de naam in een ander schema', 'select public.http_post_log(x);'],
  ])('%s', (_naam, bron) => {
    expect(noemtNet(bron)).toBe(false);
  });
});

describe('roeptAan', () => {
  const namen = new Set(['roep_uurjob_aan']);

  it.each([
    ['een aanroep', 'perform roep_uurjob_aan(p_job);'],
    ['met schema', 'select public.roep_uurjob_aan($1);'],
    ['met aanhalingstekens', 'select "roep_uurjob_aan"(x);'],
  ])('vindt %s', (_naam, bron) => {
    expect(roeptAan(bron, namen)).toBe(true);
  });

  it.each([
    ['een langere naam', 'perform roep_uurjob_aan_oud(x);'],
    ['een naam die ermee eindigt', 'perform mijn_roep_uurjob_aan(x);'],
    ['de naam zonder haakje', "raise notice 'roep_uurjob_aan';"],
    ['de naam in commentaar', '-- roep_uurjob_aan(x)'],
  ])('laat %s met rust', (_naam, bron) => {
    expect(roeptAan(bron, namen)).toBe(false);
  });

  it('zegt nee zonder namen', () => {
    expect(roeptAan('select f();', new Set())).toBe(false);
  });
});

describe('ontleed', () => {
  it('leest alle zeven velden', () => {
    const r = rij({ naam: 'public.f(text)', anon: true, triggerSchrijfbaar: true, bron: 'select 1;' });
    const v = rij({ soort: 'view', naam: 'public.v', authenticated: true, hangtAanNet: true, bron: 'SELECT 1' });
    expect(ontleed(`${psqlRij(r)}\n${psqlRij(v)}`)).toEqual([r, v]);
  });

  it('houdt een bron met de scheiding erin heel', () => {
    expect(ontleed(psqlRij(rij({ naam: 'public.f()', bron: `a${S}b` })))[0]?.bron).toBe(`a${S}b`);
  });
});

describe('raaktNet — de aanroepgraaf', () => {
  it('volgt een keten van twee schakels', () => {
    const g = rij({ naam: 'private.g()', bron: 'perform net.http_post(x);' });
    const f = rij({ naam: 'public.f(text)', bron: 'return private.g();' });
    const e = rij({ naam: 'public.e()', bron: 'perform f($1);' });
    const los = rij({ naam: 'public.los()', bron: 'select 1;' });
    expect(raaktNet([e, los, f, g])).toEqual(new Set([g, f, e]));
  });

  it('volgt een view die een geraakte functie aanroept', () => {
    const g = rij({ naam: 'public.g()', bron: 'perform net.http_get(x);' });
    const v = rij({ soort: 'view', naam: 'public.v', bron: 'SELECT g() AS x' });
    expect(raaktNet([g, v]).has(v)).toBe(true);
  });

  it('gebruikt de naam van een view niet als functienaam', () => {
    const v = rij({ soort: 'view', naam: 'public.v', hangtAanNet: true, bron: 'SELECT 1' });
    const f = rij({ naam: 'public.f()', bron: 'select v(1);' });
    expect(raaktNet([v, f]).has(f)).toBe(false);
  });
});

describe('beoordeel', () => {
  it('meldt een functie die net noemt en die authenticated mag uitvoeren', () => {
    const { lekt } = beoordeel(
      [rij({ naam: 'public.proxy(text)', authenticated: true, bron: 'select net.http_post(p_url);' })],
      new Map(),
    );
    expect(lekt).toEqual([{ soort: 'functie', naam: 'public.proxy(text)', rollen: ['authenticated'] }]);
  });

  it('meldt ook anon, en noemt beide rollen', () => {
    const { lekt } = beoordeel(
      [rij({ naam: 'public.proxy()', anon: true, authenticated: true, bron: 'select net.http_get(x);' })],
      new Map(),
    );
    expect(lekt[0]?.rollen).toEqual(['anon', 'authenticated']);
  });

  it('meldt een view die via pg_depend aan net hangt, ook als de tekst het niet noemt', () => {
    const { lekt } = beoordeel(
      [rij({ soort: 'view', naam: 'public.wachtrij', anon: true, hangtAanNet: true, bron: 'SELECT id FROM q' })],
      new Map(),
    );
    expect(lekt).toEqual([{ soort: 'view', naam: 'public.wachtrij', rollen: ['anon'] }]);
  });

  it('security-review 1: meldt een triggerfunctie zonder uitvoerrecht op een schrijfbare tabel', () => {
    const { lekt } = beoordeel(
      [rij({ naam: 'public.stuur_door()', triggerSchrijfbaar: true, bron: 'perform net.http_post(new.url);' })],
      new Map(),
    );
    expect(lekt[0]?.rollen).toEqual(['trigger op een schrijfbare tabel']);
  });

  it('security-review 2: meldt een aanroepbare wrapper die net niet noemt maar een functie aanroept die het doet', () => {
    const { lekt } = beoordeel(
      [
        rij({ naam: 'private.g()', bron: 'perform net.http_post(x);' }),
        rij({ naam: 'public.f()', anon: true, bron: 'perform private.g();' }),
      ],
      new Map(),
    );
    expect(lekt.map((l) => l.naam)).toEqual(['public.f()']);
  });

  it('security-review 3 en 4: meldt een functie die alleen via proconfig of pg_depend aan net hangt', () => {
    const { lekt } = beoordeel(
      [rij({ naam: 'public.atomic()', authenticated: true, hangtAanNet: true, bron: '' })],
      new Map(),
    );
    expect(lekt.map((l) => l.naam)).toEqual(['public.atomic()']);
  });

  it('security-review 5: meldt een policy die net aanroept, altijd, ook zonder rollen', () => {
    const { lekt } = beoordeel(
      [rij({ soort: 'expressie', naam: 'policy p op public.t', bron: '(net.http_get(x) IS NOT NULL)' })],
      new Map(),
    );
    expect(lekt).toEqual([
      { soort: 'expressie', naam: 'policy p op public.t', rollen: ['elke lees- of schrijfactie'] },
    ]);
  });

  it('security-review 5: meldt een rule die een geraakte functie aanroept', () => {
    const { lekt } = beoordeel(
      [
        rij({ naam: 'private.g(text)', bron: 'perform net.http_post(p);' }),
        rij({ soort: 'expressie', naam: 'rule r op public.t', bron: 'CREATE RULE r AS ON INSERT TO t DO ALSO SELECT g(new.u)' }),
      ],
      new Map(),
    );
    expect(lekt.map((l) => l.naam)).toEqual(['rule r op public.t']);
  });

  it('laat de definer-wrappers van 0345 en de hartslag met rust: ze raken net, maar niemand bereikt ze', () => {
    const { lekt, viaNet } = beoordeel(
      [
        rij({ naam: 'public.roep_uurjob_aan(text)', bron: 'select net.http_post(url := v_url);' }),
        rij({ naam: 'public.oogst_uurjob_antwoorden()', bron: 'from net._http_response r' }),
        rij({ naam: 'public.uurjob_hartslag(integer)', bron: 'perform public.oogst_uurjob_antwoorden();' }),
        rij({ naam: 'public.los()', anon: true, authenticated: true, bron: 'select 1;' }),
      ],
      new Map(),
    );
    expect(lekt).toEqual([]);
    expect(viaNet).toBe(3);
  });

  it('laat een aanroepbare functie zonder net met rust', () => {
    const { lekt, viaNet } = beoordeel(
      [rij({ naam: 'public.internet()', anon: true, authenticated: true, bron: 'select internet.x;' })],
      new Map(),
    );
    expect(lekt).toEqual([]);
    expect(viaNet).toBe(0);
  });

  it('zet een rij uit het register apart in plaats van haar te melden', () => {
    const naam = 'extensions.grant_pg_net_access()';
    const { lekt, uitgezonderd } = beoordeel([
      rij({ naam, anon: true, authenticated: true, bron: 'grant execute on function net.http_get to anon;' }),
    ]);
    expect(lekt).toEqual([]);
    expect(uitgezonderd).toEqual([naam]);
  });

  it('security-review 8: laat een overload met dezelfde naam niet meeliften op het register', () => {
    const { lekt } = beoordeel([
      rij({ naam: 'extensions.grant_pg_net_access(text)', anon: true, bron: 'perform net.http_get($1);' }),
    ]);
    expect(lekt.map((l) => l.naam)).toEqual(['extensions.grant_pg_net_access(text)']);
  });

  it('draagt bij elke registerrij een volledige handtekening en een reden', () => {
    for (const [naam, reden] of REGISTER) {
      expect(naam).toMatch(/^[a-z_]+\.[a-z_]+\([^)]*\)$/);
      expect(reden.length).toBeGreaterThan(40);
    }
  });
});

describe('hoofd — de keten van psql-uitvoer tot exitcode', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is rood op een lek', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const uit = psqlRij(rij({ naam: 'public.proxy()', authenticated: true, bron: 'select net.http_post(x);' }));
    expect(hoofd(() => uit)).toBe(1);
  });

  it('is groen zonder lek, en noemt het aantal', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const uit = psqlRij(rij({ naam: 'public.roep_uurjob_aan(text)', bron: 'select net.http_post(x);' }));
    expect(hoofd(() => uit)).toBe(0);
    expect(String(log.mock.calls[0]?.[0])).toContain('1 van 1 object');
  });

  it('is rood en niet groen als psql faalt', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      hoofd(() => {
        throw new Error('connection to server on socket "/tmp/.s.PGSQL.54322" failed');
      }),
    ).toBe(1);
  });
});
