import { afterEach, describe, expect, it, vi } from 'vitest';

import { POGINGEN, pasIn, verkleinInBrowser } from './verklein';

/** Een browser die per poging een blob van de opgegeven grootte geeft. */
function browser(groottes: readonly number[], leesbaar = true) {
  const getekend: { breedte: number; hoogte: number; kwaliteit: number }[] = [];
  const maakDoek = () => {
    const doek = {
      width: 0,
      height: 0,
      getContext: () => ({ fillStyle: '', fillRect: () => undefined, drawImage: () => undefined }),
      toBlob: (klaar: (b: Blob) => void, type: string, kwaliteit: number) => {
        const maat = groottes[getekend.length] ?? 0;
        getekend.push({ breedte: doek.width, hoogte: doek.height, kwaliteit });
        klaar(new Blob([new Uint8Array(maat)], { type }));
      },
    };
    return doek;
  };
  const maakBeeld = () => ({
    naturalWidth: 4000,
    naturalHeight: 3000,
    onload: () => undefined,
    onerror: () => undefined,
    set src(_: string) {
      queueMicrotask(leesbaar ? this.onload : this.onerror);
    },
  });
  vi.stubGlobal('document', { createElement: (naam: string) => (naam === 'img' ? maakBeeld() : maakDoek()) });
  return getekend;
}

afterEach(() => vi.unstubAllGlobals());

describe('een foto verkleinen in de browser', () => {
  it('neemt de eerste poging die past', async () => {
    const getekend = browser([2_000, 900, 500]);
    const uit = await verkleinInBrowser('blob:x', 1_000);
    expect(uit?.byteLength).toBe(900);
    expect(getekend).toEqual([
      { breedte: 1600, hoogte: 1200, kwaliteit: 0.8 },
      { breedte: 1600, hoogte: 1200, kwaliteit: 0.6 },
    ]);
  });

  it('geeft null als geen enkele poging past, of als het beeld niet te lezen is', async () => {
    const getekend = browser([9_000, 9_000, 9_000, 9_000]);
    expect(await verkleinInBrowser('blob:x', 1_000)).toBeNull();
    expect(getekend).toHaveLength(POGINGEN.length);
    browser([], false);
    expect(await verkleinInBrowser('blob:x', 1_000)).toBeNull();
  });

  it('doet niets op een telefoon', async () => {
    vi.stubGlobal('document', undefined);
    expect(await verkleinInBrowser('file:x', 1_000)).toBeNull();
  });

  it('vergroot nooit en houdt de verhouding', () => {
    expect(pasIn(300, 200, 1600)).toEqual({ breedte: 300, hoogte: 200 });
    expect(pasIn(3000, 4000, 1600)).toEqual({ breedte: 1200, hoogte: 1600 });
    expect(pasIn(8000, 1, 800)).toEqual({ breedte: 800, hoogte: 1 });
  });
});
