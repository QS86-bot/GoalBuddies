import { StyleSheet, View } from 'react-native';

import { initiaalVan } from '../tekst';
import { radius, space, useTheme } from '../theme';

import type { DezeWeek, NiveauVanLid, Pauze } from '../standen';
import { besteReeksLabel, dezeWeekLabel, ledenrijLabel, niveauLabel, pauzeLabel } from './metrics';
import { StreakCounter } from './StreakCounter';
import { Body, Caption } from './Text';

/**
 * Eén lid in het groepsoverzicht.
 *
 * ⚠️ Deze rij is de gevaarlijkste plek in de app voor domeinregel 7. Alles wat
 *    hier zichtbaar is, is zichtbaar over iemand ánders. Daarom draagt hij
 *    uitsluitend positieve signalen: de reeks (opdagen) en of er deze periode
 *    iets is afgerond. Nooit een gemiste week, nooit een puntentotaal, nooit
 *    "loopt achter".
 *
 *    Een rij zonder vinkje betekent hier "nog niets binnen deze periode" en niet
 *    "deze persoon faalt" — en de tekst moet dat ook zeggen.
 *
 * ⚠️ **De rij spreekt met één stem, en die stem staat in `ledenrijLabel()`.**
 *    Tot 25-08-2026 was het "afgerond"-signaal een gekleurd bolletje zonder
 *    label: onhoorbaar voor een schermlezer en onzichtbaar voor wie kleuren niet
 *    onderscheidt, terwijl naam en reeks eronder wél werden voorgelezen. Het
 *    positieve signaal was daarmee de helft van de gebruikers niet gegeven, en
 *    dat is niet alleen een toegankelijkheidsgat: domeinregel 7 laat de groep
 *    juist wél zien wat er áf is.
 *
 *    De afwezigheid van een **weekafsluiting** blijft stil: daar is geen label
 *    voor "nog niet", en dat blijft zo.
 *
 * ⚠️ **Eén benoemde uitzondering sinds QS8-927: `dezeWeek`** (besluit van Quinten,
 *    21-12-2026, QS8-923). Van een lid dat daar ja op zei, mag de groep zien of
 *    het deze groepsweek al iets gedaan heeft of nog niet. Gaf het lid geen ja,
 *    dan is de waarde `null` en is de rij gelijk aan die van vóór QS8-927.
 */

interface Props {
  readonly name: string;
  /** Cycli op rij. Komt uit `group_visible_streaks`, nooit uit `user_streaks`. */
  readonly streak: number;
  /**
   * Heeft dit lid deze groepsperiode iets afgerond?
   *
   * ⚠️ **`null` is een derde stand en niet "nee"** (migratie 0104): de database
   *    weigerde antwoord te geven over deze periode. Op déze rij ziet dat er
   *    hetzelfde uit als `false` — een leeg vak, want een rij mag nooit
   *    beschuldigen — maar het verschil hoort niet in de rij te worden
   *    weggegooid. Wie een periodekiezer of terugblik bouwt, moet het bóven deze
   *    rij afhandelen: een hele lijst met lege vakken leest als "iedereen heeft
   *    die week gemist", en dat is precies wat de weigering níét zei.
   */
  readonly closedThisPeriod: boolean | null;
  /**
   * Loopt er een adempauze, of is er net een weekpas ingezet? Alleen van wie dat deelt (QS8-958).
   *
   * ⚠️ `null` is "geen, of deelt het niet". Een adempauze verdringt het bolletje en de weekregel; een weekpas niet.
   */
  readonly pauze?: Pauze | null;
  /**
   * De beste reeks ooit. **Alleen gevuld in een open groep** (besluit A41).
   *
   * ⚠️ Dit is het enige veld op deze rij dat tegenslag van een ander kan
   *    verraden — `best > current` betekent dat er een reeks gebroken is, en dat
   *    is precies waarom migratie 0019 de kolom uit `group_visible_streaks`
   *    haalde. Hij hoort hier dus nooit met een `?? 0` binnen te komen: `null`
   *    betekent "niet voor jou", en dat is niet hetzelfde als nul.
   */
  readonly bestStreak?: number | null;
  /**
   * Deed dit lid deze groepsweek al iets?
   *
   * ⚠️ `null` is "deelt dit niet, of geen antwoord" en nooit "nog niet". Wie hier
   *    een `?? 'nog_niet'` van maakt, toont een weigering als een lege week.
   */
  readonly dezeWeek?: DezeWeek | null;
  /**
   * Niveau en XP, alleen van wie dat deelt (QS8-957). Nooit punten: die staan in het klassement, in een eigen kaart.
   *
   * ⚠️ `null` is "deelt dit niet, of geen antwoord" en nooit "nul XP".
   */
  readonly niveau?: NiveauVanLid | null;
}

