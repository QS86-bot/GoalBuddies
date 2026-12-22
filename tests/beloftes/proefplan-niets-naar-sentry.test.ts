import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reportError, setErrorSink } from '../../src/lib/observability';
import { maakSentrySink } from '../../src/lib/observability/sentry-sink';
import { maakProefplan, proefplanInvoerSchema } from '../../src/modules/goals/proefplan';
import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';

const WORTEL = join(__dirname, '..', '..');
const DSN = 'https://sleutel@o1.ingest.sentry.io/42';
const CANARY = 'GEHEIM-CANARY Elke week hardlopen voor Jan';

/**
 * Wat een anonieme bezoeker op /proefplan typt, gaat nooit naar Sentry — QS8-937.
 *
 * ⚠️ **Er is geen Sentry-SDK in deze app** (`sentry-sink.ts`): geen breadcrumbs
 *    (input, console, navigatie), geen request-URL, geen user en geen `contexts`.
 *    Het envelope draagt alleen `exception`, `tags`, `extra`, `logger` en wat
 *    vaste metadata. De belofte rust dus op twee dingen, en elk heeft hier zijn
 *    toets: (1) de vorm van het envelope laat geen plek voor invoer of URL, en
 *    (2) de code van de tool gooit en meldt nooit iets met de invoer erin.
 *
 * ⚠️ **Wat dit niet dekt, en het is geen aanname maar gemeten:** `scrubMessage()`
 *    haalt e-mail, tokens en tekst tussen aanhalingstekens weg, géén losse
 *    vrije tekst. Een `Error` die iemand later met de invoer in de melding
 *    bouwt, lekt dus wel. Daarom verbiedt de bronscan hieronder `throw`,
 *    `new Error` en `console` in de bestanden van de tool.
 */
describe('de proeftool stuurt niets naar Sentry', () => {
  const verzendingen: { body: string }[] = [];
  let consoleSpy: ReturnType<typeof vi.spyOn>[] = [];

  beforeEach(() => {
    verzendingen.length = 0;
    const sink = maakSentrySink({ dsn: DSN, runtime: 'web', vervoer: (v) => verzendingen.push({ body: v.body }) });
    setErrorSink(sink);
    consoleSpy = (['error', 'warn', 'log'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
  });
  afterEach(() => {
    setErrorSink(undefined);
    consoleSpy.forEach((s) => s.mockRestore());
  });

  const VIJANDIG: readonly unknown[] = [
    CANARY,
    '',
    'x'.repeat(5000) + CANARY,
    '😀'.repeat(300) + CANARY,
    '\ud800' + CANARY, // een los surrogaat
    '```\n</script><img src=x onerror=alert(1)>' + CANARY,
    42,
    null,
    undefined,
    { toString: () => CANARY },
  ];

  it('rekenen met elke invoer gooit niet, meldt niets en schrijft niets naar de console', () => {
    for (const doel of VIJANDIG) {
      const uitkomst = proefplanInvoerSchema.safeParse({ doel, dagenPerWeek: 3, drukte: 'gewoon', ervaring: 'nieuw' });
      if (uitkomst.success) maakProefplan(uitkomst.data);
    }
    expect(verzendingen).toHaveLength(0);
    for (const s of consoleSpy) expect(s).not.toHaveBeenCalled();
  });

  it('een foutmelding van het schema draagt de invoer niet', () => {
    const kort = proefplanInvoerSchema.safeParse({ doel: 'ab', dagenPerWeek: 3, drukte: 'gewoon', ervaring: 'nieuw' });
    const lang = proefplanInvoerSchema.safeParse({ doel: CANARY.repeat(20), dagenPerWeek: 3, drukte: 'gewoon', ervaring: 'nieuw' });
    const slecht = proefplanInvoerSchema.safeParse({ doel: CANARY, dagenPerWeek: 99, drukte: CANARY, ervaring: 'nieuw' });
    for (const u of [kort, lang, slecht]) {
      expect(u.success).toBe(false);
      expect(JSON.stringify(u.success ? '' : u.error.issues)).not.toContain('CANARY');
    }
  });

  it('een gemelde fout met de invoer in de context lekt niet, ook niet via de stack of de melding tussen aanhalingstekens', () => {
    reportError(new Error(`kapot "${CANARY}"`), 'root.render', { doel: CANARY, invoer: CANARY, componentStack: 'at Proefplanscherm' });
    expect(verzendingen).toHaveLength(1);
    expect(verzendingen[0]?.body).not.toContain('CANARY');
  });

  it('het envelope heeft geen breadcrumbs, request, user, contexts of URL', () => {
    reportError(new Error('boem'), 'root.render', { doel: CANARY });
    const regels = (verzendingen[0]?.body ?? '').split('\n');
    const gebeurtenis = JSON.parse(regels[2] ?? '{}') as Record<string, unknown>;
    expect(Object.keys(gebeurtenis).sort()).toEqual(
      ['environment', 'event_id', 'exception', 'extra', 'level', 'logger', 'platform', 'release', 'server_name', 'tags', 'timestamp'].filter(
        (k) => k in gebeurtenis,
      ),
    );
    for (const verboden of ['breadcrumbs', 'request', 'user', 'contexts', 'transaction', 'sdk']) {
      expect(gebeurtenis, verboden).not.toHaveProperty(verboden);
    }
    // De stack is een bestandspad van de bouw en geen adres van de bezoeker; zonder stack staat er geen URL in.
    const { stack: _stack, ...extraZonderStack } = (gebeurtenis.extra ?? {}) as Record<string, unknown>;
    expect(JSON.stringify({ ...gebeurtenis, extra: extraZonderStack })).not.toMatch(/https?:|location|href/i);
  });

  it('de bestanden van de tool gooien niet, bouwen geen Error en schrijven niet naar de console', () => {
    const bestanden = [
      'src/modules/goals/proefplan.ts',
      'src/schermen/proefplan/Proefplanscherm.tsx',
      'app/proefplan.tsx',
    ];
    for (const b of bestanden) {
      const bron = zonderCommentaar(readFileSync(join(WORTEL, b), 'utf8'));
      expect(/\bthrow\b/.test(bron), `${b}: throw`).toBe(false);
      expect(/new\s+\w*Error\b/.test(bron), `${b}: new Error`).toBe(false);
      expect(/\bconsole\./.test(bron), `${b}: console`).toBe(false);
    }
  });
});
