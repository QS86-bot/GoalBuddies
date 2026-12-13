import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { binnenTermijn } from './index';

/**
 * De belofte van `binnenTermijn()` — QS8-871: het antwoord als het op tijd komt,
 * de terugval als het uitblijft, een verwerping blijft een verwerping, en er
 * blijft geen klok achter.
 *
 * IJKING (09-12-2026), mutatie per grendel:
 *   - `clearTimeout(klok)` weg → "ruimt de klok op" rood;
 *   - `Promise.race` vervangen door alleen `belofte` → "geeft de terugval" rood;
 *   - `terugval` vervangen door `undefined` → "geeft de terugval" rood.
 */
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('binnenTermijn', () => {
  it('geeft het antwoord als het binnen de termijn komt', async () => {
    await expect(binnenTermijn(Promise.resolve('ja'), 1_000, 'te laat')).resolves.toBe('ja');
  });

  it('geeft de terugval als het antwoord uitblijft', async () => {
    const nooit = new Promise<string>(() => undefined);
    const uitkomst = binnenTermijn(nooit, 1_000, 'te laat');
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(uitkomst).resolves.toBe('te laat');
  });

  it('laat een verwerping een verwerping, en maakt er geen terugval van', async () => {
    await expect(binnenTermijn(Promise.reject(new Error('stuk')), 1_000, 'te laat')).rejects.toThrow('stuk');
  });

  it('ruimt de klok op zodra het antwoord er is', async () => {
    await binnenTermijn(Promise.resolve(1), 60_000, 0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
