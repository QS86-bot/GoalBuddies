import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { zonderCommentaar } from '../../scripts/zonder-commentaar.mjs';
import { berichtVoor, porpushToegestaan } from '../../src/modules/notifications/regels';

/**
 * De pushmelding bij een por zegt niet wie, en gaat niet buiten de poort om — QS8-976.
 *
 * ⚠️ De databasekant staat in `tests/rls/porpush.test.ts`. Dit bewaakt de naad die daar niet te zien is: dat de job de
 *    database vraagt, niets over de gever weet, en de vaste tekst verstuurt.
 *
 * IJKING: met de hand; de uitslagen staan in de PR-tekst.
 */
const job = readFileSync('supabase/functions/notificaties/index.ts', 'utf8');

function lichaam(naam: string): string {
  const start = job.indexOf(`async function ${naam}(`);
  expect(start, `${naam} bestaat`).toBeGreaterThan(-1);
  return zonderCommentaar(job.slice(start, job.indexOf('\n}\n', start)));
}

describe('de tekst van de por-melding', () => {
  it.each([
    ['nl', 'Een porretje', 'Een groepsgenoot denkt aan je.'],
    ['en', 'A nudge', 'A group member is thinking of you.'],
  ] as const)('%s: vast, opent het startscherm, en negeert een naam of groep', (taal, titel, body) => {
    const verwacht = { titel, body, pad: '/' };
    expect(berichtVoor('por_received', {}, taal)).toEqual(verwacht);
    expect(berichtVoor('por_received', { naam: 'Sanne', groepId: 'g1' }, taal)).toEqual(verwacht);
  });
});

describe('porpushToegestaan', () => {
  it.each([
    [true, 'direct', true],
    [false, 'direct', false],
    [true, 'samenvatting', false],
    [true, 'iets_nieuws', false],
  ])('opt-in %s en %s geeft %s', (notify_por, meldingsrust, uit) => {
    expect(porpushToegestaan({ notify_por, meldingsrust })).toBe(uit);
  });

  it('een ontbrekende kolom is geen toestemming', () => {
    expect(porpushToegestaan({ meldingsrust: 'direct' } as never)).toBe(false);
  });
});

describe('stuurPorpush in de job', () => {
  const f = lichaam('stuurPorpush');

  it('draait mee in de uurjob', () => {
    expect(lichaam('meldEenProfiel')).toContain('await stuurPorpush(ronde);');
  });

  it('kijkt eerst naar de keuze, vraagt dan de database, en verstuurt pas daarna via stuur()', () => {
    const volgorde = ['if (!porpushToegestaan(profiel)) return;', 'if (!(await porpushVoor(', 'await stuur(db'].map((s) =>
      f.indexOf(s),
    );
    expect(volgorde.every((i) => i > -1)).toBe(true);
    expect(volgorde).toEqual([...volgorde].sort((a, b) => a - b));
  });

  it('geeft de tekst niets mee, gebruikt geen heldenstem, en ontdubbelt per dag', () => {
    expect(f).toContain("berichtVoor('por_received', {}, taalVan(profiel))");
    expect(f).not.toContain('metHeldenstem(');
    expect(f).toContain('refId: null');
  });

  it('telt niet mee in het antwoord van de job, dat in een openbaar log kan staan', () => {
    expect(f).not.toMatch(/\btel\b/);
  });

  it('verloopt bij Expo na zes uur, zoals bij web push', () => {
    expect(lichaam('stuurExpo')).toContain("soort === 'por_received' ? { ttl: 6 * 60 * 60 } : {}");
  });

  it('nergens leest de job de porren zelf', () => {
    expect(lichaam('porpushVoor')).toContain("rpc('porpush_voor'");
    expect(zonderCommentaar(job)).not.toMatch(/['"](porren|por_uit|mijn_porren)['"]/);
  });
});
