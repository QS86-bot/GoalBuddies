import { Link, usePathname } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { Dimensions, Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import { accentTekstKleur, afstand, RAAKMAAT_TAB, radius, space, useTheme } from '../theme';

import { focusRing } from './a11y';
import { lettertype } from './lettertype';
import { useTypeschaal } from './useTypeschaal';
import { vervangtBijMenu } from './menunavigatie';
import { useMeldingWacht } from './meldingstip';
import { NavPictogram } from './NavPictogram';
import {
  actiefTabblad,
  MENU_BESTEMMINGEN,
  MENU_KOLOMBREEDTE,
  taakbalkVorm,
  toontTaakbalk,
  type Tabblad,
  type Taakbalkvorm,
} from './tabbladen';

/**
 * De vorm van het menu bij de breedte van dít venster.
 *
 * ⚠️ **Eerst `onderrand`, en pas ná het hydrateren de echte breedte** (de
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
const serverVorm = (): Taakbalkvorm => 'onderrand';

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
 * ⚠️ **Twee vormen, en welke bepaalt `taakbalkVorm()`** (K01, besluit Quinten 24-12-2026, QS8-1062). Smal: een balk
 *    onderaan met vijf tabs, elk een pictogram met het label eronder. Breed (vanaf 900): een kolom links, pictogram
 *    naast het label. Nooit ingeklapt, scrollend of afgekapt: een verborgen tabblad is een tabblad dat je niet vindt.
 *    Elke tab is minstens `RAAKMAAT_TAB` (44) hoog. Zie
 *    `docs/decisions/2026-12-24-een-onderbalk-met-pictogrammen-en-raakmaat-44-voor-de-tabs.md`.
 */
export function Taakbalk({ onderruimte = 0 }: TaakbalkProps) {
  const theme = useTheme();
  const pad = usePathname();
  const vorm = useTaakbalkVorm();
  const meldingWacht = useMeldingWacht();

  if (!toontTaakbalk(pad)) return null;
  const actief = actiefTabblad(pad);
  const zijkant = vorm === 'zijkant';

  return (
    <View
      role="navigation"
      accessibilityLabel={t('tab.navigatie')}
      style={[
        zijkant ? styles.zijkant : styles.onderrand,
        {
          // QS8-899: de kolom is `panelDark`, zoals de zijbalk van de Status Tracker.
          backgroundColor: theme.colors.panelDark,
          // ⚠️ Per kant en niet `borderColor`: de lijn hoort boven de balk (smal) of rechts van de kolom (breed),
          //    aan de kant waar de inhoud begint. De breedte in de stijl bepaalt welke er getekend wordt.
          borderTopColor: theme.colors.border,
          borderRightColor: theme.colors.border,
        },
        // `Screen` geeft de ruimte onder de veegbalk mee; hij telt `insets` als enige.
        zijkant ? null : { paddingBottom: onderruimte },
      ]}
    >
      {MENU_BESTEMMINGEN.map((tab) => (
        <Tab
          key={tab.pad}
          tab={tab}
          zijkant={zijkant}
          actief={tab.pad === actief}
          stip={meldingWacht && tab.sleutel === 'tab.profiel'}
        />
      ))}
    </View>
  );
}

interface TaakbalkProps {
  /** De veilige onderrand van het toestel, alleen gebruikt door de balk onderaan. */
  readonly onderruimte?: number;
}

interface TabProps {
  readonly tab: Tabblad;
  readonly zijkant: boolean;
  readonly actief: boolean;
  /** Er wacht iets op dit tabblad (QS8-777): een stip en de zin in het label voor een schermlezer. */
  readonly stip: boolean;
}

/**
 * ⚠️ **`aria-current` en `accessibilityState`, niet alleen een kleur.** Het
 *    actieve tabblad is voor een ziend oog accent en voor een schermlezer niets,
 *    tenzij de stand er met zoveel woorden bij staat. Kleur is nooit de enige
 *    drager: de actieve tab heeft ook een balkje van 2 punten (boven in de
 *    onderbalk, links in de kolom), een andere achtergrond en een vet label.
 *
 * ⚠️ **Rol `link` en niet `button`.** Dit zijn bestemmingen met een adres
 *    (`Link` tekent een `<a href>`), en een schermlezer die "link, huidige
 *    pagina" zegt vertelt meer dan "knop".
 *
 * ⚠️ Alleen themakleuren, en geen `grey` voor een inactief label: dat is voor
 *    bijschriften, en een label dat je moet raken hoort leesbaar te zijn.
 */
function Tab({ tab, zijkant, actief, stip }: TabProps) {
  const theme = useTheme();
  const [heeftFocus, setFocus] = useState(false);
  const [ingedrukt, setIngedrukt] = useState(false);
  const c = theme.colors;
  const balkje = actief ? c.accent : c.panelDark;

  return (
    <Link href={tab.pad} replace={vervangtBijMenu(tab.pad, actief)} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={stip ? `${t(tab.sleutel)}, ${t('tab.melding_wacht')}` : undefined}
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
          zijkant ? styles.tab : styles.ondertab,
          zijkant ? { borderLeftColor: actief ? c.accent : c.panelDark } : { borderTopColor: balkje },
          {
            minHeight: RAAKMAAT_TAB,
            backgroundColor: actief ? c.panel : c.panelDark,
            opacity: ingedrukt ? 0.7 : 1,
          },
          focusRing(theme, heeftFocus),
        ])}
      >
        <TabInhoud tab={tab} zijkant={zijkant} actief={actief} stip={stip} />
      </Pressable>
    </Link>
  );
}

