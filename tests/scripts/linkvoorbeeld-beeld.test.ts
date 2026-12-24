/**
 * Het beeld van het linkvoorbeeld — K16 (QS8-1063).
 *
 * ⚠️ Twee beloftes: het bestand dat de tags noemen heeft de maat die de tags noemen (en is klein genoeg voor
 *    WhatsApp), en het script tekent de zin van de welkomstpagina in de kleuren van uiterlijk B. De inhoud
 *    van de PNG zelf leest deze test niet; wie de tekst wijzigt, draait het script opnieuw.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { ACCENT, BG, BREEDTE, HOOGTE, KOP, linkvoorbeeldHtml } from '../../scripts/maak-linkvoorbeeld.mjs';
import { nl } from '../../src/shared/i18n/nl';
import { navy } from '../../src/shared/theme/tokens';
import { BEELD_PAD, linkvoorbeeldTags } from '../../src/shared/web/linkvoorbeeld';

const png = readFileSync(new URL(`../../public${BEELD_PAD}`, import.meta.url));
/** `welkom.kop` komt met de welkomstpagina (ander deel van QS8-1063); tot dan de letterlijke zin. */
const VERWACHTE_KOP = (nl as Record<string, string>)['welkom.kop'] ?? 'Doelen haal je samen.';

describe('public/linkvoorbeeld.png', () => {
  it('is een PNG van 1200x630 en onder 300 KB', () => {
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(300 * 1024);
  });

  it('heeft de maat die de metatags en het script noemen', () => {
    const tags = linkvoorbeeldTags('https://test.example');
    const maat = (s: string) => Number(tags.find((tag) => tag.sleutel === s)?.inhoud);
    expect([maat('og:image:width'), maat('og:image:height')]).toEqual([png.readUInt32BE(16), png.readUInt32BE(20)]);
    expect([BREEDTE, HOOGTE]).toEqual([1200, 630]);
  });
});

describe('scripts/maak-linkvoorbeeld.mjs', () => {
  it('tekent de belofte van de welkomstpagina en het merk', () => {
    expect(KOP).toBe(VERWACHTE_KOP);
    const html = linkvoorbeeldHtml({ kop: KOP, bg: BG, accent: ACCENT });
    expect(html).toContain(`<h1>${KOP}</h1>`);
    expect(html).toContain('GoalBuddies');
  });

  it('gebruikt bg en accent van uiterlijk B en geen andere kleur', () => {
    expect([BG, ACCENT]).toEqual([navy.bg, navy.accent]);
    const html = linkvoorbeeldHtml({ kop: KOP, bg: BG, accent: ACCENT });
    expect([...new Set(html.match(/#[0-9a-fA-F]{3,8}\b/g))].sort()).toEqual([BG, ACCENT].sort());
  });
});
