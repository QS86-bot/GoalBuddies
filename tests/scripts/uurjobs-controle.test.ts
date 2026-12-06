import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BEWAKER,
  BEWUST_NIET_GEPLAND,
  GEEN_TOKEN,
  GETOLEREERDE_VERTRAGING_NACHTJOB_UUR,
  GETOLEREERDE_VERTRAGING_UUR,
  beoordeelRuns,
  bewaakteJobsUit,
  haalRuns,
  hoofd,
  nachtjobsUit,
  afwijkingsRegels,
  regelVoor,
  samenvoegen,
  uurjobsUit,
} from '../../scripts/uurjobs-controle.mjs';

/**
 * `npm run uurjobs:controle` — QS8-637.
 *
 * ⚠️ **De belofte is niet "de runlijst is netjes ontleed".** De belofte is: *een
 *    uurjob die niet gelopen heeft, wordt rood — en een controle die niets kon
 *    meten zegt dat, in plaats van groen.* Daarom toetst het merendeel hieronder
 *    `hoofd()` met de echte workflows ernaast, niet de losse onderdelen: dat een
 *    run-ouderdom goed wordt uitgerekend bewijst niet dat de job die het aangaat
 *    ook in de lijst staat.
 */

const WORKFLOWS = join(__dirname, '..', '..', '.github', 'workflows');
const NU = Date.parse('2026-10-05T12:00:00Z');
const uurGeleden = (u: number) => new Date(NU - u * 3_600_000).toISOString();

function echteWorkflows(): Record<string, string> {
  const uit: Record<string, string> = {};
  for (const naam of readdirSync(WORKFLOWS).filter((n) => /\.ya?ml$/.test(n))) {
    uit[naam] = readFileSync(join(WORKFLOWS, naam), 'utf8');
  }
  return uit;
}

