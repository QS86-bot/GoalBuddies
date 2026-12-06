import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * De belofte: **een aanroep van `pg_cron` laat de job draaien** — QS8-843.
 *
 * ⚠️⚠️ **Dit is de naad, en daarom loopt deze test door de échte handler.**
 *    `toegangVan()` is los goed getest (`src/shared/aanroeper/aanroeper.test.ts`).
 *    Maar de keten heeft vier schakels, en elk staat in een ander bestand:
 *
 *    1. `roep_uurjob_aan()` in migratie 0345 bouwt het verzoek: de anon-JWT als
 *       Bearer en het geheim in een eigen header;
 *    2. `docs/DEPLOY.md` §2.10 stap 2 zet het geheim als Edge-secret onder een naam;
 *    3. de handler leest die naam met `Deno.env.get(…)` en geeft hem aan `toegangVan()`;
 *    4. de handler praat met de database met de sleutel uit de omgeving, nooit
 *       met de Bearer (dat is de anon-key).
 *
 *    Een tikfout in schakel 2 of 3, of een header die in 1 anders heet dan de
 *    handler leest, geeft elk uur een 403. Tot dit bestand bleef elke test daarbij
 *    groen: de andere tests van de handlers geven alleen `SUPABASE_URL` mee en
 *    sturen een service-role-token. Alleen de hartslag zag het, een dag later.
 *
 * ⚠️ **Daarom komen de header en de secretnaam hier uit de bron, niet uit een
 *    constante.** De header uit het `jsonb_build_object` van `roep_uurjob_aan()`,
 *    de naam uit `supabase secrets set <NAAM>=` in DEPLOY §2.10. Wie ze in een van
 *    de drie bestanden verandert zonder de andere, maakt deze test rood (regel 18,
 *    vraag 4: toets de belofte, niet de plek).
 *
 * ⚠️ **De nagemaakte client is een opname, geen gedrag.** Elke tabel en elke RPC
 *    geeft "niets te doen" terug, behalve het slot (vrij). Het gaat hier om de
 *    poort: komt een cron-verzoek binnen, en met welke sleutel praat de job dan.
 *    Wat de job daarna doet, toetsen `rollover-werk-na-de-lus.test.ts` en
 *    `notificaties-binnen-de-wandklok.test.ts`.
 *
 * ⚠️ **Met de hand gebroken vóór hij geloofd werd**, per schakel (📏 06-12-2026):
 *
 *    1. `Deno.env.get('CRON_SECRET')` in `rollover/index.ts` hernoemd → "draait de
 *       job" (403 i.p.v. 200) en "zonder service-role-key" (403 i.p.v. 500) rood.
 *    2. Idem in `notificaties/index.ts` → dezelfde twee, voor die job.
 *    3. `SUPABASE_SERVICE_ROLE_KEY` in `rollover/index.ts` hernoemd → "draait de
 *       job" rood (500).
 *    4. `notificaties` negeert de weigering van `toegangVan()` → de drie
 *       weigeringstoetsen rood.
 *    5. De header in `roep_uurjob_aan()` (0345) hernoemd → beide "draait de job"
 *       en beide "zonder service-role-key" rood.
 *    6. `CRON_HEADER` in `_shared/aanroeper` hernoemd → idem.
 *    7. De secretnaam in DEPLOY §2.10 stap 2 hernoemd → idem.
 *    8. `toegangVan()` geeft de Bearer als sleutel → beide "draait de job" rood
 *       (de anon-JWT in plaats van de sleutel uit de omgeving).
 *    9. `rollover` antwoordt na het slot meteen `{ ok: true }` → "draait de job"
 *       rood op het werk ná het slot.
 *
 *    En de mutaties van de security-review van QS8-843, die vóór de gevallen
 *    *wie er níet in mag* allemaal groen bleven:
 *
 *    10. `aanroeperVan()` laat ook `authenticated` door → 4 rood.
 *    11. De vergelijking accepteert een voorvoegsel → 4 rood.
 *    12. De vergelijking kijkt naar de eerste 8 bytes → 6 rood.
 *    13. `rollover` valt voor het geheim terug op `SUPABASE_ANON_KEY` → 1 rood.
 *    14. `notificaties` valt voor de sleutel terug op `SUPABASE_ANON_KEY` → 1 rood.
 *    15. `rollover` vult `CRON_SECRET` aan tot 32 tekens → 1 rood.
 */

