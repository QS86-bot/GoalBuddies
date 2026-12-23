import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BEWAKER,
  BEWUST_NIET_GEPLAND,
  GEEN_HARTSLAG,
  GEEN_TOKEN,
  HARTSLAG_MIGRATIE,
  HERKANSING_MIGRATIE,
  herkansingenVerplicht,
  VENSTERHINT,
  GETOLEREERDE_VERTRAGING_RESERVE_UUR,
  MAX_HERKANSINGEN_PER_24U,
  MAX_LEEFTIJD_PG_CRON_UUR,
  MIN_GESLAAGD_PER_24U,
  PG_CRON_JOBS,
  ZONDER_HERKANSING,
  beoordeelHartslag,
  ROTATIEHINT,
  TIJD_OP_HINT,
  haalHartslag,
  haalTekstenOverTermijn,
  AI_TEKST_MIGRATIE,
  hartslagVerplicht,
  reservejobsUit,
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

/** Geen AI-tekst voorbij de bewaartermijn (QS8-971): de andere blokken gaan over iets anders. */
const SCHOON = { haal: async () => 0, verplicht: () => false };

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

/** Een hartslag van `uurjob_hartslag(24)` zoals PostgREST hem teruggeeft. */
function hartslagRij(job: string, geslaagd: number, laatsteUur: number | null, extra: Partial<Record<string, number>> = {}) {
  return {
    job,
    aangevraagd: geslaagd + (extra.mislukt ?? 0) + (extra.open ?? 0),
    geslaagd,
    mislukt: extra.mislukt ?? 0,
    open: extra.open ?? 0,
    laatste_geslaagd: laatsteUur === null ? null : uurGeleden(laatsteUur),
    ...(extra.herkansingen === undefined ? {} : { herkansingen: extra.herkansingen }),
  };
}
const gezondeHartslag = () => PG_CRON_JOBS.map((job) => hartslagRij(job, 24, 0.5));
// Een gezonde hartslag zoals productie hem sinds de uitrol van 0350 geeft (prompt E, 22-12):
// mét de kolom `herkansingen`. Zonder die kolom is hoofd() terecht rood (security-review
// QS8-847, L1), want herkansingenVerplicht() leest de echte supabase/uitgerold.json.
const gezondeHartslagNa0350 = () => PG_CRON_JOBS.map((job) => hartslagRij(job, 24, 0.5, { herkansingen: 0 }));

