import { StyleSheet, View } from 'react-native';

import { getal, t, tAantal } from '../i18n';
import { radius, space, useTheme } from '../theme';

import { streepProcent, type Voortgang } from './paginakop-vorm';
import { Pictogramknop } from './Pictogramknop';
import { Reekschip } from './Reekschip';
import { Eyebrow, Heading } from './Text';

/**
 * De kop van een hoofdscherm: titel, een dunne voortgangsstreep eronder en
 * rechts de eigen reeks en de meldingen — QS8-726.
 *
 * ⚠️⚠️ **Er is geen prop voor de reeks van een ander, en dat is het ontwerp.**
 *    `reeks` is een getal dat de aanroeper uit de eigen standen haalt. Domeinregel
 *    7: een reeks van een ander zien groepsleden alleen waar A15 dat toelaat, en
 *    dat is een ander oppervlak met een eigen RLS-pad — niet de kop van het
 *    scherm. Een kop die een `userId` of een lid aannam, was een opening die de
 *    volgende schrijver vult.
 *
 * ⚠️⚠️ **`voortgang` is een `Voortgang` en geen `number`**, zie `paginakop-vorm.ts`.
 *    Er is geen punten-prop; een score hoort niet in dezelfde balk (domeinregel 10).
 *
 * ⚠️ `Screen` tekent zelf geen titel zodra dit component meegegeven is, zodat er
 *    nooit twee kopjes staan. De rol `header` zit in `Heading`.
 *
 * ⚠️ **De titel breekt niet om plaats te maken voor de knoppen** (QS8-1087). Passen titel en knoppen samen niet op één
 *    regel, dan gaan de knoppen naar een tweede regel, rechts uitgelijnd. 📏 Op Groep, 390 breed, brak "Je groepen" over
 *    twee regels door trofee, zoeken en "Nieuwe groep". De knoppen kleiner maken kon niet: "Nieuwe groep" is de gevulde
 *    hoofdknop mét tekst (QS8-1081) en de symboolknoppen staan naast de titel (QS8-1000). Daarom is de titel geen
 *    `flex: 1` meer (die begint op breedte 0 en breekt dus altijd eerst), maar begint hij op zijn eigen breedte. Een
 *    titel die op zichzelf niet past, breekt nog steeds; hij staat dan alleen op zijn regel.
 */
export interface Paginameldingen {
  /** Hoeveel er wachten. Alleen positieve signalen horen hier te tellen. */
  readonly aantal: number;
  readonly onOpen: () => void;
}

interface Props {
  readonly titel: string;
  readonly eyebrow?: string | undefined;
  readonly voortgang?: Voortgang | undefined;
  /** De eigen reeks, in weken. `undefined` of `null`: niets tonen. */
  readonly reeks?: number | null | undefined;
  readonly meldingen?: Paginameldingen | undefined;
  /** Losse symboolknoppen van de pagina, naast de titel (QS8-1000, keuze 10). */
  readonly acties?: React.ReactNode;
}

export function Paginakop({ titel, eyebrow, voortgang, reeks, meldingen, acties }: Props) {
  const heeftRechts = (reeks !== undefined && reeks !== null) || meldingen !== undefined || acties !== undefined;

  return (
    <View style={styles.kop}>
      <View style={styles.rij}>
        <View style={styles.titel}>
          {eyebrow === undefined ? null : <Eyebrow>{eyebrow}</Eyebrow>}
          <Heading>{titel}</Heading>
        </View>
        {heeftRechts ? (
          <View style={styles.rechts}>
            {reeks === undefined || reeks === null ? null : <Reekschip reeks={reeks} />}
            {meldingen === undefined ? null : <MeldingenKnop {...meldingen} />}
            {acties}
          </View>
        ) : null}
      </View>
      {voortgang === undefined ? null : <Streep voortgang={voortgang} />}
    </View>
  );
}

/** De streep los van de kop, voor een scherm dat zelf de rest van de kop draagt (QS8-733). */
export function Streep({ voortgang }: { readonly voortgang: Voortgang }) {
  const theme = useTheme();
  const procent = streepProcent(voortgang);

  return (
    <View
      style={[styles.spoor, { backgroundColor: theme.colors.border }]}
      accessibilityRole="progressbar"
      accessibilityLabel={t('paginakop.voortgang')}
      accessibilityValue={{ min: 0, max: 100, now: procent }}
    >
      <View style={[styles.vulling, { width: `${procent}%`, backgroundColor: theme.roles.progress }]} />
    </View>
  );
}

function MeldingenKnop({ aantal, onOpen }: Paginameldingen) {
  // De bel met het getal ernaast; het getal draagt de stand, het label zegt het voluit (QS8-912).
  return (
    <Pictogramknop
      glyph="bell-outline"
      tekst={String(getal(aantal, 0))}
      onPress={onOpen}
      accessibilityLabel={tAantal('paginakop.meldingen', aantal, { aantal: getal(aantal, 0) })}
    />
  );
}

const styles = StyleSheet.create({
  kop: { gap: space.blokGap - 3, paddingBottom: 2 },
  rij: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.blokGap },
  titel: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: 3 },
  rechts: { flexDirection: 'row', flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center', gap: space.blokGap },
  spoor: { height: 4, borderRadius: radius.pill, overflow: 'hidden' },
  vulling: { height: 4, borderRadius: radius.pill },
});
