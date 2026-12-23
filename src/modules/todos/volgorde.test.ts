import { describe, expect, it } from 'vitest';

import { taakVolgorde, verschuifbaar } from './volgorde';

const taak = (
  id: string,
  velden: Partial<{
    done_at: string | null;
    afhandeldatum: string | null;
    order_index: number;
    created_at: string;
  }> = {},
) => ({
  id,
  done_at: null,
  afhandeldatum: null,
  order_index: 0,
  created_at: '2026-12-01T10:00:00+00:00',
  ...velden,
});

const namen = (rijen: ReturnType<typeof taak>[]) => [...rijen].sort(taakVolgorde).map((r) => r.id);

describe('taakVolgorde', () => {
  it('zet open met datum voor open zonder datum voor afgevinkt', () => {
    expect(
      namen([
        taak('klaar', { done_at: '2026-12-02T10:00:00+00:00', afhandeldatum: '2026-01-01' }),
        taak('zonder', { order_index: 0 }),
        taak('later', { afhandeldatum: '2026-12-30' }),
        taak('eerder', { afhandeldatum: '2026-12-24', order_index: 9 }),
      ]),
    ).toEqual(['eerder', 'later', 'zonder', 'klaar']);
  });

  it('beslist bij gelijke datum op order_index en dan op created_at', () => {
    expect(
      namen([
        taak('c', { afhandeldatum: '2026-12-24', order_index: 2 }),
        taak('b', {
          afhandeldatum: '2026-12-24',
          order_index: 1,
          created_at: '2026-12-01T10:00:00.5+00:00',
        }),
        taak('a', { afhandeldatum: '2026-12-24', order_index: 1 }),
      ]),
    ).toEqual(['a', 'b', 'c']);
  });

  it('zet afgevinkte taken op het moment van afvinken, oudste eerst', () => {
    expect(
      namen([
        taak('nieuw', { done_at: '2026-12-03T10:00:00+00:00', order_index: 0 }),
        taak('oud', { done_at: '2026-12-02T10:00:00+00:00', order_index: 5 }),
      ]),
    ).toEqual(['oud', 'nieuw']);
  });

  it('noemt twee gelijke rijen gelijk', () => {
    expect(taakVolgorde(taak('a'), taak('b'))).toBe(0);
  });
});

describe('verschuifbaar', () => {
  it('geldt alleen voor een open taak zonder datum', () => {
    expect(verschuifbaar(taak('a'))).toBe(true);
    expect(verschuifbaar(taak('a', { afhandeldatum: '2026-12-24' }))).toBe(false);
    expect(verschuifbaar(taak('a', { done_at: '2026-12-02T10:00:00+00:00' }))).toBe(false);
  });
});
