import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { fetchBevestigingen, type Bevestiging } from '@/modules/completions';
import type { Weekdoel } from '@/modules/goals';
import { t } from '@/shared/i18n';
import { Avatar, Body, Card, Kaartkop, useAsyncMetTerugval } from '@/shared/ui';

import { styles } from './stijlen';
import { ZinGemeld, ZinMelden } from './ZinMelden';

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
 *
 * ⚠️ Een zin terug is te melden (QS8-1073). Na het melden verdwijnt de zin hier meteen en staat de naam er nog; de
 *    database geeft hem bij de volgende lezing ook niet meer terug.
 */
export function Bevestigd({ rijen }: { readonly rijen: readonly Bevestiging[] }) {
  const [gemeld, setGemeld] = useState<ReadonlyMap<string, string | null>>(new Map());
  if (rijen.length === 0) return null;
  return (
    <Card nested>
      <Kaartkop symbool="afronden">{t('bevestigd.titel')}</Kaartkop>
      {rijen.map((rij) => (
        <Rij
          key={rij.approvalId ?? `${rij.bevestigdOp}-${rij.naam ?? ''}`}
          rij={rij}
          gemeld={rij.approvalId !== null && gemeld.has(rij.approvalId)}
          onderwerp={rij.approvalId === null ? null : (gemeld.get(rij.approvalId) ?? null)}
          onGemeld={(id, onderwerp) => setGemeld((oud) => new Map(oud).set(id, onderwerp))}
        />
      ))}
    </Card>
  );
}

interface RijProps {
  readonly rij: Bevestiging;
  readonly gemeld: boolean;
  readonly onderwerp: string | null;
  readonly onGemeld: (approvalId: string, onderwerp: string | null) => void;
}

function Rij({ rij, gemeld, onderwerp, onGemeld }: RijProps) {
  const naam = rij.naam ?? t('algemeen.oud_lid');
  const zin = gemeld ? null : rij.zin;
  const approvalId = rij.approvalId;
  return (
    <View style={rijStijl.rij}>
      <Avatar name={naam} url={rij.avatarUrl} size={24} />
      <View style={[styles.kop, rijStijl.tekst]}>
        <Body>{t('bevestigd.door', { naam })}</Body>
        {zin === null ? null : <Body muted>&ldquo;{zin}&rdquo;</Body>}
        {zin === null || approvalId === null || rij.naam === null ? null : (
          <ZinMelden approvalId={approvalId} naam={naam} onGemeld={(o) => onGemeld(approvalId, o)} />
        )}
        {gemeld ? <ZinGemeld onderwerp={onderwerp} naam={naam} /> : null}
      </View>
    </View>
  );
}

// Het gezicht naast de zin en niet erboven: `styles.kop` is een kolom (gezien op de afdruk van QS8-1065).
const rijStijl = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tekst: { flex: 1 },
});