/** De regels onder de naam. Punten horen hier nooit bij: die staan in het klassement (domeinregel 10). */
function Bijschriften({ streak, bestStreak, niveau, dezeWeek }: Required<Pick<Props, 'streak' | 'bestStreak' | 'niveau' | 'dezeWeek'>>) {
  const niveauregel = niveauLabel(niveau);
  const weekregel = dezeWeekLabel(dezeWeek);
  return (
    <>
      <StreakCounter cycles={streak} compact />
      {/*
        ⚠️ Alleen tonen als hij hóger is dan de lopende reeks. Staat hij gelijk,
           dan voegt hij niets toe; staat hij lager, dan is er iets mis met de
           data en is zwijgen beter dan een tegenstrijdig getal.
      */}
      {bestStreak !== null && bestStreak > streak ? (
        <Caption>{besteReeksLabel(bestStreak)}</Caption>
      ) : null}
      {niveauregel === null ? null : <Caption>{niveauregel}</Caption>}
      {/* Tekst en geen kleur: beide standen zien er even neutraal uit. */}
      {weekregel === null ? null : <Caption>{weekregel}</Caption>}
    </>
  );
}

export function MemberRow({
  name,
  streak,
  closedThisPeriod,
  pauze = null,
  bestStreak = null,
  dezeWeek = null,
  niveau = null,
}: Props) {
  const theme = useTheme();
  const pauzewoord = pauzeLabel(pauze);

  return (
    <View
      style={styles.rij}
      accessible
      accessibilityRole="text"
      accessibilityLabel={ledenrijLabel({
        name,
        streak,
        closedThisPeriod,
        pauze,
        bestStreak,
        dezeWeek,
        niveau,
      })}
    >
      <View style={[styles.avatar, { backgroundColor: theme.colors.panelDark }]}>
        <Caption muted={false}>{initiaalVan(name)}</Caption>
      </View>

      <View style={styles.midden}>
        <Body>{name}</Body>
        <Bijschriften streak={streak} bestStreak={bestStreak} niveau={niveau} dezeWeek={pauze === 'adempauze' ? null : dezeWeek} />
      </View>

      {pauzewoord === null ? null : <Caption>{pauzewoord}</Caption>}
      {pauze === 'adempauze' ? null : closedThisPeriod === true ? (
        <View style={[styles.vinkje, { backgroundColor: theme.roles.progress }]} />
      ) : (
        // Bewust niets, en voor `false` én `null` hetzelfde. Geen grijs kruisje,
        // geen "nog niet": een leeg vak zegt al genoeg en beschuldigt niemand.
        // Het onderscheid tussen "nog niet" en "geen antwoord" hoort een niveau
        // hoger thuis — zie de uitleg bij de prop.
        <View style={styles.vinkje} />
      )}
    </View>
  );
}



const styles = StyleSheet.create({
  rij: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: space.rij.paddingVertical + 3,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  midden: { flex: 1, gap: 3 },
  vinkje: { width: 10, height: 10, borderRadius: radius.pill },
});