describe('uurjobsUit', () => {
  it('vindt precies de uurjobs in de echte map', () => {
    // ⚠️ `advisories.yml` is er sinds het vervolg van QS8-707 een: de dagelijkse
    //    cron vuurde niet (GitHub throttelt), dus hij draait elk uur en wordt hier
    //    bewaakt met dezelfde grens als `hoofdrun:stand` gebruikt. Haal je hem uit
    //    deze lijst, dan leest niemand zijn runlijst meer.
    //
    // ⚠️ `rollover.yml` en `notificaties.yml` staan sinds 11-12-2026 op */6 (stap 11
    //    van `docs/DEPLOY.md` §2.10, QS8-835): ze zijn het reservenet achter `pg_cron`
    //    en worden bewaakt door `reservejobsUit`, niet hier.
    // ⚠️ `koppelen.yml` staat nog elk uur tot de uitrol van 0351 (QS8-839): stap 6
    //    van §2.11 zet hem daarna op */6.
    expect(uurjobsUit(echteWorkflows())).toEqual(['advisories.yml', 'koppelen.yml']);
  });

  // ⚠️ De minuten van Actions (QS8-126): de koppelpas vuurt op minuut 45, en
  //    niet vaker dan elk uur (QS8-790, AC 2). Tot de uitrol van 0351 is dat elk
  //    uur; stap 6 van `docs/DEPLOY.md` §2.11 zet hem daarna op */6 (QS8-839).
  //    Een andere minuut botst met `rollover` (:00) of `notificaties` (:30) op
  //    dezelfde `max_connections`.
  it('plant de koppelpas precies één keer, op minuut 45', () => {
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
  it('vindt precies de browsertest en de netproef in de echte map', () => {
    // ⚠️ `netproef.yml` kwam erbij met QS8-893: een dagelijkse proef op productie,
    //    die zo zonder eigen bewaker een hartslag krijgt.
    expect(nachtjobsUit(echteWorkflows())).toEqual(['browsertest.yml', 'netproef.yml']);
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
  it('geeft de uurjobs twaalf uur, het reservenet en de browsertest drie dagen', () => {
    const jobs = bewaakteJobsUit(echteWorkflows());
    const browser = jobs.find((j) => j.naam === 'browsertest.yml');
    const rollover = jobs.find((j) => j.naam === 'rollover.yml');
    expect(GETOLEREERDE_VERTRAGING_NACHTJOB_UUR).toBe(72);
    expect(browser).toMatchObject({ drempelUur: 72, alleenMain: true, verwacht7d: 7 });
    const advisories = jobs.find((j) => j.naam === 'advisories.yml');
    expect(advisories).toMatchObject({ drempelUur: GETOLEREERDE_VERTRAGING_UUR, alleenMain: false });
    expect(GETOLEREERDE_VERTRAGING_RESERVE_UUR).toBe(72);
    // Sinds stap 11 van §2.10 (11-12-2026) is de rollover een reservejob:
    expect(rollover).toMatchObject({
      soort: 'reservejob',
      drempelUur: GETOLEREERDE_VERTRAGING_RESERVE_UUR,
      alleenMain: false,
      verwacht7d: 28,
    });
    // QS8-790/839: de koppelpas staat tot de uitrol van 0351 elk uur op GitHub.
    expect(jobs.find((j) => j.naam === 'koppelen.yml')).toMatchObject({
      soort: 'uurjob',
      drempelUur: GETOLEREERDE_VERTRAGING_UUR,
      verwacht7d: 168,
      alleenMain: false,
    });
    // En de vorm los aangeboden:
    const reserve = bewaakteJobsUit({ 'r.yml': "on:\n  schedule:\n    - cron: '0 */6 * * *'\n" });
    expect(reserve).toEqual([
      expect.objectContaining({ naam: 'r.yml', soort: 'reservejob', drempelUur: 72, alleenMain: false, verwacht7d: 28 }),
    ]);
    expect(jobs.map((j) => j.naam).sort()).toEqual(
      ['advisories.yml', 'browsertest.yml', 'koppelen.yml', 'netproef.yml', 'notificaties.yml', 'rollover.yml'],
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

  // ⚠️ Sinds QS8-835 meet `hoofd()` ook de hartslag van `pg_cron`. Hier is die
  //    gezond, zodat deze toetsen blijven gaan over de GitHub-runlijst; de
  //    hartslag zelf heeft een eigen blok hieronder.
  const meetHoofd = (
    lees: Parameters<typeof hoofd>[0],
    haal: Parameters<typeof hoofd>[1],
    nu: number,
    hartslag: Parameters<typeof hoofd>[3] = async () => gezondeHartslagNa0350(),
  ) => hoofd(lees, haal, nu, hartslag, undefined, undefined, SCHOON);

  it('is groen als elke uurjob recent gelopen heeft', async () => {
    const code = await meetHoofd(echteWorkflows, vers, NU);
    expect(code).toBe(0);
    expect(uit.join('\n')).toContain('6 geplande job(s) hebben binnen hun grens');
    expect(uit.join('\n')).toContain('browsertest.yml (72 u)');
    expect(uit.join('\n')).toContain('koppelen.yml (12 u)');
    expect(uit.join('\n')).toContain('netproef.yml (72 u)');
    expect(fout).toEqual([]);
  });

  it('wordt rood als alleen advisories uitblijft, en noemt die bij naam', async () => {
    // ⚠️ Sinds QS8-835 is advisories de enige uurjob op GitHub; rollover en
    //    notificaties zijn daar het reservenet (72 u), zie hieronder.
    const haal = async (naam: string) => (naam === 'advisories.yml' ? [succes(30)] : [succes(2)]);
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('advisories.yml');
    expect(fout.join('\n')).not.toContain('notificaties.yml');
  });

  it('QS8-835: laat een reservenet twee dagen met rust, en wordt na drie dagen rood', async () => {
    // Zoals de map eruitziet na stap 11 van §2.10: de rollover elke zes uur.
    const naStap11 = () => ({
      ...echteWorkflows(),
      'rollover.yml': "on:\n  schedule:\n    - cron: '0 */6 * * *'\n",
    });
    const tweeDagen = async (naam: string) => (naam === 'rollover.yml' ? [succes(48)] : [succes(2)]);
    expect(await meetHoofd(naStap11, tweeDagen, NU)).toBe(0);
    const drieDagen = async (naam: string) => (naam === 'rollover.yml' ? [succes(73)] : [succes(2)]);
    expect(await meetHoofd(naStap11, drieDagen, NU)).toBe(1);
    expect(fout.join('\n')).toContain('rollover.yml: laatste geslaagde run is 73.0 u geleden, getolereerd is 72 u');
  });

  it('wordt rood als alleen notificaties uitblijft', async () => {
    const haal = async (naam: string) => (naam === 'notificaties.yml' ? [] : [succes(2)]);
    const code = await meetHoofd(echteWorkflows, haal, NU);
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
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toContain("'status=success' mist 1");
    expect(uit.join('\n')).toContain('rollover.yml: laatste geslaagde run 1.0 u geleden');
  });

  it('wordt wel rood als alle drie de lijsten achterlopen — dat valt niet van echt te onderscheiden', async () => {
    const haal = async (naam: string) => (naam === 'advisories.yml' ? [succes(34)] : [succes(2)]);
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('34.0 u');
  });

  it('blijft groen als één lijst niet op te halen is, en zegt dat', async () => {
    const haal = async (_naam: string, variant: string) => {
      if (variant === 'status=success') throw new Error('HTTP 403: API rate limit exceeded');
      return [succes(2)];
    };
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toContain('niet op te halen');
    expect(fout.join('\n')).not.toContain('OVERGESLAGEN');
  });

  // QS8-810: de nachtelijke browsertest, met zijn eigen grens.
  it('wordt rood als de browsertest langer dan drie dagen niet geslaagd is, en noemt hem', async () => {
    const haal = async (naam: string) => (naam === 'browsertest.yml' ? [succes(73)] : [succes(2)]);
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('browsertest.yml');
    expect(fout.join('\n')).toContain('getolereerd is 72 u');
    expect(fout.join('\n')).not.toContain('rollover.yml');
  });

  it('blijft groen bij een browsertest van twee dagen oud: de uurgrens geldt niet voor hem', async () => {
    const haal = async (naam: string) => (naam === 'browsertest.yml' ? [succes(48)] : [succes(2)]);
    expect(await meetHoofd(echteWorkflows, haal, NU)).toBe(0);
    expect(fout).toEqual([]);
  });

  it('telt een geslaagde browsertest op een featuretak niet als hartslag van main', async () => {
    const haal = async (naam: string) =>
      naam === 'browsertest.yml' ? [succes(1, 'workflow_dispatch', 'qs8-1-tak'), succes(80)] : [succes(2)];
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('browsertest.yml: laatste geslaagde run is 80.0 u');
  });

  it('telt een handmatige run op main wel mee voor de browsertest', async () => {
    const haal = async (naam: string) =>
      naam === 'browsertest.yml' ? [succes(1, 'workflow_dispatch'), succes(80)] : [succes(2)];
    expect(await meetHoofd(echteWorkflows, haal, NU)).toBe(0);
  });

  it('rood weegt zwaarder dan ongemeten: een te oude job blijft rood als een andere niet te meten is', async () => {
    const haal = async (naam: string) => {
      if (naam === 'browsertest.yml') throw new Error('HTTP 503');
      return naam === 'advisories.yml' ? [succes(30)] : [succes(2)];
    };
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(1);
    expect(fout.join('\n')).toContain('✗ advisories.yml');
    expect(fout.join('\n')).toContain('browsertest.yml: HTTP 503');
  });

  it('is ongemeten en niet groen als alleen de browsertest niet te meten is', async () => {
    const haal = async (naam: string) => {
      if (naam === 'browsertest.yml') throw new Error('HTTP 503');
      return [succes(2)];
    };
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toMatch(/uurjobs-controle: OVERGESLAGEN/);
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('zegt OVERGESLAGEN met de reden als er geen token is', async () => {
    const haal = (naam: string, variant: string) => haalRuns(naam, variant, {}, vi.fn());
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toMatch(/uurjobs-controle: OVERGESLAGEN/);
    expect(fout.join('\n')).toContain(`browsertest.yml: ${GEEN_TOKEN}`);
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('zegt OVERGESLAGEN en geen groen als geen enkele runlijst op te halen is', async () => {
    const haal = async () => {
      throw new Error('HTTP 403: API rate limit exceeded');
    };
    const code = await meetHoofd(echteWorkflows, haal, NU);
    expect(code).toBe(0);
    expect(fout.join('\n')).toContain('OVERGESLAGEN');
    expect(fout.join('\n')).toContain('rate limit');
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('wordt rood als er geen enkele uurjob meer te vinden is', async () => {
    const code = await meetHoofd(() => ({ 'ci.yml': 'on:\n  push:\n' }), vers, NU);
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
    // ⚠️ QS8-835: de service-role-key mag erin, maar alleen in de curl-stap die
    //    de hartslag ophaalt. De stap die repocode draait, ziet geen geheim.
    const stappen = tekst!.split(/\n      - /);
    const metGeheim = stappen.filter((st) => /secrets\.(?!GITHUB_TOKEN)/.test(st));
    expect(metGeheim).toHaveLength(1);
    expect(metGeheim[0]).toMatch(/^name: Hartslag van pg_cron ophalen/);
    expect(metGeheim[0]).toMatch(/secrets\.SUPABASE_SERVICE_ROLE_KEY/);
    expect(metGeheim[0]).not.toMatch(/node |npm |npx |scripts\//);
    const controleStap = stappen.find((st) => /node scripts\/uurjobs-controle\.mjs/.test(st));
    expect(controleStap).toBeDefined();
    expect(controleStap).not.toMatch(/SERVICE_ROLE|secrets\.(?!GITHUB_TOKEN)/);
    expect(controleStap).toMatch(/HARTSLAG_BESTAND/);
    // ⚠️ QS8-841: alleen de workflow zet de vlag, en dan in de stap die beslist.
    expect(controleStap).toMatch(/HARTSLAG_VERPLICHT: '1'/);
    expect(metGeheim[0]).not.toMatch(/HARTSLAG_VERPLICHT/);
  });
});

describe('reservejobsUit — QS8-835', () => {
  it('vindt in de echte map precies het reservenet: rollover en notificaties op */6 sinds stap 11', () => {
    const alle = echteWorkflows();
    expect(reservejobsUit(alle)).toEqual(['notificaties.yml', 'rollover.yml']);
    expect(alle['rollover.yml']).toMatch(/^\s*- cron: '0 \*\/6 \* \* \*'$/m);
    expect(alle['notificaties.yml']).toMatch(/^\s*- cron: '30 \*\/6 \* \* \*'$/m);
    // De koppelpas staat tot de uitrol van 0351 nog elk uur (QS8-839).
    expect(alle['koppelen.yml']).toMatch(/^\s*- cron: '45 \* \* \* \*'$/m);
  });

  it('vindt een workflow die elke zes uur draait, zoals het reservenet na stap 11', () => {
    const bestanden = {
      'rollover.yml': "on:\n  schedule:\n    - cron: '0 */6 * * *'\n",
      'notificaties.yml': "on:\n  schedule:\n    - cron: \"30 */6 * * *\" # reservenet\n",
    };
    expect(reservejobsUit(bestanden)).toEqual(['notificaties.yml', 'rollover.yml']);
  });

  it('laat een uurjob, een nachtjob en een uitgecommentarieerde cron met rust', () => {
    const bestanden = {
      'uur.yml': "on:\n  schedule:\n    - cron: '5 * * * *'\n",
      'nacht.yml': "on:\n  schedule:\n    - cron: '17 3 * * *'\n",
      'uit.yml': "on:\n  workflow_dispatch:\n  # - cron: '0 */6 * * *'\n",
    };
    expect(reservejobsUit(bestanden)).toEqual([]);
  });
});

describe('beoordeelHartslag — runs per venster, QS8-835', () => {
  it('is groen bij 24 geslaagde runs en een verse laatste', () => {
    const h = beoordeelHartslag(gezondeHartslag(), NU);
    expect(h.rood).toBe(false);
    expect(h.regels.join('\n')).toContain('pg_cron/rollover: 24 geslaagd');
  });

  it('houdt de frequentiegrens vast: twintig is genoeg, negentien niet, ook met een verse laatste run', () => {
    expect(MIN_GESLAAGD_PER_24U).toBe(20);
    const op = beoordeelHartslag(
      [hartslagRij('koppelen', 24, 0.5), hartslagRij('notificaties', 20, 0.5), hartslagRij('rollover', 24, 0.5)],
      NU,
    );
    expect(op.rood).toBe(false);
    const onder = beoordeelHartslag(
      [hartslagRij('koppelen', 24, 0.5), hartslagRij('notificaties', 24, 0.5), hartslagRij('rollover', 19, 0.5, { mislukt: 5 })],
      NU,
    );
    expect(onder.rood).toBe(true);
    expect(onder.regels.join('\n')).toContain('✗ pg_cron/rollover: minder dan 20 geslaagde runs');
    expect(onder.regels.join('\n')).not.toContain('✗ pg_cron/notificaties');
  });

  it('is rood bij het patroon van QS8-835: twee runs per etmaal, de laatste net gedraaid', () => {
    // 📏 GitHub haalde ~2 per etmaal. De oude controle (alleen de leeftijd) was hier groen.
    const h = beoordeelHartslag([hartslagRij('notificaties', 2, 0.2), hartslagRij('rollover', 2, 0.2)], NU);
    expect(h.rood).toBe(true);
  });

  it('houdt de leeftijdsgrens vast, ook met genoeg runs', () => {
    expect(MAX_LEEFTIJD_PG_CRON_UUR).toBe(3);
    expect(beoordeelHartslag(PG_CRON_JOBS.map((j) => hartslagRij(j, 22, 3)), NU).rood).toBe(false);
    const oud = beoordeelHartslag(PG_CRON_JOBS.map((j) => hartslagRij(j, 22, 3.1)), NU);
    expect(oud.rood).toBe(true);
    expect(oud.regels.join('\n')).toContain('laatste geslaagde run 3.1 u geleden (grens 3 u)');
  });

  it('is rood als een job geen enkele geslaagde run heeft of in de hartslag ontbreekt', () => {
    const nooit = beoordeelHartslag([hartslagRij('notificaties', 24, 0.5), hartslagRij('rollover', 0, null, { mislukt: 24 })], NU);
    expect(nooit.rood).toBe(true);
    expect(nooit.regels.join('\n')).toContain('geen enkele geslaagde run');
    const weg = beoordeelHartslag([hartslagRij('notificaties', 24, 0.5)], NU);
    expect(weg.rood).toBe(true);
    expect(weg.regels.join('\n')).toContain('pg_cron/rollover: de hartslag kent deze job niet');
  });
});

describe('beoordeelHartslag — herkansingen, QS8-847', () => {
  // ⚠️ Een geslaagde herkansing kan een kapotte hoofdrun verbergen: 24 afgekapte
  //    hoofdruns plus 24 geslaagde herkansingen haalt de frequentiegrens.
  it('is rood als de herkansingen een kapotte hoofdrun verbergen, ook met 24 geslaagd', () => {
    const h = beoordeelHartslag(
      [hartslagRij('notificaties', 24, 0.5, { herkansingen: 0 }), hartslagRij('rollover', 24, 0.2, { mislukt: 24, herkansingen: 24 })],
      NU,
    );
    expect(h.rood).toBe(true);
    expect(h.regels.join('\n')).toContain('✗ pg_cron/rollover: meer dan 3 herkansingen');
    expect(h.regels.join('\n')).not.toContain('✗ pg_cron/notificaties');
  });

  it('houdt de grens vast: drie is genoeg, vier niet', () => {
    expect(MAX_HERKANSINGEN_PER_24U).toBe(3);
    const op = beoordeelHartslag(PG_CRON_JOBS.map((j) => hartslagRij(j, 24, 0.5, { mislukt: 3, herkansingen: 3 })), NU);
    expect(op.rood).toBe(false);
    expect(op.regels.join('\n')).toContain('3 herkansing(en)');
    const boven = beoordeelHartslag(PG_CRON_JOBS.map((j) => hartslagRij(j, 24, 0.5, { mislukt: 4, herkansingen: 4 })), NU);
    expect(boven.rood).toBe(true);
  });

  it('wijst naar het open venster als de hoofdruns slagen, en blijft rood (QS8-1012)', () => {
    // De hartslag van productie op 23-12-2026 02:57 UTC.
    const h = beoordeelHartslag(
      [
        hartslagRij('koppelen', 24, 0.5, { herkansingen: 0 }),
        hartslagRij('notificaties', 36, 0.5, { herkansingen: 12 }),
        hartslagRij('rollover', 37, 0.9, { herkansingen: 13 }),
      ],
      NU,
    );
    expect(h.rood).toBe(true);
    expect(h.regels.filter((r: string) => r === VENSTERHINT)).toHaveLength(2);
    expect(h.regels.join('\n')).not.toContain('haalt zijn uur niet');
  });

  it('wijst niet naar het venster als elke herkansing een mislukte run naast zich heeft, of onder de grens', () => {
    const regels = (mislukt: number, herkansingen: number) =>
      beoordeelHartslag(PG_CRON_JOBS.map((j) => hartslagRij(j, 24, 0.5, { mislukt, herkansingen })), NU).regels;
    expect(regels(13, 13)).not.toContain(VENSTERHINT);
    expect(regels(12, 13)).toContain(VENSTERHINT);
    expect(regels(0, 3)).not.toContain(VENSTERHINT);
    // Rood om een andere reden, met herkansingen onder de grens: geen vals spoor.
    const teWeinig = beoordeelHartslag(PG_CRON_JOBS.map((j) => hartslagRij(j, 5, 0.5, { herkansingen: 3 })), NU);
    expect(teWeinig.rood).toBe(true);
    expect(teWeinig.regels).not.toContain(VENSTERHINT);
  });

  it('zegt onbekend, niet nul, als de hartslag de kolom nog niet kent (vóór 0350)', () => {
    const h = beoordeelHartslag(gezondeHartslag(), NU);
    expect(h.rood).toBe(false);
    expect(h.regels.join('\n')).toContain('herkansingen onbekend (vóór 0350)');
  });

  it('is rood als de kolom ontbreekt terwijl 0350 uitgerold is (security-review L1)', () => {
    const h = beoordeelHartslag(gezondeHartslag(), NU, true);
    expect(h.rood).toBe(true);
    expect(h.regels.join('\n')).toContain(`de hartslag mist de kolom herkansingen terwijl ${HERKANSING_MIGRATIE} uitgerold is`);
    // Met de kolom erbij is dezelfde dag groen.
    const met = beoordeelHartslag(PG_CRON_JOBS.map((j) => hartslagRij(j, 24, 0.5, { herkansingen: 0 })), NU, true);
    expect(met.rood).toBe(false);
  });

  it('maakt hoofd() rood als de kolom na de uitrol van 0350 ontbreekt (de naad van L1)', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const fout: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...a) => void fout.push(a.join(' ')));
    const vers = async () => [{ conclusion: 'success', status: 'completed', created_at: uurGeleden(2), event: 'schedule', head_branch: 'main' }];
    const lees = () => Object.fromEntries(readdirSync(join(__dirname, '..', '..', '.github', 'workflows')).map((n) => [n, readFileSync(join(__dirname, '..', '..', '.github', 'workflows', n), 'utf8')]));
    const zonder = async () => gezondeHartslag();
    expect(await hoofd(lees, vers, NU, zonder, () => false, () => false, SCHOON)).toBe(0);
    expect(await hoofd(lees, vers, NU, zonder, () => false, () => true, SCHOON)).toBe(1);
    expect(fout.join('\n')).toContain('mist de kolom herkansingen');
    vi.restoreAllMocks();
  });

  it('leest de uitrolstand: vanaf 0350 verplicht, daarvoor en bij een onleesbaar bestand niet', () => {
    expect(HERKANSING_MIGRATIE).toBe('0350');
    expect(herkansingenVerplicht(() => '0349')).toBe(false);
    expect(herkansingenVerplicht(() => '0350')).toBe(true);
    expect(herkansingenVerplicht(() => '0351')).toBe(true);
    expect(herkansingenVerplicht(() => { throw new Error('weg'); })).toBe(false);
  });
});

describe('haalHartslag — QS8-835', () => {
  it('zegt GEEN_HARTSLAG zonder bestand en zonder sleutel, en vraagt niets', async () => {
    const haalOp = vi.fn();
    await expect(haalHartslag({}, haalOp)).rejects.toThrow(GEEN_HARTSLAG);
    await expect(haalHartslag({ SUPABASE_URL: 'https://x.supabase.co' }, haalOp)).rejects.toThrow(GEEN_HARTSLAG);
    expect(haalOp).not.toHaveBeenCalled();
  });

  it('leest het bestand dat de curl-stap schreef, zonder de API aan te roepen', async () => {
    const haalOp = vi.fn();
    const lees = vi.fn(() => JSON.stringify(gezondeHartslag()));
    const rijen = await haalHartslag({ HARTSLAG_BESTAND: '/tmp/h.json', SUPABASE_SERVICE_ROLE_KEY: 'k' }, haalOp, lees);
    expect(rijen).toHaveLength(PG_CRON_JOBS.length);
    expect(haalOp).not.toHaveBeenCalled();
  });

  it('maakt van een bestand zonder lijst een fout en geen lege hartslag', async () => {
    await expect(haalHartslag({ HARTSLAG_BESTAND: 'x' }, vi.fn(), () => '{"message":"permission denied"}')).rejects.toThrow(
      /geen lijst/,
    );
    await expect(haalHartslag({ HARTSLAG_BESTAND: 'x' }, vi.fn(), () => '<html>')).rejects.toThrow(/geen JSON/);
  });

  it('vraagt lokaal uurjob_hartslag(24) als service_role', async () => {
    const haalOp = vi.fn(async () => new Response(JSON.stringify(gezondeHartslag()), { status: 200 }));
    await haalHartslag({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sleutel' }, haalOp);
    const [url, init] = haalOp.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/uurjob_hartslag');
    expect(JSON.parse(String(init.body))).toEqual({ p_uren: 24 });
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sleutel');
  });
});

describe('hoofd — de hartslag van pg_cron, QS8-835', () => {
  let fout: string[];
  let uit: string[];
  beforeEach(() => {
    uit = [];
    fout = [];
    vi.spyOn(console, 'log').mockImplementation((...a) => void uit.push(a.join(' ')));
    vi.spyOn(console, 'error').mockImplementation((...a) => void fout.push(a.join(' ')));
  });
  afterEach(() => vi.restoreAllMocks());
  const vers = async () => [succes(2)];

  it('is groen met een gezonde hartslag en noemt de frequentiegrens', async () => {
    expect(await hoofd(echteWorkflows, vers, NU, async () => gezondeHartslagNa0350(), undefined, undefined, SCHOON)).toBe(0);
    expect(uit.join('\n')).toContain('pg_cron: koppelen, notificaties, rollover (≥ 20 per 24 u)');
  });

  it('wordt rood bij te weinig runs, ook als elke GitHub-run vers is', async () => {
    const dun = async () => PG_CRON_JOBS.map((j) => hartslagRij(j, 2, 0.2));
    expect(await hoofd(echteWorkflows, vers, NU, dun, undefined, undefined, SCHOON)).toBe(1);
    expect(fout.join('\n')).toContain('✗ pg_cron/rollover');
  });

  const weg = async () => {
    throw new Error(GEEN_HARTSLAG);
  };

  // QS8-841: deze test heette "is ongemeten en niet groen", en verwachtte exitcode 0.
  // Dat is in de poort ongemeten, maar in een workflow groen. Hij heet nu naar wat
  // hij toetst: exitcode 0 met OVERGESLAGEN, en alleen zolang de hartslag niet
  // verplicht is.
  it('geeft exitcode 0 met OVERGESLAGEN als de hartslag onleesbaar is en niet verplicht', async () => {
    expect(await hoofd(echteWorkflows, vers, NU, weg, () => false, undefined, SCHOON)).toBe(0);
    expect(fout.join('\n')).toMatch(/OVERGESLAGEN/);
    expect(fout.join('\n')).toContain(`pg_cron: ${GEEN_HARTSLAG}`);
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('wordt rood als de hartslag onleesbaar is en verplicht, ook als elke GitHub-run vers is (QS8-841)', async () => {
    expect(await hoofd(echteWorkflows, vers, NU, weg, () => true, undefined, SCHOON)).toBe(1);
    const tekst = fout.join('\n');
    expect(tekst).toContain('✗ pg_cron: de hartslag is niet te lezen');
    expect(tekst).toContain(GEEN_HARTSLAG);
    expect(tekst).not.toMatch(/OVERGESLAGEN/);
    expect(uit.join('\n')).not.toContain('hebben binnen');
  });

  it('vraagt de vlag niet als de hartslag te lezen is', async () => {
    const verplicht = vi.fn(() => true);
    expect(await hoofd(echteWorkflows, vers, NU, async () => gezondeHartslagNa0350(), verplicht, undefined, SCHOON)).toBe(0);
    expect(verplicht).not.toHaveBeenCalled();
  });
});

describe('de bewaartermijn van AI-tekst — QS8-971', () => {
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
  const met = (bewaartermijn: { haal: () => Promise<number>; verplicht: () => boolean }) =>
    hoofd(echteWorkflows, vers, NU, async () => gezondeHartslagNa0350(), undefined, undefined, bewaartermijn);
  const onleesbaar = async () => {
    throw new Error('HTTP 404: geen functie');
  };

  it('is groen bij nul, en rood vanaf één, ook als elke job gezond is', async () => {
    expect(await met(SCHOON)).toBe(0);
    expect(await met({ haal: async () => 1, verplicht: () => false })).toBe(1);
    expect(fout.join('\n')).toContain('✗ ai-tekst: 1');
  });

  it('is ongemeten als hij onleesbaar en niet verplicht is, en rood als hij dat wel is', async () => {
    expect(await met({ haal: onleesbaar, verplicht: () => false })).toBe(0);
    expect(fout.join('\n')).toMatch(/OVERGESLAGEN[\s\S]*ai-tekst: HTTP 404/);
    expect(uit.join('\n')).not.toContain('hebben binnen');
    expect(await met({ haal: onleesbaar, verplicht: () => true })).toBe(1);
    expect(fout.join('\n')).toContain('✗ ai-tekst: de telling is niet te lezen');
  });

  it('leest het bestand van de curl-stap, en neemt niets anders dan een getal aan', async () => {
    const omgeving = { AI_TEKST_BESTAND: '/x' };
    const lees = (inhoud: string) => () => inhoud;
    expect(await haalTekstenOverTermijn(omgeving, fetch, lees('3'))).toBe(3);
    await expect(haalTekstenOverTermijn(omgeving, fetch, lees('null'))).rejects.toThrow(/geen getal/);
    await expect(haalTekstenOverTermijn(omgeving, fetch, lees('[]'))).rejects.toThrow(/geen getal/);
    await expect(haalTekstenOverTermijn(omgeving, fetch, lees('<html>'))).rejects.toThrow(/AI_TEKST_BESTAND is geen JSON/);
    await expect(haalTekstenOverTermijn({})).rejects.toThrow(/geen AI_TEKST_BESTAND/);
  });

  it('is pas verplicht vanaf zijn eigen migratie', () => {
    const vlag = { HARTSLAG_VERPLICHT: '1' };
    expect(hartslagVerplicht(vlag, () => '0366', AI_TEKST_MIGRATIE)).toBe(false);
    expect(hartslagVerplicht(vlag, () => AI_TEKST_MIGRATIE, AI_TEKST_MIGRATIE)).toBe(true);
  });

  it('noemt de migratie die de RPC echt neerzet (een hernummering breekt dit)', () => {
    const map = join(__dirname, '..', '..', 'supabase', 'migrations');
    const eigen = readdirSync(map).find((n) => n.startsWith(`${AI_TEKST_MIGRATIE}_`));
    expect(eigen).toBeDefined();
    expect(readFileSync(join(map, eigen!), 'utf8')).toMatch(/function public\.ai_teksten_over_termijn\(\)/);
  });

  it('krijgt in de workflow dezelfde RPC, en geeft het antwoord door aan het script', () => {
    const tekst = echteWorkflows()[BEWAKER]!;
    expect(tekst).toContain('/rest/v1/rpc/ai_teksten_over_termijn');
    expect(tekst).toMatch(/mv \/tmp\/ai-tekst-ruw\.json "\$\{RUNNER_TEMP\}\/ai-tekst\.json"/);
    expect(tekst).toMatch(/export AI_TEKST_BESTAND="\$\{RUNNER_TEMP\}\/ai-tekst\.json"/);
  });
});

describe('hartslagVerplicht — de overgang rond de uitrol van 0345, QS8-841', () => {
  const stand = (hoogste: string) => () => hoogste;

  it('is nooit verplicht zonder HARTSLAG_VERPLICHT=1, ook na de uitrol', () => {
    expect(hartslagVerplicht({}, stand('0400'))).toBe(false);
    expect(hartslagVerplicht({ HARTSLAG_VERPLICHT: '0' }, stand('0400'))).toBe(false);
    expect(hartslagVerplicht({ HARTSLAG_VERPLICHT: 'true' }, stand('0400'))).toBe(false);
  });

  it('is met de vlag pas verplicht vanaf de migratie die de RPC neerzet', () => {
    const vlag = { HARTSLAG_VERPLICHT: '1' };
    expect(hartslagVerplicht(vlag, stand('0343'))).toBe(false);
    expect(hartslagVerplicht(vlag, stand('0344'))).toBe(false);
    expect(hartslagVerplicht(vlag, stand(HARTSLAG_MIGRATIE))).toBe(true);
    expect(hartslagVerplicht(vlag, stand('0346'))).toBe(true);
    expect(hartslagVerplicht(vlag, stand('1000'))).toBe(true);
  });

  it('faalt dicht met de vlag aan als de uitrolstand niet te lezen is', () => {
    const kapot = () => {
      throw new Error('geen bestand');
    };
    expect(hartslagVerplicht({ HARTSLAG_VERPLICHT: '1' }, kapot)).toBe(true);
  });

  it('leest zonder injectie de echte supabase/uitgerold.json', () => {
    const pad = join(__dirname, '..', '..', 'supabase', 'uitgerold.json');
    const hoogste = JSON.parse(readFileSync(pad, 'utf8')).hoogste as string;
    expect(hartslagVerplicht({ HARTSLAG_VERPLICHT: '1' })).toBe(Number(hoogste) >= Number(HARTSLAG_MIGRATIE));
  });
});

describe('de naad tussen het register en migratie 0345', () => {
  // ⚠️ Drie plekken dragen dezelfde lijst jobs: `PG_CRON_JOBS` hier, de
  //    `cron.schedule('uurjob-…')`-regels en de CHECK in de migratie. Loopt er één
  //    uiteen, dan telt de controle een job die niet gepland is of plant de
  //    database een job die niemand telt.
  const MIGRATIES = join(__dirname, '..', '..', 'supabase', 'migrations');
  const sql = readdirSync(MIGRATIES)
    .filter((n) => n.endsWith('.sql'))
    .sort()
    .map((n) => readFileSync(join(MIGRATIES, n), 'utf8'))
    .join('\n');

  it('plant precies de jobs die de controle telt', () => {
    const gepland = [...sql.matchAll(/cron\.schedule\('uurjob-([a-z]+)'/g)].map((m) => m[1]);
    expect([...new Set(gepland)].sort()).toEqual([...PG_CRON_JOBS].sort());
  });

  it('plant voor elke job een herkansing een kwartier na de hoofdrun, via herkans_uurjob (QS8-847)', () => {
    const hoofd = new Map([...sql.matchAll(/cron\.schedule\('uurjob-([a-z]+)', '(\d+) \* \* \* \*'/g)].map((m) => [m[1], Number(m[2])]));
    const herk = [...sql.matchAll(/cron\.schedule\('uurjob-([a-z]+)-herkansing', '(\d+) \* \* \* \*', \$c\$select public\.herkans_uurjob\('([a-z]+)'\)/g)];
    // ⚠️ QS8-839: wie in `ZONDER_HERKANSING` staat, heeft er bewust geen; zie hieronder.
    const metHerkansing = PG_CRON_JOBS.filter((j) => !(j in ZONDER_HERKANSING));
    expect(herk.map((m) => m[1]).sort()).toEqual([...metHerkansing].sort());
    for (const [, job, minuut, aangeroepen] of herk) {
      expect(aangeroepen).toBe(job);
      expect(Number(minuut)).toBe(((hoofd.get(job!) ?? -99) + 15) % 60);
    }
  });

  // ⚠️⚠️ QS8-839 (0351): een job zonder herkansing staat ook niet in de lijst van
  //    `herkans_uurjob()`. Anders kon een tweede schema hem later stil toch
  //    herkansen, en zou het register iets beloven wat de database niet afdwingt.
  it('houdt een job zonder herkansing uit herkans_uurjob(), met een reden en als pg_cron-job', () => {
    const lichamen = [...sql.matchAll(/create or replace function public\.herkans_uurjob\(p_job text\)[\s\S]*?\n\$\$;/g)].map((m) => m[0]);
    const lijst = /p_job not in \(([^)]*)\)/.exec(lichamen.at(-1) ?? '')?.[1] ?? '';
    const herkansbaar = [...lijst.matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
    expect(herkansbaar.length).toBeGreaterThan(0);
    for (const [job, reden] of Object.entries(ZONDER_HERKANSING)) {
      expect(PG_CRON_JOBS, job).toContain(job);
      expect(herkansbaar, job).not.toContain(job);
      expect(reden.length, job).toBeGreaterThan(40);
    }
    expect(herkansbaar.sort()).toEqual(PG_CRON_JOBS.filter((j) => !(j in ZONDER_HERKANSING)).sort());
  });

  // ⚠️⚠️ QS8-846 (0349): het uurvenster leeft in het lichaam van `neem_uurjob_slot()`.
  //    Een latere migratie die dat lichaam opnieuw schrijft vanaf de stand van 0345
  //    (📏 de koppelen-PR #864 deed dat), zet het venster stil terug: elk uur draait
  //    dan weer na de huur een tweede volledige run. `registerdrift:controle` ziet dat
  //    niet (📏 gemeten 06-12-2026: hij meldde alleen de hartslag). Daarom hier:
  //    de laatste definitie moet het venster nemen en toetsen.
  it('houdt het uurvenster in de laatste definitie van neem_uurjob_slot (QS8-846)', () => {
    const lichamen = [...sql.matchAll(/create or replace function public\.neem_uurjob_slot\(p_job text\)[\s\S]*?\n\$\$;/g)].map((m) => m[0]);
    const laatste = lichamen.at(-1) ?? '';
    expect(lichamen.length).toBeGreaterThan(1);
    expect(laatste).toMatch(/venster_lopend\s*=\s*excluded\.venster_lopend/);
    expect(laatste).toMatch(/s\.venster_af is null or s\.venster_af < v_venster/);
    expect(laatste).toMatch(/date_trunc\('hour', now\(\), 'UTC'\)/);
  });

  it('kent in de CHECK precies dezelfde jobs', () => {
    // ⚠️ De láátste definitie, niet de eerste (QS8-839): 0351 verruimt de CHECK
    //    van 0345, en een `exec` op alle migraties samen las 0345 — die toets werd
    //    rood zodra `PG_CRON_JOBS` groeide, ook met een correcte verruiming. 📏 Met
    //    'koppelen' uit de CHECK van 0351 wordt deze vorm rood (geijkt 06-12-2026).
    const checks = [...sql.matchAll(/uurjob_aanroepen_job_bekend check \(job in \(([^)]*)\)\)/g)];
    const check = checks.at(-1)?.[1] ?? '';
    const jobs = [...check.matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort();
    expect(jobs).toEqual([...PG_CRON_JOBS].sort());
  });

  it('noemt als HARTSLAG_MIGRATIE de migratie die uurjob_hartslag() neerzet (QS8-841)', () => {
    const eerste = readdirSync(MIGRATIES)
      .filter((n) => n.endsWith('.sql'))
      .sort()
      .find((n) => /function public\.uurjob_hartslag\(/.test(readFileSync(join(MIGRATIES, n), 'utf8')));
    expect(eerste?.slice(0, 4)).toBe(HARTSLAG_MIGRATIE);
  });

  it('heeft voor elke pg_cron-job een workflow op GitHub met dezelfde naam, elk uur of als reservenet', () => {
    // ⚠️ Tot stap 11 van §2.10 elk uur, daarna */6. Allebei goed; geen van beide is rood.
    const alle = echteWorkflows();
    const gepland = new Set([...uurjobsUit(alle), ...reservejobsUit(alle)]);
    for (const j of PG_CRON_JOBS) expect(gepland.has(`${j}.yml`), `${j}.yml`).toBe(true);
  });
});

/**
 * QS8-855 — na een rotatie van het JWT-geheim stuurt `pg_cron` een verlopen `uurjobs_anon_key` mee en krijgt het
 * een 401. De hartslag ziet geen statuscode, alleen mislukt; de rode regel noemt dan de rotatie als eerste verdachte.
 *
 * IJKING (06-12-2026): `teOud && r.mislukt > 0` vervangen door `false` → precies "noemt de rotatie bij mislukte
 * aanroepen zonder recente geslaagde" valt om. Vervangen door `teOud` → precies "noemt de rotatie niet als er niets
 * mislukt is" valt om. Vervangen door `r.mislukt > 0` → precies "noemt de rotatie niet als de laatste geslaagde run
 * vers is" valt om.
 */
describe('beoordeelHartslag — de rotatiehint, QS8-855', () => {
  it('noemt de rotatie bij mislukte aanroepen zonder recente geslaagde', () => {
    const h = beoordeelHartslag([hartslagRij('notificaties', 24, 0.5), hartslagRij('rollover', 20, 4, { mislukt: 4 })], NU);
    expect(h.rood).toBe(true);
    expect(h.regels.filter((r) => r === ROTATIEHINT)).toHaveLength(1);
    expect(h.regels.indexOf(ROTATIEHINT)).toBe(h.regels.findIndex((r) => r.startsWith('✗ pg_cron/rollover')) + 1);
  });

  it('noemt de rotatie niet als er niets mislukt is', () => {
    const h = beoordeelHartslag([hartslagRij('notificaties', 24, 0.5), hartslagRij('rollover', 22, 4)], NU);
    expect(h.rood).toBe(true);
    expect(h.regels).not.toContain(ROTATIEHINT);
  });

  it('noemt de rotatie niet als de laatste geslaagde run vers is, ook bij te weinig runs', () => {
    // Een verse geslaagde run bewijst dat de sleutel werkt: dan is de rotatie niet de verdachte.
    const h = beoordeelHartslag([hartslagRij('notificaties', 24, 0.5), hartslagRij('rollover', 15, 0.5, { mislukt: 5 })], NU);
    expect(h.rood).toBe(true);
    expect(h.regels).not.toContain(ROTATIEHINT);
  });
});

describe('TIJD_OP_HINT — QS8-865', () => {
  const NU_ = Date.parse('2026-12-08T12:00:00Z');
  const rij = (job: string, geslaagd: number, laatsteUur: number, mislukt: number) => ({
    job,
    aangevraagd: geslaagd + mislukt,
    geslaagd,
    mislukt,
    open: 0,
    laatste_geslaagd: new Date(NU_ - laatsteUur * 3_600_000).toISOString(),
    herkansingen: 0,
  });
  const gezond = (job: string) => rij(job, 24, 0.5, 0);

  it('noemt tijd_op als koppelen rood is op te weinig geslaagde runs', () => {
    const h = beoordeelHartslag(
      [rij('koppelen', 19, 0.5, 5), gezond('notificaties'), gezond('rollover')],
      NU_,
    );
    expect(h.rood).toBe(true);
    expect(h.regels.indexOf(TIJD_OP_HINT)).toBe(h.regels.findIndex((r) => r.startsWith('✗ pg_cron/koppelen')) + 1);
  });

  it('is rood en noemt tijd_op na drie mislukte runs op rij, ook met genoeg geslaagde in 24 u', () => {
    const h = beoordeelHartslag(
      [rij('koppelen', 21, 3.1, 3), gezond('notificaties'), gezond('rollover')],
      NU_,
    );
    expect(h.rood).toBe(true);
    expect(h.regels).toContain(TIJD_OP_HINT);
  });

  it('laat vier keer tijd_op op een dag groen, zonder hint', () => {
    const h = beoordeelHartslag(
      [rij('koppelen', 20, 0.5, 4), gezond('notificaties'), gezond('rollover')],
      NU_,
    );
    expect(h.rood).toBe(false);
    expect(h.regels).not.toContain(TIJD_OP_HINT);
  });

  it('noemt tijd_op nooit bij een andere job', () => {
    const h = beoordeelHartslag(
      [gezond('koppelen'), gezond('notificaties'), rij('rollover', 10, 0.5, 14)],
      NU_,
    );
    expect(h.rood).toBe(true);
    expect(h.regels).not.toContain(TIJD_OP_HINT);
  });
});
