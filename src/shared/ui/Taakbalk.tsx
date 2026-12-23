import { Link, usePathname } from 'expo-router';
import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Dimensions, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { t, type Sleutel } from '../i18n';
import { afstand, radius, space, useTheme, vorm as vormTokens } from '../theme';

import { focusRing } from './a11y';
import { heeftGrofteWijzer, raakminimum } from './raakmaat';
import { abonneerMenu, leesMenuOpen, menuBijNavigatie, wisselMenu } from './menustand';
import { menusymbool } from './kaartsymbolen';
import { vervangtBijMenu } from './menunavigatie';
import { useMeldingWacht } from './meldingstip';
import { Symboolrondje } from './Symboolrondje';
import { Groepskop } from './Text';
import {
  actiefTabblad,
  kopSleutel,
  MENU_BEGINSTAND_OPEN,
  MENUGROEPEN,
  MENU_KOLOMBREEDTE,
  menuKlaptIn,
  taakbalkVorm,
  toontTaakbalk,
  toonMenuknoppen,
  type Menugroep,
  type Taakbalkvorm,
} from './tabbladen';

/**
 * De vorm van het menu bij de breedte van dít venster.
 *
 * ⚠️ **Eerst `bovenrand`, en pas ná het hydrateren de echte breedte** (de
 *    server-snapshot van `useSyncExternalStore`). De webexport
 *    is vooraf getekend zonder venster; wie de breedte meteen leest, krijgt een
 *    andere boom dan de server en React meldt een hydratiefout (#418, gemeten op
 *    de eerste build van QS8-705, en via de globale fouthaak naar Sentry
 *    gegaan). De smalle vorm is de conservatieve, dus die is de beginstand.
 */
const abonneer = (verandering: () => void) => {
  const abonnement = Dimensions.addEventListener('change', verandering);
  return () => abonnement.remove();
};
const leesVorm = (): Taakbalkvorm => taakbalkVorm(Dimensions.get('window').width);
// Wat de server en de eerste clientronde zien.
const serverVorm = (): Taakbalkvorm => 'bovenrand';

// ⚠️ QS8-740: op web mount de `Taakbalk` sinds dat issue nooit tijdens de hydratie,
//    want `Shell` tekent alles pas na `useGehydrateerd()`. De server-snapshot
//    hieronder wordt daar dus niet meer gebruikt; hij blijft als verdediging in de
//    diepte. De hydratie-veiligheid van de app wordt in `Shell` geregeld en niet hier.
export function useTaakbalkVorm(): Taakbalkvorm {
  return useSyncExternalStore(abonneer, leesVorm, serverVorm);
}

/**
 * De taakbalk, op élk scherm dat er een hoort te hebben — QS8-437.
 *
 * ⚠️ **Dit is de énige tabbalk in de app.** De navigator in
 *    `app/(tabs)/_layout.tsx` tekent zijn eigen balk sinds dit issue niet meer
 *    (`tabBar={() => null}`). Zouden ze allebei tekenen, dan zijn er twee
 *    componenten die er hetzelfde uit moeten zien en is de vraag "waar ben ik"
 *    op twee plekken beantwoord — precies het bezwaar dat het issue tegen deze
 *    vorm opwierp. Eén component en één bron (de router) haalt dat bezwaar weg.
 *
 * ⚠️ **Geen navigator-eigenschap maar een `Link`.** Dat is wat dit betaalbaar
 *    maakt: geen enkele route verhuist, dus geen enkele belofte die aan een
 *    bestandsplek hing raakt los. Regel 18 noemt een verhuizing de gevaarlijkste
 *    beweging die er is, en hier is er geen.
 *
 * ⚠️ **`replace` en niet `push`.** De vijf tabbladen zijn bestemmingen en geen
 *    stappen; met `push` groeit de geschiedenis bij elke tik en wordt de
 *    terugknop van de browser een lijst van tabbladen in plaats van de weg terug.
 *
 * ⚠️ **Vijf knoppen en geen lap tekst — QS8-705.** Tot dat issue was dit één
 *    horizontaal scrollende rij van twaalf punten tekst zonder rand of
 *    tikvlak, en dat las Quinten als "geen knoppen". Elke bestemming is nu een
 *    knop met een rand en een tikvlak van `RAAKMAAT_GROF` (32) op een aanraakscherm, geen minimum met een muis.
 *    QS8-909 (besluit Quinten 14-12) vervangt voor het menu de 44 van QS8-705.
 *
 * ⚠️ **Twee vormen, en welke bepaalt `taakbalkVorm()`.** Breed: een kolom links,
 *    onder elkaar van boven naar beneden. Smal: dezelfde kolom, gestapeld
 *    bovenaan over de volle breedte (Quinten wilde ook op een telefoon
 *    knoppen onder elkaar). Nooit scrollend of afkappend: scrollen verbergt
 *    tabbladen, en een verborgen tabblad is precies wat dit issue is. Afweging
 *    en breekpunt in
 *    `docs/decisions/2026-11-18-de-navigatie-is-knoppen-en-een-renderfout-is-een-foutstaat.md`.
 */
