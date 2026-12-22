// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { zonderCommentaar } from '../../../scripts/zonder-commentaar.mjs';
import { LEGACY_THEMASLEUTEL, LOKALE_SLEUTEL } from '../../modules/uiterlijk/verzoenen';
import { en } from '../i18n/en';
import { nl } from '../i18n/nl';

import { meldAppGestart, NA_BUNDEL_MS, STARTMELDING_ID, startmeldingScript, ZONDER_BUNDEL_MS } from './startmelding';

/**
 * Het losse script van QS8-949, uitgevoerd zoals de browser dat doet. Of een kapotte bundel er echt in uitkomt, meet
 * `tests/browser/app-start-niet.test.ts` op een export.
 */
const melding = () => document.getElementById(STARTMELDING_ID);

function draai(o: { talen?: string[]; opslag?: Record<string, string> } = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(o.talen ?? ['nl-NL']);
  for (const [k, v] of Object.entries(o.opslag ?? {})) localStorage.setItem(k, v);
  (0, eval)(startmeldingScript());
}
const bundelKlaar = () => document.dispatchEvent(new Event('DOMContentLoaded'));

beforeEach(() => {
  vi.useFakeTimers();
  delete (window as unknown as Record<string, unknown>)['__gbGestart'];
  localStorage.clear();
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  melding()?.remove();
});

describe('wanneer de melding verschijnt', () => {
  it('na de grens als de bundel klaar is en de app niet gestart, en niet eerder', () => {
    draai();
    bundelKlaar();
    vi.advanceTimersByTime(NA_BUNDEL_MS - 1);
    expect(melding()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(melding()!.textContent).toContain(nl['startmelding.kop']);
  });

  it('een bundel die nog onderweg is, krijgt de lange grens', () => {
    draai();
    vi.advanceTimersByTime(ZONDER_BUNDEL_MS - 1);
    expect(melding()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(melding()).not.toBeNull();
  });

  it('nooit als de app gestart is', () => {
    draai();
    bundelKlaar();
    meldAppGestart();
    vi.advanceTimersByTime(ZONDER_BUNDEL_MS * 2);
    expect(melding()).toBeNull();
  });

  it('hij gaat weg als de app alsnog start', () => {
    draai();
    vi.advanceTimersByTime(ZONDER_BUNDEL_MS);
    expect(melding()).not.toBeNull();
    meldAppGestart();
    expect(melding()).toBeNull();
  });

  it('hij staat er hoogstens één keer', () => {
    draai();
    bundelKlaar();
    vi.advanceTimersByTime(ZONDER_BUNDEL_MS * 2);
    expect(document.querySelectorAll(`#${STARTMELDING_ID}`)).toHaveLength(1);
  });
});

describe('wat erin staat', () => {
  function toon(o: Parameters<typeof draai>[0]) {
    draai(o);
    bundelKlaar();
    vi.advanceTimersByTime(NA_BUNDEL_MS);
    return melding()!;
  }

  it.each([
    [['nl-NL'], 'nl', nl],
    [['en-US'], 'en', en],
    [['fr-FR', 'en-GB'], 'en', en],
    [['fr-FR'], 'nl', nl],
  ] as const)('talen %j → %s', (talen, taal, catalogus) => {
    const m = toon({ talen: [...talen] });
    expect(m.lang).toBe(taal);
    expect(m.getAttribute('role')).toBe('alert');
    expect(m.querySelector('p')!.textContent).toBe(catalogus['startmelding.tekst']);
    expect(m.querySelector('button')!.textContent).toBe(catalogus['startmelding.knop']);
  });

  const LICHT = 'rgb(244, 245, 248)';
  const DONKER = 'rgb(14, 23, 48)';
  it.each([
    ['geen keuze', {}, DONKER],
    ['oude keuze licht', { [LEGACY_THEMASLEUTEL]: 'navy-licht' }, LICHT],
    ['keuze licht', { [LOKALE_SLEUTEL]: '{"voorkeur":{"weergave":"licht"}}' }, LICHT],
    ['nieuwe keuze wint van oude', { [LOKALE_SLEUTEL]: '{"voorkeur":{"weergave":"donker"}}', [LEGACY_THEMASLEUTEL]: 'navy-licht' }, DONKER],
    ['kapotte kopie', { [LOKALE_SLEUTEL]: '{kapot' }, DONKER],
  ])('weergave: %s', (_naam, opslag, kleur) => {
    expect(toon({ opslag }).style.background).toBe(kleur);
  });

  it('een tekst kan de script-tag niet sluiten', () => {
    expect(startmeldingScript()).not.toMatch(/<\//);
  });

  it('er staat niets in dat `prerender:controle` als routeparameter leest', () => {
    expect(startmeldingScript()).not.toMatch(/\[[a-z_]+\]/i);
  });
});

/**
 * ⚠️ De twee uiteinden. Valt de aanroep in `app/_layout.tsx` weg, dan krijgt iedereen na acht seconden deze melding
 *    over een werkende app. De browsertest ziet dat, maar die draait alleen 's nachts; dit draait op elke PR.
 */
describe('de twee uiteinden zijn aangesloten', () => {
  const bron = (pad: string) => zonderCommentaar(readFileSync(resolve(__dirname, '../../..', pad), 'utf8'));

  it('de wortel van de app meldt dat hij draait, vóór er iets getekend wordt dat kan breken', () => {
    const wortel = bron('app/_layout.tsx').split('export default function RootLayout()')[1]!.split('return (')[0]!;
    expect(wortel).toContain('useEffect(() => meldAppGestart(), []);');
  });

  it('elke pagina draagt het script', () => {
    expect(bron('app/+html.tsx')).toContain('__html: startmeldingScript()');
  });
});
