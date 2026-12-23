import { StyleSheet, View } from 'react-native';

import { isTeamgroep, type Lijstgroep } from '@/modules/buddies';
import { deelOmschrijving, type Taak } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { space } from '@/shared/theme';
import { Caption, Schakelaar } from '@/shared/ui';

type Uitkomst = { readonly ok: boolean; readonly melding?: string };

/**
 * De schakelaar "de groep leest ook je omschrijving" — besluit V2, QS8-908.
 *
 * ⚠️ **Standaard uit en nooit voorgeselecteerd** (domeinregel 5 en 7). De stand
 *    komt uit de database (`omschrijving_gedeeld_met`); alleen een eigen tik zet
 *    hem aan, en het scherm noemt de groep voordat die tik gebeurt.
 *
 * ⚠️ De groep gaat als id mee en niet als `true`: is de taak intussen op een
 *    ander toestel anders gedeeld, dan weigert de database.
 *
 * ⚠️ In een teamgroep en een automatisch gevormde groep kan het niet (besluit
 *    23-12-2026); de database weigert het, en het scherm biedt het niet aan.
 *    Uitzetten kan altijd.
 */
export function DeelOmschrijving({
  taak,
  groepen,
  bezig,
  voer,
}: {
  readonly taak: Taak;
  readonly groepen: readonly Lijstgroep[];
  readonly bezig: boolean;
  readonly voer: (handeling: () => Promise<Uitkomst>) => void;
}) {
  if (taak.shared_group_id === null || taak.omschrijving === null) return null;

  const groep = groepen.find((g) => g.id === taak.shared_group_id);
  const aan = taak.omschrijving_gedeeld_met === taak.shared_group_id;
  if (groep === undefined && !aan) return null;
  if (groep !== undefined && !aan && (isTeamgroep(groep) || groep.automatisch)) {
    return <Caption>{t('lijst.omschrijving_prive')}</Caption>;
  }

  const naam = groep?.name ?? t('lijst.deel_aan_onbekend');

  return (
    <View style={styles.rij}>
      <View style={styles.tekst}>
        <Caption>{t('lijst.omschrijving_zichtbaar', { groep: naam })}</Caption>
      </View>
      <Schakelaar
        aan={aan}
        disabled={bezig}
        label={t('lijst.omschrijving_delen', { groep: naam })}
        onPress={() => voer(() => deelOmschrijving(taak.id, aan ? null : taak.shared_group_id))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rij: { flexDirection: 'row', alignItems: 'center', gap: space.blokGap },
  tekst: { flex: 1, minWidth: 0 },
});