export function Taakbalk() {
  const theme = useTheme();
  const pad = usePathname();
  const vorm = useTaakbalkVorm();
  const open = useSyncExternalStore(abonneerMenu, leesMenuOpen, () => MENU_BEGINSTAND_OPEN);
  // QS8-795: elke navigatie begint dicht, ook op een tabblad dat al gemount was.
  //    `useLayoutEffect`: vóór het tekenen, zodat het open menu van het vorige scherm niet even zichtbaar is.
  useLayoutEffect(() => {
    menuBijNavigatie();
  }, [pad]);
  const meldingWacht = useMeldingWacht();

  if (!toontTaakbalk(pad)) return null;
  const actief = actiefTabblad(pad);
  const zijkant = vorm === 'zijkant';

  return (
    <View
      role="navigation"
      accessibilityLabel={t('tab.navigatie')}
      style={[
        zijkant ? styles.zijkant : styles.bovenrand,
        {
          // QS8-899: de kolom is `panelDark`, zoals de zijbalk van de Status Tracker.
          backgroundColor: theme.colors.panelDark,
          // ⚠️ Per kant en niet `borderColor`: de lijn hoort onder de rij (smal)
          //    of rechts van de kolom (breed), nooit boven — de breedte in de
          //    stijl bepaalt welke van de twee er getekend wordt.
          borderBottomColor: theme.colors.border,
          borderRightColor: theme.colors.border,
        },
      ]}
    >
      {menuKlaptIn(vorm) ? (
        <MenuKop
          actief={actief}
          open={open}
          stip={meldingWacht}
          onWissel={wisselMenu}
        />
      ) : null}
      {toonMenuknoppen(vorm, open)
        ? MENUGROEPEN.map((groep) => (
            <MenuGroep
              key={groep.kop}
              groep={groep}
              actief={actief}
              meldingWacht={meldingWacht}
            />
          ))
        : null}
    </View>
  );
}

interface MenuGroepProps {
  readonly groep: Menugroep;
  readonly actief: string | null;
  readonly meldingWacht: boolean;
}

/** Eén groep van het menu: de bestemmingen in volgorde. QS8-899. */
function MenuGroep({ groep, actief, meldingWacht }: MenuGroepProps) {
  return (
    <>
      <View style={styles.groepskop}>
        <Groepskop>{t(groep.kop)}</Groepskop>
      </View>
      {groep.items.map((tab) => (
        <Tab
          key={tab.pad}
          pad={tab.pad}
          sleutel={tab.sleutel}
          actief={tab.pad === actief}
          stip={meldingWacht && tab.sleutel === 'tab.profiel'}
        />
      ))}
    </>
  );
}

interface MenuKopProps {
  readonly actief: string | null;
  readonly open: boolean;
  /** Er wacht een melding (QS8-777). Dicht is het menu de enige plek waar dat te zien is, dus de stip staat ook hier. */
  readonly stip: boolean;
  readonly onWissel: () => void;
}

