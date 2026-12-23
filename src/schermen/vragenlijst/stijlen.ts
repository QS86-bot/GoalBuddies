import { StyleSheet } from 'react-native';

import { space } from '@/shared/theme';
import { knoppenrij } from '@/shared/ui';

export const stijlen = StyleSheet.create({
  knoppen: { gap: space.blokGap - 4 },
  // De regel van elk knoppenblok (QS8-1024): zie `Knoppenrij`.
  gebieden: knoppenrij,
  // De afstand die de knoppen als kind van `Card` al hadden, nu ze in een group staan (QS8-794).
  heldkeuzes: { gap: space.blokGap },
  valkuil: { gap: 4 },
  held: { gap: 4 },
  heldkaart: { gap: 2 },
  regel: { gap: 2 },
  helpt: { gap: 4 },
  gevoelen: { gap: space.blokGap - 5 },
});
