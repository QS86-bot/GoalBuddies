import { describe, expect, it } from 'vitest';

import { t } from '@/shared/i18n';

import { achterafIngesteld, bevestigingNaInplannen, pauzeVoorbij } from './adempauze-uitkomst';

describe('de bevestiging na het inplannen (QS8-873)', () => {
  it('volgt hersteld en teruggegeven', () => {
    expect(bevestigingNaInplannen({ hersteld: 0, teruggegeven: 0 })).toBe(t('adempauze.gelukt'));
    expect(bevestigingNaInplannen({ hersteld: 1, teruggegeven: 0 })).toBe(
      `${t('adempauze.gelukt')} ${t('adempauze.gelukt_minpunt_terug')}`,
    );
    expect(bevestigingNaInplannen({ hersteld: 1, teruggegeven: 1 })).toBe(
      `${t('adempauze.gelukt')} ${t('adempauze.gelukt_minpunt_terug')} ${t('adempauze.gelukt_weekpas_terug')}`,
    );
  });
});

describe('achteraf ingesteld (QS8-873)', () => {
  // Een pauze over de week van ma 30-11; de laatste dag is zo 06-12.
  const pauze = (announced_at: string) => ({ ends_cycle: '2026-11-30', announced_at });

  it('na de laatste dag aangemaakt: achteraf', () => {
    expect(achterafIngesteld(pauze('2026-12-07T09:00:00Z'), 'Europe/Amsterdam')).toBe(true);
  });

  it('vóór of op de laatste dag aangemaakt: niet achteraf', () => {
    expect(achterafIngesteld(pauze('2026-11-25T09:00:00Z'), 'Europe/Amsterdam')).toBe(false);
    expect(achterafIngesteld(pauze('2026-12-06T12:00:00Z'), 'Europe/Amsterdam')).toBe(false);
  });

  it('telt op de kalender van de eigenaar: zondag 23:30 UTC is in Amsterdam al maandag, in Los Angeles nog zondag', () => {
    const moment = pauze('2026-12-06T23:30:00Z');
    expect(achterafIngesteld(moment, 'Europe/Amsterdam')).toBe(true);
    expect(achterafIngesteld(moment, 'America/Los_Angeles')).toBe(false);
  });
});

describe('pauzeVoorbij — QS8-1009', () => {
  // Twee week-starts (domeinregel 1): een laatste week vanaf maandag en een vanaf donderdag.
  it.each([
    ['maandag', '2026-11-30', '2026-12-06', '2026-12-07'],
    ['donderdag', '2026-12-03', '2026-12-09', '2026-12-10'],
  ])('week vanaf %s: loopt tot en met de laatste dag', (_, ends_cycle, laatste, daarna) => {
    expect(pauzeVoorbij({ ends_cycle }, ends_cycle)).toBe(false);
    expect(pauzeVoorbij({ ends_cycle }, laatste)).toBe(false);
    expect(pauzeVoorbij({ ends_cycle }, daarna)).toBe(true);
  });
});