/**
 * De ingeklapte kop van het menu op een telefoon — QS8-728 (optie A).
 *
 * ⚠️ **Eén knop met de stand erbij.** `aria-expanded` en `accessibilityState.expanded`
 *    zeggen "open" of "dicht"; het label noemt het menu en de huidige pagina, zodat
 *    een schermlezer niet alleen "Groep, knop" zegt. De pagina staat ook zichtbaar in
 *    de knop, want in de dichte stand is dat het enige dat vertelt waar je bent.
 *
 * ⚠️ Een `Pressable` en geen `Link`: dit gaat nergens heen, het wisselt een stand.
 *    De chevron is twee randen van een gedraaid vierkant, dus geen teken en geen
 *    emoji, en `importantForAccessibility="no"` omdat de stand al in de knop staat.
 */
function MenuKop({ actief, open, stip, onWissel }: MenuKopProps) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);
  const c = theme.colors;
  const naam = t(kopSleutel(actief));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('tab.navigatie')}: ${naam}${stip ? `, ${t('tab.melding_wacht')}` : ''}`}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      onPress={onWissel}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={StyleSheet.flatten([
        styles.knop,
        styles.kop,
        { minHeight: raakminimum(Platform.OS, heeftGrofteWijzer()) },
        { backgroundColor: c.panel, borderColor: c.accent, borderWidth: 2 },
        focusRing(theme, heeftFocus),
      ])}
    >
      <View style={styles.inhoud}>
        <Menurondje sleutel={kopSleutel(actief)} />
        <Text style={[styles.label, { color: c.accent, fontWeight: '700' }]}>{naam}</Text>
        {stip && !open ? (
          <View
            importantForAccessibility="no"
            aria-hidden
            style={[styles.stip, { backgroundColor: c.accent }]}
          />
        ) : null}
      </View>
      <View
        importantForAccessibility="no"
        aria-hidden
        style={[
          styles.chevron,
          { borderColor: c.accent, transform: [{ rotate: open ? '-135deg' : '45deg' }] },
        ]}
      />
    </Pressable>
  );
}

/** Het rondje van een bestemming (QS8-997). Alleen versiering: het label ernaast is de naam. */
function Menurondje({ sleutel }: { readonly sleutel: Sleutel }) {
  const symbool = menusymbool(sleutel);
  return symbool === undefined ? null : <Symboolrondje {...symbool} />;
}

interface TabProps {
  readonly pad: string;
  readonly sleutel: Sleutel;
  readonly actief: boolean;
  /** Er wacht iets op dit tabblad (QS8-777): een stip naast het label en de zin in het label voor een schermlezer. */
  readonly stip: boolean;
}

/**
 * ⚠️ **`aria-current` en `accessibilityState`, niet alleen een kleur.** Het
 *    actieve tabblad is voor een ziend oog goud en voor een schermlezer niets,
 *    tenzij de stand er met zoveel woorden bij staat. Kleur is nooit de enige
 *    drager — ook niet voor wie de kleuren niet uit elkaar houdt: de actieve
 *    tab heeft ook een linkerrand van 2 punten, een andere achtergrond en een zwaarder
 *    label (QS8-728, QS8-899); het inactieve label is 500 zodat dat gewichtsverschil iets draagt.
 *
 * ⚠️ **Rol `link` en niet `button`.** Dit zijn bestemmingen met een adres
 *    (`Link` tekent een `<a href>`), en een schermlezer die "link, huidige
 *    pagina" zegt vertelt meer dan "knop". Visueel is het een knop; dat is wat
 *    Quinten vroeg.
 *
 * ⚠️ Alleen themakleuren, en geen `grey` voor een inactief label: dat is voor
 *    bijschriften, en een label dat je moet raken hoort leesbaar te zijn.
 */
function Tab({ pad, sleutel, actief, stip }: TabProps) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);
  const [ingedrukt, setIngedrukt] = useState(false);
  const c = theme.colors;

  return (
    <Link href={pad} replace={vervangtBijMenu(pad, actief)} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={stip ? `${t(sleutel)}, ${t('tab.melding_wacht')}` : undefined}
        accessibilityState={{ selected: actief }}
        aria-current={actief ? 'page' : undefined}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onPressIn={() => setIngedrukt(true)}
        onPressOut={() => setIngedrukt(false)}
        // ⚠️ Een stijlobject en geen functie: `Link asChild` geeft een
        //    functiestijl niet door aan de `<a>` (gemeten op de webexport: de
        //    knoppen bleven 19 punten hoog, zonder rand), dus de ingedrukt-stand
        //    staat in state. En `flatten`: een array gaat ongeflattend door de
        //    Slot naar de DOM en gooit "Failed to set an indexed property" —
        //    dat was een wit scherm op elk tabblad, gemeten.
        style={StyleSheet.flatten([
          styles.tab,
          {
            minHeight: raakminimum(Platform.OS, heeftGrofteWijzer()),
            // QS8-899: de actieve stand is een linkerrand van 2 punten in accent, een andere achtergrond en een
            // vet label. Inactief is de rand er ook, maar in de kleur van de kolom, zodat het label niet schuift.
            backgroundColor: actief ? c.panel : c.panelDark,
            borderLeftColor: actief ? c.accent : c.panelDark,
            opacity: ingedrukt ? 0.7 : 1,
          },
          focusRing(theme, heeftFocus),
        ])}
      >
        <View style={styles.inhoud}>
          <Menurondje sleutel={sleutel} />
          <Text
            style={[
              styles.label,
              { color: actief ? c.accent : c.textSecondary, fontWeight: actief ? '700' : '500' },
            ]}
          >
            {t(sleutel)}
          </Text>
          {stip ? (
            <View
              importantForAccessibility="no"
              aria-hidden
              style={[styles.stip, { backgroundColor: c.accent }]}
            />
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  // Smal: dezelfde kolom, maar bovenaan over de volle breedte in plaats van
  // ernaast. Besluit van Quinten 18-11-2026: ook op een telefoon onder elkaar.
  bovenrand: {
    flexDirection: 'column',
    gap: afstand.xs,
    padding: afstand.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  zijkant: {
    width: MENU_KOLOMBREEDTE,
    gap: afstand.xs,
    padding: afstand.m,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  knop: {
    // De hoogte komt uit `raakminimum()` bij het aanroepen (QS8-909), niet uit een eigen getal.
    borderRadius: vormTokens.hoek,
    justifyContent: 'center',
    // Zonder minimum (een muis) houdt alleen deze padding de knop op hoogte (review QS8-909).
    paddingVertical: afstand.s,
    paddingHorizontal: afstand.l,
  },
  // QS8-899: een tab van de zijbalk van de Status Tracker. Padding 12 links en 14 rechts (7 boven en onder is daar
  // een tikvlak van 30 punten; hier komt het tikvlak uit `raakminimum()`, QS8-909, en `afstand.s` is de dichtstbijzijnde
  // waarde). Alleen links een rand van 2 punten.
  tab: {
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingVertical: afstand.s,
    // Links en rechts uit de tokens, zonder een eigen linkermarge (QS8-910): eerst beide kanten, dan rechts apart.
    paddingHorizontal: afstand.m,
    paddingRight: space.sectie.paddingHorizontal,
    borderLeftWidth: 2,
  },
  groepskop: { marginTop: afstand.s, marginBottom: afstand.xs, paddingHorizontal: space.sectie.paddingHorizontal },
  inhoud: { flexDirection: 'row', alignItems: 'center', columnGap: afstand.s },
  label: { fontSize: 15 },
  stip: { width: 8, height: 8, borderRadius: radius.pill },
  // De ingeklapte kop: label links, chevron rechts, dezelfde maat als een knop.
  kop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chevron: {
    width: 8,
    height: 8,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderTopWidth: 0,
    borderLeftWidth: 0,
  },
});