/** Pictogram en label: onder elkaar in de balk onderaan, naast elkaar in de kolom. */
function TabInhoud({ tab, zijkant, actief, stip }: TabProps) {
  const theme = useTheme();
  const c = theme.colors;
  const kleur = actief ? accentTekstKleur(c) : c.textSecondary;
  const schaal = useTypeschaal();

  return (
    <View style={zijkant ? styles.inhoud : styles.inhoudOnder}>
      <NavPictogram naam={tab.pictogram} kleur={kleur} />
      <Text
        style={[
          zijkant ? { fontSize: schaal.knop.fontSize } : styles.labelOnder,
          { color: kleur },
          // QS8-1064 (K49): Inter in drie gewichten; 500 bestaat daar niet en wordt 400, zoals elders.
          lettertype(actief ? '700' : zijkant ? '400' : '600'),
        ]}
      >
        {t(tab.sleutel)}
      </Text>
      {stip ? (
        <View
          importantForAccessibility="no"
          aria-hidden
          style={[styles.stip, zijkant ? null : styles.stipOnder, { backgroundColor: c.accent }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Smal: vijf tabs naast elkaar, onderaan.
  onderrand: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  zijkant: {
    width: MENU_KOLOMBREEDTE,
    gap: afstand.xs,
    padding: afstand.m,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  // QS8-899: een tab van de zijbalk van de Status Tracker. Padding 12 links en 14 rechts, alleen links een rand van
  // 2 punten. De hoogte komt uit `RAAKMAAT_TAB`.
  tab: {
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingVertical: afstand.s,
    // Links en rechts uit de tokens, zonder een eigen linkermarge (QS8-910): eerst beide kanten, dan rechts apart.
    paddingHorizontal: afstand.m,
    paddingRight: space.sectie.paddingHorizontal,
    borderLeftWidth: 2,
  },
  ondertab: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: afstand.xs,
    borderTopWidth: 2,
  },
  inhoud: { flexDirection: 'row', alignItems: 'center', columnGap: afstand.s },
  inhoudOnder: { alignItems: 'center', rowGap: 2 },
  labelOnder: { fontSize: 12, textAlign: 'center' },
  stip: { width: 8, height: 8, borderRadius: radius.pill },
  // In de balk onderaan staat de stip op de hoek van het pictogram, zodat het label niet verschuift.
  stipOnder: { position: 'absolute', top: 0, right: 0 },
});
