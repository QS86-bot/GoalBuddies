import { beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../shared/i18n';
import type { DoelGroep } from './deling';

const rpc = vi.hoisted(() => vi.fn());
const upsert = vi.hoisted(() => vi.fn());
const reportError = vi.hoisted(() => vi.fn());
vi.mock('../../lib/supabase', () => ({ supabase: () => ({ rpc, from: () => ({ upsert }) }) }));
vi.mock('../../lib/observability', () => ({ reportError }));

const { bevestigDelen, deelweg, koppelvraag, weigeringstekst } = await import('./deelbevestiging');
const { koppelDoelAanGroep } = await import('./api');

const DOEL = '11111111-1111-4111-8111-111111111111';
const groep = (over: Partial<DoelGroep> = {}): DoelGroep => ({
  group_id: '22222222-2222-4222-8222-222222222222',
  name: 'Vrienden',
  zichtbaarheid: 'beschermd',
  organization_id: null,
  ...over,
});
const TEAM = groep({ organization_id: '33333333-3333-4333-8333-333333333333' });
const stand = (antwoord: 'ja' | 'nee' | 'liever_niet' | null, bij?: 'beschermd' | 'open') => ({
  antwoord,
  bevestigd: new Map(bij === undefined ? [] : [[groep().group_id, bij] as const]),
});

beforeEach(() => {
  rpc.mockReset();
  upsert.mockReset();
  reportError.mockReset();
});

describe('deelweg: wat een nieuwe koppeling vraagt', () => {
  it.each([
    [null, groep(), 'beantwoorden'],
    [null, TEAM, 'beantwoorden'],
    ['nee', groep(), 'direct'],
    ['nee', TEAM, 'direct'],
    ['liever_niet', groep(), 'direct'],
    ['ja', groep(), 'bevestigen'],
    ['ja', TEAM, 'teamgroep'],
  ] as const)('antwoord %s', (antwoord, bij, weg) => {
    expect(deelweg(stand(antwoord), bij)).toBe(weg);
  });
});

describe('koppelvraag: wat een bestaande koppeling nog vraagt', () => {
  it('vraagt niets bij een gewoon of onbeantwoord doel', () => {
    for (const antwoord of ['nee', 'liever_niet', null] as const) {
      expect(koppelvraag(stand(antwoord), groep())).toBe('geen');
    }
  });

  it('vraagt het bij een gevoelig doel zonder bevestiging', () => {
    expect(koppelvraag(stand('ja'), groep())).toBe('bevestigen');
    expect(koppelvraag(stand('ja', 'beschermd'), groep())).toBe('geen');
  });

  it('vraagt het opnieuw als de groep open is geworden, en andersom niet', () => {
    expect(koppelvraag(stand('ja', 'beschermd'), groep({ zichtbaarheid: 'open' }))).toBe('bevestigen');
    expect(koppelvraag(stand('ja', 'open'), groep({ zichtbaarheid: 'open' }))).toBe('geen');
    expect(koppelvraag(stand('ja', 'open'), groep())).toBe('geen');
  });

  it('laat in een teamgroep alleen stoppen over, ook met een bevestiging', () => {
    expect(koppelvraag(stand('ja', 'open'), TEAM)).toBe('teamgroep');
  });
});

describe('bevestigDelen', () => {
  it('stuurt de zichtbaarheid mee die de gebruiker las', async () => {
    rpc.mockResolvedValue({ data: { ok: true }, error: null });
    expect(await bevestigDelen(DOEL, groep({ zichtbaarheid: 'open' }))).toEqual({ ok: true, waarde: true });
    expect(rpc).toHaveBeenCalledWith('bevestig_delen', {
      p_goal_id: DOEL,
      p_group_id: groep().group_id,
      p_zichtbaarheid: 'open',
      p_bevestigd: true,
    });
  });

  it('vertaalt een weigering en meldt haar niet', async () => {
    rpc.mockResolvedValue({ data: { ok: false, reason: 'zichtbaarheid_gewijzigd' }, error: null });
    expect(await bevestigDelen(DOEL, groep())).toEqual({ ok: false, melding: t('gevoelig.groep_gewijzigd') });
    expect(reportError).not.toHaveBeenCalled();
  });

  it('meldt een storing zonder het doel-id', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout' } });
    expect(await bevestigDelen(DOEL, groep())).toEqual({ ok: false, melding: t('groep.koppelen_mislukt') });
    expect(JSON.stringify(reportError.mock.calls)).not.toContain(DOEL);
  });
});

describe('koppelDoelAanGroep en de weigering uit de database', () => {
  it.each(['gevoelig_niet_beantwoord', 'gevoelig_niet_bevestigd', 'gevoelig_teamgroep'])(
    '%s wordt een vraag en gaat niet naar Sentry',
    async (details) => {
      upsert.mockResolvedValue({ error: { code: '42501', message: 'geweigerd', details } });
      expect(await koppelDoelAanGroep(DOEL, groep().group_id)).toEqual({
        ok: false,
        melding: weigeringstekst(details),
        vraagtBevestiging: true,
      });
      expect(reportError).not.toHaveBeenCalled();
    },
  );

  it('houdt elke andere fout bij de gewone melding', async () => {
    upsert.mockResolvedValue({ error: { code: '42501', message: 'rls', details: null } });
    expect(await koppelDoelAanGroep(DOEL, groep().group_id)).toEqual({ ok: false, melding: t('groep.koppelen_mislukt') });
    expect(reportError).toHaveBeenCalledTimes(1);
  });
});
