import { StyleSheet, View } from 'react-native';

import { TAAK_OMSCHRIJVING_MAX } from '@/modules/todos';
import { t } from '@/shared/i18n';
import { telTekens } from '@/shared/tekst';
import { space } from '@/shared/theme';
import { localDateIn, now, type TimeZone, type Weekday } from '@/shared/time';
import { Button, Caption, DatumKeuze, Field } from '@/shared/ui';

/** Wat er bij een to-do hoort naast de tekst. Leeg is `''`. */
export interface Extra {
  readonly omschrijving: string;
  readonly datum: string;
}

export const LEEG: Extra = { omschrijving: '', datum: '' };

export function omschrijvingTeLang(tekst: string): boolean {
  return telTekens(tekst.trim()) > TAAK_OMSCHRIJVING_MAX;
}

/** Het omschrijvingsveld met zijn teller, in codepunten zoals de database telt. */
export function OmschrijvingVeld({ waarde, onKies }: { readonly waarde: string; readonly onKies: (v: string) => void }) {
  return (
    <View style={styles.blok}>
      <Field label={t('lijst.omschrijving_label')} value={waarde} onChangeText={onKies} multiline />
      <Caption>{t('lijst.teller', { n: telTekens(waarde.trim()), max: TAAK_OMSCHRIJVING_MAX })}</Caption>
    </View>
  );
}

/** De datumkeuze. Zonder profiel (tijdzone en week-startdag) is er niets te kiezen. */
export function DatumVeld({
  waarde,
  onKies,
  tz,
  startDag,
}: {
  readonly waarde: string;
  readonly onKies: (v: string) => void;
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
}) {
  if (tz === null || startDag === null) return null;

  return (
    <DatumKeuze
      label={t('lijst.datum_label')}
      waarde={waarde}
      onKies={onKies}
      startDag={startDag}
      vandaag={localDateIn(tz, now())}
      optioneel
    />
  );
}

/**
 * De twee kleine knoppen onder de invoer: het veld verschijnt pas als je erom vraagt.
 * Wat al ingevuld is, blijft zichtbaar.
 */
export function ExtraVelden({
  extra,
  open,
  onOpen,
  onKies,
  tz,
  startDag,
}: {
  readonly extra: Extra;
  readonly open: { readonly omschrijving: boolean; readonly datum: boolean };
  readonly onOpen: (veld: 'omschrijving' | 'datum') => void;
  readonly onKies: (extra: Extra) => void;
  readonly tz: TimeZone | null;
  readonly startDag: Weekday | null;
}) {
  return (
    <View style={styles.blok}>
      <View style={styles.knoppen}>
        {open.omschrijving ? null : (
          <Button variant="stil" onPress={() => onOpen('omschrijving')}>
            {t('lijst.omschrijving_toevoegen')}
          </Button>
        )}
        {open.datum || tz === null ? null : (
          <Button variant="stil" onPress={() => onOpen('datum')}>
            {t('lijst.datum_toevoegen')}
          </Button>
        )}
      </View>
      {open.omschrijving ? (
        <OmschrijvingVeld waarde={extra.omschrijving} onKies={(omschrijving) => onKies({ ...extra, omschrijving })} />
      ) : null}
      {open.datum ? (
        <DatumVeld waarde={extra.datum} onKies={(datum) => onKies({ ...extra, datum })} tz={tz} startDag={startDag} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.blokGap - 3 },
  knoppen: { flexDirection: 'row', flexWrap: 'wrap', gap: space.blokGap - 3 },
});
