import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useProfiel, type Profiel } from '@/modules/auth';
import { t } from '@/shared/i18n';
import { space, useTheme, vorm } from '@/shared/theme';
import { AsyncView, Body, Caption, Card, focusRing, Subheading } from '@/shared/ui';
import { Symboolrondje } from '@/shared/ui/Symboolrondje';
import { heeftGrofteWijzer, raakminimum } from '@/shared/ui/raakmaat';
import { PorInstelling } from '@/schermen/porren/PorInstelling';
import { Uiterlijkscherm } from '@/schermen/uiterlijk';
import { VragenlijstIngang } from '@/schermen/vragenlijst';

import { AccountVerwijderen, Avatarkaart, Naamkaart } from './AccountPaneel';
import { GroepstoestemmingPaneel } from './GroepstoestemmingPaneel';
import { InstallerenPaneel } from './InstallerenPaneel';
import {
  GroepsProfielIngang,
  OrganisatieIngang,
  PrestatiesIngang,
  ReeksKaart,
  StatistiekIngang,
  Uitloggen,
} from './ProfielKaarten';
import { PrivacyOverzicht } from '@/schermen/privacy';

import { Blokkades, BuddyBijdrage, VindbaarInstelling } from './PrivacyPaneel';
import {
  HerinneringInstelling,
  Meldingen,
  MeldingsoortenInstelling,
  StilleUrenInstelling,
  MeldingsrustInstelling,
} from './MeldingenPaneel';
import {
  TaalInstelling,
  TijdzoneInstelling,
  VieringKeuze,
  WeekStartInstelling,
} from './VoorkeurenPaneel';
import {
  ONDERDELEN,
  paneelNaastLijst,
  vindOnderdeel,
  type Onderdeel,
  type OnderdeelId,
} from './onderdelen';

interface PaneelProps {
  readonly p: Profiel;
  readonly zet: (p: Profiel) => void;
}

/** Over jou (QS8-1038): je naam, je foto en de vragenlijst. De vragenlijst stond tot dit issue los op Profiel (QS8-817). */
function OverJouPaneel({ p, zet }: PaneelProps) {
  return (
    <>
      <Naamkaart naam={p.display_name ?? ''} userId={p.id} onOpgeslagen={zet} />
      <Avatarkaart profiel={p} onGewijzigd={zet} />
      <VragenlijstIngang profiel={p} />
    </>
  );
}

/** Je voortgang (QS8-1038): wat GoalBuddies heeft en InfluCoach niet. Stond tot dit issue los op Profiel. */
function VoortgangPaneel() {
  return (
    <>
      <ReeksKaart />
      <StatistiekIngang />
      <PrestatiesIngang />
    </>
  );
}

/**
 * Account (QS8-1038): uitloggen en verwijderen.
 *
 * ⚠️ Uitloggen staat bovenaan en verwijderen onderaan, met zijn overtyp-bevestiging (QS8-245).
 */
function AccountPaneel() {
  return (
    <>
      <Uitloggen />
      <AccountVerwijderen />
    </>
  );
}

function VoorkeurenPaneel({ p, zet }: PaneelProps) {
  return (
    <>
      <TaalInstelling waarde={p.locale} userId={p.id} onOpgeslagen={zet} />
      <WeekStartInstelling profiel={p} onOpgeslagen={zet} />
      <TijdzoneInstelling waarde={p.tz} />
      <VieringKeuze />
    </>
  );
}

function MeldingenPaneel({ p, zet }: PaneelProps) {
  return (
    <>
      <Meldingen userId={p.id} />
      <HerinneringInstelling
        aan={p.reminder_enabled}
        tijd={p.reminder_time}
        toon={p.reminder_tone === 'firm' ? 'firm' : 'gentle'}
        motto={p.feeling_own ?? null}
        userId={p.id}
        onOpgeslagen={zet}
      />
      <MeldingsoortenInstelling profiel={p} userId={p.id} onOpgeslagen={zet} />
      <MeldingsrustInstelling profiel={p} userId={p.id} onOpgeslagen={zet} />
      <StilleUrenInstelling profiel={p} userId={p.id} onOpgeslagen={zet} />
    </>
  );
}

function PrivacyPaneel({ p, zet }: PaneelProps) {
  return (
    <>
      <VindbaarInstelling profiel={p} userId={p.id} onOpgeslagen={zet} />
      <GroepsProfielIngang />
      <GroepstoestemmingPaneel />
      <PrivacyOverzicht />
      <PorInstelling />
      <BuddyBijdrage userId={p.id} />
      <Blokkades />
      <OrganisatieIngang />
    </>
  );
}

/**
 * Eén onderdeel → zijn paneel.
 *
 * ⚠️ **Een functie met een `switch` en geen record van componenten.** `dode-exports-controle` volgt aanroepen
 *    door functielichamen; een record op moduleniveau is voor hem een doodlopende schakel, en dan lijkt elke
 *    datalaagfunctie onder een paneel onbereikbaar. De `never` onderaan houdt de uitputtendheid: een id zonder
 *    paneel is een typefout.
 */
