import { StyleSheet } from 'react-native';

import { space } from '@/shared/theme';
import { knoppenrij } from '@/shared/ui';

export const styles = StyleSheet.create({
  afvinken: { gap: 6, marginTop: 8 },
  lijst: { gap: space.blokGap },
  standen: { gap: space.blokGap + 3 },
  afrond: { gap: space.blokGap - 3, paddingTop: space.blokGap - 4 },
  kop: { gap: 2 },
  toevoegen: { gap: space.blokGap - 5 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  knoppen: knoppenrij,
  zetten: { gap: space.blokGap - 4, paddingTop: space.blokGap - 4 },
  zet: { gap: 2 },
});
