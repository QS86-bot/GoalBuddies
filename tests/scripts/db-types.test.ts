import { describe, expect, it } from 'vitest';

import { leesInvoer, nabewerk, NABEWERKINGEN } from '../../scripts/db-types.mjs';

/**
 * De vormtoetsen onder de nabewerking van `scripts/db-types.mjs` (06-12-2026).
 *
 * ⚠️ **De helft die telt is wat hij met rust moet laten.** Een nabewerking die
 *    te ruim knipt, haalt schema uit het typesbestand zonder dat iemand het ziet:
 *    het bestand is gegenereerd, en dus leest niemand het na. Een
 *    `ComputedFields` met echte velden, een functie mét argumenten en een regel
 *    die te lang wordt, blijven daarom zoals ze zijn.
 */

const TABEL_MET_LEEG_VELD = [
  '      groups: {',
  '        Row: {',
  '          id: string',
  '        }',
  '        ComputedFields: never',
  '        Relationships: []',
  '      }',
  '',
].join('\n');

const FUNCTIE_ZONDER_ARGUMENTEN = [
  '      ai_job_voorschot_cent: {',
  '        Args: Record<PropertyKey, never>',
  '        Returns: number',
  '      }',
  '',
].join('\n');

describe('nabewerk() — wat hij moet weghalen', () => {
  it('haalt een lege ComputedFields-regel weg', () => {
    expect(nabewerk(TABEL_MET_LEEG_VELD)).not.toContain('ComputedFields');
    expect(nabewerk(TABEL_MET_LEEG_VELD)).toContain('        Relationships: []');
  });

  it('schrijft Args: Record<PropertyKey, never> als Args: never, en op één regel als dat past', () => {
    expect(nabewerk(FUNCTIE_ZONDER_ARGUMENTEN)).toBe(
      '      ai_job_voorschot_cent: { Args: never; Returns: number }\n',
    );
  });

  it('zet ook een al gesplitst blok met Args: never op één regel', () => {
    const blok = '      bedenktijd: {\n        Args: never\n        Returns: string\n      }\n';
    expect(nabewerk(blok)).toBe('      bedenktijd: { Args: never; Returns: string }\n');
  });
});

describe('nabewerk() — wat hij met rust moet laten', () => {
  it('laat een ComputedFields met echte velden staan', () => {
    const blok = '        ComputedFields: {\n          volledige_naam: string | null\n        }\n';
    expect(nabewerk(blok)).toBe(blok);
  });

  it('laat een functie mét argumenten staan', () => {
    const blok = [
      '      straf_groepsband_klopt: {',
      '        Args: { p_goal_id: string; p_group_id: string }',
      '        Returns: boolean',
      '      }',
      '',
    ].join('\n');
    expect(nabewerk(blok)).toBe(blok);
  });

  it('laat een blok gesplitst als de ene regel breder dan 80 tekens wordt', () => {
    const naam = 'een_heel_lange_functienaam_die_niet_meer_past_op_een_regel';
    const blok = `      ${naam}: {\n        Args: never\n        Returns: string[]\n      }\n`;
    expect(nabewerk(blok)).toBe(blok);
  });

  it('laat een returntype dat zelf een blok is gesplitst', () => {
    const blok = [
      '      mijn_klassementen: {',
      '        Args: never',
      '        Returns: {',
      '          positie: number',
      '        }[]',
      '      }',
      '',
    ].join('\n');
    expect(nabewerk(blok)).toBe(blok);
  });
});

describe('nabewerk() als geheel', () => {
  it('is idempotent: een tweede run verandert niets', () => {
    const invoer = TABEL_MET_LEEG_VELD + FUNCTIE_ZONDER_ARGUMENTEN;
    expect(nabewerk(nabewerk(invoer))).toBe(nabewerk(invoer));
  });

  it('heeft voor elke stap een naam en een reden', () => {
    for (const stap of NABEWERKINGEN) {
      expect(stap.naam.length).toBeGreaterThan(0);
      expect(stap.reden.length).toBeGreaterThan(0);
    }
  });
});

describe('leesInvoer()', () => {
  it('leest ruwe TypeScript zoals hij is', () => {
    expect(leesInvoer('export type Database = {}\n')).toBe('export type Database = {}\n');
  });

  it('leest de JSON-vorm van de MCP-tool', () => {
    expect(leesInvoer(JSON.stringify({ types: 'export type Database = {}\n' }))).toBe(
      'export type Database = {}\n',
    );
  });

  it('weigert JSON zonder veld types', () => {
    expect(() => leesInvoer('{"anders": 1}')).toThrow('types');
  });
});
