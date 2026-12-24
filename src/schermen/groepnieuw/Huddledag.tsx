import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useProfiel } from '@/modules/auth';
import { huddledagen, huddledagLabel } from '@/modules/buddies';
import { t } from '@/shared/i18n';
import { standaardHuddledag, type Weekday } from '@/shared/time';
import { Body, Button, Caption, Choice, Toelichting } from '@/shared/ui';

/**
 * De huddledag van een nieuwe groep — QS8-1066 (K37, besluit Quinten 24-12-2026).
 *
 * Hij begint op je eigen week-startdag (via `standaardHuddledag()` uit `shared/time`) en staat ingeklapt: één regel
 * met de dag en "Wijzigen". Wie op Wijzigen tikt, krijgt de keuze uit `huddledagen()`.
 *
 * ⚠️ Het profiel kan later binnenkomen dan het scherm. De standaard schuift dan mee, maar alleen zolang de gebruiker
 *    zelf nog niets koos: een keuze die stil terugspringt, is een keuze die niet gemaakt is.
 */
export function useHuddledag(): readonly [Weekday, (dag: Weekday) => void] {
  const { profiel } = useProfiel();
  const [gekozen, setGekozen] = useState<Weekday | null>(null);
  const [standaard, setStandaard] = useState<Weekday>(0);

  useEffect(() => {
    if (profiel !== null) setStandaard(standaardHuddledag({ weekStartDay: profiel.week_start_day as Weekday }));
  }, [profiel]);

  return [gekozen ?? standaard, setGekozen] as const;
}

export function HuddledagKeuze({ waarde, onKies }: { readonly waarde: Weekday; readonly onKies: (dag: Weekday) => void }) {
  const [open, setOpen] = useState(false);

  if (open) {
    return (
      <>
        <Choice
          label={t('groepnieuw.huddledag')}
          hint={t('groepnieuw.huddledag_hint')}
          opties={huddledagen().map((d) => ({ waarde: d.waarde, label: d.label }))}
          waarde={waarde}
          onKies={onKies}
        />
        <Toelichting onderwerp={t('groepnieuw.huddledag')} tekst={t('groepnieuw.later_wijzigen')} />
      </>
    );
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Body>{t('groepnieuw.huddledag_samenvatting', { dag: huddledagLabel(waarde) })}</Body>
        <Caption>{t('groepnieuw.huddledag_standaard')}</Caption>
      </View>
      <Button variant="secundair" onPress={() => setOpen(true)} accessibilityLabel={t('groepnieuw.huddledag_wijzigen_label')}>
        {t('groepnieuw.wijzigen')}
      </Button>
    </View>
  );
}