function PaneelInhoud({ id, p, zet }: PaneelProps & { readonly id: OnderdeelId }) {
  switch (id) {
    case 'over-jou':
      return <OverJouPaneel p={p} zet={zet} />;
    case 'voortgang':
      return <VoortgangPaneel />;
    case 'account':
      return <AccountPaneel />;
    case 'voorkeuren':
      return <VoorkeurenPaneel p={p} zet={zet} />;
    case 'meldingen':
      return <MeldingenPaneel p={p} zet={zet} />;
    case 'installeren':
      return <InstallerenPaneel />;
    case 'privacy':
      return <PrivacyPaneel p={p} zet={zet} />;
    case 'uiterlijk':
      return <Uiterlijkscherm />;
    default:
      return assertNever(id);
  }
}

function assertNever(id: never): never {
  throw new Error(`Instellingen: onderdeel zonder paneel: ${String(id)}`);
}

/**
 * Eén rij van de lijst, zoals het profielmenu van InfluCoach — QS8-1039 (besluit Quinten 23-12-2026).
 *
 * ⚠️ Een getint symboolrondje, de titel, de hintregel en een pijl. Het rondje en de pijl zijn decoratie
 *    (`aria-hidden`): de naam staat al in het label. Geen eigen kleur: het rondje komt uit `rondjekleuren()`, de
 *    pijl is `textSecondary`.
 */
function Lijstrij({
  onderdeel,
  actief,
  onKies,
  kort,
  los,
}: {
  readonly kort: boolean;
  /** Een eigen kaart (smal): dan geen scheidingslijn onderaan, de ruimte tussen de kaarten scheidt al. */
  readonly los: boolean;
  readonly onderdeel: Onderdeel;
  readonly actief: boolean;
  readonly onKies: () => void;
}) {
  const theme = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Pressable
      onPress={onKies}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      accessibilityRole="button"
      accessibilityState={{ selected: actief }}
      // ⚠️ De plek en niet de keuze: elk onderdeel is een eigen route (`/instellingen/[onderdeel]`), net als een
      //    tabblad van de Taakbalk. Op web leest react-native-web `accessibilityState` niet (QS8-803), en
      //    `aria-selected` is op een knop geen geldige ARIA; zie `src/shared/ui/keuze-aria.ts`.
      aria-current={actief ? 'page' : undefined}
      accessibilityLabel={t(onderdeel.titel)}
      style={({ pressed }) => [
        styles.rij,
        los ? styles.rijLos : null,
        {
          minHeight: raakminimum(Platform.OS, heeftGrofteWijzer()),
          borderLeftColor: actief ? theme.colors.accent : 'transparent',
          borderBottomColor: theme.colors.border,
          opacity: pressed ? 0.7 : 1,
        },
        focusRing(theme, focus),
      ]}
    >
      <Symboolrondje glyph={onderdeel.glyph} toon={onderdeel.toon} />
      <View style={styles.rijtekst}>
        <Subheading>{t(onderdeel.titel)}</Subheading>
        {kort ? null : <Caption>{t(onderdeel.uitleg)}</Caption>}
      </View>
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <MaterialCommunityIcons name="chevron-right" size={20} color={theme.colors.textSecondary} />
      </View>
    </Pressable>
  );
}

function Lijst({
  actief,
  breed,
}: {
  readonly actief: OnderdeelId | null;
  readonly breed: boolean;
}) {
  const router = useRouter();
  const theme = useTheme();
  const rij = (o: Onderdeel) => (
    <Lijstrij
      key={o.id}
      onderdeel={o}
      actief={o.id === actief}
      // Breed vervangt een klik het paneel: anders loopt de terugknop al je klikken na.
      onKies={() =>
        breed ? router.replace(`/instellingen/${o.id}`) : router.push(`/instellingen/${o.id}`)
      }
      kort={breed}
      los={!breed}
    />
  );
  if (!breed) {
    // ⚠️ Smal (en op Profiel) is elke rij een eigen kaart, met `KAARTAFSTAND` ertussen — verzoek Quinten
    //    23-12-2026 op #1061.
    return (
      <View style={styles.losseLijst} accessibilityLabel={t('instellingen.lijst_label')}>
        {ONDERDELEN.map((o) => (
          <Card key={o.id} style={styles.rijkaart}>
            {rij(o)}
          </Card>
        ))}
      </View>
    );
  }
  return (
    <View
      style={[
        styles.lijst,
        styles.lijstBreed,
        { backgroundColor: theme.colors.panel, borderColor: theme.colors.border },
      ]}
      accessibilityLabel={t('instellingen.lijst_label')}
    >
      {ONDERDELEN.map(rij)}
    </View>
  );
}

