import { StyleSheet, View } from 'react-native';

import { fetchBevestigingen, type Bevestiging } from '@/modules/completions';
import type { Weekdoel } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Avatar, Body, Card, Kaartkop, useAsyncMetTerugval } from '@/shared/ui';

import { styles } from './stijlen';

const GEEN: readonly Bevestiging[] = [];

/**
 * Wie de goedgekeurde weken in beeld bevestigde, per weekdoel — QS8-1065 (K07).
 *
 * ⚠️ **Eén aanroep voor alle kaarten** (regel 12). Het is een bijschrift: tijdens het laden, bij een fout en bij niets
 *    staat er niets, en de kaart blijft zoals hij was. De fout gaat in de datalaag naar `reportError()`.
 */
export function useBevestigingen(weekdoelen: readonly Weekdoel[]): ReadonlyMap<string, readonly Bevestiging[]> {
  const ids = weekdoelen.filter((w) => w.status === 'approved').map((w) => w.id);
  const rijen = useAsyncMetTerugval(ids.length === 0 ? null : () => fetchBevestigingen(ids), GEEN, [ids.join('|')]);
  const per = new Map<string, Bevestiging[]>();
  for (const rij of rijen) per.set(rij.weeklyGoalId, [...(per.get(rij.weeklyGoalId) ?? []), rij]);
  return per;
}

/**
 * "Je week is bevestigd" op je eigen weekkaart.
 *
 * ⚠️ Zonder rij staat er niets: een week die vanzelf of door jezelf bevestigd is, heeft geen beoordelaar om te noemen.
 */
export function Bevestigd({ rijen }: { readonly rijen: readonly Bevestiging[] }) {
  if (rijen.length === 0) return null;
  return (
    <Card nested>
      <Kaartkop symbool="afronden">{t('bevestigd.titel')}</Kaartkop>
      {rijen.map((rij) => {
        const naam = rij.naam ?? t('algemeen.oud_lid');
        return (
          <View key={`${rij.bevestigdOp}-${naam}`} style={rijStijl.rij}>
            <Avatar name={naam} url={rij.avatarUrl} size={24} />
            <View style={[styles.kop, rijStijl.tekst]}>
              <Body>{t('bevestigd.door', { naam })}</Body>
              {rij.zin === null ? null : <Body muted>&ldquo;{rij.zin}&rdquo;</Body>}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

// Het gezicht naast de zin en niet erboven: `styles.kop` is een kolom (gezien op de afdruk van QS8-1065).
const rijStijl = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tekst: { flex: 1 },
});