describe('uurjobsUit', () => {
  it('vindt precies de vier uurjobs in de echte map', () => {
    // ⚠️ `advisories.yml` is er sinds het vervolg van QS8-707 een: de dagelijkse
    //    cron vuurde niet (GitHub throttelt), dus hij draait elk uur en wordt hier
    //    bewaakt met dezelfde grens als `hoofdrun:stand` gebruikt. Haal je hem uit
    //    deze lijst, dan leest niemand zijn runlijst meer.
    //
    // ⚠️ `koppelen.yml` is er sinds QS8-790 een: de Edge Function staat op
    //    productie en de planning staat aan. Valt hij hier weg, dan staat de
    //    wachtrij stil zonder dat de bewaker het ziet.
    expect(uurjobsUit(echteWorkflows())).toEqual([
      'advisories.yml',
      'koppelen.yml',
      'notificaties.yml',
      'rollover.yml',
    ]);
  });

  // ⚠️ De minuten van Actions (QS8-126): de koppelpas vuurt elk uur op minuut 45
  //    en niet vaker, zoals besloten in QS8-790 (AC 2). Een tweede cron-regel of
  //    een `*/15` erbij is meer runs en dus meer minuten zodra de repo privé is,
  //    en een andere minuut botst met `rollover` (:00) of `notificaties` (:30) op
  //    dezelfde `max_connections`.
  it('plant de koppelpas precies één keer per uur, op minuut 45', () => {
    const crons = echteWorkflows()['koppelen.yml']!
      .split('\n')
      .map((r) => /^\s*-?\s*cron:\s*['"]?([^'"#]+?)['"]?\s*(#.*)?$/.exec(r)?.[1])
      .filter((c): c is string => c !== undefined);
    expect(crons).toEqual(['45 * * * *']);
  });

  // De naad tussen register en bestand: staat een workflow in
  // `BEWUST_NIET_GEPLAND`, dan mag hij niet op de planning staan en moet hij
  // zelf zeggen dat dat zo is. Vandaag is het register leeg (QS8-790); de toets
  // geldt voor wie er weer een in zet.
  // ⚠️ Het echte register is sinds QS8-790 leeg, en een lus over een leeg object
  //    is altijd groen. Daarom krijgt de toets hieronder ook een register mét
  //    inhoud: de goede vorm en elke foute vorm apart.
  function registerFouten(register: Record<string, string>, alle: Record<string, string>): string[] {
    const fouten: string[] = [];
    for (const [naam, reden] of Object.entries(register)) {
      if (alle[naam] === undefined) fouten.push(`${naam} bestaat niet`);
      else {
        if (uurjobsUit(alle).includes(naam)) fouten.push(`${naam} staat toch op de planning`);
        if (!/planning staat UIT/.test(alle[naam])) fouten.push(`${naam} zegt niet dat hij uit staat`);
      }
      if (reden.length <= 10) fouten.push(`${naam} heeft geen reden`);
    }
    return fouten;
  }

  it('houdt een bewust niet geplande workflow uit de uurjobs, met de reden in het bestand', () => {
    expect(registerFouten(BEWUST_NIET_GEPLAND, echteWorkflows())).toEqual([]);
  });

  it('ijkt de registertoets met een gevuld register', () => {
    const uit = "# De planning staat UIT.\non:\n  workflow_dispatch:\n  # schedule:\n  #   - cron: '45 * * * *'\n";
    const aan = "on:\n  schedule:\n    - cron: '45 * * * *'\n";
    const reden = 'de functie staat niet op productie';
    expect(registerFouten({ 'a.yml': reden }, { 'a.yml': uit })).toEqual([]);
    expect(registerFouten({ 'a.yml': reden }, {})).toEqual(['a.yml bestaat niet']);
    expect(registerFouten({ 'a.yml': reden }, { 'a.yml': aan + '# planning staat UIT\n' })).toEqual([
      'a.yml staat toch op de planning',
    ]);
    expect(registerFouten({ 'a.yml': reden }, { 'a.yml': 'on:\n  workflow_dispatch:\n' })).toEqual([
      'a.yml zegt niet dat hij uit staat',
    ]);
    expect(registerFouten({ 'a.yml': 'kort' }, { 'a.yml': uit })).toEqual(['a.yml heeft geen reden']);
  });

  it('vindt een derde uurjob vanzelf, ook met dubbele aanhalingstekens', () => {
    const bestanden = { 'nieuw.yml': 'on:\n  schedule:\n    - cron: "5 * * * *"\n' };
    expect(uurjobsUit(bestanden)).toEqual(['nieuw.yml']);
  });

  it('laat een dagelijkse job en een workflow zonder schema met rust', () => {
    const bestanden = {
      'dagelijks.yml': "on:\n  schedule:\n    - cron: '0 3 * * *'\n",
      'ci.yml': 'on:\n  push:\n    branches: [main]\n',
    };
    expect(uurjobsUit(bestanden)).toEqual([]);
  });

  it('telt een cron die alleen in een commentaarregel staat niet mee', () => {
    const bestanden = {
      'koppen.yml': "# - cron: '0 * * * *'\non:\n  schedule:\n    - cron: '0 3 * * *'\n",
    };
    expect(uurjobsUit(bestanden)).toEqual([]);
  });

  it('vindt een uurjob met een commentaar achter de cron', () => {
    const bestanden = { 'a.yml': "on:\n  schedule:\n    - cron: '5 * * * *' # elk uur\n" };
    expect(uurjobsUit(bestanden)).toEqual(['a.yml']);
  });

  it('bewaakt de bewaker niet', () => {
    const bestanden = { [BEWAKER]: "on:\n  schedule:\n    - cron: '47 * * * *'\n" };
    expect(uurjobsUit(bestanden)).toEqual([]);
  });
});

describe('nachtjobsUit — QS8-810', () => {
  it('vindt precies de browsertest in de echte map', () => {
    expect(nachtjobsUit(echteWorkflows())).toEqual(['browsertest.yml']);
  });

  it('laat een uurjob, een wekelijkse job en een uitgecommentarieerde cron met rust', () => {
    const bestanden = {
      'uur.yml': "on:\n  schedule:\n    - cron: '5 * * * *'\n",
      'week.yml': "on:\n  schedule:\n    - cron: '17 3 * * 1'\n",
      'maand.yml': "on:\n  schedule:\n    - cron: '17 3 1 * *'\n",
      'uit.yml': "on:\n  workflow_dispatch:\n  # - cron: '17 3 * * *'\n",
    };
    expect(nachtjobsUit(bestanden)).toEqual([]);
  });

  it('vindt een tweede nachtjob vanzelf, ook met dubbele aanhalingstekens en een commentaar erachter', () => {
    const bestanden = { 'nacht.yml': 'on:\n  schedule:\n    - cron: "23 5 * * *" # elke nacht\n' };
    expect(nachtjobsUit(bestanden)).toEqual(['nacht.yml']);
  });

  it('bewaakt de bewaker niet, ook niet als hij dagelijks zou draaien', () => {
    expect(nachtjobsUit({ [BEWAKER]: "on:\n  schedule:\n    - cron: '47 3 * * *'\n" })).toEqual([]);
  });
});

describe('bewaakteJobsUit — elke job zijn eigen grens', () => {
  it('geeft de uurjobs twaalf uur en de browsertest drie dagen, alleen op main', () => {
    const jobs = bewaakteJobsUit(echteWorkflows());
    const browser = jobs.find((j) => j.naam === 'browsertest.yml');
    const rollover = jobs.find((j) => j.naam === 'rollover.yml');
    expect(GETOLEREERDE_VERTRAGING_NACHTJOB_UUR).toBe(72);
    expect(browser).toMatchObject({ drempelUur: 72, alleenMain: true, verwacht7d: 7 });
    expect(rollover).toMatchObject({ drempelUur: GETOLEREERDE_VERTRAGING_UUR, alleenMain: false });
    // QS8-790: de koppelpas vuurt elk uur, dus hij krijgt de uurjobgrens en
    // telt ook een handmatige run op een tak mee (hij roept productie aan).
    expect(jobs.find((j) => j.naam === 'koppelen.yml')).toMatchObject({
      soort: 'uurjob',
      drempelUur: GETOLEREERDE_VERTRAGING_UUR,
      verwacht7d: 168,
      alleenMain: false,
    });
    expect(jobs.map((j) => j.naam).sort()).toEqual(
      ['advisories.yml', 'browsertest.yml', 'koppelen.yml', 'notificaties.yml', 'rollover.yml'],
    );
  });
});

describe('haalRuns — zonder token wordt er niet gevraagd', () => {
  const runsAntwoord = (status: number, body: unknown) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it('werpt GEEN_TOKEN en roept de API niet aan als er geen token is', async () => {
    const haalOp = runsAntwoord(200, { workflow_runs: [] });
    await expect(haalRuns('browsertest.yml', 'zonder filter', {}, haalOp)).rejects.toThrow(GEEN_TOKEN);
    expect(haalOp).not.toHaveBeenCalled();
  });

  it('stuurt GH_TOKEN mee als Bearer en geeft de runlijst terug', async () => {
    const haalOp = runsAntwoord(200, { workflow_runs: [{ id: 1 }] });
    const runs = await haalRuns('browsertest.yml', 'event=schedule', { GH_TOKEN: 'x' }, haalOp);
    expect(runs).toEqual([{ id: 1 }]);
    const [url, opties] = haalOp.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(url).toContain('/workflows/browsertest.yml/runs?per_page=100&event=schedule');
    expect(opties.headers.Authorization).toBe('Bearer x');
  });

  it('maakt van een afgewezen token een fout en geen lege lijst', async () => {
    const haalOp = runsAntwoord(401, { message: 'Bad credentials' });
    await expect(haalRuns('rollover.yml', 'zonder filter', { GITHUB_TOKEN: 'oud' }, haalOp)).rejects.toThrow(
      'HTTP 401: Bad credentials',
    );
  });
});

describe('beoordeelRuns', () => {
  it('is ok bij een recente geslaagde run', () => {
    const b = beoordeelRuns([{ event: 'schedule', created_at: uurGeleden(3) }], NU);
    expect(b.oordeel).toBe('ok');
    expect(b.leeftijdUur).toBeCloseTo(3);
  });

  it('is te oud zodra de laatste run langer geleden is dan de getolereerde vertraging', () => {
    const b = beoordeelRuns([{ event: 'schedule', created_at: uurGeleden(13) }], NU);
    expect(b.oordeel).toBe('te-oud');
  });

  it('houdt de grens vast: precies de drempel is nog ok, een minuut erover niet', () => {
    const op = beoordeelRuns([{ event: 'schedule', created_at: uurGeleden(GETOLEREERDE_VERTRAGING_UUR) }], NU);
    const erover = beoordeelRuns(
      [{ event: 'schedule', created_at: uurGeleden(GETOLEREERDE_VERTRAGING_UUR + 1 / 60) }],
      NU,
    );
    expect(op.oordeel).toBe('ok');
    expect(erover.oordeel).toBe('te-oud');
  });

  it('geeft "geen" bij een lege lijst en verzint geen leeftijd', () => {
    expect(beoordeelRuns([], NU)).toEqual({ oordeel: 'geen', leeftijdUur: null });
  });

  it('kijkt naar de nieuwste run, ook als de lijst anders gesorteerd is', () => {
    const runs = [
      { event: 'schedule', created_at: uurGeleden(30) },
      { event: 'schedule', created_at: uurGeleden(2) },
      { event: 'schedule', created_at: uurGeleden(15) },
    ];
    expect(beoordeelRuns(runs, NU).leeftijdUur).toBeCloseTo(2);
  });

  it('telt een handmatige run als hartslag maar niet als gepland ritme', () => {
    const runs = [
      { event: 'workflow_dispatch', created_at: uurGeleden(1) },
      { event: 'schedule', created_at: uurGeleden(20) },
    ];
    const b = beoordeelRuns(runs, NU);
    expect(b.oordeel).toBe('ok');
    expect(b.gepland7d).toBe(1);
  });

  it('meet het grootste gat tussen geplande runs binnen zeven dagen', () => {
    const runs = [
      { event: 'schedule', created_at: uurGeleden(1) },
      { event: 'schedule', created_at: uurGeleden(4) },
      { event: 'schedule', created_at: uurGeleden(13) },
      { event: 'schedule', created_at: uurGeleden(24 * 8) },
    ];
    const b = beoordeelRuns(runs, NU);
    expect(b.gepland7d).toBe(3);
    expect(b.grootsteGatUur).toBeCloseTo(9);
  });
});

describe('regelVoor', () => {
  it('noemt de workflow, de leeftijd en de drempel bij een bevinding', () => {
    const b = beoordeelRuns([{ event: 'schedule', created_at: uurGeleden(20) }], NU);
    const regel = regelVoor('rollover.yml', b);
    expect(regel.startsWith('✗')).toBe(true);
    expect(regel).toContain('rollover.yml');
    expect(regel).toContain('20.0 u');
    expect(regel).toContain(`${GETOLEREERDE_VERTRAGING_UUR} u`);
  });

  it('noemt het ritme van een nachtjob met zijn eigen verwachting', () => {
    const b = beoordeelRuns([{ event: 'schedule', created_at: uurGeleden(80) }], NU, 72);
    const regel = regelVoor('browsertest.yml', b, 72, 7);
    expect(regel).toContain('getolereerd is 72 u');
    expect(regel).toContain('~7 verwacht');
  });

  it('zegt dat de job nooit gelopen heeft bij een lege lijst', () => {
    expect(regelVoor('x.yml', { oordeel: 'geen', leeftijdUur: null })).toContain('nooit gelopen');
  });
});

// ⚠️ Het id hangt van de argumenten af: dezelfde run in drie varianten is dezelfde run.
const succes = (uren: number, event = 'schedule', head_branch = 'main') => ({
  id: Math.round(uren * 100) * 10 + (event === 'schedule' ? 1 : 2),
  event,
  conclusion: 'success',
  created_at: uurGeleden(uren),
  head_branch,
});

describe('samenvoegen — een run die bestaat is bewijs', () => {
  it('voegt de lijsten samen zonder dubbelen en laat mislukte runs buiten het bewijs', () => {
    const a = succes(2);
    const mislukt = { id: 900, event: 'schedule', conclusion: 'failure', created_at: uurGeleden(1) };
    const { successen } = samenvoegen({
      'zonder filter': [a, mislukt],
      'status=success': [a],
      'event=schedule': [a, mislukt],
    });
    expect(successen.map((r) => r.id)).toEqual([a.id]);
  });

  it('meldt de variant die de nieuwste run mist, met aantal en moment', () => {
    const nieuw = succes(1);
    const oud = succes(30);
    const { successen, mist } = samenvoegen({
      'zonder filter': [nieuw, oud],
      'status=success': [oud],
      'event=schedule': [nieuw, oud],
    });
    expect(successen).toHaveLength(2);
    expect(mist).toEqual([{ variant: 'status=success', aantal: 1, nieuwste: nieuw.created_at }]);
  });

  it('verwacht een handmatige run niet in de variant die alleen geplande runs toont', () => {
    const handmatig = succes(1, 'workflow_dispatch');
    const { mist } = samenvoegen({
      'zonder filter': [handmatig],
      'status=success': [handmatig],
      'event=schedule': [],
    });
    expect(mist).toEqual([]);
  });

  it('telt wat ouder is dan het einde van een volle pagina niet als gemist', () => {
    // De lijst mét mislukte runs is na 100 runs vol en houdt eerder op dan de lijsten
    // met alleen geslaagde: die laatste reiken verder terug, en dat is geen gat.
    const recent = Array.from({ length: 50 }, (_, i) => succes(1 + i));
    const mislukt = Array.from({ length: 50 }, (_, i) => ({
      id: 70_000 + i,
      event: 'schedule',
      conclusion: 'failure',
      created_at: uurGeleden(51 + i),
    }));
    const oud = Array.from({ length: 50 }, (_, i) => succes(110 + i));
    const { mist } = samenvoegen({
      'zonder filter': [...recent, ...mislukt],
      'status=success': [...recent, ...oud],
      'event=schedule': [...recent, ...oud],
    });
    expect(mist).toEqual([]);
  });

  it('slaat een variant over die een fout gaf in plaats van haar als leeg te lezen', () => {
    const a = succes(2);
    const { successen, mist } = samenvoegen({
      'zonder filter': [a],
      'status=success': new Error('HTTP 403'),
      'event=schedule': [a],
    });
    expect(successen).toHaveLength(1);
    expect(mist).toEqual([]);
  });
});

describe('afwijkingsRegels', () => {
  it('noemt de workflow en de variant, en het woord OVERGESLAGEN komt er niet in voor', () => {
    const regels = afwijkingsRegels(
      'rollover.yml',
      { 'zonder filter': [], 'status=success': new Error('HTTP 403: rate limit') },
      [{ variant: 'event=schedule', aantal: 8, nieuwste: uurGeleden(1) }],
    );
    const tekst = regels.join('\n');
    expect(tekst).toContain('rollover.yml');
    expect(tekst).toContain("'event=schedule' mist 8");
    expect(tekst).toContain('rate limit');
    expect(tekst).not.toContain('OVERGESLAGEN');
  });
});

describe('hoofd — de uitslag voor de echte workflows', () => {
  let uit: string[];
  let fout: string[];

  beforeEach(() => {
    uit = [];
    fout = [];
    vi.spyOn(console, 'log').mockImplementation((...a) => void uit.push(a.join(' ')));
    vi.spyOn(console, 'error').mockImplementation((...a) => void fout.push(a.join(' ')));
  });
  afterEach(() => vi.restoreAllMocks());

  const vers = async () => [succes(2)];

  it('is groen als elke uurjob recent gelopen heeft', async () => {
    const code = await hoofd(echteWorkflows, vers, NU);
    expect(code).toBe(0);
    expect(uit.join('\n')).toContain('5 geplande job(s) hebben binnen hun grens');
    expect(uit.join('\n')).toContain('browsertest.yml (72 u)');
    expect(uit.join('\n')).toContain('koppelen.yml (12 u)');
    expect(fout).toEqual([]);
  });

  it('wordt rood als alleen de rollover uitblijft, en noemt die bij naam', async () => {
    const haal = async (naam: string) => (naam === 'rollover.yml' ? [succes(30)] : [succes(2)]);
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('rollover.yml');
    expect(fout.join('\n')).not.toContain('notificaties.yml');
  });

  it('wordt rood als alleen notificaties uitblijft', async () => {
    const haal = async (naam: string) => (naam === 'notificaties.yml' ? [] : [succes(2)]);
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('notificaties.yml');
  });

  it('QS8-644: één runlijst die achterloopt geeft geen vals rood, maar wel een melding', async () => {
    // De eerste run van uurjobs.yml: de lijst miste de nieuwste runs van de rollover.
    const verse = succes(1);
    const oude = succes(34);
    const haal = async (naam: string, variant: string) => {
      if (naam !== 'rollover.yml') return [succes(2)];
      return variant === 'status=success' ? [oude] : [verse, oude];
    };
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toContain("'status=success' mist 1");
    expect(uit.join('\n')).toContain('rollover.yml: laatste geslaagde run 1.0 u geleden');
  });

  it('wordt wel rood als alle drie de lijsten achterlopen — dat valt niet van echt te onderscheiden', async () => {
    const haal = async (naam: string) => (naam === 'rollover.yml' ? [succes(34)] : [succes(2)]);
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('34.0 u');
  });

  it('blijft groen als één lijst niet op te halen is, en zegt dat', async () => {
    const haal = async (_naam: string, variant: string) => {
      if (variant === 'status=success') throw new Error('HTTP 403: API rate limit exceeded');
      return [succes(2)];
    };
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toContain('niet op te halen');
    expect(fout.join('\n')).not.toContain('OVERGESLAGEN');
  });

  // QS8-810: de nachtelijke browsertest, met zijn eigen grens.
  it('wordt rood als de browsertest langer dan drie dagen niet geslaagd is, en noemt hem', async () => {
    const haal = async (naam: string) => (naam === 'browsertest.yml' ? [succes(73)] : [succes(2)]);
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('browsertest.yml');
    expect(fout.join('\n')).toContain('getolereerd is 72 u');
    expect(fout.join('\n')).not.toContain('rollover.yml');
  });

  it('blijft groen bij een browsertest van twee dagen oud: de uurgrens geldt niet voor hem', async () => {
    const haal = async (naam: string) => (naam === 'browsertest.yml' ? [succes(48)] : [succes(2)]);
    expect(await hoofd(echteWorkflows, haal, NU)).toBe(0);
    expect(fout).toEqual([]);
  });

  it('telt een geslaagde browsertest op een featuretak niet als hartslag van main', async () => {
    const haal = async (naam: string) =>
      naam === 'browsertest.yml' ? [succes(1, 'workflow_dispatch', 'qs8-1-tak'), succes(80)] : [succes(2)];
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('browsertest.yml: laatste geslaagde run is 80.0 u');
  });

  it('telt een handmatige run op main wel mee voor de browsertest', async () => {
    const haal = async (naam: string) =>
      naam === 'browsertest.yml' ? [succes(1, 'workflow_dispatch'), succes(80)] : [succes(2)];
    expect(await hoofd(echteWorkflows, haal, NU)).toBe(0);
  });

  it('rood weegt zwaarder dan ongemeten: een te oude job blijft rood als een andere niet te meten is', async () => {
    const haal = async (naam: string) => {
      if (naam === 'browsertest.yml') throw new Error('HTTP 503');
      return naam === 'rollover.yml' ? [succes(30)] : [succes(2)];
    };
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('✗ rollover.yml');
    expect(fout.join('\n')).toContain('browsertest.yml: HTTP 503');
  });

  it('is ongemeten en niet groen als alleen de browsertest niet te meten is', async () => {
    const haal = async (naam: string) => {
      if (naam === 'browsertest.yml') throw new Error('HTTP 503');
      return [succes(2)];
    };
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toMatch(/uurjobs-controle: OVERGESLAGEN/);
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('zegt OVERGESLAGEN met de reden als er geen token is', async () => {
    const haal = (naam: string, variant: string) => haalRuns(naam, variant, {}, vi.fn());
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toMatch(/uurjobs-controle: OVERGESLAGEN/);
    expect(fout.join('\n')).toContain(`browsertest.yml: ${GEEN_TOKEN}`);
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('zegt OVERGESLAGEN en geen groen als geen enkele runlijst op te halen is', async () => {
    const haal = async () => {
      throw new Error('HTTP 403: API rate limit exceeded');
    };
    const code = await hoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toContain('OVERGESLAGEN');
    expect(fout.join('\n')).toContain('rate limit');
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('wordt rood als er geen enkele uurjob meer te vinden is', async () => {
    const code = await hoofd(() => ({ 'ci.yml': 'on:\n  push:\n' }), vers, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('geen enkele uurjob');
  });
});

describe('de bewaker zelf', () => {
  it('bestaat, vuurt elk uur en leest alleen actions en contents', () => {
    const tekst = echteWorkflows()[BEWAKER];
    expect(tekst).toBeDefined();
    expect(tekst).toMatch(/cron: '\d+ \* \* \* \*'/);
    expect(tekst).toMatch(/actions: read/);
    expect(tekst).toMatch(/node scripts\/uurjobs-controle\.mjs/);
    expect(tekst).not.toMatch(/secrets\.(?!GITHUB_TOKEN)/);
  });
});
