import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DoelMetVoortgang, Pagina } from '@/modules/goals';

const koppelbare = vi.fn<(groupId: string) => Promise<Pagina<DoelMetVoortgang>>>();
const actief = vi.fn<(userId: string) => Promise<boolean>>();

vi.mock('@/modules/goals', () => ({
  fetchKoppelbareDoelen: (groupId: string) => koppelbare(groupId),
  heeftActiefDoel: (userId: string) => actief(userId),
}));

const { laadKoppelbaar } = await import('./koppelbaar');

function doel(id: string): DoelMetVoortgang {
  return { id, title: id } as DoelMetVoortgang;
}

function pagina(rijen: readonly DoelMetVoortgang[]): Pagina<DoelMetVoortgang> {
  return { rijen, totaal: rijen.length, meer: false };
}

/**
 * De lege staat van "Deel een doel" — QS8-1058.
 *
 * ⚠️ De naad: `group_overview` toont je eigen gekoppelde doel op de groepspagina, en `koppelbare_doelen()` sluit
 *    datzelfde doel uit. Elk onderdeel klopt; samen zei het scherm "Je hebt nog geen doel om te delen" onder je eigen
 *    doelkaart. Deze test speelt die toestand na: de koppelbare lijst is leeg terwijl er wél een actief doel is.
 */
describe('laadKoppelbaar — QS8-1058', () => {
  beforeEach(() => {
    koppelbare.mockReset();
    actief.mockReset();
  });

  it('alles al gekoppeld is niet "geen doel"', async () => {
    koppelbare.mockResolvedValue(pagina([]));
    actief.mockResolvedValue(true);
    await expect(laadKoppelbaar('g-1', 'u-1')).resolves.toEqual({ rijen: [], stand: 'alles_gekoppeld' });
    expect(actief).toHaveBeenCalledWith('u-1');
  });

  it('zonder enig actief doel is het "geen doel"', async () => {
    koppelbare.mockResolvedValue(pagina([]));
    actief.mockResolvedValue(false);
    await expect(laadKoppelbaar('g-1', 'u-1')).resolves.toEqual({ rijen: [], stand: 'geen_doel' });
  });

  it('met een ongekoppeld doel is het de lijst, zonder extra verzoek', async () => {
    koppelbare.mockResolvedValue(pagina([doel('d-1')]));
    actief.mockRejectedValue(new Error('mag niet aangeroepen worden'));
    await expect(laadKoppelbaar('g-1', 'u-1')).resolves.toEqual({ rijen: [doel('d-1')], stand: 'lijst' });
    expect(actief).not.toHaveBeenCalled();
    expect(koppelbare).toHaveBeenCalledWith('g-1');
  });

  it('een leesfout op het actieve doel is een fout en geen verzonnen stand', async () => {
    koppelbare.mockResolvedValue(pagina([]));
    actief.mockRejectedValue(new Error('Je doelen konden niet geladen worden.'));
    await expect(laadKoppelbaar('g-1', 'u-1')).rejects.toThrow('Je doelen konden niet geladen worden.');
  });
});
