import { usePathname, useRouter, type Href } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '../i18n';
import { space, useTheme } from '../theme';

import { Kopregel } from './Kopregel';
import { Pictogramknop } from './Pictogramknop';
import { Taakbalk, useTaakbalkVorm } from './Taakbalk';
import { Kopbalk } from './Kopbalk';
import { Verloop } from './Verloop';
import { MAX_INHOUDSBREEDTE, MAX_TWEE_KOLOMMEN_BREEDTE, schermindeling, toontTaakbalk } from './tabbladen';
import { kiesTerug } from './terugkeuze';
import { Eyebrow, Heading } from './Text';

/**
 * De buitenrand van elk scherm: achtergrond, veilige zone en de kop.
 *
 * ⚠️ Op één plek, zodat een scherm niet zelf hoeft te bedenken hoeveel ruimte er
 *    onder een notch hoort. Doet elk scherm dat zelf, dan staat het op de ene
 *    telefoon goed en op de andere onder de statusbalk.
 */

/**
 * Waar de terugknop van dit scherm heen gaat — QS8-211.
 *
 * ⚠️ **`naar` is verplicht, en dat is de hele reparatie.** Een terugknop die
 *    alleen `router.back()` doet, is op web een dode knop zodra iemand de URL
 *    rechtstreeks opvraagt — en dat kán, want `scripts/deploy-web.mjs` schrijft
 *    juist een `.htaccess` die elke diepe route naar de app stuurt. Een
 *    verplichte bestemming maakt de lege-geschiedenistoestand onmogelijk in
 *    plaats van onwaarschijnlijk.
 */
export interface Terug {
  /** De bestemming als er geen geschiedenis is om op terug te vallen. */
  readonly naar: Href;
  /** Alleen zetten als "Terug" hier te weinig zegt; wordt het schermlezerlabel. */
  readonly label?: string | undefined;
  /** Altijd naar `naar`, ook met geschiedenis — voor een onderdeel dat naar zijn lijst terug moet (QS8-905). */
  readonly vast?: boolean | undefined;
}

interface Props {
  readonly title: string;
  /** Klein kapitaal boven de titel. Bijvoorbeeld de lopende cyclus. */
  readonly eyebrow?: string | undefined;
  readonly children: React.ReactNode;
  /** Uit voor schermen die zelf scrollen, zoals een chat met omgekeerde lijst. */
  readonly scroll?: boolean;
  /**
   * De terugmogelijkheid van dit scherm — QS8-211.
   *
   * ⚠️ **Weglaten mag alleen als de gebruiker hier niet vandaan hóórt te kunnen.**
   *    Dat zijn de vier tabbladen en het aanmeldscherm; alles daarbuiten zit
   *    zonder deze prop vast. `scripts/uitgang-controle.mjs` bewaakt dat.
   */
  readonly terug?: Terug | undefined;
  /**
   * De paginakop van een hoofdscherm — QS8-726 (`<Paginakop …/>`).
   *
   * ⚠️ Met een kop tekent `Screen` zelf geen titel en eyebrow: de kop draagt ze,
   *    en er staan nooit twee kopjes. `title` blijft verplicht voor de schermen
   *    zonder kop.
   */
  readonly kop?: React.ReactNode;
  /** Losse symboolknoppen van dit scherm, naast de titel (QS8-1000, keuze 10). Met een `kop` horen ze daar. */
  readonly acties?: React.ReactNode;
  /**
   * K62 (QS8-1062): wat er vanaf 1100 punten breed náást de inhoud staat. Smaller
   * staat het eronder, in dezelfde volgorde: een zijkolom verdwijnt nooit.
   */
  readonly zijkolom?: React.ReactNode;
}

/**
 * Teruggaan, met een bestemming voor als dat niet kan — QS8-211.
 *
 * ⚠️ `canGoBack()` en niet blind `back()`. Op native is de geschiedenis nooit
 *    leeg als je ergens vandaan komt, maar op web is elke route rechtstreeks op
 *    te vragen — vanuit een uitnodigingslink, een bladwijzer of een melding, en
 *    `scripts/deploy-web.mjs` schrijft juist een `.htaccess` die dat mogelijk
 *    maakt. `back()` doet dan niets, en een knop die niets doet is erger dan
 *    geen knop: de gebruiker denkt dat de app hangt.
 *
 * ⚠️ **Geëxporteerd, want een scherm dat zijn eigen "annuleren" tekent moet
 *    dezelfde afweging maken.** Zes schermen deden `router.back()` kaal, en die
 *    zes waren op web precies zo dood als de schermen zónder knop. Eén hook
 *    zodat de volgende schrijver de val niet opnieuw hoeft te vinden.
 */
