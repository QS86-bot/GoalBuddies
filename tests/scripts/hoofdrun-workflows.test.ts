import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { exitcode, melding, meetGeplandeWorkflows } from '../../scripts/hoofdrun-stand.mjs';
import {
  BEKEND_ROOD,
  geplandeWorkflows,
  grensNietGedraaid,
  pasRegisterToe,
  werkstroomStand,
} from '../../scripts/hoofdrun-workflows.mjs';

/**
 * De ijking van de geplande workflows in `npm run hoofdrun:stand` — QS8-966.
 *
 * De belofte: een geplande workflow die rood is of niet draait, komt nooit als
 * groen door en laat de exitcode niet op nul; bekend rood alleen zolang de regel
 * geldt.
 */

const NU = Date.parse('2026-12-23T12:00:00Z');
const uurGeleden = (u: number) => new Date(NU - u * 3_600_000).toISOString();

const run = (conclusion: string | null, uren: number, over: Record<string, unknown> = {}) => ({
  status: 'completed',
  conclusion,
  event: 'schedule',
  run_started_at: uurGeleden(uren),
  html_url: `https://x/${uren}`,
  ...over,
});

const stand = (runs: object[], interval = 1) => werkstroomStand(runs, interval, NU);

const MAP = join(__dirname, '..', '..', '.github', 'workflows');
const echte = () =>
  Object.fromEntries(readdirSync(MAP).map((n) => [n, readFileSync(join(MAP, n), 'utf8')]));

describe('geplandeWorkflows', () => {
  it('leidt elke geplande workflow af uit de echte map, met zijn interval', () => {
    expect(geplandeWorkflows(echte())).toEqual([
      { naam: 'advisories.yml', interval: 1 },
      { naam: 'browsertest.yml', interval: 24 },
      { naam: 'koppelen.yml', interval: 1 },
      { naam: 'netproef.yml', interval: 24 },
      { naam: 'notificaties.yml', interval: 6 },
      { naam: 'rollover.yml', interval: 6 },
      { naam: 'uurjobs.yml', interval: 1 },
    ]);
  });

  it('telt een uitgecommentarieerde cron en een workflow zonder cron niet', () => {
    expect(
      geplandeWorkflows({ 'a.yml': "on:\n  # - cron: '0 * * * *'\n  push:\n", 'b.yml': 'on: push\n' }),
    ).toEqual([]);
  });

  it('zegt "onbekend" bij een cron-vorm die hij niet kent, en dat is geen groen', () => {
    const [w] = geplandeWorkflows({ 'week.yml': "  - cron: '0 3 * * 1'\n" });
    expect(w?.interval).toBeNull();
    expect(werkstroomStand([run('success', 1)], null, NU).stand).toBe('onleesbaar');
  });

  it('gebruikt 12 uur voor een uurjob en 72 voor de rest', () => {
    expect([grensNietGedraaid(1), grensNietGedraaid(6), grensNietGedraaid(24)]).toEqual([12, 72, 72]);
  });
});

describe('de stand van een geplande workflow', () => {
  it('groen: de laatste uitslag is geslaagd en recent', () => {
    expect(stand([run('success', 1), run('failure', 9)]).stand).toBe('groen');
  });

  it('ROOD: de rode reeks is ouder dan het interval, gemeten vanaf het begin', () => {
    const uit = stand([run('failure', 0.5), run('failure', 8), run('success', 9)]);
    expect(uit.stand).toBe('rood');
    expect(uit.reden).toContain('8 uur');
  });

  it('vers rood: korter dan het interval', () => {
    expect(stand([run('failure', 0.5), run('success', 1.5)]).stand).toBe('vers-rood');
    expect(stand([run('failure', 5), run('success', 11)], 6).stand).toBe('vers-rood');
    expect(stand([run('timed_out', 7), run('success', 13)], 6).stand).toBe('rood');
  });

  it('niet gedraaid: geen run, of de laatste geplande run is te oud', () => {
    expect(stand([]).stand).toBe('niet-gedraaid');
    expect(stand([run('success', 13)]).stand).toBe('niet-gedraaid');
    expect(stand([run('success', 11)]).stand).toBe('groen');
    expect(stand([run('success', 71)], 24).stand).toBe('groen');
    expect(stand([run('success', 73)], 24).stand).toBe('niet-gedraaid');
  });

  it('een handmatige run verbergt niet dat de planning niet meer vuurt', () => {
    const handmatig = run('success', 1, { event: 'workflow_dispatch' });
    expect(stand([handmatig, run('success', 30)]).stand).toBe('niet-gedraaid');
    expect(stand([handmatig]).stand).toBe('niet-gedraaid');
  });

  it('slaat een lopende of afgebroken run over', () => {
    const lopend = run(null, 0.1, { status: 'in_progress' });
    expect(stand([lopend, run('cancelled', 0.5), run('failure', 2)]).stand).toBe('rood');
    expect(stand([lopend]).stand).toBe('niet-gedraaid');
  });

  it('een rode run die ook te oud is, blijft rood en zegt beide', () => {
    const uit = stand([run('failure', 20)]);
    expect(uit.stand).toBe('rood');
    expect(uit.reden).toContain('20 uur oud');
  });
});