type Afhandelaar = (verzoek: Request) => Response | Promise<Response>;

const WORTEL = join(__dirname, '..', '..');
const PROJECT = 'https://proef.supabase.co';
/**
 * Niet-uniform, zodat een vergelijking op een voorvoegsel of op de eerste bytes
 * opvalt (security-review QS8-843, M3). Nep, net als alles in dit bestand.
 */
const GEHEIM = '3f9c2a71e8b04d56a1c7e9f2b8d3064e5a7c1f9b2d8e4063c5a9f1e7b2d4c80a';
const SERVICE_ROLE_SLEUTEL = 'service-role-sleutel-uit-de-omgeving';

/** De header die `roep_uurjob_aan()` met het geheim meestuurt, gelezen uit de migratie. */
function cronHeaderUitMigratie(): string {
  const map = join(WORTEL, 'supabase', 'migrations');
  const bron = readdirSync(map)
    .filter((n) => n.endsWith('.sql'))
    .sort()
    .map((n) => readFileSync(join(map, n), 'utf8'))
    // ⚠️ `create or replace` en niet alleen de naam: een latere `revoke … on function`
    //    of een rollback-kop met `drop function` is geen nieuwe definitie (review L4).
    .filter((s) => /create or replace function public\.roep_uurjob_aan\(/.test(s))
    .at(-1);
  if (bron === undefined) throw new Error('geen migratie met roep_uurjob_aan()');
  const headers = /headers\s*:=\s*jsonb_build_object\(([\s\S]*?)\),\s*\n/.exec(bron)?.[1] ?? '';
  const sleutels = [...headers.matchAll(/'([^']+)'\s*,\s*v_geheim/g)].map((m) => m[1]);
  if (sleutels.length !== 1) throw new Error(`roep_uurjob_aan() stuurt het geheim in ${sleutels.length} headers`);
  // Het geheim gaat alleen in die header mee, niet in de body of de URL.
  const post = /net\.http_post\(([\s\S]*?)\)\s*\n\s*into/.exec(bron)?.[1] ?? '';
  if (post.replace(headers, '').includes('v_geheim')) throw new Error('roep_uurjob_aan() stuurt het geheim buiten de headers mee');
  return sleutels[0]!;
}

/** De naam waaronder DEPLOY §2.10 het geheim als Edge-secret zet. */
function secretNaamUitDeploy(): string {
  const deploy = readFileSync(join(WORTEL, 'docs', 'DEPLOY.md'), 'utf8');
  const sectie = /## 2\.10[\s\S]*?(?=\n## )/.exec(deploy)?.[0] ?? '';
  const namen = [...sectie.matchAll(/supabase secrets set ([A-Z_]+)=/g)].map((m) => m[1]);
  if (namen.length !== 1) throw new Error(`DEPLOY §2.10 zet ${namen.length} secrets, verwacht 1`);
  return namen[0]!;
}

/** Een JWT met alleen een rol; de handtekening controleert het platform, niet de functie. */
function jwt(rol: string, extra: object = {}): string {
  const deel = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${deel({ alg: 'HS256' })}.${deel({ role: rol, ...extra })}.x`;
}

/** De anon-key zoals het platform hem in de functie-omgeving zet; openbaar, staat in de webbundel. */
const ANON_SLEUTEL = jwt('anon');

/** Wat de nagemaakte database gezien heeft. */
const opname = {
  sleutels: [] as string[],
  rpcs: [] as string[],
  tabellen: [] as string[],
  alarmen: [] as string[],
};

/** Een PostgREST-keten die voor alles "niets te doen" teruggeeft. */
function keten(): unknown {
  const leeg = { data: [], error: null, count: 0 };
  const q: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get: (_doel, naam) => {
        if (naam === 'then') return (klaar: (r: unknown) => unknown) => Promise.resolve(leeg).then(klaar);
        if (naam === 'maybeSingle' || naam === 'single') return () => Promise.resolve({ data: null, error: null });
        return () => q;
      },
    },
  );
  return q;
}

vi.mock('jsr:@supabase/supabase-js@2', () => ({
  createClient: (_url: string, sleutel: string) => {
    opname.sleutels.push(sleutel);
    return {
      from: (tabel: string) => {
        opname.tabellen.push(tabel);
        return keten();
      },
      rpc: (naam: string) => {
        opname.rpcs.push(naam);
        return Promise.resolve({ data: naam === 'neem_uurjob_slot' ? true : [], error: null });
      },
      storage: { from: () => ({ remove: () => Promise.resolve({ data: [], error: null }) }) },
    };
  },
}));

vi.mock('../../supabase/functions/_shared/melden.ts', () => ({
  meld: async (_fout: unknown, waar: string) => {
    opname.alarmen.push(waar);
    return 'verstuurd';
  },
}));

/**
 * De omgeving van de functie zoals DEPLOY §2.10 hem neerzet: de project-URL, de
 * service-role-key (die Supabase zelf zet) en het geheim onder de naam uit stap 2.
 */
function omgevingNaDeploy(): Record<string, string> {
  return {
    SUPABASE_URL: PROJECT,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_SLEUTEL,
    // ⚠️ Het platform zet ook deze. Zonder hem blijft een terugval op de openbare
    //    anon-key in een handler groen (security-review QS8-843, M2).
    SUPABASE_ANON_KEY: ANON_SLEUTEL,
    [secretNaamUitDeploy()]: GEHEIM,
  };
}

async function handlerVan(job: string, omgeving: Record<string, string>): Promise<Afhandelaar> {
  let gevangen: Afhandelaar | undefined;
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (k: string) => omgeving[k] },
    serve: (a: Afhandelaar) => {
      gevangen = a;
      return { finished: Promise.resolve(), shutdown: () => Promise.resolve() };
    },
  };
  await import(`../../supabase/functions/${job}/index.ts`);
  if (gevangen === undefined) throw new Error(`${job} gaf geen handler aan Deno.serve`);
  return gevangen;
}

/** Het verzoek zoals `net.http_post` in `roep_uurjob_aan()` het bouwt. */
function verzoekZoalsPgNet(job: string, geheim: string | null, bearer = ANON_SLEUTEL): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` };
  if (geheim !== null) headers[cronHeaderUitMigratie()] = geheim;
  return new Request(`${PROJECT}/functions/v1/${job}`, { method: 'POST', headers, body: '{}' });
}