export function useTerug(naar: Href, vast = false): () => void {
  const router = useRouter();

  return () => {
    if (kiesTerug(router.canGoBack(), vast) === 'terug') router.back();
    else router.replace(naar);
  };
}

/** De terugknop in de kop van elk scherm buiten de tabbladen: een pijl, met het label als schermlezertekst en tooltip (QS8-912). */
function TerugKnop({ naar, label, vast }: Terug) {
  const terug = useTerug(naar, vast === true);
  return (
    <View style={styles.terug}>
      <Pictogramknop glyph="arrow-left" onPress={terug} accessibilityLabel={label ?? t('nav.terug')} />
    </View>
  );
}

export function Screen({ title, eyebrow, children, scroll = true, terug, kop, acties, zijkolom }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  // ⚠️⚠️ **Dit scherm is sinds QS8-437 de énige eigenaar van de bovenrand, en
  //    dat is de reparatie en niet een bijwerking.** Tot dat issue namen er twee
  //    dingen `insets.top`: de tabbalk van de navigator én `Screen`, en er stond
  //    een context (`BovenrandAlVerrekend`) tussen om ze uit elkaar te houden.
  //    Een context die twee tellers verzoent, is één teller te veel: hij moet
  //    overal aanstaan waar de balk staat, en vergeet je hem, dan is het
  //    verschil een notch die op een simulator zonder notch onzichtbaar is.
  //    Nu telt alleen deze regel, op élk scherm, mét of zonder balk — en de
  //    balk staat binnen die ruimte in plaats van ernaast.
  //    De grendel staat in `tests/beloftes/tabbalk-bovenaan.test.ts`.
  const bovenrand = insets.top;

  // ⚠️ QS8-705 en K01 (QS8-1062): breed staat het menu als kolom naast de inhoud,
  //    smal als balk eronder. `Screen` weet dat omdat hij de hoogtehouder is; `Taakbalk`
  //    tekent alleen wat hij te zien krijgt. Beide vragen dezelfde functie
  //    (`taakbalkVorm`), dus er is één breekpunt.
  const pad = usePathname();
  const vorm = useTaakbalkVorm();
  const zijkant = toontTaakbalk(pad) && vorm === 'zijkant';
  // De onderbalk neemt de ruimte onder de veegbalk van het toestel over; anders telt `insets.bottom` dubbel.
  const onderbalk = toontTaakbalk(pad) && vorm === 'onderrand';
  const { width } = useWindowDimensions();
  const twee = zijkolom !== undefined && schermindeling(width) === 'twee';

  // ⚠️ `flex: 1` erbij zodra het scherm níét scrollt, en alleen dan. Dit blok is
  //    dan de enige hoogtehouder, en een View zonder flex krimpt in React Native
  //    naar zijn inhoud — waardoor een lijst die zelf scrollt (de groepschat,
  //    QS8-69) nul hoogte krijgt en er letterlijk niets te zien is. In de
  //    scroll-variant moet het juist niet flexen: daar bepaalt de inhoud de hoogte
  //    en doet de ScrollView de rest.
  const inhoud = (
    <View style={[styles.inhoud, twee ? styles.inhoudTwee : null, scroll ? null : styles.vult]}>
      <View style={styles.kop}>
        <Kopbalk />
        {terug === undefined ? null : <TerugKnop {...terug} />}
        {kop ?? (
          <Kopregel acties={acties}>
            {eyebrow === undefined ? null : <Eyebrow>{eyebrow}</Eyebrow>}
            <Heading>{title}</Heading>
          </Kopregel>
        )}
      </View>
      <Kolommen zijkolom={zijkolom}>{children}</Kolommen>
    </View>
  );

  // QS8-1064 (K59): in C draagt het scherm het achtergrondverloop van boven naar beneden; in A en B de vlakke `bg`.
  const verloop = theme.verloop;
  const buiten = [styles.scherm, { backgroundColor: theme.colors.bg }];

  // ⚠️ **De balk staat buiten de ScrollView en de inhoud erbinnen.** Zou hij
  //    meescrollen, dan is hij precies weg op het moment dat je hem nodig hebt:
  //    onderaan een lang scherm. Vandaar dat de buitenste `View` de hoogtehouder
  //    is en de scroll een laag dieper zit.
  const romp = scroll ? (
    <ScrollView
      contentContainerStyle={{ paddingBottom: (onderbalk ? 0 : insets.bottom) + space.shell * 3 }}
      // Op web is dit de enige manier om een tik buiten een invoerveld het
      // toetsenbord te laten sluiten zonder dat knoppen twee tikken nodig hebben.
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.rand}>{inhoud}</View>
    </ScrollView>
  ) : (
    <View style={[styles.rand, styles.vult]}>{inhoud}</View>
  );

  const stijl = [...buiten, { paddingTop: bovenrand }, zijkant ? styles.naastElkaar : null];
  const binnen = (
    <>
      {zijkant ? <Taakbalk /> : null}
      {/* ⚠️ Altijd op dezelfde plek in de boom: wisselt de vorm, dan houdt de romp zijn scrollplek. */}
      <View style={styles.vult}>{romp}</View>
      {zijkant ? null : <Taakbalk onderruimte={insets.bottom} />}
    </>
  );
  return <Schermgrond verloop={verloop} stijl={stijl}>{binnen}</Schermgrond>;
}

