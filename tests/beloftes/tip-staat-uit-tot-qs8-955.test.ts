import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/ai', () => ({}));
vi.mock('@/modules/goals', () => ({}));

const { TIP_ZONDER_TIK } = await import('../../src/schermen/vandaag/tips');

/**
 * De wekker onder de uitgezette mijlpaaltip — QS8-965, besluit van Quinten van 22-12-2026.
 *
 * De tip staat uit tot QS8-955 het antwoord op de gezondheidsvraag per doel bewaart. Deze test gaat twee kanten op rood:
 *   - de tip gaat aan terwijl dat antwoord er nog niet is;
 *   - de tabel is er en de tip staat nog uit. Een zin in commentaar gaat niet af, dit wel.
 *
 * ⚠️ Gaat hij af: laat `laadTips()` eerst het antwoord lezen, en zet de vlag daarna pas aan. Dat hij het antwoord ook echt
 *    leest, meet deze test niet; dat hoort bij QS8-955 een eigen test te krijgen.
 */
const MIGRATIES = join(process.cwd(), 'supabase', 'migrations');
const TABEL = /create table (?:if not exists )?(?:public\.)?doel_gevoeligheid\b/i;

/** Zonder commentaar: een migratie die de tabel alleen noemt, is geen tabel. */
export const maaktTabel = (sql: string) => TABEL.test(sql.replace(/--[^\n]*/g, ''));

describe('de automatische mijlpaaltip', () => {
  it('staat aan dan en slechts dan als `doel_gevoeligheid` bestaat', () => {
    const bestanden = readdirSync(MIGRATIES).filter((f) => f.endsWith('.sql'));
    expect(bestanden.length).toBeGreaterThan(300);
    const bestaat = bestanden.some((f) => maaktTabel(readFileSync(join(MIGRATIES, f), 'utf8')));
    expect(TIP_ZONDER_TIK, 'QS8-955 is er of de vlag ging te vroeg om: zie de kop van deze test').toBe(bestaat);
  });

  it('de zeef herkent de tabel, en niet een vermelding', () => {
    expect(maaktTabel('create table if not exists public.doel_gevoeligheid (')).toBe(true);
    expect(maaktTabel('CREATE TABLE doel_gevoeligheid (')).toBe(true);
    expect(maaktTabel('-- create table public.doel_gevoeligheid (')).toBe(false);
    expect(maaktTabel('create table public.doel_gevoeligheid_log (')).toBe(false);
  });
});
