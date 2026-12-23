import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { t } from '../i18n';
import { space } from '../theme';

import { Card } from './Card';
import { Pictogramknop } from './Pictogramknop';
import { Caption } from './Text';

/**
 * De uitleg achter een i-symbool — QS8-920 (besluit Quinten 16-12): de i is een `Pictogramknop`, tikken klapt de
 * tekst open eronder, nog eens tikken klapt hem dicht, en op web sluit Esc hem.
 *
 * ⚠️ **Alleen voor uitleg, nooit voor een tekst met een gevolg.** Wat zegt wat een handeling kost of wie iets te zien
 *    krijgt (straf, belofte, deadline, delen, zichtbaarheid, klassement, account verwijderen, archiveren, Vindbaar,
 *    de groep om hulp vragen: domeinregel 5 en 7) blijft altijd in beeld, en elke `hulpNormaal` ook.
 *    `tests/beloftes/toelichting.test.ts` houdt dat per sleutel vast en wordt rood zodra zo'n tekst alsnog achter
 *    deze component belandt.
 *
 * ⚠️ **Het label noemt waarover de uitleg gaat** (`onderwerp`): een rij met alleen "Uitleg" is voor een schermlezer
 *    niet te onderscheiden. De tekst staat pas in de boom als hij open is; een schermlezer meldt de stand
 *    (`expanded`) en leest de tekst voor zodra de knop opengaat (`accessibilityLiveRegion`).
 *
 * `kop` zet de i rechts naast een kop (`Sectie`); zonder `kop` staat de i op zichzelf. `inspring` is de inspringing
 * van de kop, zodat de open tekst op dezelfde x staat.
 */
interface Props {
  /** Waarover de uitleg gaat, voor het label van de knop ("Uitleg over {onderwerp}"). */
  readonly onderwerp: string;
  readonly tekst: string;
  readonly kop?: ReactNode;
  readonly inspring?: number;
  /** De inspringing van de rij zelf, als die afwijkt: een kop met een rondje staat ín de inspringing (QS8-996). */
  readonly kopInspring?: number;
  /** De symboolknoppen van de kop (QS8-1000): rechts in dezelfde rij, na de i. */
  readonly acties?: ReactNode;
}

/** Esc sluit de uitleg op web, zolang hij open is. */
function useEscSluit(open: boolean, sluit: () => void) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return undefined;
    const doe = (e: KeyboardEvent) => {
      if (e.key === 'Escape') sluit();
    };
    document.addEventListener('keydown', doe);
    return () => document.removeEventListener('keydown', doe);
  }, [open, sluit]);
}

export function Toelichting({ onderwerp, tekst, kop, inspring = 0, kopInspring = inspring, acties }: Props) {
  const [open, setOpen] = useState(false);
  useEscSluit(open, () => setOpen(false));
  return (
    <View testID="toelichting" style={styles.blok}>
      <View style={[styles.rij, { paddingLeft: kopInspring }]}>
        {kop === undefined ? null : <View style={styles.kop}>{kop}</View>}
        <Pictogramknop
          glyph="information-outline"
          accessibilityLabel={t('toelichting.label', { onderwerp })}
          uitgeklapt={open}
          onPress={() => setOpen((was) => !was)}
        />
        {acties === undefined || acties === null || acties === false ? null : <View style={styles.acties}>{acties}</View>}
      </View>
      {open ? (
        <View testID="toelichting-tekst" accessibilityLiveRegion="polite" style={{ paddingLeft: inspring }}>
          <Card nested flat>
            <Caption muted={false}>{tekst}</Caption>
          </Card>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  blok: { gap: space.rij.paddingVertical },
  rij: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Een lange kop breekt af in plaats van de i buiten beeld te duwen.
  kop: { flexShrink: 1 },
  acties: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.blokGap - 3, marginLeft: 'auto' },
});