/** De grond van het scherm: het achtergrondverloop van C (K59, QS8-1064), of de vlakke `bg` van A en B. */
function Schermgrond({ verloop, stijl, children }: {
  readonly verloop: ReturnType<typeof useTheme>['verloop'];
  readonly stijl: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}) {
  return verloop === null ? (
    <View style={stijl}>{children}</View>
  ) : (
    <Verloop kleuren={verloop.achtergrond} richting="verticaal" style={stijl}>
      {children}
    </Verloop>
  );
}

/**
 * Eén kolom, of twee naast elkaar vanaf `TWEE_KOLOMMEN_VANAF` (K62). De zijkolom
 * staat altijd in de boom: smal staat hij onder de inhoud.
 */
function Kolommen({ zijkolom, children }: { readonly zijkolom: React.ReactNode; readonly children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  if (zijkolom === undefined) return <>{children}</>;
  if (schermindeling(width) === 'een') {
    return (
      <>
        {children}
        {zijkolom}
      </>
    );
  }
  return (
    <View style={styles.kolommen}>
      <View style={styles.kolom}>{children}</View>
      <View style={styles.kolom}>{zijkolom}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  scherm: { flex: 1 },
  naastElkaar: { flexDirection: 'row' },
  // De ruimte tussen de balk (of de bovenrand) en de kop van het scherm.
  rand: { paddingTop: space.shell },
  vult: { flex: 1 },
  inhoud: {
    paddingHorizontal: space.shell,
    gap: space.blokGap + 3,
    // De app is een leesapp op een telefoon, maar draait ook op een breed
    // scherm. Zonder deze grens worden regels op een monitor onleesbaar lang.
    width: '100%',
    maxWidth: MAX_INHOUDSBREEDTE,
    alignSelf: 'center',
  },
  // K62: twee kolommen mogen samen breder dan één leeskolom, maar niet onbegrensd.
  inhoudTwee: { maxWidth: MAX_TWEE_KOLOMMEN_BREEDTE },
  kolommen: { flexDirection: 'row', alignItems: 'flex-start', gap: space.blokGap + 9 },
  kolom: { flex: 1, minWidth: 0, gap: space.blokGap + 3 },
  kop: { gap: 3, paddingBottom: 2 },
  terug: {
    alignSelf: 'flex-start',
    // ⚠️ Ruimte eronder, niet erboven: de kop heeft al `paddingTop` van de
    //    veilige zone, en een marge erboven duwt de knop onder een notch vandaan
    //    op het ene toestel en er middenin op het andere.
    marginBottom: space.blokGap,
  },
});
