import { describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/todos', async () => await import('../../modules/todos/speldplek'));

const { fotomaat, plekVanDruk } = await import('./tik');
const MAAT = { breedte: 200, hoogte: 100 };

describe('een druk op de foto', () => {
  it('leest de plek op een telefoon en in de browser', () => {
    expect(plekVanDruk({ locationX: 50, locationY: 75 }, MAAT)).toEqual({ x: 0.25, y: 0.75 });
    expect(plekVanDruk({ offsetX: 50, offsetY: 75, detail: 1 }, MAAT)).toEqual({ x: 0.25, y: 0.75 });
  });

  it('zet met het toetsenbord of een schermlezer een speld in het midden', () => {
    expect(plekVanDruk({ offsetX: 0, offsetY: 0, detail: 0 }, MAAT)).toEqual({ x: 0.5, y: 0.5 });
    expect(plekVanDruk({}, MAAT)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('doet niets zolang de foto geen maat heeft', () => {
    expect(plekVanDruk({ detail: 0 }, { breedte: 0, hoogte: 0 })).toBeNull();
  });
});

describe('de maat van de foto', () => {
  it('vult de breedte en blijft onder de hoogste maat', () => {
    expect(fotomaat(360, 2, 640)).toEqual({ breedte: 360, hoogte: 180 });
    expect(fotomaat(900, 0.75, 640)).toEqual({ breedte: 480, hoogte: 640 });
  });
});
