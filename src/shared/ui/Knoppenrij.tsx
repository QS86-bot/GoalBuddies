import { StyleSheet, View } from 'react-native';

import { space } from '../theme';

/**
 * Knoppen die samen in één blok staan — QS8-1024, besluit van Quinten op 23-12-2026 (MC 1a, 3a).
 *
 * Eén regel voor elk blok met twee of meer knoppen: één rij, links uitgelijnd, 8 px tussenruimte, en op het midden
 * uitgelijnd. Past de rij niet op een telefoon, dan loopt hij door op de volgende regel, ook links. Een tekstknop en
 * een symboolknop zijn even hoog: 30 px op desktop (`knopmaat.norm`, en `GLYPHGROOTTE + 12` in `Pictogramknop`) en
 * 44 px op een aanraakscherm (`raakminimum()`).
 *
 * ⚠️ **Geen scherm bouwt deze rij zelf na.** Tot dit issue stond dezelfde rij in vijftien bestanden, met een
 *    tussenruimte van 5, 6, 8 of 11 en soms zonder `alignItems`. `npm run knoppenrij:controle` telt elk blok met
 *    twee of meer knoppen buiten dit component, en dat aantal mag alleen dalen.
 *
 * ⚠️ **De microfoon staat niet in deze rij** maar rechts naast zijn veld (QS8-1042); de knoppen van een veld gaan
 *    via `knoppen` van `Field` hierin. Zie `Microfoon.tsx`. Een pijl die aan de rand niet kan, wordt uitgezet en niet verborgen (MC 2a): een verborgen knop
 *    laat de knoppen erachter per regel op een andere plek staan.
 */
export function Knoppenrij({ children }: { readonly children: React.ReactNode }) {
  return (
    <View testID="knoppenrij" style={knoppenrij}>
      {children}
    </View>
  );
}

/**
 * De stijl van de rij, voor de plekken waar de houder al een `View` met een eigen naam is. Gebruik hem alleen als
 * `knoppen: knoppenrij` in een `StyleSheet`; een rij die ervan afwijkt, is precies wat dit issue weghaalt.
 */
export const knoppenrij = StyleSheet.create({
  rij: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-start', gap: space.blokGap - 3 },
}).rij;