/**
 * De lijst op Profiel — QS8-1038. Altijd de smalle vorm: een rij opent het onderdeel op zijn eigen adres.
 */
export function Onderdelenlijst() {
  return <Lijst actief={null} breed={false} />;
}

/** Een paneel dat het profiel nodig heeft, met zijn eigen laad-, fout- en lege staat. */
function ProfielPaneel({ id }: { readonly id: OnderdeelId }) {
  const { profiel, loading, error, zetProfiel, herlaad } = useProfiel();
  return (
    <AsyncView
      loading={loading}
      error={error}
      data={profiel ?? undefined}
      isEmpty={() => false}
      onRetry={herlaad}
      empty={{ symbool: 'onbekend', title: t('profiel.leeg_titel'), body: t('profiel.leeg_tekst') }}
    >
      {(p) => (
        <View style={styles.paneel}>
          <PaneelInhoud id={id} p={p} zet={zetProfiel} />
        </View>
      )}
    </AsyncView>
  );
}

/**
 * ⚠️ Uiterlijk wacht niet op het profiel: de keuze leeft op het apparaat en `Uiterlijkscherm` heeft zelf geen
 *    foutstaat. Zou het achter de profielpoort staan, dan kun je bij slecht bereik je thema niet wisselen.
 *
 * ⚠️ De subkop staat er alleen breed (QS8-1061, punt 5). Smal draagt het scherm zelf al de naam van het
 *    onderdeel als titel (`app/instellingen/[onderdeel].tsx`), en dan stond hij twee keer onder elkaar.
 *    Breed is de schermtitel "Profiel", en daar is de subkop de enige plek waar de naam staat.
 */
function Paneel({ onderdeel, breed }: { readonly onderdeel: Onderdeel; readonly breed: boolean }) {
  return (
    <View style={styles.paneel} accessibilityLabel={t(onderdeel.titel)}>
      {breed ? <Subheading>{t(onderdeel.titel)}</Subheading> : null}
      <Body muted>{t(onderdeel.uitleg)}</Body>
      {onderdeel.id === 'uiterlijk' ? <Uiterlijkscherm /> : <ProfielPaneel id={onderdeel.id} />}
    </View>
  );
}

/**
 * Instellingen: breed een lijst met paneel, smal een lijst die naar een detailscherm gaat — QS8-754.
 *
 * ⚠️ Eén component voor beide routes (`/instellingen` en `/instellingen/[onderdeel]`): breed toont `onderdeel`
 *    of anders het eerste onderdeel naast de lijst, smal toont óf de lijst óf het paneel. Elk paneel haalt zijn
 *    eigen laad-, fout- en lege staat uit `AsyncView`.
 */
export function Instellingenscherm({ onderdeel }: { readonly onderdeel?: string | undefined }) {
  const { width } = useWindowDimensions();
  const gekozen = vindOnderdeel(onderdeel);
  const breed = paneelNaastLijst(width);

  if (breed) {
    const getoond = gekozen ?? ONDERDELEN[0]!;
    return (
      <View style={styles.naast}>
        <Lijst actief={getoond.id} breed />
        <Paneel onderdeel={getoond} breed />
      </View>
    );
  }
  return gekozen === null ? <Lijst actief={null} breed={false} /> : <Paneel onderdeel={gekozen} breed={false} />;
}

/**
 * De ruimte tussen twee kaarten op Profiel en op elke profielsubpagina — verzoek Quinten 23-12-2026 op #1061:
 * "ruimte tussen deze blokken, net als in de InfluCoach app".
 *
 * 📏 Gemeten in InfluCoach (a0c86c8, `src/styles.css`): een kaart op een profielsubpagina heeft
 *    `margin: 0 0 11px`, en dat is precies `space.blokGap`. Geen eigen getal: één token, op één plek, zodat de lijst
 *    op Profiel, de naamkaart en de panelen niet uit elkaar lopen. `Uiterlijkscherm` volgt zijn eigen dichtheid
 *    (`afstand.l`) en valt hier bewust buiten.
 */
export const KAARTAFSTAND = space.blokGap;

const styles = StyleSheet.create({
  naast: { flexDirection: 'row', gap: space.blokGap, alignItems: 'flex-start' },
  lijst: { borderWidth: 1, borderRadius: vorm.hoek, overflow: 'hidden' },
  lijstBreed: { width: 220, flexShrink: 0 },
  losseLijst: { gap: KAARTAFSTAND },
  // De rij draagt zelf de binnenruimte; de kaart levert rand, hoek (`vorm.hoek`), vlak en schaduw.
  rijkaart: { paddingVertical: 0, paddingHorizontal: 0, gap: 0, overflow: 'hidden' },
  paneel: { gap: KAARTAFSTAND, flex: 1 },
  rij: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.blokGap,
    padding: space.blokGap,
    borderLeftWidth: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rijLos: { borderBottomWidth: 0 },
  rijtekst: { flex: 1, gap: 2 },
});