/** Geen enkel databasecontact: de weigering komt vóór het slot. */
function nietsAangeraakt(): void {
  expect(opname.sleutels).toEqual([]);
  expect(opname.rpcs).toEqual([]);
  expect(opname.tabellen).toEqual([]);
}

async function roepAan(job: string, verzoek: Request, omgeving = omgevingNaDeploy()) {
  const h = await handlerVan(job, omgeving);
  const antwoord = await h(verzoek);
  return { status: antwoord.status, body: (await antwoord.json()) as Record<string, unknown> };
}

beforeEach(() => {
  // ⚠️ Elke test een verse module: `Deno.serve()` draait op moduleniveau.
  vi.resetModules();
  Object.assign(opname, { sleutels: [], rpcs: [], tabellen: [], alarmen: [] });
});

afterEach(() => {
  delete (globalThis as { Deno?: unknown }).Deno;
});

describe('de bronnen van de naad', () => {
  it('lezen een header en een secretnaam die er echt staan', () => {
    expect(cronHeaderUitMigratie()).toMatch(/^[a-z-]+$/);
    expect(secretNaamUitDeploy()).toMatch(/^[A-Z_]+$/);
  });
});

describe.each(['rollover', 'notificaties'])('%s, aangeroepen zoals pg_cron dat doet — QS8-843', (job) => {
  it('draait de job met de service-role-key uit de omgeving, niet met de Bearer', async () => {
    const { status, body } = await roepAan(job, verzoekZoalsPgNet(job, GEHEIM));

    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.overgeslagen).not.toBe('loopt_al');
    // De job is echt begonnen: het slot genomen en daarna verder gewerkt.
    expect(opname.rpcs[0]).toBe('neem_uurjob_slot');
    expect(opname.rpcs.slice(1).length + opname.tabellen.length).toBeGreaterThan(0);
    // ⚠️ Schakel 4: nooit de anon-key, altijd de sleutel uit de omgeving.
    expect(opname.sleutels.length).toBeGreaterThan(0);
    expect(new Set(opname.sleutels)).toEqual(new Set([SERVICE_ROLE_SLEUTEL]));
  });

  it('weigert een verkeerd geheim met 403, en raakt de database niet', async () => {
    const { status, body } = await roepAan(job, verzoekZoalsPgNet(job, 'd'.repeat(64)));

    expect(status).toBe(403);
    expect(body).toEqual({ error: 'geen_toegang' });
    expect(opname.sleutels).toEqual([]);
    expect(opname.rpcs).toEqual([]);
    expect(opname.tabellen).toEqual([]);
  });

  it('weigert het juiste geheim als de functie het onder een andere naam krijgt', async () => {
    // Het spiegelbeeld van een tikfout in de handler: de deploy zet de naam uit
    // §2.10, en een functie die een andere naam leest, ziet niets.
    const omgeving = omgevingNaDeploy();
    const naam = secretNaamUitDeploy();
    omgeving[`${naam}_ANDERS`] = omgeving[naam]!;
    delete omgeving[naam];
    const { status } = await roepAan(job, verzoekZoalsPgNet(job, GEHEIM), omgeving);

    expect(status).toBe(403);
    expect(opname.rpcs).toEqual([]);
  });

  it('weigert een cron-verzoek zonder service-role-key in de omgeving met 500, en valt niet terug op de anon-key', async () => {
    const omgeving = omgevingNaDeploy();
    delete omgeving.SUPABASE_SERVICE_ROLE_KEY;
    const { status, body } = await roepAan(job, verzoekZoalsPgNet(job, GEHEIM), omgeving);

    expect(status).toBe(500);
    expect(body).toEqual({ error: 'geen_systeemsleutel' });
    expect(opname.sleutels).toEqual([]);
  });

  // ⚠️ Wie er níet in mag (security-review QS8-843). De gevallen hierboven toetsen
  //    dat de cron-aanroep past; deze dat de deur verder dicht blijft.

  it.each([
    ['een ingelogde gebruiker', jwt('authenticated')],
    ['een ingelogde gebruiker met service_role in zijn eigen metadata', jwt('authenticated', { user_metadata: { role: 'service_role' } })],
    ['de anon-key', ANON_SLEUTEL],
  ])('weigert %s zonder geheim met 403 (M1, L1)', async (_wie, bearer) => {
    const { status, body } = await roepAan(job, verzoekZoalsPgNet(job, null, bearer));
    expect(status).toBe(403);
    expect(body).toEqual({ error: 'geen_toegang' });
    nietsAangeraakt();
  });

  it.each([
    ['het eerste teken', GEHEIM.slice(0, 1)],
    ['alles op het laatste teken na', GEHEIM.slice(0, -1)],
    ['het geheim met een ander laatste teken', `${GEHEIM.slice(0, -1)}${GEHEIM.endsWith('0') ? '1' : '0'}`],
    ['het geheim met een teken erachter', `${GEHEIM}x`],
    // ⚠️ Geen spatie: `Headers` haalt witruimte rond een waarde weg (Fetch-standaard,
    //    📏 06-12-2026: ` ${GEHEIM}` gaf 200), en HTTP doet dat onderweg ook.
    ['het geheim met een teken ervoor', `x${GEHEIM}`],
    ['een lege header', ''],
  ])('weigert %s met 403 (M3, L1)', async (_wat, geheim) => {
    const { status } = await roepAan(job, verzoekZoalsPgNet(job, geheim));
    expect(status).toBe(403);
    nietsAangeraakt();
  });

  it('weigert de anon-key als geheim als het geheim in de omgeving ontbreekt (M2)', async () => {
    const omgeving = omgevingNaDeploy();
    delete omgeving[secretNaamUitDeploy()];
    const { status } = await roepAan(job, verzoekZoalsPgNet(job, ANON_SLEUTEL), omgeving);
    expect(status).toBe(403);
    nietsAangeraakt();
  });

  it('weigert een geheim korter dan 32 bytes, ook als het precies klopt (L1)', async () => {
    const kort = 'x'.repeat(31);
    const omgeving = { ...omgevingNaDeploy(), [secretNaamUitDeploy()]: kort };
    // Ook niet in een opgevulde vorm: een handler die het geheim aanvult tot de bodem, laat dat anders door.
    const h = await handlerVan(job, omgeving);
    for (const gegeven of [kort, kort.padEnd(32, '0')]) {
      expect((await h(verzoekZoalsPgNet(job, gegeven))).status).toBe(403);
    }
    nietsAangeraakt();
  });

  it('laat het reservenet (een service_role-JWT) door met de sleutel uit de omgeving (L2)', async () => {
    const { status, body } = await roepAan(job, verzoekZoalsPgNet(job, null, jwt('service_role')));
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(new Set(opname.sleutels)).toEqual(new Set([SERVICE_ROLE_SLEUTEL]));
  });
});