describe('het register van bekend rood', () => {
  const regel = { workflow: 'a.yml', reden: 'de functie is nog niet uitgerold', tot: '2026-12-23' };
  const rood = [{ naam: 'a.yml', stand: 'rood' }];

  it('dekt rood tot en met de einddatum, en daarna niet meer', () => {
    expect(pasRegisterToe(rood, [regel], NU).standen[0]?.stand).toBe('bekend-rood');
    const na = pasRegisterToe(rood, [regel], Date.parse('2026-12-24T00:00:01Z'));
    expect(na.standen[0]?.stand).toBe('rood');
    expect(na.meldingen[0]).toContain('verlopen');
  });

  it('dekt nooit een workflow die niet draait', () => {
    for (const s of [
      { naam: 'a.yml', stand: 'niet-gedraaid' },
      { naam: 'a.yml', stand: 'rood', stil: true },
    ]) {
      expect(pasRegisterToe([s], [regel], NU).standen[0]?.stand).toBe(s.stand);
    }
  });

  it('meldt een loze, groene of onvolledige regel', () => {
    const tekst = (standen: object[], r: object) =>
      pasRegisterToe(standen as never, [r] as never, NU).meldingen.join();
    expect(tekst([{ naam: 'a.yml', stand: 'groen' }], regel)).toContain('kan eruit');
    expect(tekst([], regel)).toContain('geen geplande workflow');
    expect(tekst(rood, { ...regel, tot: 'later' })).toContain('einddatum');
    expect(tekst(rood, { ...regel, reden: '' })).toContain('reden');
    expect(pasRegisterToe(rood, [{ ...regel, reden: '' }], NU).standen[0]?.stand).toBe('rood');
  });

  it('is in de repo kort en volledig', () => {
    expect(BEKEND_ROOD.length).toBeLessThanOrEqual(3);
    const namen = geplandeWorkflows(echte()).map((w) => w.naam);
    for (const r of BEKEND_ROOD) {
      expect(namen).toContain(r.workflow);
      expect(r.tot).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.reden.length).toBeGreaterThan(10);
    }
  });
});

/** De naad: runlijst → stand → register → exitcode en melding. */
describe('meetGeplandeWorkflows', () => {
  const bestanden = {
    'rood.yml': "  - cron: '1 * * * *'\n",
    'groen.yml': "  - cron: '2 * * * *'\n",
    'stil.yml': "  - cron: '3 * * * *'\n",
  };
  const nu = (uren: number) => new Date(Date.now() - uren * 3_600_000).toISOString();
  const runs: Record<string, object[]> = {
    'rood.yml': [run('failure', 0, { run_started_at: nu(3) })],
    'groen.yml': [run('success', 0, { run_started_at: nu(1) })],
    'stil.yml': [],
  };
  const haal = async (naam: string) => runs[naam] ?? [];
  const groeneCi = { stand: 'groen' };

  it('noemt elke workflow met zijn stand, met één ophaal per workflow', async () => {
    const gevraagd: string[] = [];
    const workflows = await meetGeplandeWorkflows(bestanden, async (naam: string) => {
      gevraagd.push(naam);
      return haal(naam);
    }, []);
    expect(gevraagd.sort()).toEqual(['groen.yml', 'rood.yml', 'stil.yml']);
    const uit = melding({ ...groeneCi, workflows });
    expect(uit).toMatch(/ROOD\s+rood\.yml/);
    expect(uit).toMatch(/groen\s+groen\.yml/);
    expect(uit).toMatch(/NIET GEDRAAID\s+stil\.yml/);
    expect(exitcode('groen', [], workflows)).toBe(1);
  });

  it('geeft nul bij alleen groen en bekend rood', async () => {
    const zonderStil = { 'rood.yml': bestanden['rood.yml'], 'groen.yml': bestanden['groen.yml'] };
    const register = [{ workflow: 'rood.yml', reden: 'bekend en terecht rood', tot: '2999-01-01' }];
    const workflows = await meetGeplandeWorkflows(zonderStil, haal, register);
    expect(exitcode('groen', [], workflows)).toBe(0);
    expect(melding({ ...groeneCi, workflows })).toContain('bekend en terecht rood');
  });

  it('maakt van een onleesbare runlijst ongemeten en geen groen', async () => {
    const workflows = await meetGeplandeWorkflows(
      { 'groen.yml': bestanden['groen.yml'] },
      async () => {
        throw new Error('HTTP 403');
      },
      [],
    );
    expect(workflows.standen[0]?.stand).toBe('onleesbaar');
    expect(exitcode('groen', [], workflows)).toBe(1);
  });
});
