import { fetchKoppelbareDoelen, heeftActiefDoel, type DoelMetVoortgang } from '@/modules/goals';

/**
 * Wat de kaart "Deel een doel" op de groepspagina toont — QS8-1058.
 *
 * - `lijst`: er is minstens één actief doel dat nog niet aan deze groep hangt;
 * - `geen_doel`: je hebt geen enkel actief doel;
 * - `alles_gekoppeld`: je hebt actieve doelen, en ze hangen allemaal al aan deze groep.
 */
export type KoppelStand = 'lijst' | 'geen_doel' | 'alles_gekoppeld';

export interface Koppelbaar {
  readonly rijen: readonly DoelMetVoortgang[];
  readonly stand: KoppelStand;
}

/**
 * De koppelbare doelen van deze groep, met de stand die de kaart toont.
 *
 * ⚠️ **Een lege lijst betekent niet "je hebt geen doel".** `koppelbare_doelen()` sluit de doelen uit die al aan
 *    deze groep hangen. Wie al zijn doelen gekoppeld had, zag daardoor "Je hebt nog geen doel om te delen" onder
 *    zijn eigen doelkaart uit `group_overview`. Daarom vraagt een lege lijst `heeftActiefDoel()` erbij: één rij,
 *    begrensd, en alleen als de lijst leeg is, zodat de gewone stand geen extra verzoek kost.
 *
 * ⚠️ **Een leesfout werpt**, net als bij `heeftActiefDoel()` zelf. Dan staat de foutstaat met herstelknop er, en
 *    niet een gok. `koppelbaar.test.ts` wordt rood als hier een `.catch()` komt die een stand verzint.
 */
export async function laadKoppelbaar(groupId: string, userId: string): Promise<Koppelbaar> {
  const { rijen } = await fetchKoppelbareDoelen(groupId);
  if (rijen.length > 0) return { rijen, stand: 'lijst' };
  return { rijen, stand: (await heeftActiefDoel(userId)) ? 'alles_gekoppeld' : 'geen_doel' };
}
